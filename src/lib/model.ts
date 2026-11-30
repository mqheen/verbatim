import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { Checklist, DocumentText, ModelAnswer } from "./types";

// The model only sees the document text and the checklist. It must answer in a
// fixed JSON shape (structured outputs), and it must copy quotes exactly.
// The code checks those quotes afterwards in verify.ts, so the model's word is
// never trusted on its own.

export interface ModelResult {
  answers: ModelAnswer[];
  inputTokens: number;
  outputTokens: number;
}

export interface ModelClient {
  readonly model: string;
  review(doc: DocumentText, checklist: Checklist, signal?: AbortSignal): Promise<ModelResult>;
}

export const SYSTEM_PROMPT = `You review documents against a checklist. For each checklist item:
- If the document answers it, set status "found" and copy up to 3 supporting passages into "quotes".
- If it does not, set status "not_found" and leave "quotes" empty.

Rules for quotes:
- Copy text exactly as it appears in the document, character for character. Do not paraphrase, fix typos, or add words.
- Each quote must be one continuous passage of at least 6 words. Never use "..." to skip text.
- Quote the whole sentence or clause that gives the answer, from its first word to its last, not a fragment of it. If the sentence or clause runs across line breaks, do not stop at the break. Keep going to the end of the sentence and copy it as one continuous passage, with the line breaks exactly as they appear in the document.
- Do not include the [[Page N]] markers in quotes.

Rules for answers:
- Use only the document. Do not use outside knowledge or assumptions.
- If the document is unclear or silent, answer "not_found". Guessing is worse than not_found.
- "explanation" is one or two plain sentences that answer the question using the quotes.`;

export function buildUserPrompt(doc: DocumentText, checklist: Checklist): string {
  const text = doc.pages.map((p, i) => `[[Page ${i + 1}]]\n${p}`).join("\n\n");
  const items = checklist.items
    .map((it) => `- ${it.id}: ${it.question}${it.guidance ? ` (${it.guidance})` : ""}`)
    .join("\n");
  return `<document name="${doc.name}">\n${text}\n</document>\n\nChecklist (answer every item, using these ids):\n${items}`;
}

export function answerSchema(itemIds: string[]) {
  return {
    type: "object",
    additionalProperties: false,
    required: ["answers"],
    properties: {
      answers: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["item_id", "status", "quotes", "explanation"],
          properties: {
            item_id: { type: "string", enum: itemIds },
            status: { type: "string", enum: ["found", "not_found"] },
            quotes: { type: "array", items: { type: "string" } },
            explanation: { type: "string" },
          },
        },
      },
    },
  } as const;
}

// Validates the parsed JSON in code too. Structured outputs make the shape very
// likely, but refusals or truncation can still break it.
const ResponseSchema = z.object({
  answers: z.array(
    z.object({
      item_id: z.string(),
      status: z.string().transform((s) => s.toLowerCase()).pipe(z.enum(["found", "not_found"])),
      quotes: z.array(z.string()),
      explanation: z.string(),
    }),
  ),
});

export function parseModelJson(raw: string): ModelAnswer[] {
  return ResponseSchema.parse(JSON.parse(raw)).answers;
}

export class AnthropicClient implements ModelClient {
  private client: Anthropic;

  constructor(
    readonly model: string = process.env.REVIEW_MODEL || "claude-sonnet-5-5",
    private effort: "low" | "medium" | "high" = (process.env.REVIEW_EFFORT as "low" | "medium" | "high") || "medium",
  ) {
    // Reads ANTHROPIC_API_KEY from the environment. Server side only.
    this.client = new Anthropic();
  }

  async review(doc: DocumentText, checklist: Checklist, signal?: AbortSignal): Promise<ModelResult> {
    // The signal lets the page cancel a review, which also stops the request.
    const response = await this.client.messages.create(
      {
        model: this.model,
        max_tokens: 16000,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: buildUserPrompt(doc, checklist) }],
        output_config: {
          effort: this.effort,
          format: { type: "json_schema", schema: answerSchema(checklist.items.map((i) => i.id)) },
        },
      },
      { signal },
    );

    if (response.stop_reason === "max_tokens") {
      throw new Error("The model ran out of output tokens before finishing. Try fewer checklist items.");
    }
    if (response.stop_reason === "refusal") {
      throw new Error("The model declined to review this document.");
    }
    const text = response.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");

    return {
      answers: parseModelJson(text),
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
    };
  }
}

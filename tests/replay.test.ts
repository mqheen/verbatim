import { test } from "node:test";
import assert from "node:assert/strict";
import { buildReplay, rejectText, replayFrames, replaySummary } from "../src/lib/replay";
import { encodeEvent, parseNdjson, stageSteps } from "../src/lib/stages";
import type { DocumentReview, VerifiedAnswer } from "../src/lib/types";

const items = [
  { id: "a", question: "A?" },
  { id: "b", question: "B?" },
  { id: "c", question: "C?" },
];
const pages = [
  "Section 1.\nThis Agreement is governed by the laws of Delaware.\nMore text here.",
  "Section 2.\nEither party may terminate this Agreement for convenience upon notice.",
  "Section 3.\nPayment is due in thirty days.",
];
const answers: VerifiedAnswer[] = [
  { itemId: "a", status: "found", quotes: [{ text: "governed by the laws of Delaware", page: 1 }], droppedQuotes: ["Either party may sue in any court worldwide"], explanation: "" },
  { itemId: "b", status: "unsupported", quotes: [], droppedQuotes: ["too short", "Either party may ... for convenience upon notice"], explanation: "" },
  { itemId: "c", status: "found", quotes: [{ text: "Either party may terminate this Agreement for convenience", page: 2 }], droppedQuotes: [], explanation: "" },
];
const review: DocumentReview = { documentName: "x.pdf", pageCount: 3, answers, usage: { model: "m", inputTokens: 0, outputTokens: 0, costUsd: null, latencyMs: 0 } };

test("replay steps come from the real review, with real reasons", () => {
  const steps = buildReplay(review, items, pages);
  assert.deepEqual(
    steps.map((s) => [s.number, s.outcome.kind, s.outcome.kind === "thrown" ? s.outcome.reason : s.outcome.page]),
    [
      [1, "kept", 1],
      [1, "thrown", "not_in_document"],
      [2, "thrown", "too_short"],
      [2, "thrown", "has_ellipsis"],
      [3, "kept", 2],
    ],
  );
  assert.deepEqual(replaySummary(steps), { kept: 2, thrown: 3 });
});

test("a kept quote is placed on the line where it sits", () => {
  const [first, , , , last] = buildReplay(review, items, pages);
  assert.equal(first.outcome.kind === "kept" && first.outcome.line, 1);
  const o = first.outcome;
  if (o.kind !== "kept") throw new Error("expected kept");
  assert.equal(pages[0].split("\n")[o.line].slice(o.start, o.end), "governed by the laws of Delaware");
  assert.equal(last.outcome.kind === "kept" && last.outcome.line, 1);
});

test("a quote the review never accepted is not shown as kept, and a wrongly dropped one is skipped", () => {
  const odd: DocumentReview = { ...review, answers: [{ ...answers[0], quotes: [{ text: "not on any page at all here", page: 1 }], droppedQuotes: ["governed by the laws of Delaware"] }] };
  assert.deepEqual(buildReplay(odd, items, pages), []);
});

test("frames: walk to the page for kept quotes, search every page for missing ones, no search for rejected ones", () => {
  const steps = buildReplay(review, items, pages);
  const frames = replayFrames(steps, 3);
  const compact = frames.map((f) => (f.kind === "page" ? `${f.kind}${f.page}${f.purpose[0]}` : `${f.kind}${f.step}`));
  assert.deepEqual(compact, [
    "quote0", "page1t", "verdict0",
    "quote1", "page1s", "page2s", "page3s", "verdict1",
    "quote2", "verdict2",
    "quote3", "verdict3",
    "quote4", "page2t", "verdict4",
  ]);
});

test("walking back to an earlier page goes page by page", () => {
  const steps = buildReplay({ ...review, answers: [answers[2], { ...answers[0], droppedQuotes: [] }] }, [items[2], items[0]], pages);
  const walk = replayFrames(steps, 3).filter((f) => f.kind === "page").map((f) => f.kind === "page" && f.page);
  assert.deepEqual(walk, [2, 1]);
});

test("reject reasons read plainly", () => {
  assert.equal(rejectText("not_in_document"), "Not in document.");
  assert.ok(!rejectText("too_short").includes("—"));
});

test("stages advance only as reported", () => {
  assert.deepEqual(stageSteps("waiting", false).map((s) => s.status), ["complete", "active", "pending", "pending"]);
  assert.equal(stageSteps("waiting", false)[1].label, "Waiting for Claude");
  assert.equal(stageSteps("waiting", true)[1].label, "Waiting for the mock model");
  assert.deepEqual(stageSteps("done", false).map((s) => s.status), ["complete", "complete", "complete", "complete"]);
});

test("a streamed response is split into events, keeping a partial line", () => {
  const a = encodeEvent({ type: "stage", stage: "extracting" });
  const b = encodeEvent({ type: "error", error: "nope" });
  const first = parseNdjson(a + b.slice(0, 5));
  assert.equal(first.events.length, 1);
  assert.equal(first.rest, b.slice(0, 5));
  const second = parseNdjson(first.rest + b.slice(5));
  assert.deepEqual(second.events, [{ type: "error", error: "nope" }]);
  assert.equal(second.rest, "");
  assert.throws(() => parseNdjson("not json\n"));
  assert.throws(() => parseNdjson('{"type":"weird"}\n'));
});

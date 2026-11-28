// A rough guess at what kind of document a PDF is, from words in its text, so
// the page can warn when the chosen checklist probably doesn't fit. It is a
// hint only: it never blocks a review and it is often unsure (returns null).

const KEYWORDS: Record<string, string[]> = {
  contracts: ["this agreement", "governing law", "termination", "indemnif", "confidential", "warranty", "assignment", "parties", "liability", "hereinafter", "renewal", "arbitration"],
  privacy: ["personal data", "personal information", "privacy policy", "cookies", "data controller", "opt out", "opt-out", "third parties", "retention", "your rights", "children", "we collect"],
  ml_papers: ["abstract", "dataset", "training set", "test set", "accuracy", "baseline", "experiments", "we propose", "neural", "cross-validation", "et al", "ablation"],
  leases: ["landlord", "tenant", "lease", "security deposit", "premises", "monthly rent", "lessor", "lessee", "tenancy", "eviction", "sublet"],
};

export const DOC_TYPE_LABELS: Record<string, string> = {
  contracts: "a contract",
  privacy: "a privacy policy",
  ml_papers: "a research paper",
  leases: "a lease",
};

export const CHECKLIST_LABELS: Record<string, string> = {
  contracts: "Contracts",
  privacy: "Privacy policies",
  ml_papers: "ML research papers",
  leases: "Leases",
};

const MIN_HITS = 3;

// The best matching type, or null if no type clearly wins.
export function guessDocType(pages: string[]): string | null {
  const text = pages.join("\n").toLowerCase();
  const scores = Object.entries(KEYWORDS).map(([type, words]) => [type, words.filter((w) => text.includes(w)).length] as const);
  scores.sort((a, b) => b[1] - a[1]);
  const [best, second] = scores;
  if (!best || best[1] < MIN_HITS) return null;
  if (second && second[1] >= best[1] - 1 && second[1] >= MIN_HITS) return null; // too close to call
  return best[0];
}

export interface Mismatch {
  guess: string; // template id that seems to fit the document
  message: string;
}

// A warning when the chosen checklist is a built-in template that differs from
// the guess. Custom checklists never get a warning.
export function checklistMismatch(checklistId: string, guess: string | null, fileName: string): Mismatch | null {
  if (!guess || guess === checklistId || !(checklistId in KEYWORDS)) return null;
  return {
    guess,
    message: `${fileName} looks like ${DOC_TYPE_LABELS[guess]}, but the ${CHECKLIST_LABELS[checklistId]} checklist is selected. You can still run it.`,
  };
}

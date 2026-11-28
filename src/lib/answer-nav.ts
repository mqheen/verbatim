import type { ChecklistItem, VerifiedAnswer } from "./types";

// Previous and next answer inside one document, in checklist order. With
// `skipNotFound`, answers the document doesn't contain are skipped, so you can
// step through only the ones with something to look at. Returns null at the ends.
export function stepAnswer(
  items: ChecklistItem[],
  answers: VerifiedAnswer[],
  currentItemId: string,
  dir: 1 | -1,
  skipNotFound: boolean,
): string | null {
  const i = items.findIndex((it) => it.id === currentItemId);
  if (i === -1) return null;
  for (let j = i + dir; j >= 0 && j < items.length; j += dir) {
    const a = answers.find((x) => x.itemId === items[j].id);
    if (!a) continue;
    if (skipNotFound && a.status === "not_found") continue;
    return items[j].id;
  }
  return null;
}

// "3 of 12" style position, counting the answers you can step through.
export function answerPosition(items: ChecklistItem[], answers: VerifiedAnswer[], currentItemId: string, skipNotFound: boolean) {
  const steppable = items.filter((it) => {
    const a = answers.find((x) => x.itemId === it.id);
    return a && !(skipNotFound && a.status === "not_found");
  });
  const index = steppable.findIndex((it) => it.id === currentItemId);
  return { index: index === -1 ? null : index + 1, total: steppable.length };
}

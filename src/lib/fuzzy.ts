// Small fuzzy matcher for the command palette. Every word typed must match: as
// a plain substring (best, and better at the start of a word) or, failing that,
// as letters in order. Lower scores are better. null means no match.

function wordScore(word: string, text: string): number | null {
  const at = text.indexOf(word);
  if (at !== -1) {
    const startsWord = at === 0 || /[^a-z0-9]/.test(text[at - 1]);
    return at * 0.05 + (startsWord ? 0 : 3);
  }
  let i = 0;
  let gaps = 0;
  let prev = -2;
  for (let j = 0; j < text.length && i < word.length; j++) {
    if (text[j] === word[i]) {
      if (prev !== j - 1) gaps++;
      prev = j;
      i++;
    }
  }
  return i === word.length ? 20 + gaps * 4 : null;
}

export function fuzzyScore(query: string, text: string): number | null {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 0;
  const t = text.toLowerCase();
  let total = 0;
  for (const w of words) {
    const s = wordScore(w, t);
    if (s === null) return null;
    total += s;
  }
  return total;
}

export function rankBy<T>(items: T[], query: string, textOf: (item: T) => string, limit = 50): T[] {
  if (!query.trim()) return items.slice(0, limit);
  return items
    .map((item, order) => ({ item, order, score: fuzzyScore(query, textOf(item)) }))
    .filter((x): x is { item: T; order: number; score: number } => x.score !== null)
    .sort((a, b) => a.score - b.score || a.order - b.order)
    .slice(0, limit)
    .map((x) => x.item);
}

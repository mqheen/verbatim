import { normalize } from "./verify";

// Finding a verified quote in the raw page text, for highlighting only.
//
// verify.ts decides whether a quote counts. This file never does: it only
// answers "where in the raw page text is the match verify.ts found?", so the
// UI can highlight it. It works by repeating normalize()'s steps while
// remembering, for every normalized character, which raw characters it came
// from. One raw character can become several (NFKC turns the "ﬁ" ligature
// into "fi"), and several raw characters can become one or none (a run of
// spaces, a line-break hyphen), so each normalized character stores a raw
// range [start, end) rather than a single index.
//
// Safety check: if the mapped text ever differs from normalize(), the
// functions return null and the UI shows no highlight instead of a wrong one.

interface El {
  ch: string; // one UTF-16 code unit of normalized text
  start: number; // raw range this character came from
  end: number;
}

export interface MappedText {
  text: string; // equals normalize(raw)
  starts: number[]; // starts[i], ends[i]: raw range for text[i]
  ends: number[];
}

type Part = { keep: [number, number] } | { lit: string };

const str = (els: El[]) => els.map((e) => e.ch).join("");

// Apply one regex replacement to the mapped text. `build` describes the
// replacement as kept capture groups and literal strings. Literals get the raw
// range of the whole match.
function replaceMapped(els: El[], re: RegExp, build: (m: RegExpExecArray) => Part[]): El[] {
  const out: El[] = [];
  let pos = 0;
  for (const m of str(els).matchAll(re)) {
    const at = m.index;
    const len = m[0].length;
    out.push(...els.slice(pos, at));
    const span = len > 0 ? { start: els[at].start, end: els[at + len - 1].end } : null;
    for (const part of build(m as RegExpExecArray)) {
      if ("keep" in part) out.push(...els.slice(part.keep[0], part.keep[1]));
      else if (span) for (const ch of part.lit) out.push({ ch, ...span });
    }
    pos = at + len;
  }
  out.push(...els.slice(pos));
  return out;
}

const group = (m: RegExpExecArray, n: number): Part => ({ keep: m.indices![n] as [number, number] });

export function normalizeWithMap(raw: string): MappedText | null {
  // NFKC, one base character plus its combining marks at a time, so marks
  // still compose. Every output code unit maps to the whole cluster.
  let els: El[] = [];
  for (const m of raw.matchAll(/\P{M}\p{M}*|\p{M}+/gu)) {
    const start = m.index;
    const end = start + m[0].length;
    for (const ch of m[0].normalize("NFKC").split("")) els.push({ ch, start, end });
  }

  // The same steps, in the same order, as normalize() in verify.ts. The "d"
  // flag (match indices) needs new RegExp because tsconfig targets ES2017.
  els = replaceMapped(els, /[­​-‍﻿]/g, () => []);
  els = replaceMapped(els, new RegExp("(\\p{L})-\\s*\\n\\s*(\\p{L})", "dgu"), (m) => [group(m, 1), group(m, 2)]);
  els = replaceMapped(els, /[‘’‚‛′]/g, () => [{ lit: "'" }]);
  els = replaceMapped(els, /[“”„‟″]/g, () => [{ lit: '"' }]);
  els = replaceMapped(els, /[‐-―−]/g, () => [{ lit: "-" }]);
  els = replaceMapped(els, new RegExp("(\\p{L})-(?=\\p{L})", "dgu"), (m) => [group(m, 1)]);
  els = replaceMapped(els, /\s+/g, () => [{ lit: " " }]);
  while (els.length && /\s/.test(els[0].ch)) els.shift();
  while (els.length && /\s/.test(els[els.length - 1].ch)) els.pop();

  // Lowercase. Done one code point at a time so each output character keeps
  // its raw range ("İ" becomes two characters). The characters themselves come
  // from lowercasing the whole string, which handles context rules such as
  // the Greek final sigma.
  const whole = str(els).toLowerCase();
  const lowered: El[] = [];
  let w = 0;
  for (let i = 0; i < els.length; ) {
    const cp = els[i].ch.charCodeAt(0) >= 0xd800 && els[i].ch.charCodeAt(0) <= 0xdbff && i + 1 < els.length ? 2 : 1;
    const piece = els.slice(i, i + cp);
    const n = str(piece).toLowerCase().length;
    const start = Math.min(...piece.map((e) => e.start));
    const end = Math.max(...piece.map((e) => e.end));
    for (let k = 0; k < n; k++) lowered.push({ ch: whole[w + k] ?? "", start, end });
    w += n;
    i += cp;
  }

  const text = str(lowered);
  if (w !== whole.length || text !== normalize(raw)) return null;
  return { text, starts: lowered.map((e) => e.start), ends: lowered.map((e) => e.end) };
}

export interface PageRange {
  page: number; // 1-based
  start: number; // raw offsets into pages[page - 1]
  end: number;
}

// Where a quote sits in the raw page text. Searches the pages joined exactly
// as DocumentIndex joins them and takes the first match, so it finds the same
// occurrence verify.ts found. A quote that crosses a page break gives one
// range per page. Returns null if the quote can't be placed.
export function locateQuote(pages: string[], quote: string): PageRange[] | null {
  const q = normalize(quote);
  if (!q) return null;

  let text = "";
  const owner: ({ page: number; start: number; end: number } | null)[] = [];
  for (let p = 0; p < pages.length; p++) {
    const m = normalizeWithMap(pages[p]);
    if (!m) return null;
    text += m.text + " ";
    for (let i = 0; i < m.text.length; i++) owner.push({ page: p + 1, start: m.starts[i], end: m.ends[i] });
    owner.push(null); // the space between pages
  }

  const at = text.indexOf(q);
  if (at === -1) return null;

  const byPage = new Map<number, PageRange>();
  for (let i = at; i < at + q.length; i++) {
    const o = owner[i];
    if (!o) continue;
    const r = byPage.get(o.page);
    if (!r) byPage.set(o.page, { ...o });
    else {
      r.start = Math.min(r.start, o.start);
      r.end = Math.max(r.end, o.end);
    }
  }
  return [...byPage.values()].sort((a, b) => a.page - b.page);
}

// --- mapping raw page offsets to pdf.js text items ---------------------------

export interface TextItemLike {
  str: string;
  hasEOL: boolean;
}

// The page text exactly as unpdf builds it on the server (see pdf.ts).
export function pageTextFromItems(items: TextItemLike[]): string {
  return items.map((it) => it.str + (it.hasEOL ? "\n" : "")).join("");
}

export interface ItemSegment {
  index: number; // which text item
  from: number; // offsets inside item.str
  to: number;
}

// Which parts of which text items a raw range [start, end) covers. The "\n"
// added for hasEOL belongs to no item, so it is never highlighted.
export function rangeToItems(items: TextItemLike[], start: number, end: number): ItemSegment[] {
  const out: ItemSegment[] = [];
  let offset = 0;
  items.forEach((it, index) => {
    const a = Math.max(start, offset);
    const b = Math.min(end, offset + it.str.length);
    if (b > a) out.push({ index, from: a - offset, to: b - offset });
    offset += it.str.length + (it.hasEOL ? 1 : 0);
  });
  return out;
}

// Display-only tidying of extracted text for excerpt views. PDF text has a line
// break at the end of every printed line and sometimes runs of spaces, which look
// like gaps when the text is shown as a paragraph. This collapses each run of
// whitespace to one space and moves the highlight ranges with it, so a highlight
// stays on exactly the same words. Quote checking never sees this text: it only
// changes what is drawn.

export function collapseForDisplay(text: string, ranges: [number, number][]): { text: string; ranges: [number, number][] } {
  let out = "";
  // map[i] is where character i of the original lands in the collapsed text.
  const map = new Array<number>(text.length + 1);
  let inSpace = false;
  for (let i = 0; i < text.length; i++) {
    map[i] = out.length;
    if (/\s/.test(text[i])) {
      if (!inSpace && out.length > 0) out += " ";
      inSpace = true;
    } else {
      out += text[i];
      inSpace = false;
    }
  }
  map[text.length] = out.length;
  const moved = ranges.map(([s, e]): [number, number] => {
    let a = map[Math.max(0, Math.min(s, text.length))];
    let b = map[Math.max(0, Math.min(e, text.length))];
    while (a < b && out[a] === " ") a++;
    while (b > a && out[b - 1] === " ") b--;
    return [a, b];
  });
  return { text: out, ranges: moved.filter(([a, b]) => b > a) };
}

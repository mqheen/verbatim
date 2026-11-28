// Places notes in a margin so each sits as near as possible to the line it
// belongs to, without overlapping its neighbours. Pure, so it can be tested.
//
// Input: each note's wanted top (the y of its quote) and its height. Output:
// the tops to draw them at, in the same order as the input.
//
// Method: sort by wanted y, then sweep down pushing each note below the one
// before it. If the stack now runs past the bottom, sweep back up pulling notes
// up. That keeps order, never overlaps, and moves notes as little as it can.

export interface NoteSpec {
  id: string;
  y: number;
  height: number;
}

export function placeNotes(notes: NoteSpec[], min: number, max: number, gap = 8): Map<string, number> {
  const sorted = [...notes].sort((a, b) => a.y - b.y || a.id.localeCompare(b.id));
  const tops: number[] = [];
  let cursor = min;
  for (const n of sorted) {
    const top = Math.max(n.y, cursor);
    tops.push(top);
    cursor = top + n.height + gap;
  }
  // Pull back up if the last note runs past the bottom edge.
  let limit = max;
  for (let i = sorted.length - 1; i >= 0; i--) {
    const bottom = tops[i] + sorted[i].height;
    if (bottom > limit) tops[i] = Math.max(min, limit - sorted[i].height);
    limit = tops[i] - gap;
  }
  return new Map(sorted.map((n, i) => [n.id, tops[i]]));
}

// Arrow-key movement in a grid of cells where some positions may be empty
// (for example a document that failed has no cells). Movement skips empty
// positions and stops at the edges instead of wrapping.

export interface Pos {
  row: number;
  col: number;
}

export function nextCell(pos: Pos, key: string, rows: number, cols: number, has: (row: number, col: number) => boolean): Pos | null {
  const step = (dr: number, dc: number): Pos | null => {
    let r = pos.row + dr;
    let c = pos.col + dc;
    while (r >= 0 && r < rows && c >= 0 && c < cols) {
      if (has(r, c)) return { row: r, col: c };
      r += dr;
      c += dc;
    }
    return null;
  };
  const scan = (row: number, from: number, dir: 1 | -1): Pos | null => {
    for (let c = from; c >= 0 && c < cols; c += dir) if (has(row, c)) return { row, col: c };
    return null;
  };

  switch (key) {
    case "ArrowRight":
      return step(0, 1);
    case "ArrowLeft":
      return step(0, -1);
    case "ArrowDown":
      return step(1, 0);
    case "ArrowUp":
      return step(-1, 0);
    case "Home":
      return scan(pos.row, 0, 1);
    case "End":
      return scan(pos.row, cols - 1, -1);
    default:
      return null;
  }
}

// The first cell that exists, scanning row by row.
export function firstCell(rows: number, cols: number, has: (row: number, col: number) => boolean): Pos | null {
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (has(r, c)) return { row: r, col: c };
  return null;
}

"use client";

import { useCallback, useState, type KeyboardEvent, type RefObject } from "react";
import { firstCell, nextCell, type Pos } from "@/lib/grid-nav";

// Keyboard movement for a grid of cell buttons (the "roving tabindex"
// pattern): only one cell is in the tab order, arrow keys and Home/End move
// focus, and Enter or Space opens the cell (native button behavior).
// Cells must carry data-row and data-col attributes and live inside `container`.
export function useRovingGrid(container: RefObject<HTMLDivElement | null>, rows: number, cols: number, has: (row: number, col: number) => boolean) {
  const [active, setActive] = useState<Pos | null>(null);

  const current = active && active.row < rows && active.col < cols && has(active.row, active.col) ? active : firstCell(rows, cols, has);

  const onKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>("[data-row][data-col]");
      if (!el) return;
      const from = { row: Number(el.dataset.row), col: Number(el.dataset.col) };
      const to = nextCell(from, e.key, rows, cols, has);
      if (!to) return;
      e.preventDefault();
      setActive(to);
      container.current?.querySelector<HTMLElement>(`[data-row="${to.row}"][data-col="${to.col}"]`)?.focus();
    },
    [container, rows, cols, has],
  );

  const tabIndexFor = (row: number, col: number) => (current && current.row === row && current.col === col ? 0 : -1);
  const onFocusCell = (row: number, col: number) => setActive({ row, col });

  return { onKeyDown, tabIndexFor, onFocusCell };
}

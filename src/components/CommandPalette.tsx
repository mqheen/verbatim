"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cn } from "@/components/ui/cn";
import { rankBy } from "@/lib/fuzzy";

export interface Command {
  id: string;
  label: string;
  group: string;
  hint?: string; // right-aligned detail, such as a state or a shortcut
  keywords?: string; // extra words that find this command
  run: () => void;
}

// The command palette: every action in the app, reachable from the keyboard.
// Opens with Ctrl+K or Cmd+K (see ReviewApp). Type to filter with a forgiving
// match, Up and Down to move, Enter to run, Esc to close. It is a native
// <dialog>, so focus is trapped and returns to where it was when it closes.
export function CommandPalette({ open, onClose, commands, fallback }: { open: boolean; onClose: () => void; commands: Command[]; fallback?: { label: (query: string) => string; hint?: string; run: (query: string) => void } }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const listId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const ranked = useMemo(() => rankBy(commands, query, (c) => `${c.group} ${c.label} ${c.keywords ?? ""}`, 40), [commands, query]);
  // Free text that matches no command can be asked as a new question (when that is possible).
  const text = query.trim();
  const shown: Command[] = useMemo(
    () => (ranked.length === 0 && fallback && text.length >= 3 ? [{ id: "ask-free-text", group: "Ask", label: fallback.label(text), hint: fallback.hint, run: () => fallback.run(text) }] : ranked),
    [ranked, fallback, text],
  );
  const at = Math.min(index, Math.max(0, shown.length - 1));

  function close() {
    setQuery("");
    setIndex(0);
    onClose();
  }
  function run(c: Command) {
    close();
    // Let the dialog close first, so a command that opens another dialog keeps focus.
    setTimeout(c.run, 0);
  }

  return (
    <dialog
      ref={ref}
      onClose={close}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => e.target === ref.current && close()}
      aria-label="Command palette"
      className="m-0 mx-auto mt-[12vh] w-[min(92vw,38rem)] border border-rule bg-surface p-0 text-ink shadow-lg backdrop:bg-black/40"
    >
      {open && (
        <div>
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setIndex(Math.min(shown.length - 1, at + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setIndex(Math.max(0, at - 1));
              } else if (e.key === "Enter" && shown[at]) {
                e.preventDefault();
                run(shown[at]);
              }
            }}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={shown[at] ? `${listId}-${shown[at].id}` : undefined}
            aria-label="Search commands, or type a question to ask"
            placeholder="Search commands, or type a question to ask"
            className="w-full border-b border-rule bg-transparent px-4 py-3.5 font-mono text-sm text-ink outline-none placeholder:text-ink-faint"
          />
          <ul id={listId} role="listbox" aria-label="Commands" className="max-h-[50vh] overflow-y-auto py-1">
            {shown.map((c, i) => (
              <li
                key={c.id}
                id={`${listId}-${c.id}`}
                role="option"
                aria-selected={i === at}
                onMouseMove={() => setIndex(i)}
                onClick={() => run(c)}
                className={cn("flex cursor-pointer items-baseline gap-3 px-4 py-1.5 text-sm", i === at ? "bg-ink text-paper" : "text-ink")}
              >
                <span className={cn("label w-20 shrink-0 truncate", i === at ? "text-paper/70" : "text-ink-faint")}>{c.group}</span>
                <span className="min-w-0 flex-1 truncate">{c.label}</span>
                {c.hint && <span className={cn("label shrink-0 normal-case tracking-normal", i === at ? "text-paper/70" : "")}>{c.hint}</span>}
              </li>
            ))}
            {shown.length === 0 && <li className="px-4 py-3 text-sm text-ink-muted">Nothing matches &ldquo;{query}&rdquo;.</li>}
          </ul>
          <p className="label flex justify-between border-t border-line px-4 py-1.5 normal-case tracking-normal">
            <span>Up and down to move, Enter to run</span>
            <span>Esc to close</span>
          </p>
        </div>
      )}
    </dialog>
  );
}

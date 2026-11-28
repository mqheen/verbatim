// Keyboard shortcuts shown in the "?" dialog. Keep this list in sync with the
// handlers; every entry here must actually work.
export interface Shortcut {
  keys: string[];
  action: string;
}

export const SHORTCUTS: Shortcut[] = [
  { keys: ["Ctrl", "K"], action: "Open the command palette (Cmd+K on a Mac)" },
  { keys: ["?"], action: "Show keyboard shortcuts" },
  { keys: ["Esc"], action: "Close a dialog or the document viewer" },
  { keys: ["/"], action: "Search quotes and explanations" },
  { keys: ["j", "k"], action: "Next or previous answer" },
  { keys: ["1", "2", "3"], action: "Show only verified, not in document, or thrown out (press again to clear)" },
  { keys: ["a"], action: "Ask another question" },
  { keys: ["c"], action: "Copy a citation for the open answer" },
  { keys: ["←", "↑", "→", "↓"], action: "Move between answers in the results" },
  { keys: ["Home", "End"], action: "First or last answer in a row" },
  { keys: ["Enter"], action: "Open the selected answer" },
  { keys: ["←", "→"], action: "Previous or next answer, while the viewer has focus" },
];

// True when a key press happened while typing, so global shortcuts should not fire.
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as HTMLElement).tagName !== "string") return false;
  const el = target as HTMLElement;
  const tag = el.tagName.toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select" || el.isContentEditable === true;
}

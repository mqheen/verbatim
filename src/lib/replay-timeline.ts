import type { ReplayFrame, ReplayStep } from "./replay";

// Markers and stepping for the replay's scrubbable timeline. Pure.

export interface TimelineMark {
  step: number; // index into the replay steps
  frame: number; // index of that step's verdict frame
  kept: boolean;
}

export function timelineMarks(steps: ReplayStep[], frames: ReplayFrame[]): TimelineMark[] {
  const out: TimelineMark[] = [];
  frames.forEach((f, frame) => {
    if (f.kind === "verdict") out.push({ step: f.step, frame, kept: steps[f.step].outcome.kind === "kept" });
  });
  return out;
}

// The frame to land on when stepping from `idx` (-1 means not started). Forward
// goes to the next verdict, back goes to the previous one (or to the start).
// Always a real frame, so the replay shows exactly what the check did there.
export function stepFrame(frames: ReplayFrame[], idx: number, dir: 1 | -1): number {
  if (dir === 1) {
    for (let i = idx + 1; i < frames.length; i++) if (frames[i].kind === "verdict") return i;
    return frames.length - 1;
  }
  for (let i = idx - 1; i >= 0; i--) if (frames[i].kind === "verdict") return i;
  return -1;
}

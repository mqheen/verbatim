// Checks on files chosen by dragging or by the file picker, before anything is
// uploaded. The server checks again; this is for fast, friendly messages.

export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_FILES = 20;

export interface FileLike {
  name: string;
  size: number;
  type: string;
}

export interface Rejected {
  name: string;
  reason: string;
}

const isPdf = (f: FileLike) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);

// Split incoming files into the ones to add and the ones to refuse, with a
// plain reason for each refusal. Names must be unique, because results are
// shown per file name.
export function validateFiles<T extends FileLike>(existing: FileLike[], incoming: T[], maxBytes: number = MAX_FILE_BYTES): { accepted: T[]; rejected: Rejected[] } {
  const accepted: T[] = [];
  const rejected: Rejected[] = [];
  const names = new Set(existing.map((f) => f.name));
  for (const f of incoming) {
    if (!isPdf(f)) rejected.push({ name: f.name, reason: "Only PDF files are supported." });
    else if (f.size === 0) rejected.push({ name: f.name, reason: "The file is empty." });
    else if (f.size > maxBytes) rejected.push({ name: f.name, reason: `It is larger than ${Math.round((maxBytes / 1024 / 1024) * 10) / 10} MB.` });
    else if (names.has(f.name)) rejected.push({ name: f.name, reason: "A file with this name is already added." });
    else if (existing.length + accepted.length >= MAX_FILES) rejected.push({ name: f.name, reason: `You can review up to ${MAX_FILES} files at a time.` });
    else {
      accepted.push(f);
      names.add(f.name);
    }
  }
  return { accepted, rejected };
}

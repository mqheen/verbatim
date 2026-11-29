import { crc32 } from "node:zlib";

// "Download all my data": one zip with a JSON file of everything the account holds and the
// uploaded PDFs. The JSON is built here from rows the user can read; the zip is a plain
// "stored" zip (no compression), written by hand so there is no extra package. Both are pure so
// they can be tested.

export interface ExportInput {
  exportedAt: string;
  account: { email: string | null; name: string; createdAt: string | null };
  checklists: { name: string; description: string; items: unknown; updated_at: string }[];
  reviews: {
    id: string;
    title: string;
    created_at: string;
    status: string;
    checklist: unknown;
    documents: { id: string; file_name: string; page_count: number; size_bytes: number; created_at: string; expires_at: string; storage_path: string | null; status: string; error: string | null; answers: unknown[] }[];
    share_links: { created_at: string; expires_at: string | null; revoked_at: string | null; include_pdf: boolean; show_owner: boolean }[];
  }[];
  usage: { day: string; model: string; input_tokens: number; output_tokens: number; cost_usd: number | null; state: string }[];
}

// The name a PDF gets inside the zip: pdfs/<review title>/<file>, made safe for any file system.
export function zipName(reviewTitle: string, fileName: string, taken: Set<string>): string {
  const clean = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/^\.+/, "_").trim().slice(0, 80) || "file";
  const base = `pdfs/${clean(reviewTitle)}/${clean(fileName)}`;
  let name = base;
  for (let n = 2; taken.has(name); n++) name = base.replace(/(\.pdf)?$/i, ` (${n})$1`);
  taken.add(name);
  return name;
}

// The JSON for data.json. Share tokens are secrets, so only whether a link exists, when, and
// what it showed are exported, never the token itself.
export function buildExport(input: ExportInput, pdfNames: Map<string, string>) {
  return {
    exportedAt: input.exportedAt,
    about: "Everything Verbatim holds for this account. PDFs are in the pdfs folder of this zip.",
    account: input.account,
    savedChecklists: input.checklists,
    reviews: input.reviews.map((r) => ({
      title: r.title,
      createdAt: r.created_at,
      status: r.status,
      checklist: r.checklist,
      shareLinks: r.share_links.map((l) => ({ createdAt: l.created_at, expiresAt: l.expires_at, revoked: Boolean(l.revoked_at), includedPdf: l.include_pdf, showedYourName: l.show_owner })),
      documents: r.documents.map((d) => ({
        fileName: d.file_name,
        pages: d.page_count,
        sizeBytes: d.size_bytes,
        reviewedAt: d.created_at,
        deletedAfter: d.expires_at,
        status: d.status,
        error: d.error,
        pdf: pdfNames.get(d.id) ?? null,
        answers: d.answers,
      })),
    })),
    usage: input.usage.map((u) => ({ day: u.day, model: u.model, inputTokens: u.input_tokens, outputTokens: u.output_tokens, costUsd: u.cost_usd, state: u.state })),
  };
}

export interface ZipEntry {
  name: string;
  data: Uint8Array;
  date?: Date;
}

function dosTime(d: Date) {
  return { time: (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1), date: (Math.max(0, d.getUTCFullYear() - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate() };
}

// A zip with every entry stored uncompressed (method 0), UTF-8 names, and a central directory.
export function zipStore(entries: ZipEntry[], now = new Date()): Buffer {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, "utf8");
    const data = Buffer.from(e.data);
    const { time, date } = dosTime(e.date ?? now);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(0, 8); // stored
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    parts.push(local, name, data);

    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(20, 4);
    c.writeUInt16LE(20, 6);
    c.writeUInt16LE(0x0800, 8);
    c.writeUInt16LE(0, 10);
    c.writeUInt16LE(time, 12);
    c.writeUInt16LE(date, 14);
    c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(data.length, 20);
    c.writeUInt32LE(data.length, 24);
    c.writeUInt16LE(name.length, 28);
    c.writeUInt32LE(offset, 42);
    central.push(c, name);
    offset += local.length + name.length + data.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cd, end]);
}

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { crc32 } from "node:zlib";
import { buildExport, zipName, zipStore, type ExportInput } from "../src/lib/export";

// Read a stored zip back by hand: walk the central directory.
function readZip(buf: Buffer): Map<string, Buffer> {
  const out = new Map<string, Buffer>();
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buf.readUInt16LE(end + 10);
  let p = buf.readUInt32LE(end + 16);
  for (let i = 0; i < count; i++) {
    assert.equal(buf.readUInt32LE(p), 0x02014b50);
    const crc = buf.readUInt32LE(p + 16);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString("utf8");
    const dataStart = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(dataStart, dataStart + size);
    assert.equal(crc32(data), crc, `crc of ${name}`);
    out.set(name, data);
    p += 46 + nameLen;
  }
  return out;
}

test("a zip of stored entries reads back exactly, including non-ASCII names and empty files", () => {
  const entries = [
    { name: "data.json", data: Buffer.from('{"a":1}') },
    { name: "pdfs/Résumé review/lease é.pdf", data: Buffer.from("%PDF-1.4 hello") },
    { name: "empty.txt", data: new Uint8Array() },
  ];
  const back = readZip(zipStore(entries));
  assert.deepEqual([...back.keys()], entries.map((e) => e.name));
  assert.equal(back.get("data.json")!.toString(), '{"a":1}');
  assert.equal(back.get("pdfs/Résumé review/lease é.pdf")!.toString(), "%PDF-1.4 hello");
  assert.equal(back.get("empty.txt")!.length, 0);
});

test("the zip is a real zip that the system unzip accepts", () => {
  const dir = mkdtempSync(join(tmpdir(), "verbatim-zip-"));
  const file = join(dir, "t.zip");
  writeFileSync(file, zipStore([{ name: "data.json", data: Buffer.from("{}") }, { name: "pdfs/x/a.pdf", data: Buffer.alloc(5000, 7) }]));
  let ok = true;
  try {
    execFileSync("unzip", ["-tq", file], { stdio: "pipe" });
  } catch (e) {
    ok = (e as { code?: string }).code === "ENOENT"; // no unzip on this machine: the manual read above covers it
  }
  assert.ok(ok);
  assert.ok(readFileSync(file).length > 5000);
});

test("zip names are safe and unique", () => {
  const taken = new Set<string>();
  assert.equal(zipName("Lease: 2026/Q1", "a.pdf", taken), "pdfs/Lease_ 2026_Q1/a.pdf");
  assert.equal(zipName("Lease: 2026/Q1", "a.pdf", taken), "pdfs/Lease_ 2026_Q1/a (2).pdf");
  assert.equal(zipName("x", "../../etc/passwd", taken), "pdfs/x/__.._etc_passwd");
  assert.ok(!zipName("..", "..", taken).includes("../"));
  assert.equal(zipName("", "", taken), "pdfs/file/file");
});

test("the exported JSON has the account's data, points each document at its PDF, and never includes a share token", () => {
  const input: ExportInput = {
    exportedAt: "2026-11-28T00:00:00Z",
    account: { email: "a@example.test", name: "A", createdAt: "2026-01-01T00:00:00Z" },
    checklists: [{ name: "Mine", description: "", items: [{ id: "q", question: "Q?" }], updated_at: "2026-02-01T00:00:00Z" }],
    reviews: [
      {
        id: "r1",
        title: "Lease",
        created_at: "2026-03-01T00:00:00Z",
        status: "done",
        checklist: { id: "c" },
        documents: [{ id: "d1", file_name: "lease.pdf", page_count: 2, size_bytes: 10, created_at: "2026-03-01T00:00:00Z", expires_at: "2026-03-31T00:00:00Z", storage_path: "u/r1/d1.pdf", status: "done", error: null, answers: [{ item_id: "q", status: "found" }] }],
        share_links: [{ created_at: "2026-03-02T00:00:00Z", expires_at: null, revoked_at: "2026-03-03T00:00:00Z", include_pdf: false, show_owner: true }],
      },
    ],
    usage: [{ day: "2026-03-01", model: "m", input_tokens: 10, output_tokens: 5, cost_usd: 0.01, state: "done" }],
  };
  const out = buildExport(input, new Map([["d1", "pdfs/Lease/lease.pdf"]]));
  const text = JSON.stringify(out);
  assert.equal(out.reviews[0].documents[0].pdf, "pdfs/Lease/lease.pdf");
  assert.equal(out.reviews[0].shareLinks[0].revoked, true);
  assert.equal(out.reviews[0].shareLinks[0].showedYourName, true);
  assert.ok(!text.includes("token"));
  assert.ok(!text.includes("u/r1/d1.pdf")); // internal storage paths are not part of the export
  assert.equal(out.usage[0].costUsd, 0.01);
  assert.equal(buildExport(input, new Map()).reviews[0].documents[0].pdf, null);
});

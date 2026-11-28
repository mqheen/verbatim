// A tiny PDF writer for tests: one page per entry, with the given text, or no text at all
// (null), which looks like a scanned page to the text extractor.
export function makePdf(pages: (string | null)[]): Buffer {
  const objs: string[] = [];
  const kids: number[] = [];
  // 1 catalog, 2 page tree, 3 font, then a page and a content stream for each page
  objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objs[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  pages.forEach((text, i) => {
    const pageNo = 4 + i * 2;
    const contentNo = pageNo + 1;
    kids.push(pageNo);
    objs[pageNo] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentNo} 0 R >>`;
    const stream = text === null ? "" : `BT /F1 12 Tf 72 700 Td (${text.replace(/[()\\]/g, "")}) Tj ET`;
    objs[contentNo] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });
  objs[2] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`;

  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (let n = 1; n < objs.length; n++) {
    offsets[n] = out.length;
    out += `${n} 0 obj\n${objs[n]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
  for (let n = 1; n < objs.length; n++) out += `${String(offsets[n]).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

export const CHECKLIST = JSON.stringify({ id: "c", name: "C", description: "", items: [{ id: "q1", question: "Is there a governing law clause?" }] });

// The events of a streamed /api/review answer, one per line.
export function events(body: string): { type: string; error?: string }[] {
  return body.split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

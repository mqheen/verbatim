import { extractText, getDocumentProxy } from "unpdf";

// Turn a PDF into one string per page. This same text is what the model reads
// and what quotes are checked against, so the check is apples to apples.
export async function pdfToPages(data: Uint8Array): Promise<string[]> {
  const pdf = await getDocumentProxy(data);
  const { text } = await extractText(pdf, { mergePages: false });
  return text;
}

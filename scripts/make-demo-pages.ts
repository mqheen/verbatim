// Writes src/lib/demo-pages.json: the extracted text of the sample contract, used
// by the landing page's live quote check. Run: npx tsx scripts/make-demo-pages.ts
import { readFile, writeFile } from "node:fs/promises";
import { pdfToPages } from "../src/lib/pdf";

async function main() {
  const file = "sample-services-agreement.pdf";
  const pages = await pdfToPages(new Uint8Array(await readFile(`samples/${file}`)));
  await writeFile("src/lib/demo-pages.json", JSON.stringify({ file, pages }, null, 1) + "\n");
  console.log(file, pages.length, "pages");
}
main();

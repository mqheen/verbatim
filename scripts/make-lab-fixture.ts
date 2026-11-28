// Builds src/lab/fixture.json for the /lab design prototypes: the sample
// contract reviewed by the MOCK model (free, no API). Run: npx tsx scripts/make-lab-fixture.ts
import { readFile, writeFile } from "node:fs/promises";
import { MockClient } from "../src/lib/mock";
import { pdfToPages } from "../src/lib/pdf";
import { reviewDocument } from "../src/lib/review";
import { getTemplate } from "../src/lib/templates";

async function main() {
  process.env.VERBATIM_MOCK = "1";
  const file = "sample-services-agreement.pdf";
  const bytes = new Uint8Array(await readFile(`samples/${file}`));
  const pages = await pdfToPages(bytes);
  const checklist = getTemplate("contracts")!;
  const review = await reviewDocument({ name: file, pages }, checklist, new MockClient());
  await writeFile("src/lab/fixture.json", JSON.stringify({ file, items: checklist.items, review, pages }, null, 1));
  console.log(review.answers.map((a) => a.status).join(" "));
}
main();

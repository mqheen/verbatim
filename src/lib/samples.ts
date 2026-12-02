// The sample PDFs in /samples that the app may serve. This list is the only
// thing that decides what is served: a request names a sample, and the file
// path is taken from this list, never from the request. Demo mode and signed-out
// visitors can only review a sample by one of these names.

// Where a real, openly licensed sample comes from. Shown wherever the sample appears.
export interface SampleCredit {
  title: string;
  authors: string; // as it should read in a sentence
  byline: string; // the short form for a small line, for example "Kang, Pyeon and Jung"
  source: string; // short name of the source, e.g. "arXiv:2611.41215"
  url: string;
  license: string; // e.g. "CC BY 4.0"
  licenseUrl: string;
}

export interface Sample {
  file: string; // file name inside /samples
  label: string; // button text
  template: string; // id of the checklist template that fits this sample
  credit?: SampleCredit; // set for a real document. The fictional samples have none.
}

export const SAMPLES: readonly Sample[] = [
  {
    file: "sample-research-paper.pdf",
    label: "Try a research paper",
    template: "ml_papers",
    credit: {
      title: "SAT: Structure-Aligned Tokenization with Chemical Knowledge for Explainable SMILES Language Models",
      authors: "Hyeonseok Kang, Goun Pyeon and Sangkeun Jung",
      byline: "Kang, Pyeon and Jung",
      source: "arXiv:2611.41215",
      url: "https://arxiv.org/abs/2611.41215",
      license: "CC BY 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    },
  },
  { file: "sample-services-agreement.pdf", label: "Try a contract", template: "contracts" },
  { file: "sample-privacy-policy.pdf", label: "Try a privacy policy", template: "privacy" },
];

export function findSample(name: string): Sample | undefined {
  return SAMPLES.find((s) => s.file === name);
}

export function sampleUrl(sample: Sample): string {
  return `/api/samples/${encodeURIComponent(sample.file)}`;
}

/** The credit line for a document on screen, if it is a credited sample. */
export function creditFor(fileName: string): SampleCredit | null {
  return findSample(fileName)?.credit ?? null;
}

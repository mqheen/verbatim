// The sample PDFs in /samples that the app may serve. This list is the only
// thing that decides what is served: a request names a sample, and the file
// path is taken from this list, never from the request.

export interface Sample {
  file: string; // file name inside /samples
  label: string; // button text
  template: string; // id of the checklist template that fits this sample
}

export const SAMPLES: readonly Sample[] = [
  { file: "sample-services-agreement.pdf", label: "Try a contract", template: "contracts" },
  { file: "sample-privacy-policy.pdf", label: "Try a privacy policy", template: "privacy" },
];

export function findSample(name: string): Sample | undefined {
  return SAMPLES.find((s) => s.file === name);
}

export function sampleUrl(sample: Sample): string {
  return `/api/samples/${encodeURIComponent(sample.file)}`;
}

"use client";
import PdfViewer from "@/components/review/PdfViewer";
import type { useLab } from "./useLab";

// Stable on purpose: PdfViewer reloads the document when this changes.
const ignoreFail = () => {};

export function LabViewer({ lab }: { lab: ReturnType<typeof useLab> }) {
  if (!lab.pdf) return <div className="p-4 text-sm text-ink-muted">Loading the PDF...</div>;
  return (
    <PdfViewer
      bare
      file={lab.pdf}
      pages={lab.pages}
      set={lab.set}
      selectedItemId={lab.selected}
      revealKey={`${lab.selected}:${lab.nonce}`}
      labels={lab.labels}
      onSelectItem={lab.select}
      onFail={ignoreFail}
    />
  );
}

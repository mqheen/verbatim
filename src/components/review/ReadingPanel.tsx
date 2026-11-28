"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "unpdf/pdfjs";
import { StageTrack } from "./StageTrack";
import { loadDocument } from "./PdfViewer";
import type { Stage } from "@/lib/stages";

const SHOWN = 6;
const W = 60;

function ReadingPage({ pdf, pageNumber, scanning }: { pdf: PDFDocumentProxy; pageNumber: number; scanning: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [h, setH] = useState(W * 1.3);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        const canvas = canvasRef.current;
        if (cancelled || !canvas) return;
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: (W * 2) / base.width });
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        setH(Math.round((W * viewport.height) / viewport.width));
        await page.render({ canvas, viewport }).promise;
      } catch {
        // decoration only
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pdf, pageNumber]);
  return (
    <span className="relative block overflow-hidden bg-sheet shadow-sm ring-1 ring-line" style={{ width: W, height: h, ["--scan-height" as string]: `${h}px` }}>
      <canvas ref={canvasRef} className="block h-full w-full" />
      {scanning && <span className="scan-line absolute inset-x-0 top-0 h-0.5 bg-verified shadow-[0_0_6px_var(--verified)]" aria-hidden />}
    </span>
  );
}

// Shown in a document's row while it is being reviewed. The pages are the
// real pages of the uploaded PDF. The scan line moves only while the model is
// working (the "waiting" stage), and the label says exactly that.
export function ReadingPanel({ file, stage, mock }: { file?: File; stage: Stage; mock: boolean }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    loadDocument(file)
      .then((d) => !cancelled && setPdf(d))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [file]);

  const reading = stage === "waiting";
  const label = reading ? (mock ? "The mock model is working on the document" : "Claude is reading the document") : stage === "extracting" ? "Extracting the text from the PDF" : "Checking every quote against the document text";
  const count = pdf ? Math.min(pdf.numPages, SHOWN) : 0;

  return (
    <div className="flex flex-wrap items-start gap-4" role="status">
      {pdf && (
        <div className="flex gap-2" aria-hidden>
          {Array.from({ length: count }, (_, i) => (
            <ReadingPage key={i} pdf={pdf} pageNumber={i + 1} scanning={reading} />
          ))}
          {pdf.numPages > SHOWN && <span className="self-center text-xs text-ink-muted">+{pdf.numPages - SHOWN} more</span>}
        </div>
      )}
      <div className="min-w-0 space-y-2">
        <p className="text-sm font-medium">{label}</p>
        <StageTrack stage={stage} mock={mock} />
        {reading && !mock && <p className="text-xs text-ink-muted">This usually takes a little while. There is no progress bar because the model does not report one.</p>}
      </div>
    </div>
  );
}

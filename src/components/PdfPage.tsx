"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "unpdf/pdfjs";
import { pageTextFromItems, rangeToItems } from "@/lib/locate";

// Renders one page of the user's PDF with pdf.js and highlights raw text
// ranges on it. pdf.js (about 1.7 MB) is only loaded the first time this
// component mounts, which happens when the detail panel opens.
//
// It uses the pdf.js build bundled with unpdf, the same build the server
// used to extract text, so the text items here are the ones the server's page
// text was built from. That is what lets a raw offset map to a text item.

const MAX_WIDTH = 860;

// One parsed document per File, so switching cells or pages does not re-parse.
const documents = new WeakMap<File, Promise<PDFDocumentProxy>>();

function loadDocument(file: File): Promise<PDFDocumentProxy> {
  let doc = documents.get(file);
  if (!doc) {
    doc = (async () => {
      const { getDocumentProxy } = await import("unpdf");
      return getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
    })();
    documents.set(file, doc);
    doc.catch(() => documents.delete(file));
  }
  return doc;
}

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

type Status =
  | { kind: "loading" }
  | { kind: "ready"; placed: boolean }
  | { kind: "mismatch" };

export default function PdfPage({
  file,
  pageNumber,
  pageText,
  ranges,
  onFail,
}: {
  file: File;
  pageNumber: number;
  pageText: string; // the server's text for this page, to confirm the items match
  ranges: { start: number; end: number }[]; // raw offsets into pageText to highlight
  onFail: (message: string) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [status, setStatus] = useState<Status>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    let cleanup = () => {};

    (async () => {
      try {
        const wrap = wrapRef.current;
        const canvas = canvasRef.current;
        const layer = layerRef.current;
        const pageEl = pageRef.current;
        if (!wrap || !canvas || !layer || !pageEl) return;

        const pdf = await loadDocument(file);
        const { getResolvedPDFJS } = await import("unpdf");
        const { TextLayer } = await getResolvedPDFJS();
        const page = await pdf.getPage(pageNumber);
        if (cancelled) return;

        const unscaled = page.getViewport({ scale: 1 });
        const scale = Math.min(wrap.clientWidth || MAX_WIDTH, MAX_WIDTH) / unscaled.width;
        const viewport = page.getViewport({ scale });
        const width = Math.floor(viewport.width);
        const height = Math.floor(viewport.height);
        const dpr = window.devicePixelRatio || 1;

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        pageEl.style.setProperty("--total-scale-factor", String(scale));
        pageEl.style.setProperty("--scale-round-x", "1px");
        pageEl.style.setProperty("--scale-round-y", "1px");
        setSize({ width, height });

        const renderTask = page.render({ canvas, viewport, transform: dpr === 1 ? undefined : [dpr, 0, 0, dpr, 0, 0] });
        cleanup = () => renderTask.cancel();
        await renderTask.promise;

        const content = await page.getTextContent();
        if (cancelled) return;
        layer.replaceChildren();
        const textLayer = new TextLayer({ textContentSource: content, container: layer, viewport });
        cleanup = () => textLayer.cancel();
        await textLayer.render();
        if (cancelled) return;

        // textDivs has one element per text item, in the same order as the
        // items with a "str" field, which is also how the server built pageText.
        const items = content.items.filter((it): it is Extract<typeof it, { str: string }> => "str" in it);
        if (pageTextFromItems(items) !== pageText || textLayer.textDivs.length !== items.length) {
          setBoxes([]);
          setStatus({ kind: "mismatch" });
          return;
        }

        const origin = layer.getBoundingClientRect();
        const found: Box[] = [];
        for (const r of ranges) {
          for (const seg of rangeToItems(items, r.start, r.end)) {
            const node = textLayer.textDivs[seg.index]?.firstChild;
            if (!node || node.nodeType !== Node.TEXT_NODE) continue;
            const range = document.createRange();
            range.setStart(node, Math.min(seg.from, node.textContent!.length));
            range.setEnd(node, Math.min(seg.to, node.textContent!.length));
            for (const rect of range.getClientRects()) {
              if (rect.width === 0 || rect.height === 0) continue;
              found.push({ left: rect.left - origin.left, top: rect.top - origin.top, width: rect.width, height: rect.height });
            }
          }
        }
        setBoxes(found);
        setStatus({ kind: "ready", placed: ranges.length === 0 || found.length > 0 });

        // Bring the first highlight into view inside the scroll area.
        if (found.length > 0) {
          const top = Math.min(...found.map((b) => b.top));
          wrap.scrollTo({ top: Math.max(0, top - 60), behavior: "smooth" });
        }
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof Error ? err.name : "";
        if (name === "RenderingCancelledException" || name === "AbortException") return;
        onFail(err instanceof Error ? err.message : String(err));
      }
    })();

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [file, pageNumber, pageText, ranges, onFail]);

  return (
    <div>
      {status.kind === "mismatch" && (
        <p className="mb-2 text-xs text-amber-800 dark:text-amber-300">
          This page&apos;s PDF text doesn&apos;t match the extracted text, so the quote can&apos;t be highlighted here. Use the text view to see it.
        </p>
      )}
      {status.kind === "ready" && !status.placed && (
        <p className="mb-2 text-xs text-amber-800 dark:text-amber-300">
          The quote could not be placed on the rendered page. Use the text view to see it highlighted.
        </p>
      )}
      <div ref={wrapRef} className="max-h-[70vh] overflow-auto rounded-md border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900">
        <div
          ref={pageRef}
          className="relative mx-auto bg-white shadow-sm"
          style={size ? { width: size.width, height: size.height } : { minHeight: 200 }}
        >
          <canvas ref={canvasRef} className="absolute left-0 top-0 block" />
          <div className="pointer-events-none absolute inset-0 z-[1]" aria-hidden>
            {boxes.map((b, i) => (
              <div
                key={i}
                className="absolute rounded-sm bg-emerald-400/40 mix-blend-multiply ring-1 ring-emerald-600/40"
                style={{ left: b.left - 1, top: b.top - 1, width: b.width + 2, height: b.height + 2 }}
              />
            ))}
          </div>
          <div ref={layerRef} className="pdf-text-layer" />
          {status.kind === "loading" && (
            <div className="absolute inset-0 z-[3] flex items-center justify-center text-sm text-zinc-500">Rendering page...</div>
          )}
        </div>
      </div>
    </div>
  );
}

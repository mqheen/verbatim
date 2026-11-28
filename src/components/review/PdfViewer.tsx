"use client";

import { Maximize2, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy } from "unpdf/pdfjs";
import { Button } from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";
import { Skeleton } from "@/components/ui/Skeleton";
import { useReducedMotion } from "@/components/ui/useReducedMotion";
import { highlightCountByPage, highlightsOnPage, type HighlightSet } from "@/lib/highlights";
import { pageTextFromItems, rangeToItems } from "@/lib/locate";

// The document viewer: every page of the PDF in one scrolling stack, with all
// verified highlights drawn on it, a page thumbnail rail, and zoom.
//
// It uses the pdf.js build bundled with unpdf, the same build the server used
// to extract text, so the text items here are the ones the server's page text
// was built from. That is what lets a raw offset map to a text item. Pages are
// drawn only when they are near the visible area.

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.25;
const THUMB_WIDTH = 76;

// One parsed document per File, so switching answers does not re-parse.
const documents = new WeakMap<File, Promise<PDFDocumentProxy>>();

export function loadDocument(file: File): Promise<PDFDocumentProxy> {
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

const isCancel = (err: unknown) => {
  const name = err instanceof Error ? err.name : "";
  return name === "RenderingCancelledException" || name === "AbortException";
};

// Is this element within `margin` px of the scroll root's visible area? Kept as
// state so a page draws when it gets near and releases its canvas when it leaves.
function useNear(ref: React.RefObject<HTMLElement | null>, rootRef: React.RefObject<HTMLElement | null>, margin: number) {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => setNear(entries[entries.length - 1].isIntersecting), {
      root: rootRef.current,
      rootMargin: `${margin}px 0px`,
    });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, rootRef, margin]);
  return near;
}

interface Box {
  key: string;
  itemId: string;
  number: number;
  left: number;
  top: number;
  width: number;
  height: number;
  first: boolean; // the box that carries the numbered marker
}

type PageHighlight = ReturnType<typeof highlightsOnPage>[number];

interface LayerInfo {
  items: { str: string; hasEOL: boolean }[];
  textDivs: HTMLElement[];
  layer: HTMLDivElement;
}

function PageView({
  pdf,
  pageNumber,
  scale,
  width,
  height,
  pageText,
  highlights,
  activeItemId,
  pulseItemId,
  labels,
  rootRef,
  onSelectItem,
  onBoxes,
  setEl,
}: {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  width: number;
  height: number;
  pageText: string;
  highlights: PageHighlight[];
  activeItemId: string;
  pulseItemId: string | null;
  labels: Record<string, string>;
  rootRef: React.RefObject<HTMLElement | null>;
  onSelectItem: (itemId: string) => void;
  onBoxes: () => void;
  setEl: (page: number, el: HTMLDivElement | null) => void;
}) {
  const pageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const near = useNear(pageRef, rootRef, 700);
  const [info, setInfo] = useState<LayerInfo | null>(null);
  const [mismatch, setMismatch] = useState(false);
  const [boxes, setBoxes] = useState<Box[]>([]);

  useEffect(() => {
    if (!near) return;
    let cancelled = false;
    let cleanup = () => {};
    (async () => {
      try {
        const canvas = canvasRef.current;
        const layer = layerRef.current;
        const pageEl = pageRef.current;
        if (!canvas || !layer || !pageEl) return;
        const { getResolvedPDFJS } = await import("unpdf");
        const { TextLayer } = await getResolvedPDFJS();
        const page = await pdf.getPage(pageNumber);
        if (cancelled) return;
        const viewport = page.getViewport({ scale });
        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        pageEl.style.setProperty("--total-scale-factor", String(scale));
        pageEl.style.setProperty("--scale-round-x", "1px");
        pageEl.style.setProperty("--scale-round-y", "1px");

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

        // textDivs has one element per text item, in the same order as the items
        // with a "str" field, which is also how the server built pageText.
        const items = content.items.filter((it): it is Extract<typeof it, { str: string }> => "str" in it);
        if (pageTextFromItems(items) !== pageText || textLayer.textDivs.length !== items.length) {
          setMismatch(true);
          setInfo(null);
          return;
        }
        setMismatch(false);
        setInfo({ items, textDivs: textLayer.textDivs, layer });
      } catch (err) {
        if (!cancelled && !isCancel(err)) setMismatch(true);
      }
    })();
    return () => {
      cancelled = true;
      cleanup();
    };
  }, [near, pdf, pageNumber, scale, pageText]);

  // Highlight rectangles, measured from the text layer. They do not depend on
  // which question is selected, so changing the selection never re-measures.
  useEffect(() => {
    if (!info) return;
    const origin = info.layer.getBoundingClientRect();
    const found: Box[] = [];
    for (const h of highlights) {
      let first = true;
      for (const seg of rangeToItems(info.items, h.start, h.end)) {
        const node = info.textDivs[seg.index]?.firstChild;
        if (!node || node.nodeType !== Node.TEXT_NODE) continue;
        const range = document.createRange();
        const len = node.textContent!.length;
        range.setStart(node, Math.min(seg.from, len));
        range.setEnd(node, Math.min(seg.to, len));
        for (const rect of range.getClientRects()) {
          if (rect.width === 0 || rect.height === 0) continue;
          found.push({ key: `${h.key}:${found.length}`, itemId: h.itemId, number: h.number, left: rect.left - origin.left, top: rect.top - origin.top, width: rect.width, height: rect.height, first });
          first = false;
        }
      }
    }
    // Measuring the committed text layer is the external system here.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setBoxes(found);
  }, [info, highlights]);

  const shown = info ? boxes : [];
  useEffect(() => {
    if (info && boxes.length > 0) onBoxes();
  }, [info, boxes, onBoxes]);

  return (
    <div
      ref={(el) => {
        pageRef.current = el;
        setEl(pageNumber, el);
      }}
      data-page={pageNumber}
      className="relative mx-auto mb-3 bg-sheet shadow-md"
      style={{ width, height }}
    >
      <canvas ref={canvasRef} className={cn("absolute top-0 left-0 block", !near && "hidden")} />
      <div ref={layerRef} className="pdf-text-layer" />
      <div className="pointer-events-none absolute inset-0 z-[3]">
        {shown.map((b) => {
          const active = b.itemId === activeItemId;
          return (
            <div key={b.key}>
              <div
                data-hl-item={b.itemId}
                onClick={() => onSelectItem(b.itemId)}
                className={cn(
                  "pointer-events-auto absolute cursor-pointer rounded-sm",
                  active ? "bg-verified-hl-strong ring-2 ring-verified" : "bg-verified-hl hover:bg-verified-hl-strong",
                  active && pulseItemId === b.itemId && "hl-pulse",
                )}
                style={{ left: b.left - 1, top: b.top - 1, width: b.width + 2, height: b.height + 2 }}
                title={labels[b.itemId]}
              />
              {b.first && (
                <button
                  type="button"
                  onClick={() => onSelectItem(b.itemId)}
                  aria-label={`Question ${b.number}: ${labels[b.itemId] ?? ""}`}
                  aria-current={active || undefined}
                  className={cn(
                    "pointer-events-auto absolute flex items-center justify-center rounded-full bg-verified font-semibold text-paper tabular-nums",
                    active ? "h-5 min-w-5 px-1 text-[11px] ring-2 ring-paper" : "h-4 min-w-4 px-0.5 text-[10px]",
                  )}
                  style={{ left: b.left - 9, top: b.top - 10 }}
                >
                  {b.number}
                </button>
              )}
            </div>
          );
        })}
      </div>
      {!near && <div className="absolute inset-0 flex items-center justify-center text-xs text-ink-muted">Page {pageNumber}</div>}
      {near && !info && !mismatch && <div className="absolute inset-0 z-[4] flex items-center justify-center text-xs text-ink-muted">Rendering page...</div>}
      {mismatch && (
        <p className="absolute inset-x-2 top-2 z-[4] rounded bg-thrown-soft px-2 py-1 text-xs text-thrown-ink">
          This page&apos;s PDF text doesn&apos;t match the extracted text, so it can&apos;t be highlighted here. Use the Extracted text tab.
        </p>
      )}
    </div>
  );
}

function Thumb({
  pdf,
  pageNumber,
  aspect,
  count,
  current,
  rootRef,
  onClick,
}: {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  aspect: number; // height / width
  count: number;
  current: boolean;
  rootRef: React.RefObject<HTMLElement | null>;
  onClick: () => void;
}) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const near = useNear(btnRef, rootRef, 300);
  const drawn = useRef(false);

  useEffect(() => {
    if (!near || drawn.current) return;
    let cancelled = false;
    let cleanup = () => {};
    (async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        const canvas = canvasRef.current;
        if (cancelled || !canvas) return;
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: (THUMB_WIDTH * 2) / base.width });
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const task = page.render({ canvas, viewport });
        cleanup = () => task.cancel();
        await task.promise;
        drawn.current = true;
      } catch {
        // A thumbnail is decoration. If it fails the page number still works.
      }
    })();
    return () => {
      cancelled = true;
      cleanup();
    };
  }, [near, pdf, pageNumber]);

  return (
    <button
      ref={btnRef}
      type="button"
      onClick={onClick}
      aria-label={`Go to page ${pageNumber}${count ? `, ${count} highlighted ${count === 1 ? "answer" : "answers"}` : ""}`}
      aria-current={current ? "page" : undefined}
      className="group flex flex-col items-center gap-1 rounded-md p-1 outline-offset-0 hover:bg-surface-2"
    >
      <span className={cn("relative block bg-sheet shadow-sm ring-1", current ? "ring-2 ring-verified" : "ring-line")} style={{ width: THUMB_WIDTH, height: THUMB_WIDTH * aspect }}>
        <canvas ref={canvasRef} className="block h-full w-full" />
        {count > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-verified px-1 text-[10px] font-semibold text-paper tabular-nums">{count}</span>
        )}
      </span>
      <span className={cn("text-[11px] tabular-nums", current ? "font-medium text-ink" : "text-ink-muted")}>{pageNumber}</span>
    </button>
  );
}

export default function PdfViewer({
  file,
  pages,
  set,
  selectedItemId,
  revealKey,
  labels,
  onSelectItem,
  onFail,
  bare = false,
}: {
  file: File;
  pages: string[];
  set: HighlightSet;
  selectedItemId: string;
  revealKey: string; // changes whenever the viewer should scroll to the selected answer
  labels: Record<string, string>; // itemId to question text
  onSelectItem: (itemId: string) => void;
  onFail: (message: string) => void;
  bare?: boolean; // no toolbar or thumbnail rail (design prototypes)
}) {
  const reduced = useReducedMotion();
  const scrollRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const pageEls = useRef(new Map<number, HTMLDivElement>());
  const pending = useRef<string | null>(null);
  const pulseTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [sizes, setSizes] = useState<[number, number][] | null>(null); // page width and height at scale 1
  const [zoom, setZoom] = useState(1); // 1 is fit to width
  const [boxWidth, setBoxWidth] = useState(0);
  const [current, setCurrent] = useState(1);
  const [pulse, setPulse] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const doc = await loadDocument(file);
        const all: [number, number][] = [];
        for (let i = 1; i <= doc.numPages; i++) {
          const v = (await doc.getPage(i)).getViewport({ scale: 1 });
          all.push([v.width, v.height]);
        }
        if (cancelled) return;
        setPdf(doc);
        setSizes(all);
      } catch (err) {
        if (!cancelled && !isCancel(err)) onFail(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [file, onFail]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBoxWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [sizes]);

  useEffect(() => () => clearTimeout(pulseTimer.current), []);

  // Highlights per page, without the selection, so they are stable between selections.
  const byPage = useMemo(() => {
    const m = new Map<number, PageHighlight[]>();
    for (let p = 1; p <= pages.length; p++) m.set(p, highlightsOnPage(set, p, null));
    return m;
  }, [set, pages.length]);
  const counts = useMemo(() => highlightCountByPage(set), [set]);

  const fitWidth = Math.max(160, boxWidth - 24);
  const pageWidth = fitWidth * zoom;

  const topIn = (el: HTMLElement, root: HTMLElement) => el.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop;

  const reveal = useCallback(
    (itemId: string) => {
      const root = scrollRef.current;
      const el = root?.querySelector<HTMLElement>(`[data-hl-item="${CSS.escape(itemId)}"]`);
      if (!root || !el) return false;
      root.scrollTo({ top: Math.max(0, topIn(el, root) - root.clientHeight / 3), behavior: reduced ? "auto" : "smooth" });
      setPulse(itemId);
      clearTimeout(pulseTimer.current);
      pulseTimer.current = setTimeout(() => setPulse(null), 1400);
      return true;
    },
    [reduced],
  );

  const onBoxes = useCallback(
    () => {
      if (pending.current && reveal(pending.current)) pending.current = null;
    },
    [reveal],
  );

  // Scroll to the selected answer's first highlight. If its page is not drawn
  // yet, jump to the page and finish once its highlights have been measured.
  useEffect(() => {
    const root = scrollRef.current;
    if (!root || !sizes) return;
    const first = set.placed.find((h) => h.itemId === selectedItemId);
    const page = first?.ranges[0].page ?? set.unplaced.find((u) => u.itemId === selectedItemId)?.page;
    if (!page) return;
    pending.current = first ? selectedItemId : null;
    if (first && reveal(selectedItemId)) {
      pending.current = null;
      return;
    }
    const el = pageEls.current.get(page);
    if (el) root.scrollTo({ top: Math.max(0, topIn(el, root) - 8), behavior: "auto" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealKey, sizes]);

  const goToPage = (p: number) => {
    const root = scrollRef.current;
    const el = pageEls.current.get(p);
    if (root && el) root.scrollTo({ top: Math.max(0, topIn(el, root) - 8), behavior: reduced ? "auto" : "smooth" });
  };

  function onScroll() {
    const root = scrollRef.current;
    if (!root) return;
    const line = root.scrollTop + root.clientHeight / 3;
    let best = 1;
    for (const [p, el] of pageEls.current) if (topIn(el, root) <= line && p > best) best = p;
    setCurrent(best);
  }

  const setEl = useCallback((p: number, el: HTMLDivElement | null) => {
    if (el) pageEls.current.set(p, el);
    else pageEls.current.delete(p);
  }, []);

  if (!pdf || !sizes) {
    return (
      <div className="flex h-full min-h-48 flex-col gap-3 rounded-md border border-line bg-surface-2 p-3" role="status">
        <span className="text-sm text-ink-muted">Loading the PDF...</span>
        <div className="flex min-h-0 flex-1 gap-3">
          <Skeleton className="hidden w-20 sm:block" />
          <Skeleton className="flex-1" />
        </div>
      </div>
    );
  }

  return (
    <div className={cn("flex h-full min-h-0 flex-col bg-surface-2", !bare && "rounded-md border border-line")}>
      <div className={cn("flex items-center gap-1 border-b border-line px-2 py-1 text-xs text-ink-muted", bare && "hidden")}>
        <span className="tabular-nums">
          Page {current} of {sizes.length}
        </span>
        <span className="flex-1" />
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z - ZOOM_STEP))} disabled={zoom <= MIN_ZOOM} aria-label="Zoom out">
          <ZoomOut className="h-3.5 w-3.5" aria-hidden />
        </Button>
        <span className="w-10 text-center tabular-nums" aria-live="polite">
          {Math.round(zoom * 100)}%
        </span>
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z + ZOOM_STEP))} disabled={zoom >= MAX_ZOOM} aria-label="Zoom in">
          <ZoomIn className="h-3.5 w-3.5" aria-hidden />
        </Button>
        <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => setZoom(1)} disabled={zoom === 1} aria-label="Fit to width">
          <Maximize2 className="h-3.5 w-3.5" aria-hidden /> Fit
        </Button>
      </div>
      <div className="flex min-h-0 flex-1">
        <div ref={railRef} className={cn("hidden w-24 shrink-0 flex-col gap-1 overflow-y-auto border-r border-line py-2", !bare && "sm:flex")} aria-label="Page thumbnails">
          {sizes.map(([w, h], i) => (
            <Thumb key={i} pdf={pdf} pageNumber={i + 1} aspect={h / w} count={counts.get(i + 1) ?? 0} current={current === i + 1} rootRef={railRef} onClick={() => goToPage(i + 1)} />
          ))}
        </div>
        <div ref={scrollRef} data-pdf-scroll onScroll={onScroll} className="min-w-0 flex-1 overflow-auto p-3" tabIndex={0} aria-label="Document pages">
          <div className="w-max min-w-full">
            {sizes.map(([w, h], i) => (
              <PageView
                key={i}
                pdf={pdf}
                pageNumber={i + 1}
                scale={pageWidth / w}
                width={Math.floor(pageWidth)}
                height={Math.floor((pageWidth / w) * h)}
                pageText={pages[i] ?? ""}
                highlights={byPage.get(i + 1) ?? []}
                activeItemId={selectedItemId}
                pulseItemId={pulse}
                labels={labels}
                rootRef={scrollRef}
                onSelectItem={onSelectItem}
                onBoxes={onBoxes}
                setEl={setEl}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

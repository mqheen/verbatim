"use client";

import { Maximize2, Search, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy } from "unpdf/pdfjs";
import { Button } from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";
import { Skeleton } from "@/components/ui/Skeleton";
import { useReducedMotion } from "@/components/ui/useReducedMotion";
import { highlightsOnPage, type HighlightSet } from "@/lib/highlights";
import { pageTextFromItems, rangeToItems } from "@/lib/locate";
import { markPositions, spreadMarkers } from "@/lib/minimap";
import { Loupe } from "./Loupe";
import { Minimap } from "./Minimap";
import { SideNotes } from "./SideNotes";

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
const GUTTER = 34; // left margin beside each page, where the numbered markers sit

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
  hoverItemId,
  labels,
  rootRef,
  onSelectItem,
  onHoverItem,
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
  hoverItemId: string | null;
  labels: Record<string, string>;
  rootRef: React.RefObject<HTMLElement | null>;
  onSelectItem: (itemId: string) => void;
  onHoverItem: (itemId: string | null) => void;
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
    // The page is about to be drawn again (new size or new text). Drop the old
    // measurements so a tint measured at the old size is never shown in the wrong place.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setInfo(null);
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

  const shown = useMemo(() => (info ? boxes : []), [info, boxes]);
  useEffect(() => {
    if (info && boxes.length > 0) onBoxes();
  }, [info, boxes, onBoxes]);

  // One marker per question on this page, in the left margin. Markers that
  // would sit on top of each other are nudged down so every number stays legible.
  const markers = useMemo(() => {
    const byItem = new Map<string, { itemId: string; number: number; top: number; bottom: number }>();
    for (const b of shown) {
      const m = byItem.get(b.itemId);
      if (!m) byItem.set(b.itemId, { itemId: b.itemId, number: b.number, top: b.top, bottom: b.top + b.height });
      else {
        m.top = Math.min(m.top, b.top);
        m.bottom = Math.max(m.bottom, b.top + b.height);
      }
    }
    const list = [...byItem.values()].sort((a, b) => a.top - b.top);
    const at = spreadMarkers(list.map((m) => m.top), 22);
    return list.map((m, i) => ({ ...m, at: at[i] }));
  }, [shown]);

  const tintFor = (id: string) => (id === activeItemId ? "var(--hl-tint-strong)" : id === hoverItemId ? "var(--hl-tint-hover)" : "var(--hl-tint)");

  return (
    <div className="relative mx-auto mb-3" style={{ width: width + GUTTER, paddingLeft: GUTTER }}>
      <div
        ref={(el) => {
          pageRef.current = el;
          setEl(pageNumber, el);
        }}
        data-page={pageNumber}
        className="relative isolate bg-sheet shadow-md"
        style={{ width, height }}
      >
        {/* The tint sits behind the page's glyphs: the canvas below multiplies over it, so
            white paper shows the tint and black text stays black. Nothing is drawn over text. */}
        <div className="pointer-events-none absolute inset-0">
          {shown.map((b) => (
            <div
              key={b.key}
              className={cn("absolute", b.itemId === pulseItemId && "hl-flash")}
              style={{ left: b.left - 1, top: b.top, width: b.width + 2, height: b.height, background: tintFor(b.itemId) }}
            />
          ))}
        </div>
        <canvas ref={canvasRef} className={cn("absolute top-0 left-0 block mix-blend-multiply", !near && "hidden")} />
        <div ref={layerRef} className="pdf-text-layer" />
        {/* Invisible hit areas, so a click or hover on a quote works without drawing on it. */}
        <div className="pointer-events-none absolute inset-0 z-[3]">
          {shown.map((b) => (
            <div
              key={b.key}
              data-hl-item={b.itemId}
              onClick={() => onSelectItem(b.itemId)}
              onMouseEnter={() => onHoverItem(b.itemId)}
              onMouseLeave={() => onHoverItem(null)}
              className="pointer-events-auto absolute cursor-pointer"
              style={{ left: b.left - 1, top: b.top, width: b.width + 2, height: b.height }}
              title={labels[b.itemId]}
            />
          ))}
        </div>
        {!near && <div className="absolute inset-0 flex items-center justify-center text-xs text-ink-muted">Page {pageNumber}</div>}
        {near && !info && !mismatch && <div className="absolute inset-0 z-[4] flex items-center justify-center text-xs text-ink-muted">Rendering page...</div>}
        {mismatch && (
          <p className="absolute inset-x-2 top-2 z-[4] bg-thrown-soft px-2 py-1 text-xs text-thrown-ink">
            This page&apos;s PDF text doesn&apos;t match the extracted text, so it can&apos;t be highlighted here. Use the Extracted text tab.
          </p>
        )}
      </div>
      {/* The margin: a ruler line and a numbered square for each quote on this page. */}
      <div className="absolute top-0 bottom-0 left-0" style={{ width: GUTTER }}>
        {shown.length > 0 &&
          markers.map((m) => {
            const active = m.itemId === activeItemId;
            const hot = m.itemId === hoverItemId;
            return (
              <div key={m.itemId}>
                <span className={cn("absolute w-[3px]", active ? "bg-verified" : hot ? "bg-verified/70" : "bg-verified/35")} style={{ left: GUTTER - 3, top: m.top, height: Math.max(2, m.bottom - m.top) }} aria-hidden />
                <button
                  type="button"
                  onClick={() => onSelectItem(m.itemId)}
                  onMouseEnter={() => onHoverItem(m.itemId)}
                  onMouseLeave={() => onHoverItem(null)}
                  aria-label={`Question ${m.number}: ${labels[m.itemId] ?? ""}`}
                  aria-current={active || undefined}
                  data-marker={m.itemId}
                  className={cn(
                    "absolute flex h-[18px] min-w-[22px] items-center justify-center border px-1 font-mono text-[10px] leading-none font-medium tabular-nums",
                    active ? "border-verified bg-verified text-paper" : hot ? "border-verified bg-verified-soft text-verified-ink" : "border-line-strong bg-surface text-ink-muted hover:border-verified hover:text-verified-ink",
                  )}
                  style={{ left: GUTTER - 28, top: m.at }}
                >
                  {m.number}
                </button>
              </div>
            );
          })}
      </div>
    </div>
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
  hoverItemId = null,
  onHoverItem,
  onViewItems,
  notes = false,
}: {
  file: File;
  pages: string[];
  set: HighlightSet;
  selectedItemId: string;
  revealKey: string; // changes whenever the viewer should scroll to the selected answer
  labels: Record<string, string>; // itemId to question text
  onSelectItem: (itemId: string) => void;
  onFail: (message: string) => void;
  hoverItemId?: string | null; // a quote to show lightly, because its row is hovered
  onHoverItem?: (itemId: string | null) => void;
  onViewItems?: (itemIds: string[]) => void; // which answers have a quote on screen, as you scroll
  notes?: boolean; // show each verified answer as a note in the margin
}) {
  const reduced = useReducedMotion();
  const scrollRef = useRef<HTMLDivElement>(null);
  const pageEls = useRef(new Map<number, HTMLDivElement>());
  const pending = useRef<string | null>(null);
  const pulseTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [sizes, setSizes] = useState<[number, number][] | null>(null); // page width and height at scale 1
  const [zoom, setZoom] = useState(1); // 1 is fit to width
  const [boxWidth, setBoxWidth] = useState(0);
  const [current, setCurrent] = useState(1);
  const [pulse, setPulse] = useState<string | null>(null);
  const [loupeToggle, setLoupeToggle] = useState(false);
  const [zHeld, setZHeld] = useState(false); // hold Z for the loupe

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
  const marks = useMemo(() => markPositions(set, pages, sizes?.map(([, h]) => h)), [set, pages, sizes]);
  const numbers = useMemo(() => Object.fromEntries(set.placed.map((h) => [h.itemId, h.number])), [set]);
  const pageOf = useMemo(() => Object.fromEntries(set.placed.map((h) => [h.itemId, h.ranges[0].page])), [set]);
  const noHover = useCallback(() => {}, []);
  const hover = onHoverItem ?? noHover;

  const fitWidth = Math.max(160, boxWidth - 24 - GUTTER);
  const pageWidth = fitWidth * zoom;

  // Which questions have a highlighted quote inside the visible area. Reported
  // only when the set changes, and at most once per frame while scrolling.
  const viewRaf = useRef(0);
  const lastView = useRef("");
  const reportView = useCallback(() => {
    cancelAnimationFrame(viewRaf.current);
    viewRaf.current = requestAnimationFrame(() => {
      const root = scrollRef.current;
      if (!root || !onViewItems) return;
      const r = root.getBoundingClientRect();
      const ids = new Set<string>();
      for (const el of root.querySelectorAll<HTMLElement>("[data-hl-item]")) {
        const b = el.getBoundingClientRect();
        if (b.bottom > r.top && b.top < r.bottom) ids.add(el.dataset.hlItem!);
      }
      const list = [...ids].sort();
      const key = list.join("|");
      if (key !== lastView.current) {
        lastView.current = key;
        onViewItems(list);
      }
    });
  }, [onViewItems]);
  useEffect(() => () => cancelAnimationFrame(viewRaf.current), []);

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
      reportView();
    },
    [reveal, reportView],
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

  function onScroll() {
    reportView();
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
      <div className="flex h-full min-h-48 flex-col gap-3 border border-line bg-surface-2 p-3" role="status">
        <span className="label">Loading the PDF...</span>
        <div className="flex min-h-0 flex-1 gap-3">
          <Skeleton className="hidden w-20 sm:block" />
          <Skeleton className="flex-1" />
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex h-full min-h-0 flex-col border border-line bg-surface-2"
      onKeyDown={(e) => {
        if (e.key.toLowerCase() === "z" && !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat) setZHeld(true);
      }}
      onKeyUp={(e) => e.key.toLowerCase() === "z" && setZHeld(false)}
      onBlur={() => setZHeld(false)}
    >
      <div className="flex items-center gap-1 border-b border-line bg-surface px-2 py-1 text-ink-muted">
        <span className="label tabular-nums">
          Page {current} / {sizes.length}
        </span>
        <span className="flex-1" />
        <Button variant="ghost" size="sm" className={cn("hidden h-7 px-2 sm:inline-flex", loupeToggle && "bg-ink text-paper hover:bg-ink hover:text-paper")} onClick={() => setLoupeToggle((v) => !v)} aria-pressed={loupeToggle} aria-label="Loupe. Magnify under the mouse pointer. You can also hold Z." title="Magnify under the mouse pointer. Hold Z for a quick look.">
          <Search className="h-3.5 w-3.5" aria-hidden /> Loupe
        </Button>
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z - ZOOM_STEP))} disabled={zoom <= MIN_ZOOM} aria-label="Zoom out">
          <ZoomOut className="h-3.5 w-3.5" aria-hidden />
        </Button>
        <span className="label w-11 text-center tabular-nums" aria-live="polite">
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
                hoverItemId={hoverItemId}
                labels={labels}
                rootRef={scrollRef}
                onSelectItem={onSelectItem}
                onHoverItem={hover}
                onBoxes={onBoxes}
                setEl={setEl}
              />
            ))}
          </div>
        </div>
        {notes && <SideNotes scrollRef={scrollRef} labels={labels} numbers={numbers} pageOf={pageOf} selectedItemId={selectedItemId} hoverItemId={hoverItemId} onSelectItem={onSelectItem} onHoverItem={hover} />}
        <Minimap scrollRef={scrollRef} pageCount={sizes.length} marks={marks} selectedItemId={selectedItemId} hoverItemId={hoverItemId} labels={labels} numbers={numbers} onSelectItem={onSelectItem} onHoverItem={hover} />
      </div>
      <Loupe scrollRef={scrollRef} active={loupeToggle || zHeld} />
    </div>
  );
}

"use client";

import { useEffect, useRef, type RefObject } from "react";
import { loupeSource } from "@/lib/loupe";

const LENS = 160; // CSS pixels
const ZOOM = 2.5;

// A magnifier that follows the mouse over the document: it copies the part of the
// page canvas under the pointer into a small canvas at 2.5x. It reads pixels only,
// so it is a view of the page and changes nothing. It needs a mouse or a pen
// (a finger drag would scroll the page), so the toggle says so.
export function Loupe({ scrollRef, active }: { scrollRef: RefObject<HTMLElement | null>; active: boolean }) {
  const lens = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const root = scrollRef.current;
    const box = lens.current;
    const out = canvas.current;
    if (!active || !root || !box || !out) return;
    const dpr = window.devicePixelRatio || 1;
    out.width = LENS * dpr;
    out.height = LENS * dpr;
    const ctx = out.getContext("2d");
    let raf = 0;
    let ev: PointerEvent | null = null;

    const draw = () => {
      raf = 0;
      if (!ev || !ctx) return;
      const page = (ev.target as HTMLElement | null)?.closest?.("[data-page]");
      const src = page?.querySelector("canvas");
      if (!src || ev.pointerType === "touch") {
        box.style.display = "none";
        return;
      }
      const r = src.getBoundingClientRect();
      const s = loupeSource({ x: ev.clientX - r.left, y: ev.clientY - r.top }, { width: r.width, height: r.height }, { width: src.width, height: src.height }, LENS, ZOOM);
      ctx.clearRect(0, 0, out.width, out.height);
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.drawImage(src, s.sx, s.sy, s.sw, s.sh, 0, 0, out.width, out.height);
      const x = Math.min(window.innerWidth - LENS - 8, ev.clientX + 18);
      const y = Math.min(window.innerHeight - LENS - 8, ev.clientY + 18);
      box.style.display = "block";
      box.style.transform = `translate(${x}px, ${y}px)`;
    };
    const move = (e: PointerEvent) => {
      ev = e;
      if (!raf) raf = requestAnimationFrame(draw);
    };
    const leave = () => {
      ev = null;
      box.style.display = "none";
    };
    root.addEventListener("pointermove", move);
    root.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf);
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerleave", leave);
      box.style.display = "none";
    };
  }, [active, scrollRef]);

  if (!active) return null;
  return (
    <div ref={lens} aria-hidden className="pointer-events-none fixed top-0 left-0 z-50 hidden border border-rule bg-white shadow-lg" style={{ width: LENS, height: LENS }}>
      <canvas ref={canvas} className="block h-full w-full" />
      <span className="absolute top-1/2 left-0 h-px w-full bg-black/10" />
      <span className="absolute top-0 left-1/2 h-full w-px bg-black/10" />
    </div>
  );
}

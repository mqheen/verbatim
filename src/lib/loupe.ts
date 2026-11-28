// The part of a page canvas to magnify under the pointer. Coordinates are in
// canvas pixels, clamped so the lens never reads outside the canvas. Pure.

export interface LoupeSource {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export function loupeSource(
  pointer: { x: number; y: number }, // relative to the canvas, in CSS pixels
  css: { width: number; height: number },
  px: { width: number; height: number },
  lens: number, // lens diameter in CSS pixels
  zoom: number,
): LoupeSource {
  const scaleX = px.width / css.width;
  const scaleY = px.height / css.height;
  const sw = (lens / zoom) * scaleX;
  const sh = (lens / zoom) * scaleY;
  const sx = Math.min(Math.max(0, pointer.x * scaleX - sw / 2), Math.max(0, px.width - sw));
  const sy = Math.min(Math.max(0, pointer.y * scaleY - sh / 2), Math.max(0, px.height - sh));
  return { sx, sy, sw, sh };
}

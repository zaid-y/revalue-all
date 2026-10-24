// Gemini's native box format, [ymin, xmin, ymax, xmax] on a 0–1000 scale, to the app's
// {x, y, w, h} fractions (normalizeBox later clamps and pads it for cropping).
export function fromBox2d([ymin, xmin, ymax, xmax]: number[]) {
  const [top, bottom] = [Math.min(ymin, ymax), Math.max(ymin, ymax)];
  const [left, right] = [Math.min(xmin, xmax), Math.max(xmin, xmax)];
  return { x: left / 1000, y: top / 1000, w: (right - left) / 1000, h: (bottom - top) / 1000 };
}

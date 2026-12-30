/** Which way each pixel of a piece of glass looks, as a picture an SVG filter can read. */
export type GlassMap = { url: string; scale: number };

export type GlassShape = {
  w: number;
  h: number;
  /** Corner radius, px. Capped at half the shorter side. */
  radius: number;
  /** How far in from the edge the glass is curved, px. */
  rim: number;
  /** How far the very edge bends the page, px. */
  depth: number;
  /** How much the whole face enlarges, 0 to 1. */
  zoom?: number;
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Red is left and right, green is up and down, and mid grey is straight on.
 * The rim looks inward, more so the closer to the edge, and the whole face
 * looks toward the middle when it magnifies.
 */
export function glassMap({ w, h, radius, rim, depth, zoom = 0 }: GlassShape): GlassMap | null {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const r = clamp(radius, 0, Math.min(w, h) / 2);
  const shift = new Float32Array(w * h * 2);
  let most = 0.01;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - w / 2;
      const py = y + 0.5 - h / 2;
      // How far past the straight part of each side this pixel is.
      const qx = Math.abs(px) - (w / 2 - r);
      const qy = Math.abs(py) - (h / 2 - r);
      const corner = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
      const inside = r - corner - Math.min(Math.max(qx, qy), 0);
      const near = clamp(1 - inside / rim, 0, 1);
      const pull = depth * near * near;
      // Straight out of the nearest edge.
      const nx = corner ? Math.max(qx, 0) / corner : qx > qy ? 1 : 0;
      const ny = corner ? Math.max(qy, 0) / corner : qx > qy ? 0 : 1;
      const dx = -Math.sign(px) * nx * pull - px * zoom;
      const dy = -Math.sign(py) * ny * pull - py * zoom;
      shift[(y * w + x) * 2] = dx;
      shift[(y * w + x) * 2 + 1] = dy;
      most = Math.max(most, Math.abs(dx), Math.abs(dy));
    }
  }
  const image = context.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    image.data[i * 4] = 127.5 + (shift[i * 2] / most) * 127.5;
    image.data[i * 4 + 1] = 127.5 + (shift[i * 2 + 1] / most) * 127.5;
    image.data[i * 4 + 2] = 128;
    image.data[i * 4 + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  return { url: canvas.toDataURL(), scale: most * 2 };
}

/** Only Chromium draws an SVG filter behind an element. The others get frosted glass. */
export const canBend = () => typeof navigator !== "undefined" && /Chrom(?:e|ium)\//.test(navigator.userAgent);

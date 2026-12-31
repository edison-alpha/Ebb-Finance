import * as THREE from "three";
import { markPaths } from "@/components/icons/brand";

export function createRenderer(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  // Bright, thin rims on dark blue need more samples than a 1x screen has.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio * 1.5, 2));
  renderer.setClearColor(0x000000, 0);
  return renderer;
}

/** Photographs are drawn untouched, so their colours skip Three's conversion. */
export async function loadPicture(url: string) {
  const texture = await new THREE.TextureLoader().loadAsync(url);
  texture.colorSpace = THREE.NoColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  return texture;
}

/** A small photo studio: the coin is metal, so what it reflects is how it looks. */
export function studio(renderer: THREE.WebGLRenderer, ambient = 0x1a0ea0, strength = 1) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(ambient).multiplyScalar(0.9 * strength);
  const panel = (color: number, power: number, size: [number, number], at: [number, number, number]) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(...size),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }),
    );
    mesh.position.set(...at);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
  };
  panel(0xffffff, 5.5, [7, 5], [-3, 6, 5]);
  panel(0xf2f0ff, 2.6, [3, 9], [7, 1, 3]);
  panel(0xffffff, 1.5, [10, 10], [0, 0, 11]);
  panel(0x6a5cff, 1.6, [8, 3], [-6, -5, 2]);
  panel(0xffffff, 2.2, [6, 2], [2, -7, 5]);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const map = pmrem.fromScene(scene, 0.03).texture;
  pmrem.dispose();
  return map;
}

function drawTexture(size: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  paint(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  return texture;
}

/** Point sprites are square by default. */
export const roundDot = () =>
  drawTexture(32, (ctx) => {
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(16, 16, 15, 0, Math.PI * 2);
    ctx.fill();
  });

const FACE = 1024;
const MID = FACE / 2;

/** The Ebb mark, with the middle of its ink on the middle of the coin. */
function markShape() {
  const mark = new Path2D();
  const place = new DOMMatrix().translate(MID, MID).scale(23).translate(-15.1, -15.3);
  for (const d of markPaths) mark.addPath(new Path2D(d), place);
  return mark;
}

/** Paints a layer and blurs it once. A filter on the context itself would run again for every stroke. */
function soft(ctx: CanvasRenderingContext2D, blur: number, paint: (layer: CanvasRenderingContext2D) => void) {
  const layer = document.createElement("canvas");
  layer.width = layer.height = FACE;
  paint(layer.getContext("2d")!);
  ctx.filter = `blur(${blur}px)`;
  ctx.drawImage(layer, 0, 0);
  ctx.filter = "none";
}

/** The ring of small beads just inside the rim. */
function beads(ctx: CanvasRenderingContext2D, radius: number, fill: string) {
  const count = 84;
  ctx.fillStyle = fill;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(MID + Math.cos(angle) * 456, MID + Math.sin(angle) * 456, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Soft blotches and small dents, the wear of an old coin. */
function wear(ctx: CanvasRenderingContext2D, count: number, size: number, strength: number) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = `rgba(${Math.random() > 0.5 ? "255,250,235" : "20,14,6"},${Math.random() * strength})`;
    ctx.beginPath();
    ctx.ellipse(Math.random() * FACE, Math.random() * FACE, Math.random() * size + 1, Math.random() * size * 0.5 + 1, Math.random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Old silver: worn bright where it stands up, dark where dirt settles. */
function patina() {
  const texture = drawTexture(FACE, (ctx) => {
    const mark = markShape();
    ctx.fillStyle = "#a39a8a";
    ctx.fillRect(0, 0, FACE, FACE);
    soft(ctx, 9, (layer) => wear(layer, 260, 60, 0.12));
    soft(ctx, 12, (layer) => {
      layer.strokeStyle = "rgba(38,30,20,.85)";
      layer.lineWidth = 34;
      layer.stroke(mark);
      layer.lineWidth = 30;
      layer.beginPath();
      layer.arc(MID, MID, 456, 0, Math.PI * 2);
      layer.stroke();
    });
    soft(ctx, 1.5, (layer) => {
      beads(layer, 9, "#efe6d4");
      layer.fillStyle = "#e6dcc9";
      layer.fill(mark);
    });
    soft(ctx, 1, (layer) => wear(layer, 1100, 9, 0.2));
  });
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** The raised mark and beads, painted as heights and turned into a normal map. */
function relief() {
  return drawTexture(FACE, (ctx) => {
    const mark = markShape();
    ctx.fillStyle = "#404040";
    ctx.fillRect(0, 0, FACE, FACE);
    soft(ctx, 2, (layer) => wear(layer, 900, 9, 0.05));
    // A crisp step up, then a wide blur on top that rounds it like a pillow.
    soft(ctx, 3, (layer) => {
      beads(layer, 9, "#8c8c8c");
      layer.fillStyle = "#6c6c6c";
      layer.fill(mark);
    });
    ctx.save();
    ctx.clip(mark);
    soft(ctx, 38, (layer) => {
      layer.fillStyle = "#ffffff";
      layer.fill(mark);
    });
    ctx.restore();

    const image = ctx.getImageData(0, 0, FACE, FACE);
    const height = new Float32Array(FACE * FACE);
    for (let i = 0; i < height.length; i++) height[i] = image.data[i * 4] / 255;
    for (let y = 0; y < FACE; y++)
      for (let x = 0; x < FACE; x++) {
        const row = y * FACE;
        const nx = (height[row + Math.max(x - 1, 0)] - height[row + Math.min(x + 1, FACE - 1)]) * 16;
        const ny = (height[Math.min(y + 1, FACE - 1) * FACE + x] - height[Math.max(y - 1, 0) * FACE + x]) * 16;
        const long = Math.sqrt(nx * nx + ny * ny + 1);
        const k = (row + x) * 4;
        image.data[k] = (nx / long * 0.5 + 0.5) * 255;
        image.data[k + 1] = (ny / long * 0.5 + 0.5) * 255;
        image.data[k + 2] = (0.5 / long + 0.5) * 255;
      }
    ctx.putImageData(image, 0, 0);
  });
}

/** One coin of radius 1, lying in the XY plane and facing +Z. */
export function createCoinKit(envMap: THREE.Texture, { thickness = 0.24, envMapIntensity = 1 } = {}) {
  const t = thickness / 2;
  const profile = [
    [0.885, t * 0.74], [0.9, t * 0.95], [0.92, t], [0.965, t], [0.99, t * 0.86], [1, t * 0.6],
    [1, -t * 0.6], [0.99, -t * 0.86], [0.965, -t], [0.92, -t], [0.9, -t * 0.95], [0.885, -t * 0.74],
  ].reverse().map(([x, y]) => new THREE.Vector2(x, y)); // bottom to top, so the faces look outward
  const rim = new THREE.LatheGeometry(profile, 96).rotateX(Math.PI / 2);

  // A hint of dome in the normals keeps the face from reflecting as one flat tone.
  const face = new THREE.RingGeometry(0.0001, 0.89, 72, 10);
  const pos = face.attributes.position, normal = face.attributes.normal, uv = face.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const n = new THREE.Vector3(pos.getX(i) * 0.2, pos.getY(i) * 0.2, 1).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
    uv.setXY(i, pos.getX(i) / 1.78 + 0.5, pos.getY(i) / 1.78 + 0.5);
  }
  face.translate(0, 0, t * 0.76);

  const colour = patina();
  const normals = relief();
  const base = { metalness: 0.85, envMap, envMapIntensity };
  const faceMaterial = new THREE.MeshStandardMaterial({ ...base, roughness: 0.5, map: colour, normalMap: normals });
  const rimMaterial = new THREE.MeshStandardMaterial({ ...base, color: 0xc4baa8, roughness: 0.42 });

  return {
    make() {
      const coin = new THREE.Group();
      const back = new THREE.Mesh(face, faceMaterial);
      back.rotation.y = Math.PI;
      coin.add(new THREE.Mesh(rim, rimMaterial), new THREE.Mesh(face, faceMaterial), back);
      return coin;
    },
    dispose() {
      [rim, face, faceMaterial, rimMaterial, colour, normals].forEach((d) => d.dispose());
    },
  };
}

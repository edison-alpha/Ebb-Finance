import * as THREE from "three";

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

/** A small photo studio: the coin is polished metal, so what it reflects is how it looks. */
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

/** The three engraved tide lines from the brand coin. */
function engraving() {
  return drawTexture(512, (ctx) => {
    ctx.fillStyle = "#e2e2e6";
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 260; i++) {
      ctx.strokeStyle = `rgba(${Math.random() > 0.5 ? "255,255,255" : "0,0,0"},.05)`;
      ctx.lineWidth = Math.random() * 1.4;
      ctx.beginPath();
      ctx.arc(256, 256, Math.random() * 256, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.lineCap = "round";
    ctx.filter = "blur(1.5px)";
    for (const dy of [-58, 0, 58]) {
      ctx.beginPath();
      ctx.moveTo(78, 256 + dy + 26);
      ctx.bezierCurveTo(150, 256 + dy + 34, 196, 256 + dy + 14, 256, 256 + dy);
      ctx.bezierCurveTo(316, 256 + dy - 14, 352, 256 + dy - 46, 434, 256 + dy - 30);
      ctx.strokeStyle = "#ffffff"; // lit lower lip of the groove
      ctx.lineWidth = 21;
      ctx.stroke();
      ctx.strokeStyle = "#2a2a36";
      ctx.lineWidth = 14;
      ctx.stroke();
    }
  });
}

/** Tells the material that the brushing runs in circles, which is what gives
 *  turned metal its cone-shaped highlights. */
function brushing() {
  return drawTexture(256, (ctx) => {
    const image = ctx.createImageData(256, 256);
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 256; x++) {
        const angle = Math.atan2(127.5 - y, x - 127.5) + Math.PI / 2;
        const k = (y * 256 + x) * 4;
        image.data[k] = (Math.cos(angle) * 0.5 + 0.5) * 255;
        image.data[k + 1] = (Math.sin(angle) * 0.5 + 0.5) * 255;
        image.data[k + 2] = 255;
        image.data[k + 3] = 255;
      }
    ctx.putImageData(image, 0, 0);
  });
}

/** One coin of radius 1, lying in the XY plane and facing +Z. */
export function createCoinKit(envMap: THREE.Texture, { thickness = 0.17, envMapIntensity = 1 } = {}) {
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

  const relief = engraving();
  const brush = brushing();
  const base = { color: 0xc6c6d0, metalness: 1, envMap, envMapIntensity };
  const faceMaterial = new THREE.MeshPhysicalMaterial({
    ...base, roughness: 0.4, map: relief, bumpMap: relief, bumpScale: 3, anisotropy: 0.5, anisotropyMap: brush,
  });
  const rimMaterial = new THREE.MeshPhysicalMaterial({ ...base, color: 0xd6d6de, roughness: 0.32 });

  return {
    make() {
      const coin = new THREE.Group();
      const back = new THREE.Mesh(face, faceMaterial);
      back.rotation.y = Math.PI;
      coin.add(new THREE.Mesh(rim, rimMaterial), new THREE.Mesh(face, faceMaterial), back);
      return coin;
    },
    dispose() {
      [rim, face, faceMaterial, rimMaterial, relief, brush].forEach((d) => d.dispose());
    },
  };
}

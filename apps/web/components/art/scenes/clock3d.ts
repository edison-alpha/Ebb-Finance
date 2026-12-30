import * as THREE from "three";
import { createRenderer, studio } from "./coin";

/** Written by the section every frame, read by the scene. Pixels are CSS pixels. */
export type ClockLive = {
  /** Centre of the clock on screen, and the radius of its rim. */
  x: number;
  y: number;
  r: number;
  /** How far into the zoom, 0 to 1. */
  zoom: number;
  /** Second hand, radians clockwise from 12. */
  hand: number;
};

function dialTexture(anisotropy: number) {
  const size = 2048;
  const c = size / 2;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const shade = ctx.createRadialGradient(c, c * 0.8, 0, c, c, c);
  shade.addColorStop(0, "#fbfbff");
  shade.addColorStop(0.7, "#eeeef8");
  shade.addColorStop(1, "#d6d7ea");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, size, size);
  ctx.translate(c, c);
  ctx.strokeStyle = "#1a1654";
  ctx.lineCap = "round";
  for (let i = 0; i < 60; i++) {
    const big = i % 5 === 0;
    ctx.save();
    ctx.rotate((i * Math.PI) / 30);
    ctx.globalAlpha = big ? 0.9 : 0.4;
    ctx.lineWidth = big ? 18 : 6;
    ctx.beginPath();
    ctx.moveTo(0, -c * 0.93);
    ctx.lineTo(0, -c * (big ? 0.83 : 0.89));
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = "#1a1654";
  ctx.font = "300 150px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ["12", "3", "6", "9"].forEach((n, i) => ctx.fillText(n, Math.sin((i * Math.PI) / 2) * c * 0.68, -Math.cos((i * Math.PI) / 2) * c * 0.68));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

/** A porcelain clock of unit radius, facing the viewer. */
function buildClock(renderer: THREE.WebGLRenderer) {
  const clock = new THREE.Group();
  const porcelain = new THREE.MeshPhysicalMaterial({ color: 0xc9c8de, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.15, envMapIntensity: 0.55, side: THREE.DoubleSide });
  const profile = [
    [0.86, 0.02],
    [0.865, 0.1],
    [0.885, 0.15],
    [0.93, 0.18],
    [0.975, 0.15],
    [1, 0.08],
    [1, -0.14],
    [0.9, -0.18],
  ].map(([r, z]) => new THREE.Vector2(r, z));
  const rim = new THREE.Mesh(new THREE.LatheGeometry(profile, 160), porcelain);
  rim.rotation.x = Math.PI / 2;

  const dial = new THREE.Mesh(new THREE.CircleGeometry(0.868, 160), new THREE.MeshBasicMaterial({ map: dialTexture(renderer.capabilities.getMaxAnisotropy()) }));
  dial.position.z = 0.02;

  const navy = new THREE.MeshPhysicalMaterial({ color: 0x14104e, roughness: 0.3, clearcoat: 1, transparent: true });
  const hand = (length: number, width: number, z: number) => {
    const pivot = new THREE.Group();
    const bar = new THREE.Mesh(new THREE.CapsuleGeometry(width, length, 6, 16), navy);
    bar.position.y = length * 0.38;
    bar.scale.z = 0.35;
    pivot.add(bar);
    pivot.position.z = z;
    return pivot;
  };
  const hours = hand(0.4, 0.024, 0.05);
  const minutes = hand(0.6, 0.017, 0.075);
  const seconds = hand(0.68, 0.007, 0.1);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.05, 32, 16), navy);
  hub.position.z = 0.09;
  hub.scale.z = 0.5;

  clock.add(rim, dial, hours, minutes, seconds, hub);
  return { clock, hours, minutes, seconds, navy };
}

// Draws the clock as it is above the waterline, and as a rippling echo below it.
const WATER = `
  uniform sampler2D map; uniform vec2 size; uniform float line; uniform float radius; uniform float centre; uniform float time;
  varying vec2 vUv;
  void main(){
    vec2 p = vec2(vUv.x, 1. - vUv.y) * size;
    vec4 color;
    if (p.y < line) {
      color = texture2D(map, vUv);
    } else {
      float d = p.y - line;
      float amp = radius * .012 + d * .055;
      vec2 q = vec2(p.x + sin(d * .16 - time * 2.4) * amp + sin(d * .061 + time * 1.5) * amp * 1.2, line - d);
      color = texture2D(map, vec2(q.x / size.x, 1. - q.y / size.y));
      color.rgb *= vec3(.42, .42, .9);
      color *= .5 * (1. - smoothstep(0., radius * 1.5, d));
    }
    float glow = exp(-abs(p.y - line) * .3) * exp(-pow((p.x - centre) / (radius * 1.25), 4.)) * .5;
    color += vec4(vec3(.5, .46, 1.) * glow, glow);
    gl_FragColor = color;
    #include <colorspace_fragment>
  }`;

export function createClock(canvas: HTMLCanvasElement, live: ClockLive) {
  const renderer = createRenderer(canvas);
  const scene = new THREE.Scene();
  scene.environment = studio(renderer, 0x6c66c8);
  const key = new THREE.DirectionalLight(0xffffff, 0.9);
  key.position.set(-2, 3, 4);
  scene.add(key);
  const { clock, hours, minutes, seconds, navy } = buildClock(renderer);
  scene.add(clock);

  // One unit is one pixel, so the clock sits exactly where the page wants it.
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 40_000);
  camera.position.z = 20_000;
  const target = new THREE.WebGLRenderTarget(1, 1, { samples: 4 });
  const uniforms = {
    map: { value: target.texture },
    size: { value: new THREE.Vector2(1, 1) },
    line: { value: 0 },
    radius: { value: 1 },
    centre: { value: 0 },
    time: { value: 0 },
  };
  const water = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    premultipliedAlpha: true,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: WATER,
  });
  const screen = new THREE.Scene();
  screen.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), water));

  return {
    resize(width: number, height: number) {
      renderer.setSize(width, height, false);
      const ratio = renderer.getPixelRatio();
      target.setSize(width * ratio, height * ratio);
      camera.left = -width / 2;
      camera.right = width / 2;
      camera.top = height / 2;
      camera.bottom = -height / 2;
      camera.updateProjectionMatrix();
      uniforms.size.value.set(width, height);
    },
    frame(time: number) {
      const { x, y, r, zoom, hand } = live;
      const { x: width, y: height } = uniforms.size.value;
      const calm = 1 - zoom;
      const bob = Math.sin(time * 1.1) * r * 0.025 * calm;
      clock.position.set(x - width / 2, height / 2 - y - bob, 0);
      clock.scale.setScalar(r);
      // A slow sway at rest; dead straight by the time we are inside.
      clock.rotation.set(Math.sin(time * 0.7) * 0.06 * calm, (Math.sin(time * 0.5) * 0.14 - 0.16) * calm, 0);
      navy.opacity = 1 - Math.min(1, Math.max(0, (zoom - 0.86) / 0.14));
      seconds.rotation.z = -hand;
      // Scrolling in runs the clock forward, through the closed hours.
      minutes.rotation.z = -(1.05 + zoom * Math.PI * 6);
      hours.rotation.z = -(-1.05 + zoom * Math.PI * 0.9);
      // The clock lifts clear of the water as it comes closer.
      uniforms.line.value = y + r * (0.3 + zoom * 3);
      uniforms.radius.value = r;
      uniforms.centre.value = x;
      uniforms.time.value = time;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(screen, camera);
    },
    dispose() {
      target.dispose();
      renderer.dispose();
    },
  };
}

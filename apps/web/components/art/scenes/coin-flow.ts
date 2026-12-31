import * as THREE from "three";
import type { SceneFactory } from "../scene-canvas";
import { createCoinKit, createRenderer, loadPicture, roundDot, studio } from "./coin";

/** GSAP tweens these numbers; the scene only reads them. */
export type CoinFlowLive = {
  /** Coins launched per beat. High during the intro, 1 at rest, more while scrolling. */
  rate: number;
  /** How far the bowl's rim is pressed down, in picture pixels. */
  dip: number;
  glow: number;
  onLand: () => void;
};

// The picture is 1792 x 768 and the scene uses its pixels as units, y down.
const W = 1792;
const H = 768;
const BEAT = 1.9;
const SLOTS = 8;
// Vault, the seven coin positions from the illustration, the bowl.
const ROUTE = [
  [248, 262], [403, 185], [577, 132], [765, 108], [951, 151], [1118, 222], [1287, 303], [1464, 380], [1584, 528],
];

const plateShader = {
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `
    uniform sampler2D map, doorMap; uniform float time, wheel, dip, glow; varying vec2 vUv;
    vec4 tex(vec2 p){ return texture2D(map, vec2(p.x / 1792., 1. - p.y / 768.)); }
    // Left half of doorMap: the door without its wheel. Right half: the wheel's matte.
    vec3 door(vec2 p, float half_){ return texture2D(doorMap, vec2((p.x - 170.) / 320. + half_, 1. - (p.y - 256.) / 230.)).rgb; }
    void main(){
      vec2 p = vec2(vUv.x * 1792., (1. - vUv.y) * 768.);
      vec2 q = p;

      // Reflections on the floor drift like a wet surface.
      float wet = smoothstep(560., 640., p.y);
      q.x += (sin(p.y * .075 + time * 1.5) * 5. + sin(p.y * .19 - time * 2.3) * 2.5) * wet;

      // The bowl gives under each coin: rim moves, foot stays on the floor.
      vec2 b = (p - vec2(1584., 500.)) / vec2(180., 92.);
      q.y -= dip * (1. - smoothstep(.7, 1.2, length(b))) * clamp((562. - p.y) / 104., 0., 1.);
      vec4 color = tex(q);

      // The vault wheel is a circle seen at an angle: straighten, turn, slant back.
      vec2 hub = vec2(251., 371.4);
      vec2 r = (p - hub) / vec2(.632, 1.);
      if (dot(r, r) < 9800.) {
        float c = cos(wheel), s = sin(wheel);
        vec2 turned = vec2(r.x * c + r.y * s, -r.x * s + r.y * c) * vec2(.632, 1.) + hub;
        color.rgb = mix(door(p, 0.), tex(turned).rgb, door(turned, .5).r);
      }

      float d = length((p - vec2(1584., 452.)) / vec2(1.5, 1.));
      color.rgb += vec3(1., .74, .46) * glow * exp(-d * d / 9000.) * .55;
      gl_FragColor = vec4(color.rgb, 1.);
    }`,
};

const createCoinFlow: SceneFactory<CoinFlowLive> = async (canvas, live) => {
  const renderer = createRenderer(canvas);
  const [plateMap, doorMap] = await Promise.all([loadPicture("/art/hero-plate.webp"), loadPicture("/art/hero-door.webp")]);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, W, 0, -H, 1, 2000);
  camera.position.z = 1000;

  const env = studio(renderer, 0x4a4238); // warm, so the old silver does not turn blue
  const kit = createCoinKit(env);
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(-300, 500, 700);
  const ember = new THREE.PointLight(0xffb066, 0, 520, 0.6);
  ember.position.set(1584, -430, 140);
  scene.add(key, ember);

  const plateUniforms = { map: { value: plateMap }, doorMap: { value: doorMap }, time: { value: 0 }, wheel: { value: 0 }, dip: { value: 0 }, glow: { value: 0 } };
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.ShaderMaterial({ ...plateShader, uniforms: plateUniforms }));
  plate.position.set(W / 2, -H / 2, -400);
  scene.add(plate);

  // Invisible cut-outs of the vault and the bowl's front hide coins behind them.
  const cutout = (shape: THREE.Shape) => {
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape, 48), new THREE.MeshBasicMaterial({ colorWrite: false }));
    mesh.position.z = 300;
    mesh.renderOrder = -1;
    scene.add(mesh);
  };
  const vault = new THREE.Shape();
  vault.absellipse(231, -338, 107, 201, 0, Math.PI * 2, false, 0);
  cutout(vault);
  const bowl = new THREE.Shape();
  bowl.moveTo(1452, -459);
  bowl.absellipse(1584, -459, 132, 14, Math.PI, Math.PI * 2, false, 0);
  bowl.bezierCurveTo(1712, -520, 1670, -563, 1584, -563);
  bowl.bezierCurveTo(1498, -563, 1456, -520, 1452, -459);
  cutout(bowl);
  plate.renderOrder = -2;

  const curve = new THREE.CatmullRomCurve3(ROUTE.map(([x, y]) => new THREE.Vector3(x, -y, 0)), false, "centripetal");
  const at = new THREE.Vector3();

  const dot = roundDot();
  const trail = new THREE.Points(
    new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(150 * 3), 3)),
    new THREE.PointsMaterial({ map: dot, color: 0xa79cff, size: 2.2, transparent: true, opacity: 0.75, sizeAttenuation: false, depthWrite: false }),
  );
  scene.add(trail);

  const coins = Array.from({ length: SLOTS + 1 }, () => {
    const coin = kit.make();
    scene.add(coin);
    return coin;
  });

  // A few sparks jump from the bowl when a coin lands.
  const SPARKS = 16;
  const sparkPos = new Float32Array(SPARKS * 3).fill(9999);
  const sparkVel = Array.from({ length: SPARKS }, () => new THREE.Vector2());
  const sparks = new THREE.Points(
    new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(sparkPos, 3)),
    new THREE.PointsMaterial({ map: dot, color: 0xffd9a3, size: 3, transparent: true, opacity: 0, sizeAttenuation: false, depthWrite: false }),
  );
  sparks.frustumCulled = trail.frustumCulled = false;
  scene.add(sparks);

  let beats = 0;
  let landed = 0;
  let sparkLife = 0;

  return {
    resize(width, height) {
      renderer.setSize(width, height, false);
      const px = (renderer.getPixelRatio() * width) / W;
      (trail.material as THREE.PointsMaterial).size = Math.max(1.8, 3 * px);
      (sparks.material as THREE.PointsMaterial).size = Math.max(2.4, 5.5 * px);
    },
    frame(time, delta) {
      beats += (delta / BEAT) * live.rate;
      // Each beat eases in and out, so coins glide from hold to hold.
      const phase = beats % 1;
      const eased = Math.floor(beats) + phase - (Math.sin(phase * Math.PI * 2) / (Math.PI * 2)) * 0.55;

      for (let i = 0; i < coins.length; i++) {
        const launch = Math.floor(eased) - i;
        const u = eased - launch;
        const coin = coins[i];
        coin.visible = launch >= 0 && u < SLOTS;
        if (!coin.visible) continue;
        curve.getPoint(u / SLOTS, at);
        const fall = Math.max(0, u - 7);
        coin.position.set(at.x, at.y + Math.sin(time * 1.3 + launch * 1.7) * 4 * (1 - fall), -i);
        coin.scale.setScalar(47 * (0.9 + 0.1 * Math.min(1, u)) * (1 - fall * 0.28));
        coin.rotation.set(
          -0.62 - Math.sin(u * 0.9 + launch) * 0.16 - Math.PI * 2 * THREE.MathUtils.smootherstep(u, 1.3, 6.6),
          0.42 + Math.sin(time * 0.7 + launch * 2.1) * 0.12,
          0.55 - u * 0.17,
        );
      }

      const arrivals = Math.max(0, Math.floor(eased) - SLOTS + 1);
      if (arrivals > landed) {
        landed = arrivals;
        sparkLife = 1;
        for (let i = 0; i < SPARKS; i++) {
          sparkPos.set([1584 + (Math.random() - 0.5) * 130, -452, 320], i * 3);
          sparkVel[i].set((Math.random() - 0.5) * 130, 90 + Math.random() * 190);
        }
        live.onLand();
      }
      if (sparkLife > 0) {
        sparkLife -= delta * 1.2;
        for (let i = 0; i < SPARKS; i++) {
          sparkVel[i].y -= 260 * delta;
          sparkPos[i * 3] += sparkVel[i].x * delta;
          sparkPos[i * 3 + 1] += sparkVel[i].y * delta;
        }
        sparks.geometry.attributes.position.needsUpdate = true;
        (sparks.material as THREE.PointsMaterial).opacity = Math.max(0, sparkLife) * 0.9;
      }

      const dots = trail.geometry.attributes.position;
      for (let i = 0; i < dots.count; i++) {
        curve.getPoint(0.06 + 0.88 * (((i + eased * 6) % dots.count) / dots.count), at);
        dots.setXYZ(i, at.x, at.y, -120);
      }
      dots.needsUpdate = true;

      plateUniforms.time.value = time;
      plateUniforms.wheel.value = (eased * Math.PI) / 4;
      plateUniforms.dip.value = live.dip;
      plateUniforms.glow.value = live.glow + Math.sin(time * 1.4) * 0.04;
      ember.intensity = 2 + live.glow * 9;
      renderer.render(scene, camera);
    },
    dispose() {
      kit.dispose();
      env.dispose();
      plateMap.dispose();
      doorMap.dispose();
      dot.dispose();
      renderer.dispose();
    },
  };
};

export default createCoinFlow;

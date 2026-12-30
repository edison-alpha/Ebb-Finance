import * as THREE from "three";
import type { SceneFactory } from "../scene-canvas";
import { createCoinKit, createRenderer, studio } from "./coin";

export const STACK = 7;

/** GSAP drops the coins (`drops[i]` goes 1 to 0), throws them apart (`burst[i]`
 *  goes 0 to 1) and turns the camera. */
export type CoinStackLive = { drops: number[]; burst: number[]; hover: number; orbit: number; tiltX: number; tiltY: number };

const createCoinStack: SceneFactory<CoinStackLive> = async (canvas, live) => {
  const renderer = createRenderer(canvas);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 60);
  const env = studio(renderer, 0x05041c, 0.6);
  const kit = createCoinKit(env, { thickness: 0.36, envMapIntensity: 0.85 });

  // Blue rim light from the right and behind, as in the illustration.
  const blue = new THREE.SpotLight(0x2a3bff, 160, 0, 0.9, 0.8);
  blue.position.set(4.5, 1.6, -2.2);
  const blueLow = new THREE.PointLight(0x1f2cff, 26, 9);
  blueLow.position.set(2.4, 0.2, 0.6);
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(-3, 5, 4);
  scene.add(blue, blue.target, blueLow, key);
  blue.target.position.set(0, 1.2, 0);

  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 16),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: "varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `varying vec2 p; void main(){
        float d = length((p - vec2(1.1, .15)) / vec2(1.5, 1.));
        float contact = smoothstep(.9, 1.25, length(p));
        vec3 c = vec3(.05, .09, .95) * exp(-d * d * .42) * mix(.12, 1., contact);
        gl_FragColor = vec4(c, clamp(max(c.b, 0.), 0., 1.));
      }`,
    }),
  );
  glow.rotation.x = -Math.PI / 2;
  scene.add(glow);

  const step = 0.365;
  const coins = Array.from({ length: STACK + 1 }, (_, i) => {
    const holder = new THREE.Group();
    const coin = kit.make();
    coin.rotation.x = -Math.PI / 2;
    holder.add(coin);
    // Where this coin flies to: around the middle, at a height of its own.
    const away = new THREE.Vector3(Math.cos(i * 2.4) * 1.45, 0.35 + ((i * 3) % (STACK + 1)) * 0.5, Math.sin(i * 2.4) * 0.9);
    holder.userData = { x: Math.sin(i * 2.4) * 0.035, z: Math.cos(i * 3.1) * 0.03, turn: i * 0.7, away };
    scene.add(holder);
    return holder;
  });

  return {
    resize(width, height) {
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    frame(time) {
      const angle = live.orbit + live.tiltX * 0.25;
      camera.position.set(Math.sin(angle) * 11.5, 3.5 - live.tiltY * 0.7, Math.cos(angle) * 11.5);
      camera.lookAt(0, 1.92, 0);

      coins.forEach((holder, i) => {
        const { x, z, turn } = holder.userData;
        if (i < STACK) {
          const drop = live.drops[i];
          holder.visible = drop < 0.995;
          holder.position.set(x, step * (i + 0.5) + drop * 5.5, z);
          holder.rotation.set(drop * 2.2, turn + drop * 3, drop * 1.1);
        } else {
          const h = live.hover;
          holder.visible = h > 0.01;
          holder.position.set(0.16, step * STACK + 0.78 + Math.sin(time * 1.15) * 0.09 + (1 - h) * 3.6, 0.1);
          holder.rotation.set(0.78 + Math.sin(time * 0.8) * 0.1, time * 0.55, -0.42 + Math.cos(time * 0.65) * 0.08);
        }
      });

      coins.forEach((holder, i) => {
        const b = live.burst[i];
        const { away, turn } = holder.userData;
        holder.position.lerp(away, b);
        holder.rotation.x += b * (1.1 + Math.sin(turn + time * 1.4) * 0.5);
        holder.rotation.y += b * (turn + time * 0.6);
        holder.rotation.z += b * Math.cos(turn) * 0.9;
        holder.scale.setScalar(1 - b * 0.28);
      });
      renderer.render(scene, camera);
    },
    dispose() {
      kit.dispose();
      env.dispose();
      renderer.dispose();
    },
  };
};

export default createCoinStack;

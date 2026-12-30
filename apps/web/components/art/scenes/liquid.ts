import * as THREE from "three";
import type { SceneFactory } from "../scene-canvas";
import { createRenderer, loadPicture } from "./coin";

/** GSAP tweens these numbers; the shaders only read them. */
export type LiquidLive = {
  picture: "path" | "clock" | "wave";
  /** 0 when the section arrives, 1 when the picture has fully risen. */
  rise: number;
  /** Clock only: hand angle in radians, clockwise from 12. */
  hand: number;
  /** Pointer position in picture units (0 to 1) and how strongly it stirs the water. */
  x: number;
  y: number;
  stir: number;
};

const common = `
  uniform sampler2D map; uniform float time, rise, hand, stir; uniform vec2 size, pointer; varying vec2 vUv;
  vec3 tex(vec2 p){ return texture2D(map, vec2(p.x / size.x, 1. - p.y / size.y)).rgb; }
  // Rings spreading from the pointer.
  float ring(vec2 p){
    float d = length((p - pointer * size) * vec2(1., 1.7));
    return sin(d * .085 - time * 7.) * exp(-d / 170.) * stir;
  }`;

const shaders = {
  // Milk-white tide pulling back from the coins, door light breathing.
  path: `
    float still(vec2 p, vec2 c, vec2 r){ return smoothstep(1.02, 1.5, length((p - c) / r)); }
    void main(){
      vec2 p = vec2(vUv.x, 1. - vUv.y) * size;
      float near = smoothstep(380., 1280., p.y);
      float free = min(still(p, vec2(581.,1079.), vec2(168.,104.)), still(p, vec2(660.,867.), vec2(138.,70.)));
      free = min(free, min(still(p, vec2(651.,706.), vec2(112.,48.)), still(p, vec2(597.,602.), vec2(86.,33.))));
      free = min(free, min(still(p, vec2(626.,526.), vec2(68.,24.)), still(p, vec2(648.,472.), vec2(58.,18.))));
      free *= smoothstep(372., 450., p.y) * (1. - smoothstep(640., 900., p.x) * .6);
      float swell = sin(p.y * mix(.05, .012, near) - time * 1.25) + .5 * sin(p.y * mix(.09, .021, near) + time * .8);
      vec2 q = p;
      q.x += (swell * mix(3., 26., near) + (1. - rise) * -190. * near) * free;
      q.y += cos(p.x * .011 + time) * 7. * near * free;
      q += ring(p) * 13. * free;
      vec3 color = tex(q);
      float milk = smoothstep(.45, .8, color.r) * free;
      color += milk * .1 * smoothstep(.55, 1., sin(p.x * .008 + p.y * .013 - time * 1.1));
      vec2 door = (p - vec2(737., 215.)) / vec2(170., 260.);
      color += vec3(.42, .5, 1.) * exp(-dot(door, door) * 2.4) * (.1 + .1 * sin(time * 1.4));
      gl_FragColor = vec4(color, 1.);
    }`,

  // The clock floats at the waterline; its hand is drawn here so it can turn.
  clock: `
    const float LINE = 518.;
    float rod(vec2 p, vec2 a, vec2 b, float r0, float r1){
      vec2 d = b - a; float h = clamp(dot(p - a, d) / dot(d, d), 0., 1.);
      return length(p - a - d * h) - mix(r0, r1, h);
    }
    float handAt(vec2 p, float blur){
      vec2 hub = vec2(510., 463.); vec2 dir = vec2(sin(hand), -cos(hand));
      float d = min(rod(p, hub - dir * 20., hub + dir * 152., 5.4, 3.), length(p - hub) - 11.5);
      return 1. - smoothstep(-blur, blur, d);
    }
    void main(){
      vec2 p = vec2(vUv.x, 1. - vUv.y) * size;
      float sink = (1. - rise) * 268. + 5. + 5. * sin(time * 1.1);
      vec3 color;
      if (p.y < LINE) {
        vec2 q = p - vec2(0., sink);
        color = tex(q);
        float shade = handAt(q - vec2(5., 8.), 9.);
        color = mix(color, color * .72, shade * .55);
        float mark = handAt(q, 1.1);
        color = mix(color, vec3(.045, .11, .33), mark);
        color += mark * .16 * smoothstep(3., 0., abs(q.y - 460.));
      } else {
        float depth = p.y - LINE;
        float amp = 2. + depth * .045;
        vec2 q = p + vec2(sin(depth * .30 - time * 2.4) * amp + sin(depth * .11 + time * 1.5) * amp * 1.3, sin(depth * .05 - time * 1.2) * 4. * smoothstep(0., 60., depth));
        q += ring(p) * vec2(16., 7.);
        q.y = max(LINE + 2., q.y) + sink;
        color = tex(q);
        float lit = smoothstep(.22, .5, color.r);
        color = mix(color, vec3(.11, .06, .46), handAt(vec2(q.x, 2. * LINE - q.y), 4.) * lit * .8);
        color += vec3(.32, .3, .7) * max(0., ring(p)) * .22;
      }
      color += vec3(.5, .46, 1.) * exp(-abs(p.y - LINE) * .35) * exp(-pow((p.x - 511.) / 260., 4.)) * .35;
      gl_FragColor = vec4(color, 1.);
    }`,

  // Porcelain that behaves like water: it swells up, travels and curls.
  wave: `
    void main(){
      vec2 p = vec2(vUv.x, 1. - vUv.y) * size;
      float floorY = 556.;
      float lift = max(0., floorY - p.y);
      float anchor = smoothstep(0., 150., lift);
      float swell = mix(.12, 1., rise) * (1. + .07 * sin(time * 1.2));
      vec2 q = p;
      if (p.y < floorY) {
        q.y = floorY - lift / swell;
        q.y += (sin(p.x * .0085 - time * 1.9) * 20. + sin(p.x * .019 - time * 2.7) * 6.) * anchor;
        q.x += (sin(p.y * .011 + time * 1.3) * 19. + (1. - rise) * 200.) * anchor;
        // The crest rolls forward and back around its own eye.
        vec2 eye = vec2(1430., 392.); vec2 r = q - eye;
        float a = .14 * sin(time * 1.35 + .6) * exp(-dot(r, r) / 42000.) * rise;
        q = eye + vec2(r.x * cos(a) - r.y * sin(a), r.x * sin(a) + r.y * cos(a));
        q += ring(p) * 11. * anchor;
      } else {
        float depth = p.y - floorY;
        q.y = floorY + depth / mix(.4, 1., rise);
        q.x += (sin(depth * .12 - time * 2.) * 5. + sin(depth * .043 + time * 1.2) * 8.) * smoothstep(4., 70., depth);
        q += ring(p) * vec2(18., 8.);
      }
      q = clamp(q, vec2(2.), size - 2.);
      vec3 color = tex(q);
      float glaze = smoothstep(.6, .95, color.r) * step(p.y, floorY);
      color += glaze * .13 * smoothstep(.72, 1., sin(p.x * .0065 + p.y * .009 - time * .9));
      gl_FragColor = vec4(color, 1.);
    }`,
};

const files = {
  path: { url: "/art/path.webp", size: [1024, 1280] },
  clock: { url: "/art/clock-plate.webp", size: [1024, 1024] },
  wave: { url: "/art/wave.webp", size: [1792, 768] },
};

const createLiquid: SceneFactory<LiquidLive> = async (canvas, live) => {
  const { url, size } = files[live.picture];
  const renderer = createRenderer(canvas);
  const map = await loadPicture(url);
  const uniforms = {
    map: { value: map },
    size: { value: new THREE.Vector2(...size) },
    time: { value: 0 },
    rise: { value: 0 },
    hand: { value: 0 },
    stir: { value: 0 },
    pointer: { value: new THREE.Vector2(0.5, 0.5) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: common + shaders[live.picture],
  });
  const quad = new THREE.PlaneGeometry(2, 2);
  const scene = new THREE.Scene().add(new THREE.Mesh(quad, material));
  const camera = new THREE.Camera();

  return {
    resize: (width, height) => renderer.setSize(width, height, false),
    frame(time) {
      uniforms.time.value = time;
      uniforms.rise.value = live.rise;
      uniforms.hand.value = live.hand;
      uniforms.stir.value = live.stir;
      uniforms.pointer.value.set(live.x, live.y);
      renderer.render(scene, camera);
    },
    dispose() {
      [map, material, quad, renderer].forEach((d) => d.dispose());
    },
  };
};

export default createLiquid;

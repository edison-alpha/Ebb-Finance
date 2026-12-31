import * as THREE from "three";
import type { SceneFactory } from "../scene-canvas";

/** The page writes these; the water follows at its own pace. */
export type TankLive = {
  /** How high the water stands, and how much of it is the green at the bottom. Parts of the tank, 0 to 1. */
  full: number;
  low: number;
  /** Where the pointer last touched the front glass, 0 to 1 from the bottom left. `touch` counts the touches. */
  x: number;
  y: number;
  touch: number;
  /** How many fish are in the water. The others wait outside the picture. */
  fish: number;
};

const DROPS = 6;
const BUBBLES = 12;
const FISH = 6;
const fragment = `
  precision highp float;
  uniform float aspect, time, full, low, tilt, stir;
  uniform vec3 drops[${DROPS}];
  uniform vec3 bubbles[${BUBBLES}];
  // Where each fish is, its size, and how far it has turned: 1 looks right, -1 left.
  uniform vec4 fish[${FISH}];
  // The beat of its tail, and how far back in the water it swims.
  uniform vec2 swim[${FISH}];
  varying vec2 vUv;

  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    f = f * f * f * (f * (f * 6. - 15.) + 10.);
    return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
  }
  float cloud(vec2 p){ return noise(p) * .55 + noise(p * 2.1 + 7.3) * .3 + noise(p * 4.3 + 1.7) * .15; }

  // The waterline, seen from the side. The far one runs a little behind the near one.
  float line(float x, float far){
    float t = time + far * 1.9;
    float h = sin(x * 4.6 + t * 1.05) * .0068 + sin(x * 9.7 - t * 1.6 + far) * .0036 + sin(x * 19. + t * 2.5) * .0014 + (noise(vec2(x * 3.2 - t * .35, far * 9.)) - .5) * .012;
    h *= 1. + stir * 2.;
    h += tilt * x / aspect + tilt * .3 * sin(x * 6.3 / aspect + time * 5.);
    for (int i = 0; i < ${DROPS}; i++) {
      float age = time - drops[i].z;
      if (age > 3.5) continue;
      float r = abs(x - drops[i].x) - age * .38;
      h += .015 * exp(-age * 1.3) * exp(-r * r * 80.) * cos(r * 42.) * exp(-abs(full - drops[i].y) * 3.);
    }
    return full + far * .017 + h * smoothstep(0., .06, full) * mix(1., .7, far);
  }

  // The net of light that waves throw into the water.
  float net(vec2 p){
    vec2 q = mod(p * 6.2831, 6.2831) - 250.;
    vec2 i = q;
    float c = 1.;
    for (int n = 0; n < 5; n++) {
      float t = time * .42 * (1. - 3.5 / float(n + 1));
      i = q + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
      c += 1. / length(vec2(q.x / (sin(i.x + t) / .005), q.y / (cos(i.y + t) / .005)));
    }
    c = 1.17 - pow(c / 5., 1.4);
    return clamp(pow(abs(c), 8.), 0., 1.5);
  }

  // One fish, looking to the right. Its colour, and how much of it covers this spot.
  vec4 oneFish(vec2 u, float beat, float soft, float kind){
    // The wave of the body grows toward the tail.
    float back = clamp((.7 - u.x) / 1.9, 0., 1.);
    u.y += sin(u.x * 2.6 + beat) * .17 * back * back;
    float a = clamp((u.x + .74) / 1.74, 0., 1.);
    float high = .62 * pow(a, .6) * pow(1. - a, .46);
    float body = smoothstep(soft, -soft, abs(u.y - .015) - high) * step(-.74, u.x) * step(u.x, 1.);
    float k = clamp((-.6 - u.x) / .62, 0., 1.);
    float half_ = mix(.045, .44, pow(k, .8));
    float fork = -1.22 + .3 * (1. - abs(u.y) / max(half_, .01));
    float tail = smoothstep(soft, -soft, abs(u.y) - half_) * smoothstep(-.58, -.62, u.x) * smoothstep(fork - soft, fork + soft, u.x);
    float f1 = (u.x + .48) / .95;
    float top_ = high + .19 * smoothstep(0., .75, f1) * smoothstep(1., .8, f1);
    float f2 = (u.x + .5) / .42;
    float low_ = high + .15 * smoothstep(0., .6, f2) * smoothstep(1., .75, f2);
    float fins = max(smoothstep(soft, -soft, u.y - top_) * step(0., u.y) * step(0., f1) * step(f1, 1.), smoothstep(soft, -soft, -u.y - low_) * step(u.y, 0.) * step(0., f2) * step(f2, 1.));
    float thin = max(tail, fins) * (1. - body);

    vec3 main_ = mix(vec3(1., .42, .07), vec3(1., .78, .16), kind);
    float round_ = clamp(u.y / max(high, .02), -1., 1.);
    vec3 c = mix(vec3(1., .9, .74), main_, smoothstep(-.85, -.05, round_));
    c = mix(c, main_ * .62, smoothstep(.35, 1., round_));
    // Pale bands with a soft edge, on every other one.
    float bands = smoothstep(.075, .045, abs(u.x - .36 - u.y * .1)) + smoothstep(.07, .04, abs(u.x + .2 + u.y * .08));
    c = mix(c, vec3(.97, .95, .92), bands * (1. - kind) * .92);
    // Scales catch the light as it swims.
    vec2 s = u * vec2(15., 17.);
    s.x += .5 * mod(floor(s.y), 2.);
    c *= .93 + .13 * smoothstep(.55, .15, length(fract(s) - .5)) * smoothstep(.62, .3, u.x);
    c += vec3(1., .95, .85) * .3 * exp(-pow((round_ - .48) / .2, 2.)) * smoothstep(-.6, .1, u.x);
    // Gill, side fin and eye.
    c *= 1. - .28 * smoothstep(.028, 0., abs(length(u - vec2(.72, .0)) - .27)) * step(u.x, .6) * step(abs(u.y), .2);
    vec2 g = u - vec2(.2, -.08);
    g = mat2(.86, -.5, .5, .86) * g;
    float side = smoothstep(1. + soft * 6., 1. - soft * 6., length(g / vec2(.19, .07 + .025 * sin(beat * .7))));
    c = mix(c, main_ * .8 + .06, side * .75);
    float eye = length(u - vec2(.68, .075));
    c = mix(c, vec3(.98, .95, .88), smoothstep(.078 + soft, .078 - soft, eye));
    c = mix(c, vec3(.02, .02, .05), smoothstep(.052 + soft, .052 - soft, eye));
    c += smoothstep(.024, .008, length(u - vec2(.697, .097))) * .9;
    vec3 rays = main_ * (.72 + .28 * sin((u.y * 60. + u.x * 22.) * (1. - tail * .25)));
    return vec4(mix(rays, c, body), max(body, thin * .82));
  }

  void main(){
    vec2 p = vec2((vUv.x * 2. - 1.) * aspect, vUv.y);
    float pixel = fwidth(p.y);
    float near = line(p.x, 0.);
    float back = line(p.x, 1.);

    // The empty part, with a breath of light over the water.
    vec3 color = vec3(.043, .043, .071);
    color += vec3(.10, .15, .30) * exp(-max(p.y - near, 0.) * 11.) * .55 * smoothstep(0., .08, full);

    float under = max(near - p.y, 0.);
    // Everything behind moving water wavers. A touch pushes it aside.
    vec2 q = p + (vec2(cloud(p * 3.1 + time * .13), cloud(p * 3.1 - time * .11 + 5.)) - .5) * .11;
    float ring = 0.;
    for (int i = 0; i < ${DROPS}; i++) {
      float age = time - drops[i].z;
      if (age > 2.5) continue;
      vec2 away = p - drops[i].xy;
      float d = length(away);
      float r = d - age * .26;
      float wave = exp(-age * 2.) * exp(-r * r * 260.) * cos(r * 60.);
      q += away / max(d, .01) * wave * .03;
      ring += wave;
    }

    // Two waters: the full-price one below is green, and they mix a little where they meet.
    float edge = low + (cloud(vec2(q.x * 3.4 + time * .1, time * .09)) - .5) * .032;
    float blue = smoothstep(-.022, .026, q.y - edge);
    float down = under / max(full, .25);
    vec3 top = mix(vec3(.13, .78, .57), vec3(.27, .47, 1.), blue);
    vec3 deep = mix(vec3(.004, .27, .22), vec3(.055, .05, .36), blue);
    vec3 body = mix(top, deep, 1. - exp(-(under * 1.55 + down * .55)));
    // Clouds of slightly clearer and darker water.
    body *= .82 + .36 * cloud(q * vec2(2.6, 1.7) + vec2(time * .05, -time * .035));

    // Light that falls in from above in slanted, drifting shafts.
    float slant = q.x + q.y * .34;
    float shaft = cloud(vec2(slant * 5.2 + time * .10, time * .13)) * cloud(vec2(slant * 11. - time * .15, 3. + time * .07));
    shaft = smoothstep(.2, .52, shaft) * exp(-under * 2.);
    vec3 warm = mix(vec3(.55, 1., .82), vec3(.62, .82, 1.), blue);
    body += warm * shaft * .42;
    // The dancing net, strongest just under the surface.
    float web = net(vec2(q.x * 1.05 + q.y * .22, q.y * .62));
    body += warm * web * (.34 * exp(-under * 2.8) + .045);
    // The thin seam between the two waters catches light too.
    body += vec3(.45, .95, .9) * exp(-pow((q.y - edge) / .016, 2.)) * .10 * smoothstep(0., .03, low) * smoothstep(0., .03, full - low);
    body += warm * ring * .22;

    for (int i = 0; i < ${FISH}; i++) {
      vec4 one = fish[i];
      vec2 u = (p + (q - p) * .25 - one.xy) / one.z;
      if (abs(u.x) > 1.5 || abs(u.y) > 1.) continue;
      // Seen from the front while it turns, so it looks short for a moment.
      float turn = one.w;
      u.x /= (turn < 0. ? -1. : 1.) * max(abs(turn), .22);
      if (abs(u.x) > 1.3) continue;
      vec4 seen = oneFish(u, swim[i].x, 1.2 * pixel / one.z, mod(float(i), 2.));
      float light = .66 + .5 * exp(-under * 1.3) + web * .5 * exp(-under * 1.6) + shaft * .2;
      // The further back, the more water lies in between.
      vec3 through = mix(seen.rgb * light * mix(vec3(.74, 1., .93), vec3(.86, .92, 1.08), blue), body, .04 + swim[i].y * .3);
      body = mix(body, through, seen.a);
    }

    // Bubbles: a bright rim, and one spark where the light comes from.
    for (int i = 0; i < ${BUBBLES}; i++) {
      vec3 b = bubbles[i];
      if (b.z <= 0.) continue;
      vec2 o = (p - b.xy) / b.z;
      float d = length(o);
      if (d > 1.15 || b.y > near - b.z) continue;
      float soft = pixel / b.z;
      float inside = smoothstep(1. + soft, 1. - soft, d);
      float light = .5 + .5 * dot(o, vec2(-.5, .7));
      body = mix(body, body * 1.12 + .02, inside);
      body += warm * inside * (smoothstep(.62, .98, d) * (.12 + .4 * light) + smoothstep(.3, 0., length(o - vec2(-.36, .42))) * .8);
    }

    // The strip of surface between the far and the near waterline.
    float strip = smoothstep(back + pixel, back - pixel, p.y);
    float across = clamp((p.y - near) / max(back - near, .002), 0., 1.);
    float glint = cloud(vec2(p.x * 9. + time * .5, across * 1.6 - time * .4));
    vec3 skin = mix(top * .62, top * .95 + .10, across) + vec3(.75, .88, 1.) * smoothstep(.52, .8, glint) * .55;
    float wet = smoothstep(0., .02, full);
    color = mix(color, skin, strip * wet);
    color = mix(color, body, smoothstep(near + pixel, near - pixel, p.y) * wet);
    // Where the water clings to the glass.
    float cling = p.y - near;
    color += vec3(.8, .92, 1.) * exp(-pow(cling / .0022, 2.)) * (.35 + .4 * noise(vec2(p.x * 6. + time * .4, 2.))) * wet;
    color += warm * exp(-max(-cling, 0.) * 70.) * step(cling, 0.) * .16 * wet;

    // The glass is round at the sides and lets a little less through there.
    float side = abs(vUv.x * 2. - 1.);
    color *= 1. - .30 * pow(side, 7.);
    // Fine grain, or the slow gradients would show steps.
    color += (hash(gl_FragCoord.xy + fract(time)) - .5) / 160.;
    gl_FragColor = vec4(max(color, 0.), 1.);
  }`;

const createTank: SceneFactory<TankLive> = async (canvas, live) => {
  // Without a graphics card the processor would have to draw this, and the whole page would stall. The still tank stays then.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, failIfMajorPerformanceCaveat: true });
  // Soft water gains nothing from more pixels than this, and it would only cost battery.
  let sharp = Math.min(devicePixelRatio, 1.5);
  let slow = 0;
  let box = [1, 1];
  renderer.setPixelRatio(sharp);
  const drops = Array.from({ length: DROPS }, () => new THREE.Vector3(0, 0, -100));
  const bubbles = Array.from({ length: BUBBLES }, () => new THREE.Vector3(0, 0, 0));
  const fish = Array.from({ length: FISH }, () => new THREE.Vector4(9, 0.4, 0.07, 1));
  const swim = Array.from({ length: FISH }, () => new THREE.Vector2(0, 0));
  // Where each one is heading, and how hard it swims.
  const minds = Array.from({ length: FISH }, (_, i) => ({ way: i % 3 === 1 ? -1 : 1, pace: 0.075 + ((i * 7) % 5) * 0.012, hurry: 0, seat: ((i * 0.381) % 1) * 0.86 + 0.07, here: false, y: 0.4 }));
  const uniforms = {
    fish: { value: fish }, swim: { value: swim },
    aspect: { value: 0.5 }, time: { value: 0 }, full: { value: 0 }, low: { value: 0 }, tilt: { value: 0 }, stir: { value: 0 },
    drops: { value: drops }, bubbles: { value: bubbles },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: fragment,
  });
  const quad = new THREE.PlaneGeometry(2, 2);
  const scene = new THREE.Scene().add(new THREE.Mesh(quad, material));
  const camera = new THREE.Camera();

  let speed = 0;
  let lowSpeed = 0;
  let lean = 0;
  let touched = live.touch;
  let next = 0;

  return {
    resize(width, height) {
      box = [width, height];
      renderer.setSize(width, height, false);
      uniforms.aspect.value = width / height / 2;
    },
    frame(time, delta) {
      const { aspect, full, low, tilt, stir } = uniforms;
      uniforms.time.value = time;
      // A card that cannot keep up gets fewer pixels to draw.
      slow = Math.max(0, slow + (delta > 0.032 ? 1 : -0.5));
      if (slow > 24 && sharp > 0.5) {
        slow = 0;
        sharp = Math.max(0.5, sharp * 0.65);
        renderer.setPixelRatio(sharp);
        renderer.setSize(box[0], box[1], false);
      }
      // Water has weight: it runs past its level a little and settles.
      speed += ((live.full - full.value) * 16 - speed * 5.2) * delta;
      full.value = Math.max(0, full.value + speed * delta);
      lowSpeed += ((live.low - low.value) * 12 - lowSpeed * 5.6) * delta;
      low.value += lowSpeed * delta;
      lean += (-tilt.value * 46 - lean * 1.5 + speed * 1.1 * Math.sin(time * 6)) * delta;
      tilt.value += lean * delta;
      stir.value += (Math.min(1, Math.abs(speed) * 2.4) - stir.value) * Math.min(1, delta * 3);

      if (live.touch !== touched) {
        touched = live.touch;
        drops[next].set((live.x * 2 - 1) * aspect.value, live.y, time);
        next = (next + 1) % DROPS;
        // A hand on the glass scares those close by.
        const hand = (live.x * 2 - 1) * aspect.value;
        minds.forEach((m, i) => {
          if (Math.hypot(fish[i].x - hand, fish[i].y - live.y) > 0.17) return;
          m.way = fish[i].x > hand ? 1 : -1;
          m.hurry = 1.3;
        });
      }
      bubbles.forEach((b, i) => {
        const life = (time * (0.05 + (i % 4) * 0.016) + i * 0.377) % 1;
        const wide = aspect.value * 0.86;
        b.set(Math.sin(i * 2.4) * wide + Math.sin(time * 1.9 + i * 2) * 0.009, life * full.value, full.value > 0.1 ? (0.0035 + (i % 5) * 0.0022) * (0.7 + life * 0.5) : 0);
      });
      minds.forEach((m, i) => {
        const at = fish[i];
        const wide = aspect.value;
        const size = 0.036 + ((i * 5) % 6) * 0.0044;
        const out = wide + size * 1.6;
        const wanted = i < live.fish && full.value > 0.3;
        if (wanted && !m.here) {
          // It comes in from the side it swims away from.
          m.here = true;
          at.x = -m.way * (out + 0.05 + i * 0.09);
          at.w = m.way;
          m.y = 0;
        }
        if (!m.here) return void at.set(9, 0, size, at.w);
        if (!wanted) m.hurry = Math.max(m.hurry, 1);
        else if (at.x * m.way > wide - size * 1.5) m.way = -m.way;
        if (!wanted && Math.abs(at.x) > out) return void (m.here = false);

        m.hurry *= Math.exp(-delta * 0.9);
        // Turning takes a moment, and it slows down meanwhile.
        at.w += Math.max(-1, Math.min(1, (m.way - at.w) * 4)) * delta * (2 + m.hurry * 2.5);
        const pace = (m.pace + 0.018 * Math.sin(time * 0.7 + i * 2)) * (1 + m.hurry * 3.2);
        at.x += at.w * pace * delta;
        // The figure stands in the middle, so they keep above or below it.
        const above = i % 2 === 1 && full.value > 0.76;
        const [from, to] = above ? [0.66, full.value - 0.07] : [0.08, Math.min(0.36, full.value - 0.1)];
        const goal = from + m.seat * (to - from) + Math.sin(time * 0.5 + i * 1.9) * 0.014;
        m.y = m.y ? m.y + (goal - m.y) * Math.min(1, delta * 0.9) : goal;
        at.y = Math.min(m.y, full.value - size * 0.9);
        at.z = size;
        swim[i].set(swim[i].x + delta * (6.5 + pace * 34), ((i * 2) % 5) / 5);
      });
      renderer.render(scene, camera);
    },
    dispose() {
      [material, quad, renderer].forEach((d) => d.dispose());
    },
  };
};

export default createTank;

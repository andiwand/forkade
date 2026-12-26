// How a realm is drawn. The scene is the same one, but each style makes a different picture of it: a
// comic, a painting, a lit-up grid, an old console. It runs right after the scene, so the glow comes on top.
import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import type { Style } from '../../../shared/realms.ts';

const HEAD = /* glsl */ `
  uniform sampler2D pic; uniform sampler2D deep; uniform vec2 size; uniform vec2 lens; uniform float dpr;
  varying vec2 at;
  // One over the distance is flat on every flat surface, so what bends here is an edge.
  float inv(vec2 p) { float d = texture2D(deep, p).x; float z = d * 2. - 1.; return (lens.y + lens.x - z * (lens.y - lens.x)) / (2. * lens.x * lens.y); }
  float edge(vec2 p, float w) {
    vec2 s = w / size; float c = inv(p);
    float x = abs(inv(p + vec2(s.x, 0.)) + inv(p - vec2(s.x, 0.)) - 2. * c), y = abs(inv(p + vec2(0., s.y)) + inv(p - vec2(0., s.y)) - 2. * c);
    return max(x, y) / c;
  }
  float luma(vec3 c) { return dot(c, vec3(.3, .59, .11)); }
  vec3 eye(vec3 c) { return sqrt(max(c, 0.)); }
`;
const LOOKS: Record<Exclude<Style, 'soft'>, string> = {
  // A comic: dark outlines, few steps of light, strokes in the shadows.
  ink: /* glsl */ `
    vec3 c = eye(texture2D(pic, at).rgb);
    // Finer steps in the dark, so that a night doesn't drown.
    float l = max(luma(c), .001), n = pow(l, .6) * 6.;
    float step5 = pow((floor(n) + smoothstep(.4, .6, fract(n)) + .12) / 6., 1. / .6);
    vec3 o = mix(c, c * step5 / l, .85);
    o = mix(vec3(luma(o)), o, 1.18);
    float d = 1. / inv(at);
    vec2 px = at * size / dpr;
    float stroke = smoothstep(.25, .75, abs(fract((px.x + px.y) / 6.) - .5) * 2.);
    if (d < lens.y * .5) o *= 1. - .3 * stroke * smoothstep(.36, .2, l) * smoothstep(.04, .14, l);
    float line = smoothstep(.018, .05, edge(at, 1.1 * dpr)) * smoothstep(110., 45., d);
    o = mix(o, vec3(.07, .06, .11), line * .92);
    return o * o;`,
  // A painting: every spot takes the calmest of the four corners around it, which leaves strokes.
  paint: /* glsl */ `
    vec2 s = 1.35 * dpr / size; vec3 best = vec3(0.); float calm = 1e9;
    for (int q = 0; q < 4; q++) {
      vec2 k = vec2(q == 0 || q == 3 ? -1. : 1., q < 2 ? -1. : 1.); vec3 m = vec3(0.), v = vec3(0.);
      for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) { vec3 c = eye(texture2D(pic, at + k * vec2(float(i), float(j)) * s).rgb); m += c; v += c * c; }
      m /= 16.; v = abs(v / 16. - m * m); float t = v.r + v.g + v.b;
      if (t < calm) { calm = t; best = m; }
    }
    vec2 px = at * size / dpr;
    float weave = sin(px.x * 1.9) * sin(px.y * 1.9) * .012;
    best = mix(vec3(luma(best)), best, 1.15) + weave;
    vec2 e = at - .5; best *= 1. - dot(e, e) * .45;
    return best * best;`,
  // A machine's dream: dark surfaces with shining edges.
  grid: /* glsl */ `
    vec3 c = texture2D(pic, at).rgb; float d = 1. / inv(at);
    float line = smoothstep(.012, .05, edge(at, 1. * dpr)) * smoothstep(120., 30., d);
    vec3 own = c / max(max(c.r, max(c.g, c.b)), .05);
    vec3 tint = mix(vec3(.0, .85, 1.), vec3(1., .16, .6), smoothstep(.25, .8, at.y));
    vec3 o = c * .55 + mix(tint, own, .45) * line * 1.25;
    o *= .94 + .06 * sin(at.y * size.y / dpr * 2.1);
    return o;`,
  // An old console: pixels that one can see, with few colours. Small enough for faces and little things.
  pixel: /* glsl */ `
    float w = max(2., floor(1.6 * dpr + .5)); vec2 cell = floor(at * size / w); vec2 p = (cell + .5) * w / size;
    vec2 q = w * .25 / size;
    vec3 c = eye((texture2D(pic, p + q).rgb + texture2D(pic, p - q).rgb + texture2D(pic, p + vec2(q.x, -q.y)).rgb + texture2D(pic, p + vec2(-q.x, q.y)).rgb) * .25);
    float bayer = mod(cell.x, 2.) * .5 + mod(cell.y, 2.) * .75; bayer = mod(bayer, 1.) - .375;
    c = floor(c * 22. + .5 + bayer * .5) / 22.;
    float line = smoothstep(.03, .07, edge(p, w));
    c *= 1. - line * .5;
    return c * c;`,
};

export class StylePass extends Pass {
  private quads = new Map<Style, FullScreenQuad>();
  private uniforms = {
    pic: { value: null as THREE.Texture | null },
    deep: { value: null as THREE.Texture | null },
    size: { value: new THREE.Vector2() },
    lens: { value: new THREE.Vector2() },
    dpr: { value: 1 },
  };
  private camera: THREE.PerspectiveCamera;
  private style: Style = 'soft';

  constructor(camera: THREE.PerspectiveCamera) {
    super();
    this.camera = camera;
    this.enabled = false;
  }

  set(style: Style, on: boolean) {
    this.style = style;
    this.enabled = on && style !== 'soft';
  }

  private quad(style: Exclude<Style, 'soft'>): FullScreenQuad {
    let q = this.quads.get(style);
    if (!q) {
      q = new FullScreenQuad(
        new THREE.ShaderMaterial({
          uniforms: this.uniforms,
          depthTest: false,
          depthWrite: false,
          vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }',
          fragmentShader:
            HEAD +
            'vec3 draw() {' +
            LOOKS[style] +
            '}\nvoid main() { vec4 own = texture2D(pic, at); gl_FragColor = vec4(mix(draw(), own.rgb, clamp((1. - own.a) * 1.6, 0., 1.)), 1.); }',
        }),
      );
      this.quads.set(style, q);
    }
    return q;
  }

  override render(r: THREE.WebGLRenderer, to: THREE.WebGLRenderTarget, from: THREE.WebGLRenderTarget) {
    if (this.style === 'soft') return;
    const u = this.uniforms;
    u.pic.value = from.texture;
    u.deep.value = from.depthTexture;
    u.size.value.set(from.width, from.height);
    u.lens.value.set(this.camera.near, this.camera.far);
    u.dpr.value = r.getPixelRatio();
    r.setRenderTarget(this.renderToScreen ? null : to);
    this.quad(this.style).render(r);
  }

  override dispose() {
    for (const q of this.quads.values()) {
      (q.material as THREE.Material).dispose();
      q.dispose();
    }
  }
}

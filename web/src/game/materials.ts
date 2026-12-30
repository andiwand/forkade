// The few materials everything shares, and the patterns, drawn on a canvas.
import * as THREE from 'three';

const patterns = new Map<string, THREE.Texture | null>();
const materials = new Map<string, THREE.Material>();

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

/** Light grey pictures: the colour of the thing is multiplied with them. metres is the size of one repeat. */
function pattern(name: string): THREE.Texture | null {
  const known = patterns.get(name);
  if (known !== undefined) return known;
  const [c, g] = canvas(256, 256);
  let metres = 2;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const grey = (v: number) => 'rgb(' + [v, v, v].map((x) => Math.round(x * 255)).join() + ')';
  g.fillStyle = grey(0.96);
  g.fillRect(0, 0, 256, 256);
  if (name === 'checker') {
    g.fillStyle = grey(0.88);
    g.fillRect(0, 0, 128, 128);
    g.fillRect(128, 128, 128, 128);
    metres = 2.6;
  } else if (name === 'tiles') {
    for (let x = 0; x < 4; x++)
      for (let y = 0; y < 4; y++) {
        g.fillStyle = grey(0.9 + rnd() * 0.1);
        g.fillRect(x * 64 + 1.5, y * 64 + 1.5, 61, 61);
      }
    g.strokeStyle = grey(0.78);
    g.lineWidth = 3;
    for (let i = 0; i <= 4; i++) {
      g.strokeRect(i * 64, -4, 64, 264);
      g.strokeRect(-4, i * 64, 264, 64);
    }
    metres = 4;
  } else if (name === 'planks') {
    for (let y = 0; y < 8; y++) {
      const cut = rnd() * 256;
      g.fillStyle = grey(0.86 + rnd() * 0.12);
      g.fillRect(0, y * 32, 256, 31);
      g.fillStyle = grey(0.86 + rnd() * 0.12);
      g.fillRect(cut, y * 32, 256 - cut, 31);
      g.fillStyle = grey(0.66);
      g.fillRect(0, y * 32 + 30.5, 256, 1.5);
      g.fillRect(cut, y * 32, 1.5, 32);
    }
    metres = 2.4;
  } else if (name === 'bricks') {
    g.fillStyle = grey(0.72);
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++)
      for (let x = -1; x < 4; x++) {
        g.fillStyle = grey(0.86 + rnd() * 0.13);
        g.fillRect(x * 64 + (y % 2) * 32 + 2, y * 32 + 2, 60, 28);
      }
    metres = 1.8;
  } else if (name === 'grass') {
    for (let i = 0; i < 900; i++) {
      g.fillStyle = grey(0.84 + rnd() * 0.18);
      g.fillRect(rnd() * 256, rnd() * 256, 3 + rnd() * 5, 3 + rnd() * 5);
    }
    metres = 7;
  } else if (name === 'grid') {
    g.fillStyle = grey(0.8);
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = grey(1);
    g.fillRect(0, 0, 256, 3);
    g.fillRect(0, 0, 3, 256);
    metres = 2;
  } else if (name === 'stripes') {
    g.fillStyle = grey(0.87);
    g.fillRect(0, 0, 256, 128);
    metres = 2;
  } else if (name === 'dots') {
    g.fillStyle = grey(0.8);
    for (const [x, y] of [
      [64, 64],
      [192, 192],
    ]) {
      g.beginPath();
      g.arc(x!, y!, 30, 0, 7);
      g.fill();
    }
    metres = 1;
  } else if (name === 'craters') {
    for (let i = 0; i < 500; i++) {
      g.fillStyle = grey(0.88 + rnd() * 0.12);
      g.fillRect(rnd() * 256, rnd() * 256, 2 + rnd() * 4, 2 + rnd() * 4);
    }
    // Lit from one side, like the hollows that they are.
    for (let i = 0; i < 9; i++) {
      const [x, y, r] = [40 + rnd() * 176, 40 + rnd() * 176, 7 + rnd() ** 2 * 26];
      for (const [d, v] of [
        [-0.12, 1],
        [0.1, 0.74],
        [0, 0.86],
      ] as const) {
        g.fillStyle = grey(v);
        g.beginPath();
        g.arc(x + d * r, y + d * r, d ? r : r * 0.86, 0, 7);
        g.fill();
      }
    }
    metres = 17;
  } else if (name === 'carpet') {
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = grey(0.82 + rnd() * 0.18);
      g.fillRect(rnd() * 256, rnd() * 256, 2, 2);
    }
    metres = 2;
  } else {
    patterns.set(name, null);
    return null;
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / metres, 1 / metres);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  patterns.set(name, t);
  return t;
}

/** What is drawn instead of a material while one sees through it. */
const thin = new WeakMap<THREE.Material, THREE.Material>();
/** Lets one see through everything in a group, or draws it as usual again. */
export function faint(group: THREE.Object3D, on: boolean) {
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return;
    if (!on) {
      if (o.userData.full) o.material = o.userData.full;
      o.userData.full = null;
      return;
    }
    if (o.userData.full) return;
    const full = (o.userData.own ?? o.material) as THREE.Material;
    o.userData.own = null;
    let m = thin.get(full);
    if (!m) {
      m = full.clone();
      m.onBeforeCompile = full.onBeforeCompile;
      Object.assign(m, { transparent: true, opacity: full.opacity * 0.2 });
      if (grey && full.userData.greys) greyOf(m);
      thin.set(full, m);
    }
    o.userData.full = full;
    o.material = m;
  });
}

/** Draws everything in a group white for a moment, but not what one sees through. */
export function flash(group: THREE.Object3D, on: boolean, not?: THREE.Object3D | null) {
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o === not) return;
    if (on && !o.userData.full) {
      o.userData.own = o.material;
      o.material = material('flash');
    } else if (!on && o.userData.own) {
      o.material = o.userData.own;
      o.userData.own = null;
    }
  });
}

/** For a world without colour, see grey.ts: how much each place has, where the picture of it lies, and what the rest has. */
export const GREY = {
  greyMap: { value: null as THREE.DataTexture | null },
  greyBox: { value: new THREE.Vector4(0, 0, 1, 1) },
  greyRest: { value: 1 },
};
let grey = false;
/** Switches the grey world on or off for everything that is made of the usual materials. */
export function greyed(on: boolean) {
  if (on === grey) return;
  grey = on;
  for (const m of materials.values())
    if (m.userData.greys) {
      greyOf(m);
      const through = thin.get(m);
      if (through) greyOf(through);
    }
}
function greyOf(m: THREE.Material) {
  const { GREY: _, ...rest } = m.defines ?? {};
  m.defines = grey ? { ...rest, GREY: '' } : rest;
  m.needsUpdate = true;
}
function greys(s: THREE.WebGLProgramParametersWithUniforms) {
  Object.assign(s.uniforms, GREY);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n#ifdef GREY\nvarying vec3 vGrey;\n#endif').replace(
    '#include <project_vertex>',
    `#include <project_vertex>
      #ifdef GREY
      vGrey = (modelMatrix * vec4(transformed, 1.)).xyz;
      #endif`,
  );
  s.fragmentShader = s.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      #ifdef GREY
      varying vec3 vGrey; uniform sampler2D greyMap; uniform vec4 greyBox; uniform float greyRest;
      float greyEdge = 0.;
      // A wavy edge hides the cells, and the colour climbs up what is high.
      float colourAt(vec3 p) {
        vec2 q = p.xz + .5 * vec2(sin(p.z * 1.1) + .6 * sin(p.z * 2.7 + p.x * 1.3), sin(p.x * 1.2 + 1.) + .6 * sin(p.x * 2.9 - p.z * 1.1));
        vec2 uv = (q - greyBox.xy) * greyBox.zw;
        float beyond = smoothstep(0., 9., length(max(vec2(0.), abs(uv - .5) - .5) / greyBox.zw));
        vec2 t = mix(texture2D(greyMap, clamp(uv, 0., 1.)).rg, vec2(greyRest, 0.), beyond);
        float c = smoothstep(0., 1., t.r * 1.75 - .12 - clamp(p.y * .06, 0., .6));
        greyEdge = t.g * c * (1. - c) * 4.;
        return c;
      }
      #endif`,
    )
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      #ifdef GREY
      vec3 pale = mix(vec3(dot(diffuseColor.rgb, vec3(.3, .59, .11))), vec3(.47, .45, .45), .45) * .88;
      diffuseColor.rgb = mix(pale, diffuseColor.rgb, colourAt(vGrey));
      #endif`,
    )
    .replace(
      '#include <opaque_fragment>',
      `#ifdef GREY
      outgoingLight += vec3(1., .82, .5) * greyEdge * .5;
      #endif
      #include <opaque_fragment>`,
    );
}

/** own: it keeps its colours in a grey world. */
export function material(kind: string, patternName = 'none', own = false): THREE.Material {
  const key = kind + '/' + patternName + (own ? '/own' : '');
  let m = materials.get(key);
  if (m) return m;
  const map = patternName === 'none' ? null : pattern(patternName);
  const base = { vertexColors: true, ...(map ? { map } : {}) };
  if (kind === 'flash') m = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.45, 1.4) });
  else if (kind === 'glow') m = new THREE.MeshBasicMaterial({ ...base, color: new THREE.Color(1.7, 1.7, 1.7) });
  // clear is for a cockpit: one sees who is in it.
  else if (kind === 'glass' || kind === 'clear')
    m = new THREE.MeshStandardMaterial({
      ...base,
      roughness: 0.1,
      metalness: 0.1,
      transparent: true,
      opacity: kind === 'clear' ? 0.24 : 0.6,
      depthWrite: kind !== 'clear',
    });
  else if (kind === 'metal') m = new THREE.MeshStandardMaterial({ ...base, roughness: 0.32, metalness: 0.75, envMapIntensity: 1.2 });
  else if (kind === 'ghost') m = new THREE.MeshBasicMaterial({ ...base, transparent: true, opacity: 0.35, depthWrite: false });
  else if (kind === 'beam')
    m = new THREE.MeshBasicMaterial({ ...base, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
  // veil is for a big animal between somebody and their camera.
  else
    m = new THREE.MeshStandardMaterial({
      ...base,
      roughness: kind === 'char' ? 0.68 : 0.82,
      metalness: 0,
      envMapIntensity: 0.35,
      ...(kind === 'veil' && { transparent: true, opacity: 0.22 }),
    });
  if (kind === 'char')
    // A soft edge of light around characters, as strong as the light of the place, so they stand out.
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `float rim = 1. - saturate(dot(normal, normalize(vViewPosition)));
        outgoingLight += (reflectedLight.indirectDiffuse * 1.6 + vec3(.004)) * pow(rim, 2.6);
        #include <opaque_fragment>`,
      );
    };
  if (kind === 'beam')
    // Weaker with every metre and near the eye, and soft at the edge, where one looks along its side.
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vBeam;').replace(
        '#include <project_vertex>',
        `#include <project_vertex>
          vBeam = vec2((1. + position.z / 7.5) * smoothstep(.5, 5., -mvPosition.z), abs(dot(normalize(normalMatrix * normal), normalize(mvPosition.xyz))));`,
      );
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vBeam;')
        .replace('#include <opaque_fragment>', 'outgoingLight *= .42 * vBeam.x * smoothstep(0., .8, vBeam.y);\n#include <opaque_fragment>');
    };
  if (!own && ['matte', 'metal', 'glass', 'veil'].includes(kind)) {
    m.onBeforeCompile = greys;
    m.userData.greys = true;
    if (grey) greyOf(m);
  }
  materials.set(key, m);
  return m;
}

export { canvas };

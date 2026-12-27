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

const thin = new Map<THREE.Material, THREE.Material>();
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
    const full = o.material as THREE.Material;
    let m = thin.get(full);
    if (!m) {
      m = full.clone();
      m.onBeforeCompile = full.onBeforeCompile;
      Object.assign(m, { transparent: true, opacity: full.opacity * 0.2 });
      thin.set(full, m);
    }
    o.userData.full = full;
    o.material = m;
  });
}

export function material(kind: string, patternName = 'none'): THREE.Material {
  const key = kind + '/' + patternName;
  let m = materials.get(key);
  if (m) return m;
  const map = patternName === 'none' ? null : pattern(patternName);
  const base = { vertexColors: true, ...(map ? { map } : {}) };
  if (kind === 'glow') m = new THREE.MeshBasicMaterial({ ...base, color: new THREE.Color(1.7, 1.7, 1.7) });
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
  materials.set(key, m);
  return m;
}

export { canvas };

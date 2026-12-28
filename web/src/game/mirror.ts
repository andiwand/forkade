// A mirror that shows what is in front of it. The world is drawn once more for that, so in each picture only one mirror
// does it: of several near ones each has its turn.
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

/** What is only for the eyes of the player: names, which nobody could read back to front, and the own hands. */
export const MINE = 1;
/** So near one has to be for it to go on showing the world, in metres. */
const FAR = 20;
/** Each has a picture of its own in the memory of the graphics card. */
const MOST = 4;
let wanted = true;
let now: Reflector | null = null;
const all: Reflector[] = [];
/** Those that have a picture to show. */
const drawn = new WeakSet<Reflector>();
const at = new THREE.Vector3();
const to = new THREE.Vector3();

export function mirrors(on: boolean) {
  wanted = on;
}

/** The glass, in front of -z. null: there are enough. */
export function mirror(w: number, h: number): Reflector | null {
  if (all.length >= MOST) return null;
  const m = new Reflector(new THREE.PlaneGeometry(w, h), { textureWidth: 512, textureHeight: 1024, color: 0x7b8084, multisample: 2 });
  m.rotation.y = Math.PI;
  m.visible = false;
  const draw = m.onBeforeRender;
  m.onBeforeRender = (r, scene, camera, ...rest) => {
    if (m !== now) return;
    // Only once, and not again for a mirror in the mirror.
    now = null;
    drawn.add(m);
    (m as unknown as { getReflectionCamera(c: THREE.Camera): THREE.Camera }).getReflectionCamera(camera).layers.set(0);
    draw.call(m, r, scene, camera, ...rest);
  };
  all.push(m);
  return m;
}

/** Before each picture: whose turn it is. From far away a mirror keeps what it has shown. */
export function nextMirror(camera: THREE.Camera) {
  camera.getWorldPosition(at);
  const near = wanted
    ? all.find((m) => m.getWorldPosition(to).distanceTo(at) < FAR && m.getWorldDirection(to).dot(at.clone().sub(m.getWorldPosition(new THREE.Vector3()))) > 0)
    : undefined;
  now = near ?? null;
  // It goes to the end of the line.
  if (near) all.push(...all.splice(all.indexOf(near), 1));
  for (const m of all) m.visible = wanted && (m === now || drawn.has(m));
}

export function dropMirror(m: Reflector) {
  all.splice(all.indexOf(m), 1);
  if (now === m) now = null;
  m.geometry.dispose();
  m.dispose();
}

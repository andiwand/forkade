// Small pictures of models, to choose from. Each is drawn once.
import * as THREE from 'three';
import { material } from './materials.ts';
import { model, modelDef } from './models.ts';

const SIDE = 112;
let renderer: THREE.WebGLRenderer | null = null;
const done = new Map<string, string>();

export function thumb(name: string): string {
  const def = modelDef(name);
  if (!def) return '';
  const known = done.get(name);
  if (known !== undefined && def.group !== 'own') return known;
  const r = (renderer ??= new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }));
  r.setSize(SIDE, SIDE, false);
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight('#fff0d8', 2.6);
  sun.position.set(3, 5, 4);
  scene.add(new THREE.HemisphereLight('#ffffff', '#7a5c8a', 2.1), sun);
  let url = '';
  try {
    const box = new THREE.Box3();
    for (const p of model(name)) {
      const m = new THREE.Mesh(p.geometry, material(p.kind));
      scene.add(m);
      box.expandByObject(m);
    }
    const mid = box.getCenter(new THREE.Vector3());
    const far = Math.max(0.1, box.getSize(new THREE.Vector3()).length());
    const cam = new THREE.PerspectiveCamera(26, 1, far * 0.1, far * 10);
    cam.position.copy(mid).add(new THREE.Vector3(0.55, 0.42, 0.9).normalize().multiplyScalar(far * 2.15));
    cam.lookAt(mid);
    r.render(scene, cam);
    url = r.domElement.toDataURL();
  } catch {
    // Then its name has to do.
  }
  done.set(name, url);
  return url;
}

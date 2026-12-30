// Flat paint on the front of a thing (game.sheet). The server tells the lines, and they are drawn into a picture here.
import * as THREE from 'three';
import type { SheetNews } from '../../../shared/protocol.ts';
import type { Vec3 } from '../../../shared/physics.ts';

/** Pixels on the longer side. */
const FINE = 1536;
interface Line {
  color: string | null;
  wide: number;
  at: number[];
}

export class Sheet {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private lines = new Map<number, Line>();
  private pen: CanvasRenderingContext2D;
  private map: THREE.CanvasTexture;
  /** The end of the newest line, and what was below it. */
  private end: { line: Line; x: number; y: number; w: number; h: number } | null = null;
  private below = document.createElement('canvas').getContext('2d')!;
  private size: Vec3 = [0, 0, 0];
  private scale = 1;

  constructor() {
    this.pen = document.createElement('canvas').getContext('2d')!;
    this.map = this.picture();
    const mat = new THREE.MeshStandardMaterial({ map: this.map, transparent: true, depthWrite: false, roughness: 0.85, envMapIntensity: 0.35 });
    // It lies on the thing, and must not flicker far away.
    Object.assign(mat, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateY(Math.PI), mat);
    this.mesh.receiveShadow = true;
  }

  private picture() {
    const map = new THREE.CanvasTexture(this.pen.canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    // It is sent to the graphics card again and again while somebody draws.
    map.generateMipmaps = false;
    map.minFilter = THREE.LinearFilter;
    return map;
  }

  /** As big as the front of the thing. */
  fit(size: Vec3) {
    if (size.every((v, i) => v === this.size[i])) return;
    this.size = [...size];
    const [w, h, d] = size;
    this.scale = FINE / Math.max(w, h);
    this.pen.canvas.width = Math.max(1, Math.round(w * this.scale));
    this.pen.canvas.height = Math.max(1, Math.round(h * this.scale));
    // A picture on the graphics card keeps its size, so this is a new one.
    this.map.dispose();
    this.map = this.mesh.material.map = this.picture();
    this.mesh.scale.set(w, h, 1);
    this.mesh.position.set(0, h / 2, -d / 2 - 0.004);
    this.again();
  }

  change(news: SheetNews) {
    let again = false;
    for (const [how, id, ...rest] of news as [number, number, ...(number | string | null)[]][]) {
      if (how === 0) {
        this.lines.clear();
        again = true;
      } else if (how === 3) again = this.lines.delete(id) || again;
      else if (how === 1) {
        const [color, wide, ...at] = rest as [string | null, number, ...number[]];
        const line = { color, wide, at };
        this.lines.set(id, line);
        if (!again) this.draw(line, 0);
      } else {
        const line = this.lines.get(id);
        if (!line) continue;
        const from = line.at.length;
        line.at.push(...(rest as number[]));
        if (!again) this.draw(line, from);
      }
    }
    if (again) this.again();
    this.map.needsUpdate = true;
  }

  private again() {
    this.end = null;
    this.pen.clearRect(0, 0, this.pen.canvas.width, this.pen.canvas.height);
    const newest = [...this.lines.values()].at(-1);
    for (const line of this.lines.values()) this.draw(line, 0, line === newest);
    this.map.needsUpdate = true;
  }

  /** from: where the new places begin. The bends are round, so the end of a line is only right when the next place is known.
   *  Until then it is straight, and what was below it is kept. */
  private draw(line: Line, from: number, grows = true) {
    const { color, wide, at } = line;
    const { pen, scale } = this;
    if (this.end?.line === line) this.takeBack();
    const x = (i: number) => (at[i]! + this.size[0] / 2) * scale;
    const y = (i: number) => (this.size[1] - at[i + 1]!) * scale;
    const mid = (i: number): [number, number] => [(x(i) + x(i + 2)) / 2, (y(i) + y(i + 2)) / 2];
    pen.globalCompositeOperation = color ? 'source-over' : 'destination-out';
    pen.strokeStyle = color ?? '#000000';
    pen.lineWidth = wide * scale;
    pen.lineCap = pen.lineJoin = 'round';
    pen.beginPath();
    const last = at.length - 2;
    const first = Math.max(0, from - 4);
    if (first) pen.moveTo(...mid(first));
    else {
      pen.moveTo(x(0), y(0));
      pen.lineTo(...(last ? mid(0) : ([x(0), y(0)] as const)));
    }
    // From the middle between two places to the next middle, bent towards the place between them.
    for (let i = first + 2; i < last; i += 2) pen.quadraticCurveTo(x(i), y(i), ...mid(i));
    pen.stroke();
    this.end = null;
    if (!last) return;
    if (grows) this.keep(line, mid(last - 2), [x(last), y(last)]);
    pen.beginPath();
    pen.moveTo(...mid(last - 2));
    pen.lineTo(x(last), y(last));
    pen.stroke();
  }

  /** Keeps what is around the end of a line. */
  private keep(line: Line, [ax, ay]: [number, number], [bx, by]: [number, number]) {
    const edge = (line.wide * this.scale) / 2 + 2;
    const [x, y] = [Math.floor(Math.min(ax, bx) - edge), Math.floor(Math.min(ay, by) - edge)];
    const [w, h] = [Math.ceil(Math.abs(ax - bx) + edge * 2) + 1, Math.ceil(Math.abs(ay - by) + edge * 2) + 1];
    const { canvas } = this.below;
    canvas.width = w;
    canvas.height = h;
    this.below.drawImage(this.pen.canvas, x, y, w, h, 0, 0, w, h);
    this.end = { line, x, y, w, h };
  }
  private takeBack() {
    const { x, y, w, h } = this.end!;
    this.pen.globalCompositeOperation = 'source-over';
    this.pen.clearRect(x, y, w, h);
    this.pen.drawImage(this.below.canvas, x, y);
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.map.dispose();
  }
}

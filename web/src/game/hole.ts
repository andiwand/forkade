// The view through a thing with `through`: a portal. Before each picture the world is drawn from where the camera would be if
// it had gone through, and the front of the thing shows that, exactly where it is on the screen. It costs as much as a mirror.
import * as THREE from 'three';

/** So many are drawn for one picture, the nearest first. The others keep what they have shown. */
const EACH = 2;
/** Each has a picture of its own in the memory of the graphics card. */
const MOST = 8;
const FAR = 45;
/** Its picture is a little smaller than the screen. */
const SHARP = 0.75;
let wanted = true;
const all: Hole[] = [];

export const holes = (on: boolean) => void (wanted = on);

const BACK = new THREE.Matrix4().makeRotationY(Math.PI);
const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
const view = new THREE.PerspectiveCamera();
view.matrixAutoUpdate = view.matrixWorldAutoUpdate = false;
const [eye, normal, one, place] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(1, 1, 1), new THREE.Vector3()];
const [from, to] = [new THREE.Matrix4(), new THREE.Matrix4()];
const turn = new THREE.Quaternion();
const plane = new THREE.Plane();
const [cut, q] = [new THREE.Vector4(), new THREE.Vector4()];
const screen = new THREE.Vector2();
const frustum = new THREE.Frustum();
const sphere = new THREE.Sphere();

/** The middle of the front of a thing, looking out of it along z, without its scale. */
function front(m: THREE.Matrix4, body: THREE.Object3D, size: readonly number[]) {
  m.copy(body.matrixWorld).decompose(place, turn, eye);
  place.set(0, size[1]! / 2, -size[2]! / 2).applyMatrix4(body.matrixWorld);
  return m.compose(place, turn, one).multiply(BACK);
}

export class Hole {
  private mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private target: THREE.WebGLRenderTarget | null = null;
  private out: THREE.Object3D | null = null;
  private outSize: readonly number[] = [1, 1, 1];
  private size: readonly number[] = [1, 1, 1];
  private body: THREE.Object3D;
  /** When it was drawn, to give each its turn. */
  last = 0;
  far = 0;

  /** When its thing is built anew, for example in another colour. */
  stay() {
    this.body.add(this.mesh);
  }

  constructor(body: THREE.Object3D) {
    this.body = body;
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({
        uniforms: { map: { value: null }, at: { value: new THREE.Matrix4() }, color: { value: new THREE.Color() }, seen: { value: 0 }, oval: { value: 0 } },
        vertexShader: `
          uniform mat4 at; varying vec4 spot; varying vec2 side;
          void main() { side = uv * 2.0 - 1.0; spot = at * vec4(position, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform sampler2D map; uniform vec3 color; uniform float seen; uniform float oval; varying vec4 spot; varying vec2 side;
          void main() {
            float edge = mix(max(abs(side.x), abs(side.y)), length(side), oval);
            if (edge > 1.0) discard;
            vec3 plain = color * (0.35 + 0.5 * edge);
            vec3 c = mix(plain, texture2DProj(map, spot).rgb, seen);
            gl_FragColor = vec4(mix(c, color * 1.6, smoothstep(0.9, 1.0, edge)), 1.0);
          }`,
      }),
    );
    body.add(this.mesh);
    all.push(this);
  }

  set(size: readonly number[], oval: boolean, color: string, out: THREE.Object3D, outSize: readonly number[]) {
    this.size = size;
    this.out = out;
    this.outSize = outSize;
    this.mesh.position.set(0, size[1]! / 2, -size[2]! / 2 - 0.015);
    this.mesh.rotation.y = Math.PI;
    this.mesh.scale.set(size[0]!, size[1]!, 1);
    const u = this.mesh.material.uniforms;
    u.oval!.value = oval ? 1 : 0;
    (u.color!.value as THREE.Color).set(color);
  }

  /** Whether somebody at the camera looks at its front, and how far away it is. */
  seen(camera: THREE.Camera): boolean {
    front(from, this.body, this.size);
    place.setFromMatrixPosition(from);
    normal.setFromMatrixColumn(from, 2);
    eye.setFromMatrixPosition(camera.matrixWorld).sub(place);
    this.far = eye.length();
    sphere.set(place, Math.hypot(this.size[0]!, this.size[1]!) / 2);
    return this.far < FAR && eye.dot(normal) > 0 && frustum.intersectsSphere(sphere);
  }

  hide(plain: boolean) {
    if (!plain) return;
    this.mesh.material.uniforms.seen!.value = 0;
    this.target?.dispose();
    this.target = null;
  }

  draw(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    if (!this.out) return;
    r.getDrawingBufferSize(screen).multiplyScalar(SHARP).round();
    this.target ??= new THREE.WebGLRenderTarget(screen.x, screen.y, { samples: 2, type: THREE.HalfFloatType });
    this.target.setSize(screen.x, screen.y);
    // In at the front of this one, out at the front of the other.
    view.matrixWorld
      .copy(front(to, this.out, this.outSize))
      .multiply(BACK)
      .multiply(front(from, this.body, this.size).invert())
      .multiply(camera.matrixWorld);
    view.matrixWorldInverse.copy(view.matrixWorld).invert();
    view.projectionMatrix.copy(camera.projectionMatrix);
    view.far = camera.far;
    view.near = camera.near;

    const u = this.mesh.material.uniforms;
    (u.at!.value as THREE.Matrix4).copy(BIAS).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse).multiply(this.mesh.matrixWorld);

    // What stands between that camera and the other front is left out: the near plane lies on it. http://www.terathon.com/lengyel/Lengyel-Oblique.pdf
    plane.setFromNormalAndCoplanarPoint(normal.setFromMatrixColumn(to, 2), place.setFromMatrixPosition(to)).applyMatrix4(view.matrixWorldInverse);
    cut.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = view.projectionMatrix.elements;
    q.set((Math.sign(cut.x) + e[8]!) / e[0]!, (Math.sign(cut.y) + e[9]!) / e[5]!, -1, (1 + e[10]!) / e[14]!);
    cut.multiplyScalar(2 / cut.dot(q));
    e[2] = cut.x;
    e[6] = cut.y;
    e[10] = cut.z + 1;
    e[14] = cut.w;
    view.projectionMatrixInverse.copy(view.projectionMatrix).invert();

    this.mesh.visible = false;
    const [old, shadows] = [r.getRenderTarget(), r.shadowMap.autoUpdate];
    r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.target);
    r.clear();
    r.render(scene, view);
    r.setRenderTarget(old);
    r.shadowMap.autoUpdate = shadows;
    this.mesh.visible = true;
    u.map!.value = this.target.texture;
    u.seen!.value = 1;
  }

  dispose() {
    all.splice(all.indexOf(this), 1);
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.target?.dispose();
  }
}

/** Before each picture. */
export function drawHoles(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  if (!all.length) return;
  for (const h of all) h.hide(!wanted);
  if (!wanted) return;
  scene.updateMatrixWorld();
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(to.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const now = performance.now();
  // Who has waited longest comes first, and the nearer one when both have.
  const list = all.slice(0, MOST).filter((h) => h.seen(camera));
  list.sort((a, b) => a.last - b.last || a.far - b.far);
  for (const h of list.slice(0, EACH)) {
    h.last = now;
    h.draw(r, scene, camera);
  }
}

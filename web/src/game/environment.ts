// What a realm looks like: sky, sun, fog, ground, sea, and what floats in the air.
import * as THREE from 'three';
import { REALMS, type Realm, type RealmId } from '../../../shared/realms.ts';
import type { WorldView } from '../../../shared/protocol.ts';
import { material } from './materials.ts';
import { box } from './models.ts';

const NOISE = `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { return noise(p) * .5 + noise(p * 2.1) * .28 + noise(p * 4.3) * .14 + noise(p * 8.7) * .08; }`;

const AIR = 420;

const from = new THREE.Color();
/** Between two states of a realm. Colours and numbers go over, everything else is as it will be. */
function between<T>(a: T, b: T, k: number): T {
  if (typeof a === 'number' && typeof b === 'number') return (a + (b - a) * k) as T;
  if (typeof a === 'string' && typeof b === 'string') return (a !== b && b[0] === '#' ? '#' + from.set(a).lerp(new THREE.Color(b), k).getHexString() : b) as T;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return b;
  if (Array.isArray(b)) return b.map((v, i) => between((a as unknown[])[i], v, k)) as T;
  return Object.fromEntries(Object.entries(b).map(([x, v]) => [x, between((a as Record<string, unknown>)[x], v, k)])) as T;
}

export class Environment {
  readonly group = new THREE.Group();
  readonly sun = new THREE.DirectionalLight();
  private hemi = new THREE.HemisphereLight();
  private sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private ground: THREE.Mesh | null = null;
  private groundKey = '';
  private water: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private air: THREE.InstancedMesh;
  private flake = new THREE.BoxGeometry(1, 1, 1);
  private pearl = new THREE.IcosahedronGeometry(0.6, 2);
  private flakes = Array.from({ length: AIR }, () => ({
    x: Math.random() * 40,
    y: Math.random() * 16,
    z: Math.random() * 40,
    s: Math.random(),
    t: Math.random() * 9,
  }));
  private pmrem: THREE.PMREMGenerator;
  private envMap: THREE.WebGLRenderTarget | null = null;
  private envKey = '';
  private envAt = 0;
  private time = 0;
  /** What blows now, and what it is going to be. */
  private blows = new THREE.Vector3();
  wind = new THREE.Vector3();
  realm: Realm = REALMS.arcade;
  /** On its way from one light to another. */
  private fade: { a: Realm; b: Realm; t: number; secs: number } | null = null;
  private scene: THREE.Scene;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    this.scene = scene;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        uniforms: {
          top: { value: new THREE.Color() },
          bottom: { value: new THREE.Color() },
          sun: { value: new THREE.Color() },
          dir: { value: new THREE.Vector3() },
          stars: { value: 0 },
          clouds: { value: 0 },
          aurora: { value: 0 },
          colour: { value: 1 },
          time: { value: 0 },
        },
        vertexShader: `varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }`,
        fragmentShader:
          NOISE +
          `
          varying vec3 d; uniform vec3 top, bottom, sun, dir; uniform float stars, clouds, aurora, colour, time;
          void main() {
            vec3 n = normalize(d);
            float h = clamp(n.y, 0., 1.);
            vec3 c = mix(bottom, top, pow(h, .55));
            c = mix(c, bottom * .72, smoothstep(0., -.5, n.y));
            float s = max(0., dot(n, normalize(dir)));
            c += sun * (pow(s, 900.) * 3. + pow(s, 14.) * .16) * smoothstep(-.05, .05, n.y);
            if (stars > 0. && n.y > 0.) {
              vec2 q = n.xz / (n.y + .35) * 90.;
              float r = hash(floor(q));
              vec2 f = fract(q) - .5;
              c += step(.985, r) * smoothstep(.22, .0, length(f)) * (.5 + .5 * sin(time * 2. + r * 900.)) * smoothstep(.05, .4, n.y) * 1.2;
            }
            if (aurora > 0. && n.y > .03) {
              vec2 q = n.xz / (n.y + .28);
              float bend = fbm(q * .8 + time * .012) * 3.2;
              for (int i = 0; i < 2; i++) {
                float o = float(i) * 1.9;
                float line = abs(fract((q.y * .42 + q.x * .16 + bend * .34 + o) ) - .5);
                float ray = .55 + .45 * noise(vec2(q.x * 9. + bend * 4. + o * 7., time * .25));
                float veil = pow(1. - smoothstep(0., .34, line), 2.) * ray;
                vec3 tint = mix(vec3(.15, 1., .62), vec3(.55, .32, 1.), smoothstep(.1, .75, n.y + line * .7 + o * .12));
                c += tint * veil * .36 * smoothstep(.03, .22, n.y) * (1. - .4 * n.y);
              }
            }
            if (clouds > 0. && n.y > .02) {
              vec2 q = n.xz / (n.y + .18) * 1.3 + time * .006;
              float k = smoothstep(.54, .78, fbm(q));
              vec3 lit = mix(bottom, vec3(1.), .4) * (.88 + .3 * fbm(q * 2. + 3.));
              c = mix(c, lit, k * .75 * smoothstep(.02, .25, n.y));
            }
            vec3 pale = mix(vec3(dot(c, vec3(.3, .59, .11))), vec3(.62, .64, .7), .4);
            gl_FragColor = vec4(mix(pale, c, colour), 1.);
          }`,
      }),
    );
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    this.water = new THREE.Mesh(
      new THREE.PlaneGeometry(260, 260, 130, 130).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        uniforms: {
          color: { value: new THREE.Color() },
          sky: { value: new THREE.Color() },
          sun: { value: new THREE.Color() },
          dir: { value: new THREE.Vector3() },
          fogColor: { value: new THREE.Color() },
          near: { value: 1 },
          far: { value: 100 },
          waves: { value: 0 },
          time: { value: 0 },
          off: { value: new THREE.Vector2() },
          ship: { value: new THREE.Matrix4() },
          hull: { value: 0 },
        },
        vertexShader: `
          uniform float waves, time; uniform vec2 off; varying vec3 w; varying float h;
          float wave(vec2 p) {
            return sin(p.y * .21 + time * 1.1) * .55 + sin(p.x * .17 + p.y * .11 - time * .8) * .4 + sin(p.x * .43 - p.y * .31 + time * 1.7) * .18 + sin(p.x * .9 + p.y * .8 + time * 2.3) * .07;
          }
          void main() {
            vec4 p = modelMatrix * vec4(position, 1.);
            h = wave(p.xz - off);
            p.y += h * waves;
            w = p.xyz;
            gl_Position = projectionMatrix * viewMatrix * p;
          }`,
        fragmentShader: `
          uniform vec3 color, sky, sun, dir, fogColor; uniform float near, far, hull; uniform mat4 ship; varying vec3 w; varying float h;
          void main() {
            if (hull > 0.) {
              // No sea inside of a ship. The same curves as in loft.ts.
              vec3 s = (ship * vec4(w, 1.)).xyz;
              float t = abs(s.z) / 9.5, low = 2.2 * pow(t, 5.), k = (s.y - low) / (2.4 + .9 * pow(t, 3.5) - low);
              if (t < 1. && k > 0. && k < 1. && abs(s.x) < 3.2 * (1. - pow(t, 4.)) * pow(k, .3) - .06) discard;
            }
            vec3 n = normalize(cross(dFdx(w), dFdy(w)));
            vec3 v = normalize(cameraPosition - w);
            float f = pow(1. - max(0., dot(n, v)), 3.);
            vec3 c = color * (.55 + .6 * max(0., dot(n, normalize(dir))));
            c = mix(c, sky, f * .6);
            c += sun * pow(max(0., dot(reflect(-v, n), normalize(dir))), 60.) * .5;
            c = mix(c, vec3(.92, .97, 1.), smoothstep(.72, 1.05, h) * .55);
            c = mix(c, fogColor, smoothstep(near, far, distance(cameraPosition, w)));
            gl_FragColor = vec4(c, 1.);
          }`,
      }),
    );
    this.water.frustumCulled = false;
    this.air = new THREE.InstancedMesh(this.flake, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false }), AIR);
    this.air.frustumCulled = false;
    const s = this.sun.shadow;
    this.sun.castShadow = true;
    s.mapSize.set(2048, 2048);
    s.camera.near = 1;
    s.camera.far = 90;
    s.bias = -0.0004;
    s.normalBias = 0.035;
    s.radius = 3;
    this.group.add(this.sky, this.water, this.air, this.hemi, this.sun, this.sun.target);
    scene.add(this.group);
    this.set('arcade', {}, true);
  }

  /** atOnce: also when it should go over slowly, for who has just come. */
  set(id: RealmId, w: WorldView, atOnce = false) {
    const base = REALMS[id] as Realm;
    const r: Realm = {
      ...base,
      sky: { ...base.sky, ...w.sky },
      fog: { ...base.fog, ...w.fog },
      sun: { ...base.sun, ...w.sun },
      ambient: { ...base.ambient, ...w.ambient },
      ground: { ...base.ground, ...w.ground },
      water: { ...base.water, ...w.water },
      air: w.air ?? base.air,
      exposure: w.exposure ?? base.exposure,
      style: w.style ?? base.style,
    };
    const same = JSON.stringify(r) === JSON.stringify(this.fade?.b ?? this.realm);
    if (same && !atOnce) return;
    this.fade = w.fade && !atOnce ? { a: this.realm, b: r, t: 0, secs: w.fade } : null;
    this.show(this.fade ? between(this.fade.a, r, 0) : r);
  }

  private show(r: Realm) {
    this.realm = r;
    this.scene.fog = new THREE.Fog(r.fog.color, r.fog.near, r.fog.far);
    this.sun.color.set(r.sun.color);
    this.sun.intensity = r.sun.intensity;
    this.hemi.color.set(r.ambient.sky);
    this.hemi.groundColor.set(r.ambient.ground);
    this.hemi.intensity = r.ambient.intensity;
    const u = this.sky.material.uniforms;
    // The horizon has the colour of the fog, so that the ground goes over into it.
    u.top!.value.set(r.sky.top);
    u.bottom!.value.set(r.sky.bottom).lerp(new THREE.Color(r.fog.color), 0.5);
    u.sun!.value.set(r.sun.color).multiplyScalar(Math.min(1, r.sun.intensity / 2));
    u.dir!.value.set(...r.sun.dir);
    u.stars!.value = r.sky.stars ? 1 : 0;
    u.clouds!.value = r.sky.clouds ? 1 : 0;
    u.aurora!.value = r.sky.aurora ? 1 : 0;
    const q = this.water.material.uniforms;
    q.color!.value.set(r.water.color);
    q.sky!.value.set(r.sky.bottom);
    q.sun!.value.set(r.sun.color);
    q.dir!.value.set(...r.sun.dir);
    q.fogColor!.value.set(r.fog.color);
    q.near!.value = r.fog.near;
    q.far!.value = r.fog.far;
    q.waves!.value = r.water.waves;
    this.water.visible = r.water.on;
    const key = r.ground.color + r.ground.pattern;
    if (this.ground && key !== this.groundKey && this.groundKey.slice(7) === r.ground.pattern) {
      // Only another color, as in each step of a sunset.
      const c = new THREE.Color(r.ground.color);
      const all = this.ground.geometry.getAttribute('color');
      for (let i = 0; i < all.count; i++) all.setXYZ(i, c.r, c.g, c.b);
      all.needsUpdate = true;
      this.groundKey = key;
    } else if (key !== this.groundKey) {
      this.groundKey = key;
      if (this.ground) {
        this.ground.removeFromParent();
        this.ground.geometry.dispose();
      }
      this.ground = new THREE.Mesh(box([400, 0.1, 400], r.ground.color, false), material('matte', r.ground.pattern));
      this.ground.position.y = -0.112;
      this.ground.receiveShadow = true;
      this.group.add(this.ground);
    }
    this.ground!.visible = r.ground.on;
    this.airLook(r.air);
    // What shines back from metal is a picture of its own, which takes too long for every step of a sunset.
    const sky = JSON.stringify([r.sky, r.sun.color, r.fog.color]);
    if (sky !== this.envKey && (!this.fade || this.time - this.envAt > 3)) {
      this.envAt = this.time;
      this.envKey = sky;
      const s = new THREE.Scene();
      s.add(this.sky);
      this.envMap?.dispose();
      this.envMap = this.pmrem.fromScene(s, 0, 0.1, 10);
      this.group.add(this.sky);
      this.scene.environment = this.envMap.texture;
    }
  }

  shadows(how: 'off' | 'simple' | 'fine') {
    const s = this.sun.shadow;
    const size = how === 'fine' ? 2048 : 1024;
    this.sun.castShadow = how !== 'off';
    if (s.mapSize.x === size) return;
    s.mapSize.set(size, size);
    s.map?.dispose();
    s.map = null;
  }

  private airLook(a: Realm['air']) {
    const m = this.air.material as THREE.MeshBasicMaterial;
    const [color, opacity, count] = {
      none: ['#ffffff', 0, 0],
      dust: ['#fff0d0', 0.4, 130],
      fireflies: ['#e8ff9a', 0.9, 70],
      rain: ['#cfe3ee', 0.35, AIR],
      snow: ['#ffffff', 0.9, 320],
      leaves: ['#ffd98a', 0.9, 26],
      bubbles: ['#e6fbff', 0.5, 110],
    }[a] as [string, number, number];
    m.color.set(color);
    if (a === 'fireflies') m.color.multiplyScalar(2.4);
    m.opacity = opacity;
    this.air.count = count;
    this.air.geometry = a === 'bubbles' ? this.pearl : this.flake;
    this.air.visible = count > 0;
  }

  private fogColor = new THREE.Color();
  private paler = 1;
  /** How much colour the sky and the light have, 0 to 1. */
  colour(k: number) {
    if (k === this.paler && k === 1) return;
    this.paler = k;
    const { fog, sun, ambient } = this.realm;
    this.sky.material.uniforms.colour!.value = k;
    this.pale(this.scene.fog!.color, fog.color, k);
    this.pale(this.hemi.color, ambient.sky, k);
    this.pale(this.hemi.groundColor, ambient.ground, k);
    this.pale(this.sun.color, sun.color, k);
    this.sun.intensity = sun.intensity * (0.7 + 0.3 * k);
  }
  private pale(c: THREE.Color, hex: string, k: number) {
    const own = this.fogColor.set(hex);
    const l = own.r * 0.3 + own.g * 0.59 + own.b * 0.11;
    c.setRGB(l * 0.93, l * 0.94, l).lerp(own, k);
  }

  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();

  /** The ship that keeps the sea out, or nothing. */
  ship(o: THREE.Object3D | null) {
    const w = this.water.material.uniforms;
    w.hull!.value = o ? 1 : 0;
    if (o) (w.ship!.value as THREE.Matrix4).copy(o.matrixWorld).invert();
  }

  update(dt: number, focus: THREE.Vector3, camera: THREE.Camera, wide: number) {
    this.time += dt;
    const f = this.fade;
    if (f) {
      f.t += dt;
      if (f.t >= f.secs) this.fade = null;
      this.show(this.fade ? between(f.a, f.b, f.t / f.secs) : f.b);
    }
    this.sky.material.uniforms.time!.value = this.time;
    const w = this.water.material.uniforms;
    w.time!.value = this.time;
    w.off!.value.y = (w.off!.value.y + dt * this.realm.water.flow) % 10000;
    this.water.position.set(Math.round(camera.position.x / 2) * 2, this.realm.water.level, Math.round(camera.position.z / 2) * 2);
    // The shadows cover what is near, in whole pixels so that edges don't crawl.
    const c = this.sun.shadow.camera;
    if (c.right !== wide) {
      c.left = c.bottom = -wide;
      c.right = c.top = wide;
      c.updateProjectionMatrix();
    }
    const g = ((wide * 2) / this.sun.shadow.mapSize.x) * 8;
    const x = Math.round(focus.x / g) * g;
    const z = Math.round(focus.z / g) * g;
    this.sun.target.position.set(x, 0, z);
    this.sun.position
      .set(...this.realm.sun.dir)
      .normalize()
      .multiplyScalar(45)
      .add(this.sun.target.position);
    const kind = this.realm.air;
    this.blows.lerp(this.wind, 1 - Math.exp(-dt));
    for (let i = 0; i < this.air.count; i++) {
      const f = this.flakes[i]!;
      const t = this.time * (0.3 + f.s) + f.t;
      f.x = (f.x + this.blows.x * dt * (0.6 + f.s * 0.4)) % 40;
      f.z = (f.z + this.blows.z * dt * (0.6 + f.s * 0.4)) % 40;
      if (kind === 'rain') f.y -= dt * 17;
      else if (kind === 'snow') f.y -= dt * (1.1 + f.s);
      else if (kind === 'leaves') f.y -= dt * (0.4 + f.s * 0.5);
      else if (kind === 'bubbles') f.y += dt * (0.9 + f.s);
      const at = (v: number, o: number) => ((((v - o) % 40) + 40) % 40) - 20 + o;
      const drift = kind === 'rain' ? 0 : 0.8;
      const low = kind === 'fireflies' ? 5 : 16;
      const y = ((f.y % low) + low) % low;
      this.p.set(
        at(f.x + Math.sin(t) * drift, camera.position.x),
        y + (kind === 'rain' ? -1 : 0.2) + Math.sin(t * 1.7) * drift * 0.4,
        at(f.z + Math.cos(t * 0.8) * drift, camera.position.z),
      );
      const k =
        kind === 'rain'
          ? 1
          : kind === 'fireflies'
            ? 0.055 * Math.max(0, Math.sin(t * 2.3) + 0.35)
            : kind === 'dust'
              ? 0.02 + f.s * 0.015
              : kind === 'leaves'
                ? 0.13
                : kind === 'bubbles'
                  ? 0.03 + f.s * 0.06
                  : 0.05;
      if (kind === 'rain') this.s.set(0.012, 0.55, 0.012);
      else this.s.set(k, kind === 'leaves' ? 0.015 : k, k);
      this.q.setFromEuler(kind === 'rain' ? this.e.set(0.1, 0, 0.12) : this.e.set(t, t * 0.7, 0));
      this.air.setMatrixAt(i, this.m.compose(this.p, this.q, this.s));
    }
    this.air.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.envMap?.dispose();
    this.pmrem.dispose();
  }
}

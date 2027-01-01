// Runs inside the sandbox before a game's script. It turns the engine's plain messages into the
// objects a script works with (game, players, things), and what the script changes into commands.
// The script's view is documented in games/forkade.d.ts; keep the two in step.

type Own<T> = { -readonly [K in keyof T]: T[K] };
/** The API's, because the classes here have the same name, or are behind it. */
type ApiThing = Thing;
type ApiGame = Game;
/** What a thing says about itself, and what the engine is told when it changes. */
type ThingProps = Omit<Required<ThingOptions>, 'pos' | 'size' | 'on' | 'stay' | 'emote' | 'tag' | 'data'>;
type PlayerProps = Own<
  Pick<
    Player,
    | 'team'
    | 'score'
    | 'hp'
    | 'maxHp'
    | 'alive'
    | 'speed'
    | 'jump'
    | 'grip'
    | 'frozen'
    | 'hidden'
    | 'pose'
    | 'ride'
    | 'soar'
    | 'paint'
    | 'look'
    | 'nameHidden'
    | 'glow'
    | 'scale'
    | 'ghost'
  >
>;
type Animals = Pick<Player, 'pet' | 'horse'>;
/** Somebody as the engine describes them. */
interface Row extends Partial<Animals> {
  id: number;
  name: string;
  bot: boolean;
  npc?: boolean;
  saved?: Record<string, any>;
  look: Look;
  team?: number;
  pos?: Pos;
  /** Where they stood in the lobby before. */
  at?: SpawnPoint;
}
type Patch = Record<string, unknown>;
/** The kits put the rest into the game. */
type FromKits =
  | ('horses' | 'pets' | 'round' | 'rounds' | 'live' | 'roundWins' | 'endRound' | 'inRound' | 'zone' | 'inZone' | 'shove' | 'floor' | 'shoot' | 'lose')
  | ('loseAll' | 'nextLevel' | 'race' | 'jumps' | 'topple' | 'woodSound' | 'stump' | 'cars' | 'streets' | 'lastHitter' | 'fall');
type Core = Own<Omit<ApiGame, FromKits>>;
type ActorFields =
  | ('id' | 'name' | 'isBot' | 'isNpc' | 'data' | 'saved' | 'race' | 'pos' | 'vel' | 'turn' | 'pitch' | 'onGround' | 'running' | 'crouching' | 'stunned')
  | ('busy' | 'arrived' | 'ammo' | 'weapon' | 'role' | 'input' | 'cursor' | 'tank' | 'looping');
type Order = { run?: boolean; near?: number };
type Aim = { error?: number; delay?: number };

(() => {
  // The engine's own, whatever a script does to the global one.
  const JSON = { stringify: globalThis.JSON.stringify, parse: globalThis.JSON.parse };
  const ask = globalThis.__ask!;
  delete globalThis.__ask;
  let cmds: unknown[][] = [];
  let def = null as unknown as GameDefinition;
  let inHook = 'script';
  const DEG = 180 / Math.PI;
  const cmd = (...c: unknown[]) => void cmds.push(c);
  const num = <T = number>(v: unknown, d: number | T = 0): number | T => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const vec = (v: Place): Pos => {
    if (v && (v as Thing).pos) v = (v as Thing).pos;
    if (!Array.isArray(v)) throw new TypeError('expected a position [x, y, z], got ' + JSON.stringify(v));
    if (v.length === 2) return [num(v[0]), 0, num(v[1])];
    return [num(v[0]), num(v[1]), num(v[2])];
  };

  // --- The clock of a match that has to come again in the same way ---
  const began = globalThis.__now;
  delete globalThis.__now;
  let passed = 0;
  if (began !== undefined) {
    const now = () => Math.floor(began + passed * 1000);
    globalThis.Date = class extends Date {
      static override now = now;
      constructor(...a: [number]) {
        super(...(a.length ? a : ([now()] as [number])));
      }
    } as DateConstructor;
  }

  // --- Random numbers, the same for the same seed ---
  let seed = 1;
  let huds = false;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rand = (a = 1, b?: number) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
  const randInt = (a: number, b: number) => Math.floor(rand(a, b + 1));
  const chance = (p: number) => Math.random() < p;
  const pick = <T>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)];
  const shuffle = <T>(l: readonly T[]) => {
    const a = [...l];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const mix = (a: string, b: string, t: number) => {
    const part = (c: string, i: number) => parseInt(c.slice(i, i + 2), 16) || 0;
    return '#' + [1, 3, 5].map((i) => (256 + clamp(Math.round(lerp(part(a, i), part(b, i), t)), 0, 255)).toString(16).slice(1)).join('');
  };
  /** The one that is worth most, the first of them when some are worth the same; null for an empty list. */
  const best = <T>(list: readonly T[], worth: (one: T) => number): T | null => {
    let [top, most]: [T | null, number] = [null, -Infinity];
    for (const one of list) {
      const w = worth(one);
      if (w > most) [top, most] = [one, w];
    }
    return top;
  };
  /** Turns a place around the upright axis. */
  const spin = (p: Point, turn: number): Pos => {
    const [c, s] = [Math.cos(turn / DEG), Math.sin(turn / DEG)];
    return [p[0] * c + p[2] * s, p[1], p[2] * c - p[0] * s];
  };
  const V: Api['V'] = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    scale: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
    len: (a) => Math.hypot(a[0], a[1], a[2]),
    norm: (a) => {
      const l = Math.hypot(a[0], a[1], a[2]) || 1;
      return [a[0] / l, a[1] / l, a[2] / l];
    },
    lerp: (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)],
    dist: (a, b) => {
      a = vec(a);
      b = vec(b);
      return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    },
    flat: (a, b) => {
      a = vec(a);
      b = vec(b);
      return Math.hypot(a[0] - b[0], a[2] - b[2]);
    },
    /** The turn, in degrees, that looks from a to b, or along a direction. */
    turn: (from: Place, to?: Place) => {
      const [a, b] = to === undefined ? [[0, 0, 0], vec(from)] : [vec(from), vec(to)];
      return Math.atan2(a[0] - b[0], a[2] - b[2]) * DEG;
    },
    /** How far one looks up for it, in degrees. */
    pitch: (d) => Math.atan2(d[1], Math.hypot(d[0], d[2])) * DEG,
    /** The direction that a turn looks to, and how far up. */
    dir: (turn, pitch = 0) => {
      const flat = Math.cos(pitch / DEG);
      return [-Math.sin(turn / DEG) * flat, Math.sin(pitch / DEG), -Math.cos(turn / DEG) * flat];
    },
    /** The same place at another height. */
    at: (place, y = 0) => {
      const p = vec(place);
      return [p[0], y, p[2]];
    },
    /** A place that is given as seen from something with a turn: to its right, up, and behind it. */
    from: (place, turn, by) => V.add(vec(place), spin(by, turn)),
    /** So far from a place, in a direction or to where a turn looks. */
    go: (from, to, far) => V.add(vec(from), V.scale(typeof to === 'number' ? V.dir(to) : to, far)),
    /** How far one has to turn, -180 to 180. */
    bend: (from, to) => ((((to - from) % 360) + 540) % 360) - 180,
    lob: (from, to, secs, g = 18) => V.add(V.scale(V.sub(vec(to), vec(from)), 1 / secs), [0, (g * secs) / 2, 0]),
    flown: (from, speed, t, g = 18) => V.add(V.add(vec(from), V.scale(speed, t)), [0, (-g * t * t) / 2, 0]),
    dot: (a, b) => a[0] * b[0] + a[2] * b[2],
    /** Where somebody comes to who goes to a place that may lie in a circle: beside it, and a little farther around it. */
    around(to, at, r) {
      const [x, , z] = V.sub(to, vec(at));
      const far = Math.hypot(x, z);
      const out = (r - far) / (far || 1);
      return out > 0 ? [to[0] + x * out + z * out * 0.4, to[1], to[2] + z * out - x * out * 0.4] : (to as Pos);
    },
    /** The tilt of a thing with this turn that leans so many degrees to where another turn looks. */
    lean(to, by, turn = 0) {
      const [x, , z] = V.dir(to - turn);
      const [s, c] = [Math.sin(by / DEG), Math.cos(by / DEG)];
      return [Math.atan2(z * s, c + x * x * (1 - c)), Math.asin(x * z * (c - 1)), Math.atan2(-x * s, c + z * z * (1 - c))].map((a) => a * DEG) as Pos;
    },
    /** A point on the smooth way through all the points: 1.5 is halfway between the second and the third. */
    curve(points, at, closed = true) {
      const n = points.length;
      const i = Math.floor(at);
      const t = at - i;
      const p = (k: number) => points[closed ? (((i + k) % n) + n) % n : clamp(i + k, 0, n - 1)];
      const [a, b, c, d] = [p(-1), p(0), p(1), p(2)];
      return [0, 1, 2].map(
        (x) => 0.5 * (2 * b[x] + (c[x] - a[x]) * t + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * t * t + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * t ** 3),
      ) as Pos;
    },
    circle: (r, i, n, y = 0) => [Math.cos((i / n) * 2 * Math.PI) * r, y, Math.sin((i / n) * 2 * Math.PI) * r],
    /** All n points of a circle. */
    ring: (r, n, y = 0, from = 0) => Array.from({ length: n }, (_, i) => V.circle(r, i + from, n, y)),
  };

  // --- Things ---
  const ownModels = new Map<string, { size: Pos; solid: boolean }>();
  /** The size of a model, and whether it has a body. */
  const about = (model: string): { size: Pos; solid: boolean } => ownModels.get(model) ?? ask('model', [model]);
  const things = new Map<number, Thing>();
  let nextId = 1000;
  /** What was made in this step begins with this number. */
  let since = 0;
  const THING: ThingProps & { pos: Pos; size: Pos } = {
    pos: [0, 0, 0],
    turn: 0,
    size: [1, 1, 1],
    shape: 'box',
    model: null,
    color: '#cccccc',
    color2: null,
    color3: null,
    style: null,
    mat: 'matte',
    pattern: 'none',
    solid: false,
    tilt: null,
    spin: 0,
    bob: 0,
    light: null,
    ribbon: null,
    trail: null,
    motor: null,
    rope: null,
    through: null,
    label: null,
    use: null,
    hold: 0,
    reach: 2,
    carry: false,
    loose: false,
    bounce: 0.25,
    hidden: false,
    touch: false,
    only: null,
    shake: 0,
  };
  const ids = (l: Player | Player[] | null | undefined) => (l === null || l === undefined ? null : (Array.isArray(l) ? l : [l]).map((p) => p.id));
  const out = (k: string, v: any) =>
    k === 'turn'
      ? num(v) / DEG
      : k === 'only'
        ? ids(v)
        : k === 'pos' || k === 'size'
          ? vec(v)
          : k === 'rope' && v
            ? { ...v, to: v.to?.id ?? -1 }
            : k === 'through'
              ? (v?.id ?? null)
              : v;

  /** Whether a place is too near to one of these: places, things, or { at, radius }. */
  const close = (list: readonly any[], p: Point, gap: number) => list.some((m) => (m.radius === undefined ? V.flat(m, p) : V.flat(m.at, p) - m.radius) < gap);

  /** A whole moves its parts: they keep their place on it. */
  let leading = false;

  interface Thing extends ThingProps, Pick<Own<ApiThing>, 'id' | 'exists' | 'falling' | 'data' | 'tag' | 'emote' | 'stay'> {
    get pos(): Pos;
    set pos(to: Point);
    get size(): Pos;
    set size(to: Point);
    holder: Actor | null;
    _: ThingProps & { pos: Pos; size: Pos };
    /** The message that is being written about it. */
    _patch: Patch | null;
    _parts: Set<Thing>;
    _on?: Thing | null;
    /** Its place on the whole, and its turn. */
    _off: Pos;
    _offTurn: number;
    /** Somebody has moved it by hand: from where to where, and how much it has turned. */
    _byHand?: { from: Pos; to: Pos; turn: number };
    /** Where moveTo takes it. */
    _goal?: Pos | null;
    _goalTurn?: number | null;
    /** Who it is fixed to. */
    _stuck?: Actor | null;
    /** Where on them, and how. */
    _held?: { at: Pos; o: { lean?: [number, number]; turns?: boolean } };
    _was?: Record<string, { v: unknown; on: { v: unknown }[] }>;
    /** For what comes back by itself. */
    _home: Pos;
    _last?: Pos;
    _high?: number;
  }
  class Thing implements ApiThing {
    constructor(o: ThingOptions) {
      this.id = nextId++;
      this.tag = o.tag ?? null;
      this.data = o.data ?? {};
      this.exists = true;
      this.holder = null;
      this.falling = false;
      this.emote = o.emote ?? null;
      this.stay = o.stay ?? null;
      this._parts = new Set();
      this._ = { ...THING };
      const first: Patch = {};
      if (o.model && o.size === undefined) first.size = null;
      for (const k in o) {
        if (k === 'tag' || k === 'data' || k === 'emote' || k === 'stay' || k === 'on') continue;
        if (!(k in THING)) throw new TypeError('spawn: unknown property "' + k + '"');
        (this._ as Patch)[k] = k === 'pos' || k === 'size' ? vec(o[k]!) : o[k as keyof ThingOptions];
        first[k] = out(k, o[k as keyof ThingOptions]);
      }
      if (o.loose || o.carry) this._.loose = first.loose = true;
      if (o.model) {
        const known = about(o.model);
        if (!o.size) this._.size = known.size;
        // A model that has a body is solid unless the script says otherwise, or it is there to be carried.
        if (known.solid && o.solid === undefined && !this._.loose) this._.solid = first.solid = true;
      }
      this._patch = first;
      cmd('E+', this.id, first);
      things.set(this.id, this);
      this._home = this._.pos;
      if (o.on) this.on = o.on as Thing;
    }
    /** The thing that this one is a part of. */
    get on() {
      return this._on ?? null;
    }
    set on(t: Thing | null) {
      if (t !== null && !(t instanceof Thing)) throw new TypeError('on: a thing, or null');
      for (let u: Thing | null | undefined = t; u; u = u._on) if (u === this) throw new TypeError('on: a thing can not be a part of itself');
      this._on?._parts.delete(this);
      this._on = t;
      t?._parts.add(this);
      if (t?._stuck && t._held) this._join(t, t._stuck, t._held);
      else if (t) this._keep(this.pos, this.turn);
    }
    /** Becomes a part of something that is fixed to somebody already, and goes along from now on. */
    _join(whole: Thing, player: Actor, { at, o }: NonNullable<Thing['_held']>) {
      this._free();
      // The turn of what is fixed counts from where that one looks.
      const turn = whole.turn + player.turn;
      this._off = spin(V.sub(this.pos, whole.pos), -turn);
      this._offTurn = this.turn - turn;
      const outer = leading;
      leading = true;
      try {
        this.turn = whole.turn + this._offTurn;
        this.attach(player, V.add(at, spin(this._off, whole.turn)), o);
      } finally {
        leading = outer;
      }
    }
    /** Remembers its place on the whole, as if that looked to turn 0. */
    _keep(pos: Point, turn: number) {
      const [at, on] = [this._on!._at(), this._on!._turnAt()];
      this._off = spin(V.sub(pos, at), -on);
      this._offTurn = turn - on;
    }
    /** Where it is going to be. A loose thing goes where it wants. */
    _at() {
      return (!this.loose && this._goal) || this.pos;
    }
    _turnAt() {
      return this.loose ? this.turn : (this._goalTurn ?? this.turn);
    }
    /** Everything that hangs on it goes along. */
    _lead(pos: Pos, turn: number, f: (t: Thing, pos: Pos, turn: number, off: Pos) => void) {
      this._goal = pos;
      this._goalTurn = turn;
      if (this._on && !leading) this._keep(pos, turn);
      const outer = leading;
      leading = true;
      try {
        for (const t of this._parts) {
          const off = spin(t._off, turn);
          f(t, V.add(pos, off), turn + t._offTurn, off);
        }
      } finally {
        leading = outer;
      }
    }
    _set(k: string, v: any) {
      if (!this.exists) return;
      // Who holds it lets go: it can't be in two places.
      if (k === 'pos') this.holder?.drop();
      // What one can carry falls and flies when it is let go.
      if (k === 'carry' && v) this.loose = true;
      if (k === 'pos') this._lead(vec(v), this.turn, (t, p) => (t.pos = p));
      if (k === 'turn') this._lead(this.pos, num(v), (t, p, turn) => ((t.pos = p), (t.turn = turn)));
      if (k === 'pos') this._free();
      (this._ as Patch)[k] = k === 'pos' || k === 'size' ? vec(v) : v;
      if (!this._patch) cmd('E=', this.id, (this._patch = {}));
      this._patch[k] = out(k, v);
      // Another model has another size.
      if (k === 'model' && v) this.size = about(v).size;
    }
    /** What was fixed to somebody keeps looking where it looked. */
    _free() {
      const a = this._stuck;
      if (!a) return;
      this._stuck = null;
      this._patch = null;
      this.turn += a.turn;
      this._patch = null;
    }
    /** Glides to a place in some seconds, and to a turn; a solid thing carries who stands on it. */
    moveTo(pos: Point, secs = 1, turn?: number) {
      if (!this.exists) return this;
      const to = vec(pos);
      const time = Math.max(0.03, num(secs, 1));
      this.holder?.drop();
      this._free();
      this._patch = null;
      const by = turn === undefined ? 0 : num(turn, this.turn) - this.turn;
      cmd('glide', this.id, to, time, by ? (this.turn + by) / DEG : null);
      // The parts of the parts too, each around the middle of the whole.
      const lead = (whole: Thing, place: Pos, look: number) =>
        whole._lead(place, look, (t, p, own) => {
          t._patch = null;
          cmd('glide', t.id, to, time, by ? own / DEG : null, V.sub(p, to), by / DEG);
          lead(t, p, own);
        });
      lead(this, to, this.turn + by);
      return this;
    }
    slide(pos: Point, turn = this.turn): Pos {
      // What was made in this very moment is not in the world yet.
      if (!this.exists) return vec(pos);
      // Its own parts are not in its way.
      const all: Thing[] = [this];
      for (const t of all) all.push(...t._parts);
      return ask('slide', [this.id, vec(pos), num(turn) / DEG, all.map((t) => t.id)]) || vec(pos);
    }
    covers(at: Place, gap = 0) {
      const d = spin(V.sub(vec((at as Thing).pos ?? at), this.pos), -this.turn);
      return Math.abs(d[0]) < this.size[0] / 2 + gap && Math.abs(d[2]) < this.size[2] / 2 + gap;
    }
    push(v: Point, by: Player | null = null) {
      this._patch = null;
      if (this.exists) cmd('push', this.id, vec(v), by?.id ?? 0);
      return this;
    }
    attach(player: Player | null, at: Point = [0, 0, 0], o: { lean?: [number, number]; turns?: boolean } = {}) {
      if (player !== null && !(player instanceof Actor)) throw new TypeError('attach: a player, or null to set it free');
      const place = vec(at);
      const lean = o.lean || o.turns === false ? [...(o.lean ?? [0, 0]).map((v) => num(v) / DEG), +(o.turns === false)] : undefined;
      this._goal = this._goalTurn = null;
      if (player) this.holder?.drop();
      else this._free();
      this._stuck = player;
      this._held = { at: place, o };
      this._patch = null;
      if (this.exists) cmd('stick', this.id, player ? player.id : -1, place, lean);
      // Its parts come along, each in its place on the whole.
      const outer = leading;
      leading = true;
      try {
        for (const t of this._parts) {
          t._free();
          t.turn = this.turn + t._offTurn;
          t.attach(player, V.add(place, spin(t._off, this.turn)), o);
        }
      } finally {
        leading = outer;
      }
      return this;
    }
    /** Is different for some seconds, and then as it was before. */
    during(secs: number, props: Partial<ThingOptions>) {
      const was = (this._was ??= {});
      for (const [k, v] of Object.entries(props)) {
        if (!(k in THING)) throw new TypeError('during: unknown property "' + k + '"');
        const mark = { v };
        const { on, v: before } = (was[k] ??= { v: (this as Patch)[k], on: [] });
        on.push(mark);
        (this as Patch)[k] = v;
        game.after(secs, () => {
          const last = on.at(-1) === mark;
          on.splice(on.indexOf(mark), 1);
          // Another one may still be going on.
          if (last) (this as Patch)[k] = on.length ? on.at(-1)!.v : before;
          if (!on.length) delete was[k];
        });
      }
      return this;
    }
    /** What one with limbs shows. */
    act(what: string, secs?: number) {
      if (this.exists) cmd('tell', null, { e: 'act', id: this.id, n: what, secs });
      return this;
    }
    remove(after = 0) {
      if (!this.exists) return;
      if (after > 0) return void game.after(after, () => this.remove());
      this.exists = false;
      things.delete(this.id);
      this._on?._parts.delete(this);
      for (const t of [...this._parts]) t.remove();
      if (this.holder) this.holder._hold = null;
      cmd('E-', this.id);
    }
    /** Trembles for a moment, falls, and is gone, with everything that hangs on it. */
    collapse(o: Parameters<ApiThing['collapse']>[0] & {} = {}) {
      if (!this.exists || this.falling) return this;
      const all: Thing[] = [];
      const add = (t: Thing) => {
        t.falling = true;
        all.push(t);
        t._parts.forEach(add);
      };
      add(this);
      for (const t of all) t.shake = 0.5;
      if (o.sound !== null) game.sound(o.sound ?? 'crack', this, { volume: 0.7 });
      const secs = num(o.secs, 1.6);
      game.after(num(o.after, 1), () => {
        if (!this.exists) return;
        for (const t of all) {
          t.shake = 0;
          t.solid = false;
          if (o.tumble) t.tilt = [rand(-40, 40), 0, rand(-40, 40)];
        }
        if (o.fx) game.fx(o.fx, V.add(this.pos, [0, this.size[1], 0]), { size: clamp(this.size[0] * 0.6, 0.5, 2) });
        if (o.fx === 'splash') game.sound('splash', this);
        this.moveTo(V.add(this.pos, [0, -num(o.depth, 14), 0]), secs);
        game.after(secs + 0.05, () => this.remove());
      });
      return this;
    }
    distance(o: Place) {
      return V.dist(this, o);
    }
  }
  for (const k in THING)
    Object.defineProperty(Thing.prototype, k, {
      get(this: Thing) {
        return (this._ as Patch)[k];
      },
      set(this: Thing, v) {
        this._set(k, v);
      },
    });

  // --- Players, bots and NPCs ---
  const actors = new Map<number, Actor>();
  const ACTOR: PlayerProps = {
    team: -1,
    score: 0,
    hp: 100,
    maxHp: 0,
    alive: true,
    speed: 1,
    jump: 1,
    grip: 1,
    frozen: false,
    hidden: false,
    pose: 'stand',
    ride: null,
    soar: 0,
    paint: null,
    look: null!,
    nameHidden: false,
    glow: null,
    scale: 1,
    ghost: false,
  };
  interface Actor extends PlayerProps, Pick<Own<Player>, ActorFields> {
    _: PlayerProps;
    _patch: Patch | null;
    /** What the engine knows of these two. */
    _told: { speed: number; grip: number };
    /** The row it came with, because the engine may put other animals there. */
    _animals: Partial<Animals>;
    _hold: Thing | null;
    /** Stops the timer that brings it back. */
    _respawn: (() => void) | null;
    /** When it may do something again, or an effect ends. */
    _cool?: Record<string, number>;
    /** What a bot goes for, so that no other one does. */
    _claim?: object | null;
    /** What point() shows. */
    _arrow?: Thing;
    _marks?: ApiThing[];
    /** What its screen shows, from the hook hud. */
    _sees?: string | null;
  }
  class Actor implements Player {
    /** With the rescue kit. */
    down = 0;
    help = 0;
    constructor(row: Row) {
      this.id = row.id;
      this.name = row.name;
      this.isBot = row.bot;
      this.isNpc = row.npc ?? false;
      this.data = {};
      this.saved = row.saved ?? {};
      this._told = { speed: 1, grip: 1 };
      this._animals = row;
      this._ = { ...ACTOR, look: row.look, team: row.team ?? -1 };
      this.pos = row.pos ?? [0, 0, 0];
      this.vel = [0, 0, 0];
      this.turn = 0;
      this.pitch = 0;
      this.onGround = true;
      this.running = false;
      this.crouching = false;
      this.stunned = false;
      this.busy = false;
      this.arrived = true;
      this.ammo = 0;
      this.weapon = null;
      this.role = 'player';
      this.input = { x: 0, z: 0, jump: false, sprint: false, use: false, primary: false, secondary: false, crouch: false, touch: false };
      this.cursor = null;
      this.tank = 1;
      this.looping = false;
      this._hold = null;
      this._respawn = null;
      actors.set(this.id, this);
    }
    _set(k: string, v: any) {
      const old = (this._ as Record<string, any>)[k];
      if (Object.is(old, v) && typeof v !== 'object') return;
      (this._ as Patch)[k] = v;
      // What hardly changes from step to step is not worth a message.
      if (k === 'speed' || k === 'grip') {
        if (Math.abs(this._told[k] - v) < 0.015 && v !== 1) return;
        this._told[k] = v;
      }
      if (!this._patch) cmd('A=', this.id, (this._patch = {}));
      this._patch[k] = v;
    }
    /** Nobody has an animal in an anonymous game: it would tell who is a person. */
    get pet() {
      return (!game.anonymous && this._animals?.pet) || null;
    }
    get horse() {
      return (!game.anonymous && this._animals?.horse) || null;
    }
    get holding() {
      return this._hold;
    }
    /** Metres per second along the floor. */
    get pace() {
      return Math.hypot(this.vel[0], this.vel[2]);
    }
    /** Of it, to the right (more than 0) or the left of where one looks. */
    get slip() {
      const dir = V.dir(this.turn);
      return this.vel[2] * dir[0] - this.vel[0] * dir[2];
    }
    get moving() {
      return this.pace > 0.6;
    }
    /** Sits down in or on a new thing, and moves like it. */
    mount(ride: Player['ride'], o: ThingOptions, at?: Point, how?: { lean?: [number, number] }) {
      this.ride = ride;
      return new Thing(o).attach(this, at, how);
    }
    teleport(pos: Point, turn?: number) {
      this.pos = vec(pos);
      if (turn !== undefined) this.turn = turn;
      cmd('A!', this.id, 'teleport', this.pos, turn === undefined ? null : num(turn) / DEG);
    }
    push(v: Point) {
      cmd('A!', this.id, 'push', vec(v));
    }
    stun(secs = 1) {
      this.stunned = true;
      cmd('A!', this.id, 'stun', num(secs, 1));
    }
    /** Whether both are in the same team. */
    mate(o: Player | null) {
      return !!o && this.team >= 0 && o.team === this.team;
    }
    /** A hit of any kind: asks onHit, then pushes, stuns and hurts. Returns whether it counted. */
    hit(o: Parameters<Player['hit']>[0] = {}) {
      if (!this.alive) return false;
      const by = o.by ?? null;
      if (by !== this && !o.friends && this.mate(by)) return false;
      const away = by ? V.sub(this.pos, by.pos) : [0, 0, 0];
      const dir = o.dir ? V.norm(o.dir) : V.norm([away[0], 0, away[2]]);
      const e = { player: this, by, weapon: (o.weapon ?? {}) as Partial<Weapon>, dir, dist: o.dist ?? V.len(away), damage: num(o.damage) };
      if (by && hook('onHit', e) === false) return false;
      if (by) hook('onStruck', { player: this, by });
      if (o.push) this.push([dir[0] * o.push, num(o.up, 2.5), dir[2] * o.push]);
      else if (o.up) this.push([0, o.up, 0]);
      if (o.stun) this.stun(o.stun);
      if (o.sound !== null) game.sound(o.sound ?? 'punch', this);
      if (e.damage) this.damage(e.damage, by, o.how ?? e.weapon.kind ?? '');
      return true;
    }
    /** True at most once in so many seconds. */
    ready(name: string, secs = 1) {
      if (this.wait(name) > 0) return false;
      (this._cool ??= {})[name] = game.time + num(secs, 1);
      return true;
    }
    /** Something that lasts for some seconds from now: wait(name) is what is left of it. */
    effect(name: string | null, secs = 1) {
      if (name === null) return void (this._cool = {});
      (this._cool ??= {})[name] = game.time + num(secs, 1);
    }
    /** Seconds until ready(name) is true again. */
    wait(name: string) {
      return Math.max(0, (this._cool?.[name] ?? 0) - game.time);
    }
    damage(n: number, by: Player | null = null, how = '') {
      if (!this.alive || !game.playing) return;
      this.hp = Math.max(0, this.hp - num(n));
      if (this.hp <= 0) this.kill(by, how);
      else this.sound('hurt');
    }
    heal(n: number) {
      if (this.alive) this.hp = Math.min(this.maxHp || 100, this.hp + num(n));
    }
    kill(by: Player | null = null, how = '') {
      if (!this.alive) return;
      this.alive = false;
      this.arrived = true;
      cmd('A!', this.id, 'die');
      hook('onDeath', { player: this, by, how });
      if (def.respawn && !this.alive && !this.isNpc && !this._respawn)
        this._respawn = game.after(def.respawn, () => {
          this._respawn = null;
          if (!this.alive && !game.ended) this.revive();
        });
    }
    revive(pos?: Point) {
      if (this._respawn) this._respawn();
      this._respawn = null;
      this.alive = true;
      this.hp = this.maxHp || 100;
      cmd('A!', this.id, 'revive');
      if (pos) this.teleport(pos, Array.isArray(pos) ? pos[3] : undefined);
      else toSpawn(this);
      if (!this.isNpc) hook('onRevive', { player: this });
    }
    give(weapon: Weapon | string | null) {
      if (typeof weapon === 'string') {
        if (!Object.hasOwn(WEAPONS, weapon)) throw new TypeError('give: there is no weapon "' + weapon + '"; there are: ' + Object.keys(WEAPONS).join(', '));
        weapon = WEAPONS[weapon as keyof typeof WEAPONS];
      }
      this.weapon = weapon ? { ...weapon } : null;
      this.ammo = weapon ? num(weapon.ammo, -1) : 0;
      cmd('A!', this.id, 'weapon', this.weapon);
    }
    setAmmo(n: number) {
      this.ammo = n;
      cmd('A!', this.id, 'ammo', num(n));
    }
    pickUp(thing: Thing) {
      if (!thing.exists || thing.holder) return;
      if (this._hold) this.drop();
      this._hold = thing;
      thing.holder = this;
      thing._stuck = null;
      cmd('A!', this.id, 'hold', thing.id);
    }
    drop() {
      if (!this._hold) return;
      this._hold.holder = null;
      // What is said about it from here on comes after this.
      this._hold._patch = null;
      this._hold = null;
      cmd('A!', this.id, 'hold', null);
    }
    // For one player's eyes and ears.
    /** Points, and everybody who gets them reads for what. */
    gain(points: number, text?: string) {
      this.score += points;
      this.tip((points < 0 ? '' : '+') + points + (text ? ' ' + text : ''));
    }
    /** A ring on the floor around this player, which nobody else sees: who am I? */
    mark(color = '#ffffff') {
      const ring = game.spawn({ shape: 'ring', size: [1.3, 0.05, 1.3], color, mat: 'glow', only: this }).attach(this, [0, 0.05, 0]);
      (this._marks = (this._marks ?? []).filter((t) => t.exists)).push(ring);
      return ring;
    }
    /** An arrow over a place, which nobody else sees. */
    point(at: Place | null, { up = 0, color = '#ffd23f' }: { up?: number; color?: Color } = {}) {
      if (this.isBot && !this._arrow?.exists) return;
      if (!at || this.isBot) {
        if (this._arrow && !this._arrow.hidden) this._arrow.hidden = true;
        return;
      }
      const to = V.add(vec(at), [0, up, 0]);
      const look = { pos: to, color, shape: 'cone', size: [0.62, 0.8, 0.62], tilt: [180, 0, 0], bob: 0.25, mat: 'glow', only: this } as const;
      if (!this._arrow?.exists) this._arrow = new Thing(look);
      const a = this._arrow;
      if (a.color !== color) a.color = color;
      if (a.hidden) Object.assign(a, { hidden: false, pos: to });
      else if (V.dist(a, to) > 0.05) a.moveTo(to, 0.2);
    }
    tip(text: string) {
      cmd('tell', this.id, { e: 'tip', text: String(text) });
    }
    banner(text: string, o: object = {}) {
      cmd('tell', this.id, { e: 'banner', text: String(text), ...o });
    }
    sound(n: SoundName, o: { volume?: number } = {}) {
      cmd('tell', this.id, { e: 'sound', n, v: o.volume });
    }
    shake(v = 0.4) {
      cmd('tell', this.id, { e: 'shake', v });
    }
    hud(h: Hud) {
      cmd('hud', this.id, h);
    }
    open(panel: string, arg?: string) {
      cmd('tell', this.id, { e: 'ui', panel, arg });
    }
    say(text: string, secs = 2.5) {
      cmd('A!', this.id, 'say', String(text), secs);
    }
    act(what: string, secs?: number) {
      cmd('A!', this.id, 'act', what, secs);
    }
    emote(name: EmoteName, secs = 2) {
      cmd('A!', this.id, 'emote', name, secs);
    }
    // Orders for bots and NPCs. An order holds until the next one.
    goTo(to: Place, o: Order = {}) {
      this.arrived = false;
      const t = to instanceof Actor ? { a: to.id } : to instanceof Thing ? { e: to.id } : { p: vec(to) };
      cmd('A!', this.id, 'go', { ...t, run: !!o.run, near: num(o.near, 0.5) });
    }
    wander(o: Order & { around?: Point | ApiThing; radius?: number; force?: boolean } = {}) {
      if (!this.arrived && !o.force) return;
      const c = o.around ? vec(o.around) : this.pos;
      const r = num(o.radius, 8);
      this.goTo([c[0] + rand(-r, r), c[1], c[2] + rand(-r, r)], o);
    }
    flee(from: Place, o: Order = {}) {
      const f = vec(from);
      const d = V.norm([this.pos[0] - f[0], 0, this.pos[2] - f[2]]);
      const a = rand(-0.8, 0.8);
      const x = d[0] * Math.cos(a) - d[2] * Math.sin(a);
      const z = d[0] * Math.sin(a) + d[2] * Math.cos(a);
      this.goTo([this.pos[0] + x * 6, this.pos[1], this.pos[2] + z * 6], { run: true, ...o });
    }
    stop() {
      this.arrived = true;
      cmd('A!', this.id, 'stop');
    }
    lookAt(to: Place) {
      cmd('A!', this.id, 'look', vec(to));
    }
    /** Goes to a thing and uses it, also when it takes a while. */
    useThing(thing: ApiThing, o: Order = {}) {
      this.arrived = false;
      cmd('A!', this.id, 'useThing', thing.id, !!o.run);
    }
    /** Aims at somebody and strikes or fires as soon as it can hit; error in degrees. */
    attack(target: Player | null, o: Aim = {}) {
      cmd('A!', this.id, 'attack', target ? { a: target.id, error: num(o.error, 4), delay: num(o.delay, 0.35) } : null);
    }
    press(button: string, at?: Place) {
      if (at) this.lookAt(at);
      cmd('A!', this.id, 'press', button);
    }
    canSee(o: Place, range = 60): boolean {
      return ask('see', [this.id, o instanceof Actor ? { a: o.id } : { p: vec(o), e: o instanceof Thing ? o.id : 0 }, range]);
    }
    /** What the crosshair is on. */
    aim(range = 40) {
      const r = ask('aim', [this.id, range]);
      return {
        from: r.from,
        pos: r.pos,
        dist: r.dist,
        color: r.color,
        player: r.a ? (actors.get(r.a) ?? null) : null,
        thing: r.e ? (things.get(r.e) ?? null) : null,
      };
    }
    distance(o: Place) {
      return V.dist(this, o);
    }
    /** Seen from above: 1 is straight ahead, 0 beside, -1 behind. */
    facing(o: Place) {
      const [x, , z] = V.sub((o as ApiThing)?.pos ?? o, this.pos);
      const far = Math.hypot(x, z);
      const dir = V.dir(this.turn);
      return far < 0.01 ? 1 : (x * dir[0] + z * dir[2]) / far;
    }
    /** Those of a list that a move reaches, the nearest first. */
    within<T extends Place>(list: T[], o: { far: number; wide?: number; most?: number; size?: (one: T) => number }): T[] {
      const gap = (x: T) => V.flat(this, x) - (o.size?.(x) ?? 0);
      return list
        .map((x) => ({ x, d: gap(x) }))
        .filter(({ x, d }) => d < o.far && (d < 0.5 || this.facing(x) > (o.wide ?? -1)))
        .sort((a, b) => a.d - b.d)
        .slice(0, o.most)
        .map(({ x }) => x);
    }
    /** The nearest of a list, or null. */
    nearest<T extends Place>(list: T[]): T | null {
      return best(list, (t) => ((t as Place) === this ? -Infinity : -V.dist(this, t)));
    }
    /** The nearest of a list, or the one that is worth most, that no other bot goes for. It is taken until this one
     *  claims again or dies. */
    claim<T extends object>(list: T[], worth?: (one: T) => number): T | null {
      this._claim = null;
      const taken = new Set<unknown>(game.players.filter((p) => p !== this && p.isBot && p.alive).map((p) => (p as Actor)._claim));
      const free = list.filter((t) => !taken.has(t) && (t as ApiThing).exists !== false && (t as Player).alive !== false);
      const mine = worth ? best(free, worth) : this.nearest(free as (T & Place)[]);
      this._claim = mine;
      return mine;
    }
    /** Living players of other teams, the nearest first. */
    foes() {
      return game.alive.filter((o) => o !== this && !o.hidden && (this.team < 0 || o.team !== this.team)).sort((a, b) => this.distance(a) - this.distance(b));
    }
    /** For bots: goes for somebody with the weapon in hand, keeps its distance with a gun, moves sideways. */
    fight(foe: Player | undefined = this.foes()[0], o: Aim = {}): void {
      if (!foe) return this.attack(null);
      if (this._hold) {
        // Who still swings at somebody doesn't throw.
        this.attack(null);
        this.lookAt(foe);
        return this.distance(foe) < 7 && chance(0.3) ? this.press('primary') : this.goTo(foe, { near: 4 });
      }
      const gun = this.weapon?.kind === 'gun' || this.weapon?.kind === 'bow';
      const reach = this.weapon?.range ?? 2;
      // A weapon that scatters is for close by.
      const range = !gun ? 1.2 : this.weapon!.pellets! > 1 ? Math.min(reach * 0.6, 45 / (this.weapon!.spread || 1)) : Math.min(reach * 0.6, 17);
      this.attack(foe, { error: gun ? 5 : 10, delay: gun ? 0.6 : 0.3, ...o });
      if (!gun) return this.goTo(foe, { near: 1.1, run: this.distance(foe) > 3 });
      if (!this.canSee(foe)) return this.goTo(foe, { near: 1 });
      if (this.distance(foe) > range) return this.goTo(foe, { near: range * 0.6 });
      if (this.arrived) this.goTo(V.add(this.pos, V.scale(V.dir(this.turn + 90), pick([-3, 3]))));
    }
    /** Moves the picture of this player: a mode, or a place and what it looks at. null is normal again. */
    camera(o: Parameters<Player['camera']>[0]) {
      cmd('tell', this.id, {
        e: 'camera',
        cam: o ? { mode: o.mode, at: o.at && vec(o.at), to: o.to && vec(o.to), fov: o.fov, follow: o.follow?.id, back: o.back, up: o.up } : null,
      });
    }
    save(o: Record<string, any>) {
      Object.assign(this.saved, o);
      cmd('save', this.id, this.saved);
    }
    /** What this one had is free again. */
    _forget() {
      if (this._hold) this._hold.holder = null;
      this._hold = null;
      this._respawn?.();
      // Nobody else has ever seen these.
      for (const t of [...(this._marks ?? []), this._arrow]) t?.remove();
      for (const t of things.values()) if (t._stuck === this) t._free();
      actors.delete(this.id);
    }
    removeNpc() {
      if (!this.isNpc) return;
      this._forget();
      cmd('N-', this.id);
    }
  }
  for (const k in ACTOR)
    Object.defineProperty(Actor.prototype, k, {
      get(this: Actor) {
        return (this._ as Patch)[k];
      },
      set(this: Actor, v) {
        // A sum that went wrong would show up as 0 much later, and nobody would know why.
        if (typeof ACTOR[k as keyof PlayerProps] === 'number' && !Number.isFinite(v)) throw new TypeError(k + ' has to be a number, not ' + v);
        if ((this._ as Patch)[k] !== v || typeof v === 'object') this._set(k, v);
      },
    });

  const WEAPONS: Api['WEAPONS'] = {
    fists: { kind: 'melee', model: null, damage: 0, range: 1.7, cooldown: 0.55, push: 9, stun: 0.35 },
    club: { kind: 'melee', model: 'club', damage: 40, range: 2, cooldown: 0.7, push: 7, stun: 0.2 },
    axe: { kind: 'melee', model: 'axe', damage: 60, range: 2.1, cooldown: 0.8, push: 5, stun: 0.2 },
    sword: { kind: 'melee', model: 'sword', damage: 44, range: 2.2, cooldown: 0.55, push: 4 },
    pistol: { kind: 'gun', model: 'pistol', damage: 32, range: 60, cooldown: 0.36, spread: 0.6, ammo: 12, push: 2 },
    rifle: { kind: 'gun', model: 'rifle', damage: 14, range: 80, cooldown: 0.11, spread: 2, ammo: 30, push: 1, auto: true },
    shotgun: { kind: 'gun', model: 'shotgun', damage: 13, range: 22, cooldown: 0.9, spread: 5, pellets: 8, ammo: 8, push: 7 },
    bow: { kind: 'bow', model: 'bow', damage: 40, range: 40, cooldown: 0.75, push: 3 },
    paintgun: { kind: 'gun', model: 'paintgun', damage: 100, range: 45, cooldown: 0.9, spread: 0.2, push: 0 },
  };

  /** A place to start at. A fourth number is the turn. */
  const spot = (v: Point): SpawnPoint => (typeof v[3] === 'number' ? [...vec(v), num(v[3])] : vec(v));
  /** Without a turn of its own one looks to the middle. */
  const toSpawn = (p: Player, at = spawnPoint(p)) => p.teleport(at, at[3] ?? V.turn(at, [0, 0, 0]));
  const spawnPoint = (p: Player): SpawnPoint => {
    for (const k of [def, ...kits]) {
      const own =
        k.spawnPoint &&
        guard('spawnPoint', () => {
          const at = k.spawnPoint!(game, p);
          return at ? spot(at) : null;
        });
      if (own) return own;
    }
    const l = game.spawnPoints;
    if (!l.length) return V.circle(3, game.players.indexOf(p), Math.max(1, game.players.length), 0.1);
    // The free point that is farthest from the others.
    return best(shuffle(l), (s) => Math.min(99, ...game.players.filter((o) => o !== p && o.alive).map((o) => V.dist(o.pos, s))))!;
  };

  // --- The game ---
  let timers: { id: number; at: number; f: () => void; every: number }[] = [];
  let timerId = 0;
  let kits: Kit[] = [];
  /** What somebody has changed by hand, by what the script says about a thing. */
  const hands = new Map<string, NonNullable<GameDefinition['handmade']>[number]>();
  /** Only a list: a game may have something of its own with this name. */
  const handmade = (): NonNullable<GameDefinition['handmade']> => (Array.isArray(def.handmade) ? def.handmade : []);
  const called = (o: ThingOptions) =>
    (o.model ?? o.shape ?? 'box') +
    ' ' +
    vec(o.pos ?? [0, 0, 0])
      .map((v) => String(Math.round(v * 100) / 100))
      .join(' ');
  const has = (name: string) => typeof def?.[name] === 'function';
  /** The kits come first; one that returns false ends it there. */
  const hook = (name: string, ...args: unknown[]) => {
    for (const k of kits) if (typeof k[name] === 'function' && guard(name, () => k[name](game, ...args)) === false) return false;
    const f = def?.[name];
    if (!f) return undefined;
    return guard(name, () => f.call(def, game, ...args));
  };
  const guard = <T>(name: string, f: () => T): T | undefined => {
    const before = inHook;
    inHook = name;
    try {
      return f();
    } catch (e: any) {
      if (e && e.message === 'interrupted') throw e;
      cmd('err', name, String(e && e.message ? e.name + ': ' + e.message : e), String((e && e.stack) || ''));
      return undefined;
    } finally {
      inHook = before;
    }
  };

  const game: Own<ApiGame> = {
    players: [],
    settings: {},
    state: {},
    spawnPoints: [],
    teams: [],
    games: [],
    time: 0,
    timeLeft: null,
    playing: false,
    ended: false,
    killY: -12,
    anonymous: false,
    get npcs() {
      return [...actors.values()].filter((a) => a.isNpc);
    },
    get everyone() {
      return [...actors.values()];
    },
    get alive() {
      return game.players.filter((p) => p.alive);
    },
    get bots() {
      return game.players.filter((p) => p.isBot);
    },
    get things() {
      return [...things.values()];
    },
    team: (n) => game.players.filter((p) => p.team === n),
    find: (tag) => [...things.values()].filter((t) => t.tag === tag),
    /** Removes everything with one of these tags. */
    clear(...tags) {
      for (const t of [...things.values()]) if (tags.includes(t.tag!)) t.remove();
    },
    spawn(o) {
      if (!hands.size) return new Thing(o);
      const is = V.add(o.pos ?? [0, 0, 0], [0, 0, 0]);
      let to: ThingOptions = o;
      // Who moves a thing by hand means also what hangs on it.
      const lead = (o.on as Thing | null | undefined)?._byHand;
      if (lead) to = { ...o, pos: V.add(lead.to, spin(V.sub(is, lead.from), lead.turn)), turn: num(o.turn) + lead.turn };
      const hand = hands.get(called(o));
      if (hand) {
        const { was: _, gone, ...more } = hand;
        to = { ...to, ...more };
        // It stays in the world of the script, which may still ask for it, but nobody sees or touches it.
        if (gone) to = { ...to, hidden: true, solid: false, touch: false, use: null, light: null };
      }
      const t = new Thing(to);
      if (to !== o) t._byHand = { from: is, to: t.pos, turn: t.turn - num(o.turn) };
      return t;
    },
    /** A place on the floor where nothing stands, or null. */
    freePlace(o = {}) {
      const top = num(o.high);
      // The floor of the engine doesn't have yet what was built in this very step.
      const news = [...things.values()].filter((t) => t.id >= since && t.solid && !t.hidden && t.pos[1] < top + 1.5 && t.pos[1] + t.size[1] > top + 0.05);
      const c = o.at ? vec(o.at) : [0, 0, 0];
      const [r, inner] = [num(o.radius, 12), num(o.inner)];
      for (let i = 0; i < num(o.tries, 20); i++) {
        // Everywhere as likely, not more often near the middle.
        const off: Pos = o.size ? [rand(-0.5, 0.5) * o.size[0], 0, rand(-0.5, 0.5) * o.size[1]] : V.circle(Math.sqrt(rand(inner * inner, r * r)), rand(1), 1);
        const p: Pos = [c[0] + off[0], 0, c[2] + off[2]];
        if (close(o.avoid ?? [], p, num(o.gap, 2)) || (o.where && !o.where(p)) || news.some((t) => t.covers(p, 0.4))) continue;
        const y = game.floorAt(p[0], p[2]);
        if (y !== null && y <= top) return [p[0], y + num(o.up), p[2]];
      }
      return null;
    },
    npc(o = {}) {
      // Far from the numbers of the players: a lobby counts them up for weeks.
      const id = 1e9 + nextId++;
      const pos = vec(o.pos ?? [0, 0, 0]);
      const look = o.look ?? ask('look', [Math.floor(Math.random() * 1e5)]);
      cmd('N+', id, { pos, look, name: o.name ?? null, turn: num(o.turn) / DEG });
      const a = new Actor({ id, name: o.name ?? null!, bot: true, npc: true, look, pos });
      if (o.data) a.data = o.data;
      return a;
    },
    /** Calls a hook of the kits and the game, also one of your own. */
    hook: (name, e) => hook(name, e),
    has,
    /** A model of your own, out of simple parts. Use its name like the others. */
    model(name, o) {
      const parts = (o.parts ?? []).flatMap(({ both, ...p }) => {
        const [[x, y, z], [a, b, c], size] = [vec(p.at ?? [0, 0, 0]), vec(p.turn ?? [0, 0, 0]), vec(p.size ?? [1, 1, 1])];
        const part = (k: number) => ({ ...p, at: [x * k, y, z], size, turn: p.turn && [a, b * k, c * k] });
        return both ? [part(1), part(-1)] : [part(1)];
      });
      if (!parts.length) throw new TypeError('model: "' + name + '" has no parts');
      const size = o.size
        ? vec(o.size)
        : ([0, 1, 2].map((i) =>
            i === 1 ? Math.max(...parts.map((p) => p.at[1] + p.size[1] / 2)) : 2 * Math.max(...parts.map((p) => Math.abs(p.at[i]) + p.size[i] / 2)),
          ) as Pos);
      ownModels.set(String(name), { size, solid: !!o.solid });
      cmd('model', String(name), { size, solid: o.solid ?? null, parts });
    },
    /** Many models at once: { name: [size, ...parts] }, or without the size. */
    models(table, { prefix = '', solid = null } = {}) {
      for (const [name, list] of Object.entries(table)) {
        const [size, parts] = Array.isArray(list[0]) ? [list[0], list.slice(1)] : [undefined, list];
        game.model(prefix + name, { size, parts, solid: typeof solid === 'function' ? solid(name) : solid });
      }
    },
    /** The music: a style, or parts of one; null is silence. */
    music: (o) => cmd('world', { music: typeof o === 'string' ? { style: o } : o }),
    /** A sound of your own out of tones, one after the other or with at. */
    synth: (tones, at, o = {}) => cmd('tell', null, { e: 'synth', tones, p: at ? vec(at) : undefined, v: o.volume }),
    randomLook: () => ask('look', [Math.floor(Math.random() * 1e5)]),
    world: (o) => cmd('world', o),
    slow: (share = 0.3, secs = 0) => cmd('slow', num(share, 1), num(secs, 0)),
    banner: (text, o = {}) => cmd('tell', null, { e: 'banner', text: String(text), ...o }),
    feed: (text) => cmd('tell', null, { e: 'feed', text: String(text) }),
    sound: (n, at, o = {}) => cmd('tell', null, { e: 'sound', n, p: at ? vec(at) : undefined, v: o.volume }),
    fx(n, at, o = {}) {
      cmd('tell', null, { e: 'fx', n, p: vec(at), color: o.color, size: o.size, to: o.to ? vec(o.to) : undefined });
      if (o.sound) game.sound(o.sound, at, o);
    },
    shake: (v = 0.4) => cmd('tell', null, { e: 'shake', v }),
    /** A blow that one sees, hears and feels, and the more so the nearer one is. */
    impact(at, o = {}) {
      const p = vec(at);
      const size = clamp(num(o.size, 1), 0.3, 5);
      const floor: Pos = [p[0], (game.floorAt(p[0], p[2]) ?? p[1]) + 0.05, p[2]];
      game.fx('sparks', p, { size: 0.5 + size * 0.5, color: o.color, sound: o.sound ?? (size < 2 ? 'punch' : 'break'), volume: o.volume });
      game.fx('ring', floor, { size: 1 + size * 1.6, color: o.color });
      if (size >= 1.5) game.fx('dust', floor, { size: size * 0.9 });
      const far = 4 + size * 5;
      for (const a of game.players) {
        const k = 1 - V.flat(a, p) / far;
        if (k > 0) a.shake(Math.min(0.8, 0.12 + 0.2 * size) * k);
      }
      if (o.slow) game.slow(0.25, num(o.slow === true ? 0.5 : o.slow, 0.5));
    },
    /** Flat paint on the front of a thing. */
    sheet(thing) {
      if (!(thing instanceof Thing)) throw new TypeError('sheet: a thing');
      let last = 0;
      const flat = (at: any) => (Array.isArray(at[0]) ? at : [at]).flatMap((p: any) => [num(p[0]), num(p[1])]);
      const say = (how: number, line = 0, at?: any, look?: object) => {
        if (thing.exists) cmd('sheet', thing.id, how, line, at && flat(at), look);
      };
      return {
        line(at, o = {}) {
          say(1, ++last, at, { color: o.color, wide: o.wide });
          return last;
        },
        more: (line, at) => say(2, line, at),
        remove: (line) => say(3, line),
        clear: () => say(0),
      };
    },
    /** Takes the colour out of the world, and gives it back where the game paints. */
    grey(o: GreyOptions | null): any {
      if (!o) return cmd('grey', null);
      const cell = clamp(num(o.cell, 2), 0.5, 8);
      const [nx, nz] = [0, 1].map((i) => clamp(Math.ceil(num(o.size?.[i], 40) / cell), 1, 64));
      const at = vec(o.at ?? [0, 0, 0]);
      const [x0, z0] = [at[0] - (nx * cell) / 2, at[2] - (nz * cell) / 2];
      const bare = (o.bare ?? []).map((b: any) => (b.at && !Array.isArray(b) ? [vec(b.at)[0], vec(b.at)[2], num(b.radius, 1)] : [vec(b)[0], vec(b)[2], 1]));
      cmd('grey', { at, nx, nz, cell, flowers: o.flowers ?? [], bare });
      // Each cell has 0 to 9, so that all of them fit into one line of digits.
      const cells = new Uint8Array(nx * nz);
      let sum = 0;
      /** Calls f(index, how much of it the circle covers) for each cell. */
      const each = (to: Place, r: number, f: (i: number, part: number) => void) => {
        const [x, , z] = vec(to);
        for (let k = Math.max(0, Math.floor((z - r - z0) / cell)); k < Math.min(nz, (z + r - z0) / cell + 1); k++)
          for (let i = Math.max(0, Math.floor((x - r - x0) / cell)); i < Math.min(nx, (x + r - x0) / cell + 1); i++) {
            const part = (r - Math.hypot(x0 + (i + 0.5) * cell - x, z0 + (k + 0.5) * cell - z)) / cell + 0.5;
            if (part > 0) f(k * nx + i, Math.min(1, part));
          }
      };
      const change = (to: Place, r: number, how: (old: number, v: number) => number) => {
        const list: number[] = [];
        let by = 0;
        each(to, num(r, 1), (i, part) => {
          const v = how(cells[i], Math.round(part * 9));
          if (v === cells[i]) return;
          by += v - cells[i];
          list.push(i, (cells[i] = v));
        });
        sum += by;
        if (list.length) cmd('grey=', list);
        return (Math.abs(by) / 9) * cell * cell;
      };
      return {
        paint: (to: Place, r: number) => change(to, r, Math.max),
        wash: (to: Place, r: number) => change(to, r, (old, v) => Math.min(old, 9 - v)),
        share(to?: Place, r?: number) {
          if (!to) return sum / 9 / cells.length;
          let [has, all] = [0, 0];
          each(to, num(r, 1), (i, part) => ((has += cells[i] * part), (all += 9 * part)));
          return all ? has / all : 1;
        },
      };
    },
    hud: (h) => cmd('hud', null, h),
    after(secs, f) {
      const t = { id: ++timerId, at: game.time + num(secs), f, every: 0 };
      timers.push(t);
      return () => void (timers = timers.filter((x) => x !== t));
    },
    every(secs, f) {
      const s = Math.max(0.05, num(secs, 1));
      const t = { id: ++timerId, at: game.time + s, f, every: s };
      timers.push(t);
      return () => void (timers = timers.filter((x) => x !== t));
    },
    setTimer: (secs) => {
      game.timeLeft = num(secs, null);
    },
    finale(secs, o, f) {
      last = { secs: num(secs, 30), o, f };
    },
    countdown(secs, f) {
      // With rounds it ends with the round.
      const after = game.inRound?.after ?? game.after;
      for (const n of [3, 2, 1])
        after(secs - n * 0.8, () => {
          game.banner(String(n), { secs: 0.7 });
          game.synth([{ from: 330, to: 330, secs: 0.18, type: 'square', volume: 0.3 }]);
        });
      if (f) after(secs, f);
    },
    /** Throws everything within the radius away from a point. */
    explode(at, o = {}) {
      const p = vec(at);
      const r = num(o.radius, 4);
      game.fx('explosion', p, { size: r, color: o.color, sound: 'explosion' });
      for (const a of game.everyone) {
        const d = V.dist(a.pos, p);
        if (d > r || !a.alive || a.ghost) continue;
        const k = 1 - d / r / 1.6;
        const v = V.norm([a.pos[0] - p[0], 0, a.pos[2] - p[2]]);
        a.push([v[0] * num(o.push, 12) * k, 6 * k, v[2] * num(o.push, 12) * k]);
        if (o.damage) a.damage(o.damage * k, o.by ?? null, 'explosion');
      }
      for (const t of things.values())
        if (t.loose && !t.holder && V.dist(t.pos, p) < r) {
          const v = V.norm(V.sub(t.pos, p));
          t.push([v[0] * 9, 6, v[2] * 9]);
        }
    },
    canSee: (a, b) => ask('line', [vec(a), vec(b), ...[a, b].map((x) => (x instanceof Thing ? x.id : 0))]),
    raycast: (from, dir, range = 50, o = {}) => {
      const r = ask('ray', [vec(from), V.norm(vec(dir)), range, !!o.solid]);
      return r && { pos: r.pos, dist: r.dist, thing: r.e ? (things.get(r.e) ?? null) : null, player: r.a ? (actors.get(r.a) ?? null) : null };
    },
    /** Height of the floor at a point, or null over a hole. */
    floorAt: (x, z) => ask('floor', [num(x), num(z)]),
    /** A box to stand on or behind. */
    block: (pos, size, color, o = {}) => game.spawn({ pos, size, color, solid: true, ...o }),
    /** Four walls around a floor. Openings: { side: 'n'|'e'|'s'|'w', at: 0, width: 2 }. */
    room(o) {
      const [cx, cy, cz] = vec(o.at ?? [0, 0, 0]);
      const [w, d] = o.size;
      const h = num(o.height, 3);
      const t = num(o.thick, 0.3);
      const made: ApiThing[] = [];
      if (o.floor) made.push(game.block([cx, cy - 0.3, cz], [w, 0.3, d], o.floor, { pattern: o.floorPattern ?? 'planks' }));
      for (const side of ['n', 'e', 's', 'w']) {
        const along = side === 'n' || side === 's';
        const L = along ? w : d;
        const holes = (o.openings ?? []).filter((x) => x.side === side).sort((a, b) => num(a.at) - num(b.at));
        let from = -L / 2;
        const put = (a: number, b: number, y: number, hh: number) => {
          if (b - a < 0.05 || hh <= 0.05) return;
          const m = (a + b) / 2;
          const at =
            side === 'n'
              ? [cx + m, cy + y, cz - d / 2]
              : side === 's'
                ? [cx + m, cy + y, cz + d / 2]
                : side === 'e'
                  ? [cx + w / 2, cy + y, cz + m]
                  : [cx - w / 2, cy + y, cz + m];
          const col = Array.isArray(o.color) ? o.color['nesw'.indexOf(side)] : (o.color ?? '#eeeeee');
          made.push(game.block(at, along ? [b - a, hh, t] : [t, hh, b - a], col, { pattern: o.pattern ?? 'none' }));
        };
        for (const x of holes) {
          const c = num(x.at);
          const half = num(x.width, 2) / 2;
          put(from, c - half, 0, h);
          const top = num(x.height, 2.4);
          put(c - half, c + half, top, h - top);
          from = c + half;
        }
        put(from, L / 2, 0, h);
      }
      return made;
    },
    /** A path on the ground through all the points, with round corners. Returns places along it, for `avoid`. */
    path(points, o = {}) {
      const [color, wide] = [o.color ?? '#d8b98a', num(o.wide, 2.2)];
      const flat = points.map((p): Pos => [vec(p)[0], 0.01, vec(p)[2]]);
      const along: Pos[] = [];
      flat.forEach((to, i) => {
        if (flat.length > 2) game.spawn({ shape: 'cyl', pos: to, size: [wide, 0.04, wide], color });
        if (!i) return;
        const a = flat[i - 1];
        const long = V.flat(a, to);
        game.spawn({ pos: V.lerp(a, to, 0.5), turn: V.turn(a, to), size: [wide, 0.04, long], color });
        for (let k = 0; k <= long; k += 1.5) along.push(V.lerp(a, to, k / long));
      });
      return along;
    },
    /** Lighter and darker places on the ground, so that it isn't one flat colour. */
    patches(o) {
      const [w, d] = o.size;
      const c = vec(o.at ?? [0, 0, 0]);
      const [from, to] = o.wide ?? [4, 9];
      const n = num(o.count, 16);
      // Spread evenly, or they would all lie in one corner.
      const cols = Math.max(1, Math.round(Math.sqrt((n * w) / d)));
      const rows = Math.ceil(n / cols);
      return Array.from({ length: n }, (_, i) => {
        const wide = rand(from, to);
        const x = ((i % cols) + rand(0.1, 0.9)) / cols - 0.5;
        const z = (Math.floor(i / cols) + rand(0.1, 0.9)) / rows - 0.5;
        // No two of them are as high, or they would flicker.
        const size = [wide, 0.012 + i * 0.0012, wide * rand(0.5, 0.9)];
        return game.spawn({ shape: 'cyl', pos: V.add(c, [x * w, 0, z * d]), size, turn: rand(360), color: o.colors[i % o.colors.length], solid: false });
      });
    },
    /** A wooden fence from one place to another. */
    fence(from, to, o = {}) {
      const color = o.color ?? '#fff3e0';
      const long = V.dist(from, to);
      const turn = V.turn(from, to);
      const mid = V.lerp(vec(from), vec(to), 0.5);
      for (const y of [0.45, 0.9]) game.spawn({ pos: V.add(mid, [0, y, 0]), turn, size: [0.09, 0.09, long], color });
      const n = Math.max(1, Math.round(long / 1.4));
      for (let i = 0; i <= n; i++) game.spawn({ pos: V.lerp(vec(from), vec(to), i / n), turn, size: [0.13, 1.05, 0.13], color });
      game.spawn({ shape: 'none', pos: mid, turn, size: [0.14, 1.05, long], solid: true });
    },
    /** Puts models around at random places, not nearer than `gap` to each other or the avoided points. */
    scatter(model, count, o = {}) {
      const made: ApiThing[] = [];
      const c = vec(o.at ?? [0, 0, 0]);
      const outer = num(o.radius, 20);
      const inner = num(o.inner, 0);
      // Not into what already stands there. Floors and whole buildings of the map don't count.
      const wide = (s: Pos) => Math.max(s[0], s[2]) * 0.45;
      const sizes: Record<string, Pos> = {};
      const sizeOf = (m: string) => (sizes[m] ??= o.size ? vec(o.size) : about(m).size);
      const there = [...things.values()].filter((t) => (t.solid || t.touch) && !t.hidden && t.size[1] > 0.3 && wide(t.size) < 5.5);
      for (let i = 0; i < count * 8 && made.length < count; i++) {
        const a = rand(0, 2 * Math.PI);
        const r = Math.sqrt(rand(inner * inner, outer * outer));
        const p = [c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r];
        if (close([...made, ...(o.avoid ?? [])], p, num(o.gap, 1.5))) continue;
        const { at, radius, inner: _i, gap, avoid, ...rest } = o;
        const name = Array.isArray(model) ? pick(model) : model;
        const own = wide(sizeOf(name));
        if (there.some((t) => V.flat(t, p) < own + wide(t.size))) continue;
        made.push(game.spawn({ model: name, pos: p, turn: rand(360), ...rest }));
      }
      return made;
    },
    ranking: () => [...game.players].sort((a, b) => b.score - a.score),
    /** Ends the match. Without winners, the best score wins (or the best team). */
    end(o = {}) {
      // A lobby has no end.
      if (game.ended || def.lobby) return;
      let w = o.winners;
      if (w === undefined && o.team !== undefined) w = game.team(o.team);
      if (w === undefined) {
        if (game.teams.length) {
          const sum = game.teams.map((_, i) => game.teamScore(i));
          const best = Math.max(...sum);
          w = game.players.filter((p) => sum[p.team] === best);
          if (sum.every((s) => s === best)) w = [];
        } else {
          const best = Math.max(...game.players.map((p) => p.score));
          w = game.players.filter((p) => p.score === best && (best > 0 || p.alive));
        }
      }
      w = (Array.isArray(w) ? w : [w]).filter((p) => p instanceof Actor);
      game.ended = true;
      game.playing = false;
      cmd(
        'end',
        w.map((p) => p.id),
        String(o.reason ?? ''),
      );
    },
    /** As if all teams were as many as the largest one. The list of points in the browser counts the same way. */
    teamScore(n) {
      return Math.round(game.teamSum(n, (p) => p.score));
    },
    teamSum(n, of) {
      const most = Math.max(...game.teams.map((_, i) => game.team(i).length));
      const team = game.team(n);
      return (team.reduce((s, p) => s + num(of(p)), 0) * most) / (team.length || 1);
    },
  } satisfies Core as Core as Own<ApiGame>;

  // --- Messages from the engine ---
  const A = (id: number) => actors.get(id) ?? null;
  const T = (id: number) => things.get(id) ?? null;
  const EVENTS = {
    use(p: number, t: number) {
      if (A(p) && T(t)) hook('onUse', { player: A(p), thing: T(t) });
    },
    touch(p: number, t: number) {
      const e = { player: A(p), thing: T(t) };
      // Who may not have it yet and stands on it is asked again.
      if (e.player && e.thing && hook('onTouch', e) === false) later.set(p + ' ' + t, e as { player: Actor; thing: Thing });
    },
    leave(p: number, t: number) {
      later.delete(p + ' ' + t);
      if (A(p) && T(t)) hook('onLeave', { player: A(p), thing: T(t) });
    },
    bump(a: number, b: number, force: number) {
      if (A(a) && A(b)) hook('onBump', { player: A(a), other: A(b), force });
    },
    hit(target: number, by: number, w: Weapon | null, dir: Pos, dist: number) {
      const t = A(target);
      const b = A(by);
      if (!t || !t.alive || !b) return;
      const weapon: Partial<Weapon> = w ?? {};
      const { damage, push, stun, kind } = weapon;
      // One shot is one push, however many pellets it has. And a bullet hardly lifts anybody.
      const share = (push ?? 0) / Math.max(1, weapon.pellets ?? 1);
      t.hit({ by: b, weapon, dir, dist, damage, push: share, up: kind === 'gun' ? share * 0.25 : undefined, stun, how: kind, sound: null });
    },
    work(p: number, t: number) {
      const a = A(p);
      const e = T(t);
      if (!a || !e) return;
      if (e.emote) a.emote(e.emote, e.hold + 0.2);
      hook('onWork', { player: a, thing: e });
    },
    hitThing(by: number, t: number, pos: Pos) {
      if (A(by) && T(t)) hook('onHitThing', { player: A(by), thing: T(t), pos });
    },
    shot(by: number, pos: Pos, a: number, t: number) {
      const p = A(by);
      const w = p?.weapon;
      if (p && w?.reload && p.ammo === 0)
        game.after(w.reload, () => {
          if (p.weapon !== w || p.ammo > 0) return;
          p.setAmmo(w.ammo!);
          p.sound('reload');
        });
      if (p) hook('onShot', { player: p, pos, target: a ? A(a) : null, thing: t ? T(t) : null });
    },
    action(p: number, name: string) {
      if (!A(p)) return;
      hook('onAction', { player: A(p), action: name });
      sight(A(p)!);
    },
    emote(p: number, name: EmoteName) {
      if (A(p)) hook('onEmote', { player: A(p), emote: name });
    },
    loose(p: number, pull: number) {
      const a = A(p);
      if (a) hook('onLoose', { player: a, pull });
    },
    land(p: number, speed: number) {
      if (A(p)) hook('onLand', { player: A(p), speed });
    },
    fell(p: number) {
      const a = A(p);
      if (!a || !a.alive) return;
      if (has('onFall') || kits.some((k) => k.onFall)) hook('onFall', { player: a });
      else if (game.playing && !a.isNpc) a.kill(null, 'fall');
      if (a.alive && a.pos[1] < game.killY) toSpawn(a);
    },
    pickup(p: number, t: number) {
      const a = A(p);
      const e = T(t);
      if (!a || !e) return;
      a._hold = e;
      e.holder = a;
      e._stuck = null;
      hook('onPickup', { player: a, thing: e });
    },
    drop(p: number, t: number, thrown: boolean) {
      const a = A(p);
      const e = T(t);
      // The game may have put something else into these hands by now.
      if (a && a._hold === e) a._hold = null;
      if (e && e.holder === a) e.holder = null;
      if (a && e) hook('onDrop', { player: a, thing: e, thrown });
    },
    propHit(t: number, a: number, by: number, speed: number, dir: Pos) {
      const e = T(t);
      const p = A(a);
      if (!e || !p || !p.alive || (A(by) !== p && p.mate(A(by)))) return;
      if (hook('onThrowHit', { thing: e, player: p, by: by ? A(by) : null, speed, dir }) === false) return;
      if (A(by)) hook('onStruck', { player: p, by: A(by) });
      p.push([dir[0] * Math.min(12, speed * 0.8), 3, dir[2] * Math.min(12, speed * 0.8)]);
      p.stun(0.6);
    },
    propLand(t: number, speed: number) {
      if (T(t)) hook('onThingLand', { thing: T(t), speed });
    },
    arrived(p: number) {
      const a = A(p);
      if (!a) return;
      a.arrived = true;
      if (a.isNpc) hook('onArrive', { npc: a });
    },
    data(what: string, value: any) {
      if (what === 'games') game.games = value;
      hook('onData', { what, value });
    },
    dress(p: number, look: Look, animals: Partial<Animals>) {
      const a = A(p);
      if (!a) return;
      a._.look = look;
      a._animals = animals;
      hook('onDress', { player: a });
    },
    swap(p: number, name: string, bot: boolean, look: Look | null, saved: Record<string, any> | null, animals: Partial<Animals>) {
      const a = A(p);
      if (!a) return;
      a.name = name;
      a.isBot = bot;
      // Its last order is forgotten.
      a.arrived = true;
      if (look) a._.look = look;
      if (saved) a.saved = saved;
      a._animals = animals;
      a._sees = null;
      hook('onSwap', { player: a });
      // Another person has another look, and other animals.
      hook('onDress', { player: a });
      sight(a);
    },
    join(row: Row) {
      const a = new Actor(row);
      game.players.push(a);
      toSpawn(a, row.at ?? undefined);
      hook('onJoin', { player: a });
    },
    part(p: number) {
      const a = A(p);
      if (!a) return;
      game.players = game.players.filter((x) => x !== a);
      hook('onPart', { player: a });
      a._forget();
    },
  };

  /** A loose thing that has gone too far, fell out of the world, or lies where nobody can reach it. */
  const comeBack = (t: Thing, dt: number) => {
    const [x, y, z] = t.pos;
    const home = t._home;
    const still = t._last && V.dist(t._last, t.pos) < 0.02;
    t._last = [x, y, z];
    t._high = still && y > home[1] + 1.7 ? (t._high ?? 0) + dt : 0;
    if (V.flat(t, home) > t.stay! || y < Math.max(game.killY, home[1] - 8) || t._high > 2) t.pos = V.add(home, [0, 0.5, 0]);
  };

  /** What the hook hud says that somebody sees, when it has changed. */
  const sight = (p: Player) => {
    if ((p.isBot && !huds) || p.isNpc || !(has('hud') || kits.some((k) => k.hud))) return;
    const h: Hud = {};
    for (const k of [...kits, def]) {
      const more = k.hud && guard('hud', () => k.hud!(game, p));
      if (more) Object.assign(h, more, { off: { ...h.off, ...more.off } });
    }
    if (!Object.keys(h.off ?? {}).length) delete h.off;
    const now = JSON.stringify(h);
    if (now === (p as Actor)._sees) return;
    (p as Actor)._sees = now;
    p.hud(h);
  };
  /** Touches that a game has refused so far. */
  const later = new Map<string, { player: Actor; thing: Thing }>();
  let sightClock = 0;
  let brain: typeof __brain;
  let botClock = 0;
  let last: { secs: number; o: Parameters<ApiGame['finale']>[1]; f?: () => void } | null = null;
  const flush = () => {
    for (const t of things.values()) t._patch = null;
    for (const a of actors.values()) a._patch = null;
    const c = cmds;
    cmds = [];
    return JSON.stringify(c);
  };

  globalThis.__manifest = () => {
    if (!def) throw new Error('the script never called defineGame({ ... })');
    const { name, about, story, realm, camera, costume, players, teams, modes, controls, devices, tags, author, rating, lobby, arcade, endless, scores } = def;
    const settings = Object.assign({}, ...kits.map((k) => k.settings ?? {}), def.settings);
    const hooks = Object.keys(def).filter((k) => typeof def[k] === 'function');
    return JSON.stringify({
      name,
      about,
      story,
      realm,
      camera,
      costume,
      players,
      // Some kits end the match themselves.
      duration: def.duration ?? kits.find((k) => k.duration !== undefined)?.duration,
      teams,
      modes,
      settings,
      controls,
      devices,
      tags,
      author,
      rating,
      lobby,
      arcade,
      endless,
      scores,
      hooks,
      counts: Math.max(num(def.counts), ...kits.map((k) => num(k.counts))),
    });
  };

  globalThis.__setup = (json) => {
    const o = JSON.parse(json);
    seed = o.seed;
    huds = !!o.huds;
    game.settings = o.settings;
    game.teams = o.teams;
    game.timeLeft = o.duration;
    game.games = o.games ?? [];
    for (const r of o.roster) game.players.push(new Actor(r));
    if (def.music) game.music(def.music);
    hook('setup');
    for (const { was, gone, ...o } of handmade()) if (was === undefined && !gone) guard('handmade', () => game.spawn(o));
    for (const p of game.players) {
      toSpawn(p);
    }
    return flush();
  };

  globalThis.__frame = (json) => {
    const f = JSON.parse(json);
    since = nextId;
    for (const r of f.a) {
      const a = actors.get(r[0]);
      if (!a) continue;
      a.pos = [r[1], r[2], r[3]];
      a.vel = [r[4], r[5], r[6]];
      a.turn = r[7] * DEG;
      a.pitch = r[8] * DEG;
      const b = r[9];
      a.onGround = !!(b & 1);
      a.stunned = !!(b & 2);
      a.crouching = !!(b & 8);
      a.running = !!(b & 16);
      a.busy = !!(b & 32);
      a.ammo = r[10];
      const i = a.input;
      const w = r[11];
      i.jump = !!(w & 1);
      i.sprint = !!(w & 2);
      i.use = !!(w & 4);
      i.primary = !!(w & 8);
      i.secondary = !!(w & 16);
      i.crouch = !!(w & 32);
      i.touch = !!(w & 64);
      i.x = r[12];
      i.z = r[13];
      a.cursor = r[14] === null ? null : [r[14], 0, r[15]];
      a.tank = r[16];
      a.looping = r[17];
    }
    for (const r of f.e) {
      const t = things.get(r[0]);
      if (!t) continue;
      t._.pos = [r[1], r[2], r[3]];
      // Only when the engine has turned it: a number of one's own stays as it is.
      if (Math.abs(r[4] * DEG - t._.turn) > 0.01) t._.turn = r[4] * DEG;
    }
    if (f.start) {
      game.playing = true;
      // The kits start last: the first round begins when the game is ready.
      if (has('start')) guard('start', () => def.start!(game));
      for (const k of kits) if (k.start) guard('start', () => k.start!(game));
    }
    for (const [name, ...args] of f.ev) (EVENTS as Record<string, (...args: any[]) => void>)[name]?.(...args);
    // Before the start, what one sees is what the game says at first.
    if (!f.run && !game.playing && !game.ended && (sightClock += 1 / 30) > 0.2) {
      sightClock = 0;
      for (const p of game.players) sight(p);
    }
    if (f.run) {
      game.time += f.dt;
      passed += f.dt;
      if (timers.length)
        for (const t of [...timers]) {
          if (t.at > game.time || !timers.includes(t)) continue;
          if (t.every) t.at += t.every;
          else timers = timers.filter((x) => x !== t);
          guard('timer', t.f);
        }
      for (const t of things.values()) if (t.stay && t.loose && !t.holder && !t._stuck) comeBack(t, f.dt);
      if (!game.ended) {
        hook('tick', f.dt);
        sightClock += f.dt;
        if (sightClock > 0.2) {
          sightClock = 0;
          for (const p of game.players) sight(p);
          for (const [k, e] of [...later])
            if (!e.thing.exists || !e.thing.touch || !e.player.alive || !actors.has(e.player.id) || hook('onTouch', e) !== false) later.delete(k);
        }
        botClock += f.dt;
        if (botClock > 0.2) {
          const mind = has('bot') ? def : (kits.find((k) => k.bot) ?? brain);
          // Each time in another order, or the first one always has the first choice.
          for (const p of shuffle(game.players)) if (p.isBot && p.alive && !game.ended) guard('bot', () => mind.bot!(game, p, botClock));
          botClock = 0;
        }
        if (game.timeLeft !== null && !game.ended) {
          game.timeLeft = Math.max(0, game.timeLeft - f.dt);
          if (last && game.timeLeft <= last.secs) {
            const { o, f } = last;
            last = null;
            game.banner(o.text, { color: '#ffd23f', secs: 2.5, ...o });
            game.sound(o.sound ?? 'bell');
            if (o.music) game.music(o.music);
            if (f) guard('finale', f);
          }
          if (game.timeLeft === 0) {
            game.timeLeft = null;
            // A kit that has dealt with it returns false.
            if (hook('onTimeUp') !== false && !has('onTimeUp')) game.end({ reason: 'Time is up' });
          }
        }
      }
    }
    cmd('top', game.timeLeft, game.anonymous, game.killY);
    return flush();
  };

  globalThis.__game = () => game;
  // A script can tell who sees what; the engine asks for nothing else.
  globalThis.defineGame = (d: GameDefinition) => {
    if (def) throw new Error('defineGame was called twice');
    if (!d || typeof d !== 'object') throw new TypeError('defineGame needs an object');
    def = d;
    if (d.use !== undefined && !Array.isArray(d.use)) throw new TypeError('use: is a list of kits, like use: [rounds()]');
    kits = d.use ?? [];
    for (const h of handmade()) if (h?.was) hands.set(String(h.was), h);
    brain = globalThis.__brain;
  };
  /** Parts of models, short to write: PART.ball(at, size, color, more). */
  const PART = Object.fromEntries(
    Object.entries({ ball: 'sphere', cyl: 'cyl', slant: 'slant', cone: 'cone', box: 'box', ring: 'ring', rock: 'rock' }).map(([name, shape]) => [
      name,
      (at: Point, size: Point, color?: Color, more?: Partial<Part>): Part => ({ shape, at, size, color, ...more }),
    ]),
  );
  Object.assign(globalThis, { V, PART, rand, randInt, chance, pick, shuffle, best, clamp, lerp, mix, WEAPONS });
  /** Somebody and what they hold name each other, so in there a name has to be enough. */
  const text = (x: unknown): string => {
    if (typeof x === 'string') return x;
    try {
      return JSON.stringify(x);
    } catch {
      const seen: unknown[] = [];
      return JSON.stringify(x, (k, v) => {
        if (typeof v !== 'object' || !v) return v;
        if ((k && (v instanceof Actor || v instanceof Thing)) || seen.includes(v)) return (v.name ?? v.model ?? 'thing') + ' ' + (v.id ?? '');
        seen.push(v);
        return v;
      });
    }
  };
  const log = (...a: unknown[]) => cmd('log', a.map(text).join(' ').slice(0, 500), new Error().stack);
  globalThis.console = { log, info: log, warn: log, error: log };
})();

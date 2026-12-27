// Runs inside the sandbox before a game's script. It turns the engine's plain messages into the
// objects a script works with (game, players, things), and what the script changes into commands.
// The script's view is documented in games/forkade.d.ts; keep the two in step.
(() => {
  // The engine's own, whatever a script does to the global one.
  const JSON = { stringify: globalThis.JSON.stringify, parse: globalThis.JSON.parse };
  const ask = globalThis.__ask;
  delete globalThis.__ask;
  let cmds = [];
  let def = null;
  let inHook = 'script';
  const DEG = 180 / Math.PI;
  const cmd = (...c) => void cmds.push(c);
  const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const vec = (v) => {
    if (v && v.pos) v = v.pos;
    if (!Array.isArray(v)) throw new TypeError('expected a position [x, y, z], got ' + JSON.stringify(v));
    if (v.length === 2) return [num(v[0]), 0, num(v[1])];
    return [num(v[0]), num(v[1]), num(v[2])];
  };

  // --- Random numbers, the same for the same seed ---
  let seed = 1;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
  const randInt = (a, b) => Math.floor(rand(a, b + 1));
  const chance = (p) => Math.random() < p;
  const pick = (l) => l[Math.floor(Math.random() * l.length)];
  const shuffle = (l) => {
    const a = [...l];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const V = {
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
    /** The turn, in degrees, that looks from a to b. */
    turn: (a, b) => {
      a = vec(a);
      b = vec(b);
      return Math.atan2(a[0] - b[0], a[2] - b[2]) * DEG;
    },
    /** The direction that a turn looks to. */
    dir: (turn) => [-Math.sin(turn / DEG), 0, -Math.cos(turn / DEG)],
    /** So far from a place, in a direction or to where a turn looks. */
    go: (from, to, far) => V.add(vec(from), V.scale(typeof to === 'number' ? V.dir(to) : to, far)),
    /** How far one has to turn, -180 to 180. */
    bend: (from, to) => ((((to - from) % 360) + 540) % 360) - 180,
    dot: (a, b) => a[0] * b[0] + a[2] * b[2],
    /** Where somebody comes to who goes to a place that may lie in a circle: beside it, and a little farther around it. */
    around(to, at, r) {
      const [x, , z] = V.sub(to, vec(at));
      const far = Math.hypot(x, z);
      const out = (r - far) / (far || 1);
      return out > 0 ? [to[0] + x * out + z * out * 0.4, to[1], to[2] + z * out - x * out * 0.4] : to;
    },
    /** The tilt of a thing with this turn that leans so many degrees to where another turn looks. */
    lean(to, by, turn = 0) {
      const [x, , z] = V.dir(to - turn);
      const [s, c] = [Math.sin(by / DEG), Math.cos(by / DEG)];
      return [Math.atan2(z * s, c + x * x * (1 - c)), Math.asin(x * z * (c - 1)), Math.atan2(-x * s, c + z * z * (1 - c))].map((a) => a * DEG);
    },
    /** A point on the smooth way through all the points: 1.5 is halfway between the second and the third. */
    curve(points, at, closed = true) {
      const n = points.length;
      const i = Math.floor(at);
      const t = at - i;
      const p = (k) => points[closed ? (((i + k) % n) + n) % n : clamp(i + k, 0, n - 1)];
      const [a, b, c, d] = [p(-1), p(0), p(1), p(2)];
      return [0, 1, 2].map(
        (x) => 0.5 * (2 * b[x] + (c[x] - a[x]) * t + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * t * t + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * t ** 3),
      );
    },
    circle: (r, i, n, y = 0) => [Math.cos((i / n) * 2 * Math.PI) * r, y, Math.sin((i / n) * 2 * Math.PI) * r],
    /** All n points of a circle. */
    ring: (r, n, y = 0, from = 0) => Array.from({ length: n }, (_, i) => V.circle(r, i + from, n, y)),
  };

  // --- Things ---
  const ownModels = new Map();
  /** The size of a model, and whether it has a body. */
  const about = (model) => ownModels.get(model) ?? ask('model', [model]);
  const things = new Map();
  let nextId = 1000;
  const THING = {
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
    rope: null,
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
  const ids = (l) => (l === null || l === undefined ? null : (Array.isArray(l) ? l : [l]).map((p) => p.id));
  const out = (k, v) =>
    k === 'turn' ? num(v) / DEG : k === 'only' ? ids(v) : k === 'pos' || k === 'size' ? vec(v) : k === 'rope' && v ? { ...v, to: v.to?.id ?? -1 } : v;

  /** Whether a place is too near to one of these: places, things, or { at, radius }. */
  const close = (list, p, gap) => list.some((m) => (m.radius === undefined ? V.flat(m, p) : V.flat(m.at, p) - m.radius) < gap);

  /** Turns a place around the upright axis. */
  const spin = (p, turn) => {
    const [c, s] = [Math.cos(turn / DEG), Math.sin(turn / DEG)];
    return [p[0] * c + p[2] * s, p[1], p[2] * c - p[0] * s];
  };
  /** A whole moves its parts: they keep their place on it. */
  let leading = false;

  class Thing {
    constructor(o) {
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
      const first = {};
      if (o.model && o.size === undefined) first.size = null;
      for (const k in o) {
        if (k === 'tag' || k === 'data' || k === 'emote' || k === 'stay' || k === 'on') continue;
        if (!(k in THING)) throw new TypeError('spawn: unknown property "' + k + '"');
        this._[k] = k === 'pos' || k === 'size' ? vec(o[k]) : o[k];
        first[k] = out(k, o[k]);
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
      if (o.on) this.on = o.on;
    }
    /** The thing that this one is a part of. */
    get on() {
      return this._on ?? null;
    }
    set on(t) {
      if (t !== null && !(t instanceof Thing)) throw new TypeError('on: a thing, or null');
      for (let u = t; u; u = u._on) if (u === this) throw new TypeError('on: a thing can not be a part of itself');
      this._on?._parts.delete(this);
      this._on = t;
      t?._parts.add(this);
      if (t) this._keep(this.pos, this.turn);
    }
    /** Remembers its place on the whole, as if that looked to turn 0. */
    _keep(pos, turn) {
      const [at, on] = [this._on._at(), this._on._turnAt()];
      this._off = spin(V.sub(pos, at), -on);
      this._offTurn = turn - on;
    }
    /** Where it is going to be. A loose thing goes where it wants. */
    _at() {
      return (!this.loose && this._goal) || this.pos;
    }
    _turnAt() {
      return this._goalTurn ?? this.turn;
    }
    /** Everything that hangs on it goes along. */
    _lead(pos, turn, f) {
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
    _set(k, v) {
      if (!this.exists) return;
      // Who holds it lets go: it can't be in two places.
      if (k === 'pos') this.holder?.drop();
      // What one can carry falls and flies when it is let go.
      if (k === 'carry' && v) this.loose = true;
      if (k === 'pos') this._lead(vec(v), this.turn, (t, p) => (t.pos = p));
      if (k === 'turn') this._lead(this.pos, num(v), (t, p, turn) => ((t.pos = p), (t.turn = turn)));
      if (k === 'pos') this._free();
      this._[k] = k === 'pos' || k === 'size' ? vec(v) : v;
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
    moveTo(pos, secs = 1, turn) {
      if (!this.exists) return this;
      const to = vec(pos);
      const time = Math.max(0.03, num(secs, 1));
      this.holder?.drop();
      this._free();
      this._patch = null;
      const by = turn === undefined ? 0 : num(turn, this.turn) - this.turn;
      cmd('glide', this.id, to, time, by ? (this.turn + by) / DEG : null);
      // The parts of the parts too, each around the middle of the whole.
      const lead = (whole, place, look) =>
        whole._lead(place, look, (t, p, own) => {
          t._patch = null;
          cmd('glide', t.id, to, time, by ? own / DEG : null, V.sub(p, to), by / DEG);
          lead(t, p, own);
        });
      lead(this, to, this.turn + by);
      return this;
    }
    slide(pos, turn = this.turn) {
      // What was made in this very moment is not in the world yet.
      if (!this.exists) return vec(pos);
      // Its own parts are not in its way.
      const all = [this];
      for (const t of all) all.push(...t._parts);
      return ask('slide', [this.id, vec(pos), num(turn) / DEG, all.map((t) => t.id)]) || vec(pos);
    }
    covers(at, gap = 0) {
      const d = spin(V.sub(vec(at.pos ?? at), this.pos), -this.turn);
      return Math.abs(d[0]) < this.size[0] / 2 + gap && Math.abs(d[2]) < this.size[2] / 2 + gap;
    }
    push(v) {
      this._patch = null;
      if (this.exists) cmd('push', this.id, vec(v));
      return this;
    }
    attach(player, at = [0, 0, 0], o = {}) {
      if (player !== null && !(player instanceof Actor)) throw new TypeError('attach: a player, or null to set it free');
      const place = vec(at);
      const lean = o.lean ? o.lean.map((v) => num(v) / DEG) : undefined;
      this._goal = this._goalTurn = null;
      if (player) this.holder?.drop();
      else this._free();
      this._stuck = player;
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
    during(secs, props) {
      const was = (this._was ??= {});
      for (const [k, v] of Object.entries(props)) {
        if (!(k in THING)) throw new TypeError('during: unknown property "' + k + '"');
        const mark = { v: was[k] ? was[k].v : this[k] };
        was[k] = mark;
        this[k] = v;
        game.after(secs, () => {
          // Another one that began later is still going on.
          if (was[k] !== mark) return;
          delete was[k];
          this[k] = mark.v;
        });
      }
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
    collapse(o = {}) {
      if (!this.exists || this.falling) return this;
      const all = [];
      const add = (t) => {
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
    distance(o) {
      return V.dist(this, o);
    }
  }
  for (const k in THING)
    Object.defineProperty(Thing.prototype, k, {
      get() {
        return this._[k];
      },
      set(v) {
        this._set(k, v);
      },
    });

  // --- Players, bots and NPCs ---
  const actors = new Map();
  const ACTOR = {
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
    look: null,
    nameHidden: false,
    glow: null,
    scale: 1,
    ghost: false,
  };
  class Actor {
    constructor(row) {
      this.id = row.id;
      this.name = row.name;
      this.isBot = row.bot;
      this.isNpc = row.npc ?? false;
      this.data = {};
      this.saved = row.saved ?? {};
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
      this.input = { x: 0, z: 0, jump: false, sprint: false, use: false, primary: false, secondary: false, crouch: false };
      this.cursor = null;
      this.tank = 1;
      this.looping = false;
      this._hold = null;
      this._respawn = null;
      actors.set(this.id, this);
    }
    _set(k, v) {
      const old = this._[k];
      // What hardly changes from step to step is not worth a message.
      if (Object.is(old, v) ? typeof v !== 'object' : (k === 'speed' || k === 'grip') && Math.abs(old - v) < 0.015 && v !== 1) return;
      this._[k] = v;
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
    mount(ride, o, at, how) {
      this.ride = ride;
      return new Thing(o).attach(this, at, how);
    }
    teleport(pos, turn) {
      this.pos = vec(pos);
      if (turn !== undefined) this.turn = turn;
      cmd('A!', this.id, 'teleport', this.pos, turn === undefined ? null : num(turn) / DEG);
    }
    push(v) {
      cmd('A!', this.id, 'push', vec(v));
    }
    stun(secs = 1) {
      this.stunned = true;
      cmd('A!', this.id, 'stun', num(secs, 1));
    }
    /** Whether both are in the same team. */
    mate(o) {
      return !!o && this.team >= 0 && o.team === this.team;
    }
    /** A hit of any kind: asks onHit, then pushes, stuns and hurts. Returns whether it counted. */
    hit(o = {}) {
      if (!this.alive) return false;
      const by = o.by ?? null;
      if (by !== this && !o.friends && this.mate(by)) return false;
      const away = by ? V.sub(this.pos, by.pos) : [0, 0, 0];
      const dir = o.dir ? V.norm(o.dir) : V.norm([away[0], 0, away[2]]);
      const e = { player: this, by, weapon: o.weapon ?? {}, dir, dist: o.dist ?? V.len(away), damage: num(o.damage) };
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
    ready(name, secs = 1) {
      if (this.wait(name) > 0) return false;
      (this._cool ??= {})[name] = game.time + num(secs, 1);
      return true;
    }
    /** Something that lasts for some seconds from now: wait(name) is what is left of it. */
    effect(name, secs = 1) {
      if (name === null) return void (this._cool = {});
      (this._cool ??= {})[name] = game.time + num(secs, 1);
    }
    /** Seconds until ready(name) is true again. */
    wait(name) {
      return Math.max(0, (this._cool?.[name] ?? 0) - game.time);
    }
    damage(n, by = null, how = '') {
      if (!this.alive || !game.playing) return;
      this.hp = Math.max(0, this.hp - num(n));
      if (this.hp <= 0) this.kill(by, how);
      else this.sound('hurt');
    }
    heal(n) {
      if (this.alive) this.hp = Math.min(this.maxHp || 100, this.hp + num(n));
    }
    kill(by = null, how = '') {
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
    revive(pos) {
      if (this._respawn) this._respawn();
      this._respawn = null;
      this.alive = true;
      this.hp = this.maxHp || 100;
      cmd('A!', this.id, 'revive');
      if (pos) this.teleport(pos, Array.isArray(pos) ? pos[3] : undefined);
      else toSpawn(this);
      if (!this.isNpc) hook('onRevive', { player: this });
    }
    give(weapon) {
      if (typeof weapon === 'string') {
        if (!Object.hasOwn(WEAPONS, weapon)) throw new TypeError('give: there is no weapon "' + weapon + '"; there are: ' + Object.keys(WEAPONS).join(', '));
        weapon = WEAPONS[weapon];
      }
      this.weapon = weapon ? { ...weapon } : null;
      this.ammo = weapon ? num(weapon.ammo, -1) : 0;
      cmd('A!', this.id, 'weapon', this.weapon);
    }
    setAmmo(n) {
      this.ammo = n;
      cmd('A!', this.id, 'ammo', num(n));
    }
    pickUp(thing) {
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
    gain(points, text) {
      this.score += points;
      this.tip((points < 0 ? '' : '+') + points + (text ? ' ' + text : ''));
    }
    /** A ring on the floor around this player, which nobody else sees: who am I? */
    mark(color = '#ffffff') {
      return game.spawn({ shape: 'ring', size: [1.3, 0.05, 1.3], color, mat: 'glow', only: this }).attach(this, [0, 0.05, 0]);
    }
    tip(text) {
      cmd('tell', this.id, { e: 'tip', text: String(text) });
    }
    banner(text, o = {}) {
      cmd('tell', this.id, { e: 'banner', text: String(text), ...o });
    }
    sound(n, o = {}) {
      cmd('tell', this.id, { e: 'sound', n, v: o.volume });
    }
    shake(v = 0.4) {
      cmd('tell', this.id, { e: 'shake', v });
    }
    hud(h) {
      cmd('hud', this.id, h);
    }
    open(panel, arg) {
      cmd('tell', this.id, { e: 'ui', panel, arg });
    }
    say(text, secs = 2.5) {
      cmd('A!', this.id, 'say', String(text), secs);
    }
    emote(name, secs = 2) {
      cmd('A!', this.id, 'emote', name, secs);
    }
    // Orders for bots and NPCs. An order holds until the next one.
    goTo(to, o = {}) {
      this.arrived = false;
      const t = to instanceof Actor ? { a: to.id } : to instanceof Thing ? { e: to.id } : { p: vec(to) };
      cmd('A!', this.id, 'go', { ...t, run: !!o.run, near: num(o.near, 0.5) });
    }
    wander(o = {}) {
      if (!this.arrived && !o.force) return;
      const c = o.around ? vec(o.around) : this.pos;
      const r = num(o.radius, 8);
      this.goTo([c[0] + rand(-r, r), c[1], c[2] + rand(-r, r)], o);
    }
    flee(from, o = {}) {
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
    lookAt(to) {
      cmd('A!', this.id, 'look', vec(to));
    }
    /** Goes to a thing and uses it, also when it takes a while. */
    useThing(thing, o = {}) {
      this.arrived = false;
      cmd('A!', this.id, 'useThing', thing.id, !!o.run);
    }
    /** Aims at somebody and strikes or fires as soon as it can hit; error in degrees. */
    attack(target, o = {}) {
      cmd('A!', this.id, 'attack', target ? { a: target.id, error: num(o.error, 4), delay: num(o.delay, 0.35) } : null);
    }
    press(button, at) {
      if (at) this.lookAt(at);
      cmd('A!', this.id, 'press', button);
    }
    canSee(o, range = 60) {
      return ask('see', [this.id, o instanceof Actor ? { a: o.id } : { p: vec(o), e: o instanceof Thing ? o.id : 0 }, range]);
    }
    /** What the crosshair is on. */
    aim(range = 40) {
      const r = ask('aim', [this.id, range]);
      return {
        pos: r.pos,
        dist: r.dist,
        color: r.color,
        player: r.a ? (actors.get(r.a) ?? null) : null,
        thing: r.e ? (things.get(r.e) ?? null) : null,
      };
    }
    distance(o) {
      return V.dist(this, o);
    }
    /** Seen from above: 1 is straight ahead, 0 beside, -1 behind. */
    facing(o) {
      const [x, , z] = V.sub(o?.pos ?? o, this.pos);
      const far = Math.hypot(x, z);
      const dir = V.dir(this.turn);
      return far < 0.01 ? 1 : (x * dir[0] + z * dir[2]) / far;
    }
    /** The nearest of a list, or null. */
    nearest(list) {
      let best = null;
      let bestD = Infinity;
      for (const t of list) {
        const d = t === this ? Infinity : V.dist(this, t);
        if (d < bestD) [best, bestD] = [t, d];
      }
      return best;
    }
    /** The nearest of a list, or the one that is worth most, that no other bot goes for. It is taken until this one
     *  claims again or dies. */
    claim(list, worth) {
      this._claim = null;
      const taken = new Set(game.players.filter((p) => p !== this && p.isBot && p.alive).map((p) => p._claim));
      const free = list.filter((t) => !taken.has(t) && t.exists !== false && t.alive !== false);
      if (!worth) return (this._claim = this.nearest(free));
      let best = -Infinity;
      for (const t of free) {
        const w = worth(t);
        if (w > best) [best, this._claim] = [w, t];
      }
      return this._claim;
    }
    /** Living players of other teams, the nearest first. */
    foes() {
      return game.alive.filter((o) => o !== this && !o.hidden && (this.team < 0 || o.team !== this.team)).sort((a, b) => this.distance(a) - this.distance(b));
    }
    /** For bots: goes for somebody with the weapon in hand, keeps its distance with a gun, moves sideways. */
    fight(foe = this.foes()[0], o = {}) {
      if (!foe) return this.attack(null);
      if (this._hold) {
        // Who still swings at somebody doesn't throw.
        this.attack(null);
        this.lookAt(foe);
        return this.distance(foe) < 7 && chance(0.3) ? this.press('primary') : this.goTo(foe, { near: 4 });
      }
      const gun = this.weapon?.kind === 'gun' || this.weapon?.kind === 'bow';
      // A weapon that scatters is for close by.
      const range = !gun ? 1.2 : this.weapon.pellets > 1 ? Math.min(this.weapon.range * 0.6, 45 / this.weapon.spread) : Math.min(this.weapon.range * 0.6, 17);
      this.attack(foe, { error: gun ? 5 : 10, delay: gun ? 0.6 : 0.3, ...o });
      if (!gun) return this.goTo(foe, { near: 1.1, run: this.distance(foe) > 3 });
      if (!this.canSee(foe)) return this.goTo(foe, { near: 1 });
      if (this.distance(foe) > range) return this.goTo(foe, { near: range * 0.6 });
      if (this.arrived) this.goTo(V.add(this.pos, V.scale(V.dir(this.turn + 90), pick([-3, 3]))));
    }
    /** Moves the picture of this player: a mode, or a place and what it looks at. null is normal again. */
    camera(o) {
      cmd('tell', this.id, {
        e: 'camera',
        cam: o ? { mode: o.mode, at: o.at && vec(o.at), to: o.to && vec(o.to), fov: o.fov, follow: o.follow?.id, back: o.back, up: o.up } : null,
      });
    }
    save(o) {
      Object.assign(this.saved, o);
      cmd('save', this.id, this.saved);
    }
    /** What this one had is free again. */
    _forget() {
      if (this._hold) this._hold.holder = null;
      this._hold = null;
      this._respawn?.();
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
      get() {
        return this._[k];
      },
      set(v) {
        // A sum that went wrong would show up as 0 much later, and nobody would know why.
        if (typeof ACTOR[k] === 'number' && !Number.isFinite(v)) throw new TypeError(k + ' has to be a number, not ' + v);
        if (this._[k] !== v || typeof v === 'object') this._set(k, v);
      },
    });

  const WEAPONS = {
    fists: { kind: 'melee', model: null, damage: 0, range: 1.7, cooldown: 0.55, push: 9, stun: 0.35 },
    club: { kind: 'melee', model: 'club', damage: 40, range: 2, cooldown: 0.7, push: 7, stun: 0.2 },
    axe: { kind: 'melee', model: 'axe', damage: 60, range: 2.1, cooldown: 0.8, push: 5, stun: 0.2 },
    sword: { kind: 'melee', model: 'sword', damage: 44, range: 2.2, cooldown: 0.55, push: 4 },
    pistol: { kind: 'gun', model: 'pistol', damage: 32, range: 60, cooldown: 0.36, spread: 0.6, ammo: 12, push: 2 },
    rifle: { kind: 'gun', model: 'rifle', damage: 14, range: 80, cooldown: 0.11, spread: 2, ammo: 30, push: 1, auto: true },
    shotgun: { kind: 'gun', model: 'shotgun', damage: 13, range: 22, cooldown: 0.9, spread: 5, pellets: 8, ammo: 8, push: 5 },
    bow: { kind: 'bow', model: 'bow', damage: 40, range: 40, cooldown: 0.75, push: 3 },
    paintgun: { kind: 'gun', model: 'paintgun', damage: 100, range: 45, cooldown: 0.9, spread: 0.2, push: 0 },
  };

  /** A place to start at. A fourth number is the turn. */
  const spot = (v) => (typeof v[3] === 'number' ? [...vec(v), num(v[3])] : vec(v));
  /** Without a turn of its own one looks to the middle. */
  const toSpawn = (p, at = spawnPoint(p)) => p.teleport(at, at[3] ?? V.turn(at, [0, 0, 0]));
  const spawnPoint = (p) => {
    for (const k of [def, ...kits]) {
      const own =
        k.spawnPoint &&
        guard('spawnPoint', () => {
          const at = k.spawnPoint(game, p);
          return at ? spot(at) : null;
        });
      if (own) return own;
    }
    const l = game.spawnPoints;
    if (!l.length) return V.circle(3, game.players.indexOf(p), Math.max(1, game.players.length), 0.1);
    // The free point that is farthest from the others.
    let best = l[0];
    let bestD = -1;
    for (const s of shuffle(l)) {
      const d = Math.min(99, ...game.players.filter((o) => o !== p && o.alive).map((o) => V.dist(o.pos, s)));
      if (d > bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  };

  // --- The game ---
  let timers = [];
  let timerId = 0;
  let kits = [];
  const has = (name) => typeof def?.[name] === 'function';
  /** The kits come first; one that returns false ends it there. */
  const hook = (name, ...args) => {
    for (const k of kits) if (typeof k[name] === 'function' && guard(name, () => k[name](game, ...args)) === false) return false;
    const f = def?.[name];
    if (!f) return undefined;
    return guard(name, () => f.call(def, game, ...args));
  };
  const guard = (name, f) => {
    const before = inHook;
    inHook = name;
    try {
      return f();
    } catch (e) {
      if (e && e.message === 'interrupted') throw e;
      cmd('err', name, String(e && e.message ? e.name + ': ' + e.message : e), String((e && e.stack) || ''));
      return undefined;
    } finally {
      inHook = before;
    }
  };

  const game = {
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
      for (const t of [...things.values()]) if (tags.includes(t.tag)) t.remove();
    },
    spawn: (o) => new Thing(o),
    /** A place on the floor where nothing stands, or null. */
    freePlace(o = {}) {
      const c = o.at ? vec(o.at) : [0, 0, 0];
      const [r, inner] = [num(o.radius, 12), num(o.inner)];
      for (let i = 0; i < num(o.tries, 20); i++) {
        // Everywhere as likely, not more often near the middle.
        const off = o.size ? [rand(-0.5, 0.5) * o.size[0], 0, rand(-0.5, 0.5) * o.size[1]] : V.circle(Math.sqrt(rand(inner * inner, r * r)), rand(1), 1);
        const p = [c[0] + off[0], 0, c[2] + off[2]];
        if (close(o.avoid ?? [], p, num(o.gap, 2)) || (o.where && !o.where(p))) continue;
        const y = game.floorAt(p[0], p[2]);
        if (y !== null && y <= num(o.high)) return [p[0], y + num(o.up), p[2]];
      }
      return null;
    },
    npc(o = {}) {
      // Far from the numbers of the players: a lobby counts them up for weeks.
      const id = 1e9 + nextId++;
      const pos = vec(o.pos ?? [0, 0, 0]);
      const look = o.look ?? ask('look', [Math.floor(Math.random() * 1e5)]);
      cmd('N+', id, { pos, look, name: o.name ?? null, turn: num(o.turn) / DEG });
      const a = new Actor({ id, name: o.name ?? null, bot: true, npc: true, look, pos });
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
        const part = (k) => ({ ...p, at: [x * k, y, z], size, turn: p.turn && [a, b * k, c * k] });
        return both ? [part(1), part(-1)] : [part(1)];
      });
      if (!parts.length) throw new TypeError('model: "' + name + '" has no parts');
      const size = o.size
        ? vec(o.size)
        : [0, 1, 2].map((i) =>
            i === 1 ? Math.max(...parts.map((p) => p.at[1] + p.size[1] / 2)) : 2 * Math.max(...parts.map((p) => Math.abs(p.at[i]) + p.size[i] / 2)),
          );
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
    banner: (text, o = {}) => cmd('tell', null, { e: 'banner', text: String(text), ...o }),
    feed: (text) => cmd('tell', null, { e: 'feed', text: String(text) }),
    sound: (n, at, o = {}) => cmd('tell', null, { e: 'sound', n, p: at ? vec(at) : undefined, v: o.volume }),
    fx(n, at, o = {}) {
      cmd('tell', null, { e: 'fx', n, p: vec(at), color: o.color, size: o.size, to: o.to ? vec(o.to) : undefined });
      if (o.sound) game.sound(o.sound, at, o);
    },
    shake: (v = 0.4) => cmd('tell', null, { e: 'shake', v }),
    /** Takes the colour out of the world, and gives it back where the game paints. */
    grey(o) {
      if (!o) return cmd('grey', null);
      const cell = clamp(num(o.cell, 2), 0.5, 8);
      const [nx, nz] = [0, 1].map((i) => clamp(Math.ceil(num(o.size?.[i], 40) / cell), 1, 64));
      const at = vec(o.at ?? [0, 0, 0]);
      const [x0, z0] = [at[0] - (nx * cell) / 2, at[2] - (nz * cell) / 2];
      const bare = (o.bare ?? []).map((b) => (b.at && !Array.isArray(b) ? [vec(b.at)[0], vec(b.at)[2], num(b.radius, 1)] : [vec(b)[0], vec(b)[2], 1]));
      cmd('grey', { at, nx, nz, cell, flowers: o.flowers ?? [], bare });
      // Each cell has 0 to 9, so that all of them fit into one line of digits.
      const cells = new Uint8Array(nx * nz);
      let sum = 0;
      /** Calls f(index, how much of it the circle covers) for each cell. */
      const each = (to, r, f) => {
        const [x, , z] = vec(to);
        for (let k = Math.max(0, Math.floor((z - r - z0) / cell)); k < Math.min(nz, (z + r - z0) / cell + 1); k++)
          for (let i = Math.max(0, Math.floor((x - r - x0) / cell)); i < Math.min(nx, (x + r - x0) / cell + 1); i++) {
            const part = (r - Math.hypot(x0 + (i + 0.5) * cell - x, z0 + (k + 0.5) * cell - z)) / cell + 0.5;
            if (part > 0) f(k * nx + i, Math.min(1, part));
          }
      };
      const change = (to, r, how) => {
        const list = [];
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
        paint: (to, r) => change(to, r, Math.max),
        wash: (to, r) => change(to, r, (old, v) => Math.min(old, 9 - v)),
        share(to, r) {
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
      const made = [];
      if (o.floor) made.push(game.block([cx, cy - 0.3, cz], [w, 0.3, d], o.floor, { pattern: o.floorPattern ?? 'planks' }));
      for (const side of ['n', 'e', 's', 'w']) {
        const along = side === 'n' || side === 's';
        const L = along ? w : d;
        const holes = (o.openings ?? []).filter((x) => x.side === side).sort((a, b) => num(a.at) - num(b.at));
        let from = -L / 2;
        const put = (a, b, y, hh) => {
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
      const flat = points.map((p) => [vec(p)[0], 0.01, vec(p)[2]]);
      const along = [];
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
    /** A wooden fence from one place to another. */
    fence(from, to, o = {}) {
      const color = o.color ?? '#fff3e0';
      const long = V.dist(from, to);
      const turn = V.turn(from, to);
      const mid = V.lerp(vec(from), vec(to), 0.5);
      for (const y of [0.45, 0.9]) game.spawn({ pos: V.add(mid, [0, y, 0]), turn, size: [0.09, 0.09, long], color });
      const n = Math.round(long / 1.4);
      for (let i = 0; i <= n; i++) game.spawn({ pos: V.lerp(vec(from), vec(to), i / n), turn, size: [0.13, 1.05, 0.13], color });
      game.spawn({ shape: 'none', pos: mid, turn, size: [0.14, 1.05, long], solid: true });
    },
    /** Puts models around at random places, not nearer than `gap` to each other or the avoided points. */
    scatter(model, count, o = {}) {
      const made = [];
      const c = vec(o.at ?? [0, 0, 0]);
      const outer = num(o.radius, 20);
      const inner = num(o.inner, 0);
      // Not into what already stands there. Floors and whole buildings of the map don't count.
      const wide = (s) => Math.max(s[0], s[2]) * 0.45;
      const sizes = {};
      const sizeOf = (m) => (sizes[m] ??= o.size ? vec(o.size) : about(m).size);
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
    teamScore: (n) => game.team(n).reduce((s, p) => s + p.score, 0),
  };

  // --- Messages from the engine ---
  const A = (id) => actors.get(id) ?? null;
  const T = (id) => things.get(id) ?? null;
  const EVENTS = {
    use(p, t) {
      if (A(p) && T(t)) hook('onUse', { player: A(p), thing: T(t) });
    },
    touch(p, t) {
      const e = { player: A(p), thing: T(t) };
      // Who may not have it yet and stands on it is asked again.
      if (e.player && e.thing && hook('onTouch', e) === false) later.set(p + ' ' + t, e);
    },
    leave(p, t) {
      later.delete(p + ' ' + t);
      if (A(p) && T(t)) hook('onLeave', { player: A(p), thing: T(t) });
    },
    bump(a, b, force) {
      if (A(a) && A(b)) hook('onBump', { player: A(a), other: A(b), force });
    },
    hit(target, by, w, dir, dist) {
      const t = A(target);
      const b = A(by);
      if (!t || !t.alive || !b) return;
      const weapon = w ?? {};
      const { damage, push, stun, kind } = weapon;
      t.hit({ by: b, weapon, dir, dist, damage, push, stun, how: kind, sound: null });
    },
    work(p, t) {
      const a = A(p);
      const e = T(t);
      if (!a || !e) return;
      if (e.emote) a.emote(e.emote, e.hold + 0.2);
      hook('onWork', { player: a, thing: e });
    },
    hitThing(by, t, pos) {
      if (A(by) && T(t)) hook('onHitThing', { player: A(by), thing: T(t), pos });
    },
    shot(by, pos, a, t) {
      const p = A(by);
      const w = p?.weapon;
      if (w?.reload && p.ammo === 0)
        game.after(w.reload, () => {
          if (p.weapon !== w || p.ammo > 0) return;
          p.setAmmo(w.ammo);
          p.sound('reload');
        });
      if (p) hook('onShot', { player: A(by), pos, target: a ? A(a) : null, thing: t ? T(t) : null });
    },
    action(p, name) {
      if (!A(p)) return;
      hook('onAction', { player: A(p), action: name });
      sight(A(p));
    },
    emote(p, name) {
      if (A(p)) hook('onEmote', { player: A(p), emote: name });
    },
    loose(p, pull) {
      const a = A(p);
      if (a) hook('onLoose', { player: a, pull });
    },
    land(p, speed) {
      if (A(p)) hook('onLand', { player: A(p), speed });
    },
    fell(p) {
      const a = A(p);
      if (!a || !a.alive) return;
      if (has('onFall') || kits.some((k) => k.onFall)) hook('onFall', { player: a });
      else if (game.playing && !a.isNpc) a.kill(null, 'fall');
      if (a.alive && a.pos[1] < game.killY) toSpawn(a);
    },
    pickup(p, t) {
      const a = A(p);
      const e = T(t);
      if (!a || !e) return;
      a._hold = e;
      e.holder = a;
      e._stuck = null;
      hook('onPickup', { player: a, thing: e });
    },
    drop(p, t, thrown) {
      const a = A(p);
      const e = T(t);
      // The game may have put something else into these hands by now.
      if (a && a._hold === e) a._hold = null;
      if (e && e.holder === a) e.holder = null;
      if (a && e) hook('onDrop', { player: a, thing: e, thrown });
    },
    propHit(t, a, by, speed, dir) {
      const e = T(t);
      const p = A(a);
      if (!e || !p || !p.alive || (A(by) !== p && p.mate(A(by)))) return;
      if (hook('onThrowHit', { thing: e, player: p, by: by ? A(by) : null, speed, dir }) === false) return;
      if (A(by)) hook('onStruck', { player: p, by: A(by) });
      p.push([dir[0] * Math.min(12, speed * 0.8), 3, dir[2] * Math.min(12, speed * 0.8)]);
      p.stun(0.6);
    },
    propLand(t, speed) {
      if (T(t)) hook('onThingLand', { thing: T(t), speed });
    },
    arrived(p) {
      const a = A(p);
      if (!a) return;
      a.arrived = true;
      if (a.isNpc) hook('onArrive', { npc: a });
    },
    data(what, value) {
      if (what === 'games') game.games = value;
      hook('onData', { what, value });
    },
    dress(p, look, animals) {
      const a = A(p);
      if (!a) return;
      a._.look = look;
      a._animals = animals;
      hook('onDress', { player: a });
    },
    swap(p, name, bot, look, saved, animals) {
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
    join(row) {
      const a = new Actor(row);
      game.players.push(a);
      toSpawn(a, row.at ?? undefined);
      hook('onJoin', { player: a });
    },
    part(p) {
      const a = A(p);
      if (!a) return;
      hook('onPart', { player: a });
      a._forget();
      game.players = game.players.filter((x) => x !== a);
    },
  };

  /** A loose thing that has gone too far, fell out of the world, or lies where nobody can reach it. */
  const comeBack = (t, dt) => {
    const [x, y, z] = t.pos;
    const home = t._home;
    const still = t._last && V.dist(t._last, t.pos) < 0.02;
    t._last = [x, y, z];
    t._high = still && y > home[1] + 1.7 ? (t._high ?? 0) + dt : 0;
    if (V.flat(t, home) > t.stay || y < Math.max(game.killY, home[1] - 8) || t._high > 2) t.pos = V.add(home, [0, 0.5, 0]);
  };

  /** What the hook hud says that somebody sees, when it has changed. */
  const sight = (p) => {
    if (p.isBot || p.isNpc || !(has('hud') || kits.some((k) => k.hud))) return;
    const h = {};
    for (const k of [...kits, def]) if (k.hud) Object.assign(h, guard('hud', () => k.hud(game, p)) ?? {});
    const now = JSON.stringify(h);
    if (now === p._sees) return;
    p._sees = now;
    p.hud(h);
  };
  /** Touches that a game has refused so far. */
  const later = new Map();
  let sightClock = 0;
  let brain = null;
  let botClock = 0;
  const flush = () => {
    for (const t of things.values()) t._patch = null;
    for (const a of actors.values()) a._patch = null;
    const c = cmds;
    cmds = [];
    return JSON.stringify(c);
  };

  globalThis.__manifest = () => {
    if (!def) throw new Error('the script never called defineGame({ ... })');
    const { name, about, realm, camera, costume, players, teams, modes, controls, devices, tags, rating, lobby, arcade, endless, scores } = def;
    const settings = Object.assign({}, ...kits.map((k) => k.settings ?? {}), def.settings);
    const hooks = Object.keys(def).filter((k) => typeof def[k] === 'function');
    return JSON.stringify({
      name,
      about,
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
    game.settings = o.settings;
    game.teams = o.teams;
    game.timeLeft = o.duration;
    game.games = o.games ?? [];
    for (const r of o.roster) game.players.push(new Actor(r));
    if (def.music) game.music(def.music);
    hook('setup');
    for (const p of game.players) {
      toSpawn(p);
    }
    return flush();
  };

  globalThis.__frame = (json) => {
    const f = JSON.parse(json);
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
      if (has('start')) guard('start', () => def.start(game));
      for (const k of kits) if (k.start) guard('start', () => k.start(game));
    }
    for (const [name, ...args] of f.ev) EVENTS[name]?.(...args);
    // Before the start, what one sees is what the game says at first.
    if (!f.run && !game.playing && !game.ended && (sightClock += 1 / 30) > 0.2) {
      sightClock = 0;
      for (const p of game.players) sight(p);
    }
    if (f.run) {
      game.time += f.dt;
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
          for (const p of shuffle(game.players)) if (p.isBot && p.alive && !game.ended) guard('bot', () => mind.bot(game, p, botClock));
          botClock = 0;
        }
        if (game.timeLeft !== null && !game.ended) {
          game.timeLeft = Math.max(0, game.timeLeft - f.dt);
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

  // A script can tell who sees what; the engine asks for nothing else.
  globalThis.defineGame = (d) => {
    if (def) throw new Error('defineGame was called twice');
    if (!d || typeof d !== 'object') throw new TypeError('defineGame needs an object');
    def = d;
    if (d.use !== undefined && !Array.isArray(d.use)) throw new TypeError('use: is a list of kits, like use: [rounds()]');
    kits = d.use ?? [];
    brain = globalThis.__brain;
  };
  /** Parts of models, short to write: PART.ball(at, size, color, more). */
  const PART = Object.fromEntries(
    Object.entries({ ball: 'sphere', cyl: 'cyl', cone: 'cone', box: 'box', ring: 'ring', rock: 'rock' }).map(([name, shape]) => [
      name,
      (at, size, color, more) => ({ shape, at, size, color, ...more }),
    ]),
  );
  Object.assign(globalThis, { V, PART, rand, randInt, chance, pick, shuffle, clamp, lerp, WEAPONS });
  const log = (...a) =>
    cmd(
      'log',
      a
        .map((x) => (typeof x === 'string' ? x : JSON.stringify(x)))
        .join(' ')
        .slice(0, 500),
    );
  globalThis.console = { log, info: log, warn: log, error: log };
})();

// Whistle Stop: hide and seek in a big house. Whoever hides is a piece of furniture, and has to whistle.
const W = 40;
const D = 32;
const H = 3.4;
const GOLD = '#ffd23f';
const RED = '#ff5d5d';
/** How near one must be to the seeker for a cheeky whistle, and the seconds between two. */
const CHEEKY = 8;
const REST = 10;
/** The last seconds of a round, and how often everybody whistles then. */
const LAST = 20;
const HURRY = 6;

/** Everything that one can be. Of each there are several in the house. */
const KINDS: Record<string, ThingOptions> = {
  'a chair': { model: 'chair', size: [0.7, 1.15, 0.7], color: '#7b2d3b', color2: '#c9a227' },
  'a stool': { model: 'stool', size: [0.6, 0.7, 0.6], color: '#b5764a' },
  'a barrel': { model: 'barrel', size: [0.85, 1.1, 0.85], color: '#9a6238' },
  'a crate': { model: 'crate', size: [0.95, 0.95, 0.95], color: '#c99a5b' },
  'a plant': { model: 'plant', size: [0.8, 1.4, 0.8], color: '#5fa35f' },
  'a lamp': { model: 'lamp', size: [0.6, 1.7, 0.6], color: '#ffd9a0' },
  'a clock': { model: 'clock', size: [0.75, 2.1, 0.55], color: '#6b4128' },
  'a statue': { model: 'statue', size: [0.85, 1.9, 0.85], color: '#e6dfd0' },
  'a bin': { model: 'bin', size: [0.65, 0.95, 0.65], color: '#4f7a72' },
  'a giant duck': { model: 'duck', size: [0.9, 0.9, 0.9], color: GOLD },
  'a giant teapot': { model: 'teapot', size: [1, 0.85, 0.8], color: '#8fb8de' },
};
const NAMES = Object.keys(KINDS);

/** The hall and four rooms: the middle, how much of it is free, and how many objects are in it. */
const ROOMS: { at: Pos; size: [number, number]; count: number; rug: Color }[] = [
  { at: [0, 0, 0], size: [12, 30], count: 44, rug: '#8c2f3f' },
  { at: [-13.5, 0, -8], size: [11.4, 14.2], count: 28, rug: '#2f5a4b' },
  { at: [13.5, 0, -8], size: [11.4, 14.2], count: 28, rug: '#d9a45b' },
  { at: [-13.5, 0, 8], size: [11.4, 14.2], count: 28, rug: '#4a4a86' },
  { at: [13.5, 0, 8], size: [11.4, 14.2], count: 28, rug: '#6f9a5a' },
];
const DOORS = [-1, 1].flatMap((k): Pos[] => [
  [k * 7, 0, -8],
  [k * 7, 0, 8],
  [k * 13.5, 0, 0],
]);
/** Big furniture that nobody can be: it is cover, and shows which room this is. */
const FURNITURE: [ModelName, number, number, number, ThingOptions?][] = [
  ...[-18, -15, -12, -9].map((x): [ModelName, number, number, number] => ['bookshelf', x, -15.4, 180]),
  ...[10, 13, 16].map((x): [ModelName, number, number, number] => ['counter', x, -15.2, 180]),
  ['bookshelf', -13.5, -8, 90],
  ['sofa', -18.9, -7, -90, { color: '#2f6b5a' }],
  ['fridge', 19.1, -14.8, 90],
  ['roundtable', 13.5, -8, 0],
  ['piano', -13.5, 14.4, 0],
  ['sofa', -18.9, 7, -90, { color: '#5a4a96' }],
  ['roundtable', -13.5, 7.5, 0],
  ['fountain', 13.5, 8, 0, { size: [2.8, 1.8, 2.8] }],
  ['bench', 19, 5, 90],
  ['bench', 19, 11, 90],
  ['table', 0, -9, 0, { size: [2, 0.85, 4], color: '#f7f1e6', color2: '#5a3825' }],
  ['table', 0, 9, 0, { size: [2, 0.85, 4], color: '#f7f1e6', color2: '#5a3825' }],
];
const SIDES = ['ahead of you', 'to your left', 'behind you', 'to your right'];

defineGame({
  name: 'Whistle Stop',
  about:
    'Hide and seek, and everybody who hides is an object: a chair, a clock, a giant duck. The seeker has 10 bullets, and gets 2 back for everybody they find. Every 15 seconds all objects have to whistle, and everybody sees the notes: sneak away afterwards, or stay and hope? Whistle on purpose close to the seeker, and you get a point for being cheeky.',
  author: 'FranzHUI',
  story: `
    You hide in a big house as a piece of furniture, or you are the seeker who has to find out which chair is a friend.
    Aim: most points after all rounds. Everybody is the seeker at least once. With many players there are two of them.

    1. The house is full of objects, somewhere else in each round. Who hides begins as one of them, and can turn into any
       other that is in front of them. The seeker stands still in the dark meanwhile.
    2. The seeker comes, and shoots what looks like a player. The bullets are few, and only a player who is found gives some back.
    3. Now and then all who hide have to whistle, one after the other. A note shows where, and each whistle gives a point.
       Who stands still looks like any other object. Who walks is an object that walks.
    4. Whoever whistles on purpose close to the seeker gets a point for being cheeky.
    5. Who is found is a person again and helps the seeker: poke an object, and if somebody is in there, they whistle.
    6. Near the end the house gets nervous, and the whistles come much more often.

    Tense: sneak away after a whistle, or stay and hope? For the seeker: is it worth a bullet?
    The end of a round: all are found, no bullets are left, or the time is up. Who is still hidden wins it, otherwise the seeker.
    Never: a seeker who sees them while they go and hide. Shots that hurt. Somebody who is found and has nothing to do.
  `,
  realm: 'manor',
  rating: '12',
  music: 'quirky',
  players: { min: 2, max: 8, fill: 5 },
  use: [
    bounds({ size: [W - 0.6, D - 0.6] }),
    rounds({ count: 3, seconds: 70, pause: 5, turns: true, banner: false, roles: { seeker: (n) => (n >= 6 ? 2 : 1) }, reason: 'The house is tidy again' }),
  ],
  settings: {
    bullets: { type: 'number', label: 'Bullets', default: 10, min: 1, max: 20, step: 1 },
    back: { type: 'number', label: 'Bullets back for a hit', default: 2, min: 0, max: 5, step: 1 },
    whistle: { type: 'number', label: 'Seconds between whistles', default: 15, min: 5, max: 30, step: 1 },
    hide: { type: 'number', label: 'Seconds to hide', default: 12, min: 5, max: 25, step: 1 },
  },
  controls: [
    { key: 'Click', label: 'Shoot as the seeker, or turn into the object in front of you' },
    { key: 'Q', label: 'Whistle near the seeker for a point' },
  ],
  tags: ['prototype', 'hide and seek', 'one against all', 'deception'],

  setup(game) {
    game.room({ size: [W, D], height: H, color: '#a65f55', floor: '#8d5d39', floorPattern: 'planks' });
    const wall = (x: number, z: number, w: number, d: number) => game.block([x, 0, z], [w, H, d], '#3f6b66');
    for (const k of [-1, 1]) {
      wall(k * 7, 0, 0.3, 13.2);
      for (const s of [-1, 1]) wall(k * 7, s * 12.7, 0.3, 6.6);
      wall(k * 9.55, 0, 5.1, 0.3);
      wall(k * 17.45, 0, 5.1, 0.3);
      for (const z of [-4, 0, 4])
        game.spawn({
          model: 'painting',
          pos: [k * 6.78, 1.4, z],
          turn: k * 90,
          size: [1.7, 1.3, 0.1],
          color: pick(['#5a8fc9', '#d9a441', '#c9705a']),
          color2: '#c9a227',
        });
    }
    // It hangs in the air where somebody has whistled.
    const glow = { mat: 'glow' } as const;
    game.model('note', {
      size: [0.8, 1.1, 0.3],
      parts: [
        PART.ball([-0.18, 0.18, 0], [0.42, 0.32, 0.24], 'A', glow),
        PART.box([0, 0.6, 0], [0.09, 0.9, 0.09], 'A', glow),
        PART.box([0.17, 0.95, 0], [0.4, 0.18, 0.09], 'A', { ...glow, turn: [0, 0, -25] }),
      ],
    });
    for (const { at, size, rug } of ROOMS) {
      game.spawn({ pos: at, size: [size[0] * 0.75, 0.03, size[1] * 0.75], color: rug, pattern: 'carpet' });
      for (const z of at[0] ? [at[2]] : [-8, 8]) game.spawn({ model: 'chandelier', pos: [at[0], 3.7, z], light: { color: '#ffd9a0', power: 13, range: 19 } });
    }
    for (const [model, x, z, turn, more] of FURNITURE) game.spawn({ model, pos: [x, 0, z], turn, ...more });
    game.state = { from: 0, next: 0, every: 0, seekers: [] };
    game.spawnPoints = V.ring(2.2, 8, 0.1);
  },

  /** Fresh objects in every room, somewhere else in each round. */
  furnish(game: Game) {
    game.clear('object', 'note', 'eye');
    const taken: (Pos | { at: Pos; radius: number })[] = [...DOORS.map((at) => ({ at, radius: 1.6 })), { at: [0, 0, 0], radius: 2.8 }];
    const todo = ROOMS.flatMap((r) => Array.from({ length: r.count }, () => r));
    let i = randInt(0, 10);
    // A few in each step, because there are so many.
    const lay = () => {
      for (const { at, size } of todo.splice(0, 8)) {
        const pos = game.freePlace({ at, size, gap: 1.35, avoid: [...taken, ...game.players], tries: 15 });
        if (!pos) continue;
        taken.push(pos);
        const kind = NAMES[i++ % NAMES.length];
        game.spawn({ ...KINDS[kind], pos, turn: rand(360), solid: true, tag: 'object', data: { kind } });
      }
      if (todo.length) game.inRound.after(0.04, lay);
    };
    lay();
  },

  hides: (game: Game) => game.players.filter((p) => p.data.object),
  hunting: (game: Game) => game.live && game.time >= game.state.from,

  // --- Being an object ---
  /** Every object has the same tag and is as solid as the others, so nothing tells which of them is somebody. */
  become(game: Game, p: Player, kind: string) {
    this.rise(p);
    p.data.object?.remove();
    p.data.object = game.spawn({ ...KINDS[kind], pos: p.pos, turn: p.turn, solid: false, tag: 'object', data: { kind, who: p } });
    p.data.object.attach(p);
  },
  /** Whoever stands still is firmly in place, and can look around. One can't stand inside of something solid, so they are on top of it. */
  settle(p: Player) {
    const { object } = p.data;
    const at = p.pos;
    object.attach(null);
    Object.assign(object, { pos: at, turn: p.turn, solid: true });
    p.ghost = true;
    p.teleport(V.add(at, [0, object.size[1] + 0.02, 0]));
    p.data.home = at;
  },
  rise(p: Player) {
    const { object, home } = p.data;
    p.data.still = 0;
    if (!home) return;
    p.data.home = null;
    object.solid = false;
    p.teleport(home);
    p.ghost = false;
    object.attach(p);
  },

  onRound(game, { round }) {
    const s = game.state;
    const { hide, whistle, bullets } = game.settings;
    this.furnish(game);
    // Whatever the host has chosen, there is time to seek.
    const secs = Math.max(game.settings.seconds, hide + LAST + 10);
    game.setTimer(secs);
    s.seekers = game.players.filter((p) => p.role === 'seeker');
    Object.assign(s, { from: game.time + hide, next: game.time + hide + whistle, every: whistle });
    for (const p of game.players) {
      const seeks = p.role === 'seeker';
      p.data = { still: 0 };
      Object.assign(p, { hidden: !seeks, nameHidden: !seeks, ghost: false, frozen: seeks, glow: seeks ? RED : null, speed: seeks ? 1.05 : 0.85 });
      p.give(seeks ? { ...WEAPONS.pistol, damage: 0, push: 0, stun: 0, ammo: bullets, spread: 0.1, cooldown: 0.8 } : null);
      p.camera(seeks ? { mode: 'first' } : null);
      if (seeks) p.banner('You are the seeker', { sub: 'Close your eyes. They are hiding!', color: RED, secs: 4 });
      else {
        const kind = pick(NAMES);
        this.become(game, p, kind);
        // The camera stays with a hidden player only as long as something is fixed to them.
        game.spawn({ shape: 'none', size: [0.1, 0.1, 0.1], only: p, tag: 'eye' }).attach(p);
        p.banner('You are ' + kind, { sub: 'Hide! Or turn into something else', color: '#9be37a', secs: 4 });
      }
    }
    game.feed('Round ' + round + ' of ' + game.rounds + '. Seeking: ' + s.seekers.map((p: Player) => p.name).join(' and '));
    game.inRound.after(hide, () => {
      for (const p of s.seekers) p.frozen = false;
      game.banner('Ready or not, here I come!', { color: RED, secs: 2 });
      game.sound('horn');
    });
    game.inRound.after(secs - LAST, () => {
      s.every = Math.min(HURRY, whistle);
      s.next = Math.min(s.next, game.time + 3);
      game.banner('The house gets nervous', { sub: 'Now they whistle every ' + s.every + ' seconds', color: GOLD, secs: 2 });
      game.sound('bell');
    });
  },

  tick(game, dt) {
    const s = game.state;
    if (!game.live) return;
    for (const p of this.hides(game)) {
      const { x, z, jump } = p.input;
      const walks = p.isBot ? !p.arrived : x || z || jump;
      if (walks) this.rise(p);
      else if (!p.data.home && p.onGround && p.pace < 0.4 && (p.data.still += dt) > 0.25) this.settle(p);
    }
    if (!this.hunting(game)) return;
    // Three ticks before it, for everybody.
    const left = Math.ceil(s.next - game.time);
    if (left !== s.left && left > 0 && left <= 3) game.sound('tick');
    s.left = left;
    if (game.time < s.next) return;
    s.next += s.every;
    // One after the other, so that one can hear where each of them is.
    shuffle(this.hides(game) as Player[]).forEach((p, i) =>
      game.inRound.after(i * 0.6, () => {
        if (!p.data.object) return;
        this.whistle(game, p);
        p.gain(1, 'for a whistle');
      }),
    );
  },

  /** Everybody in the room sees it: the object trembles, and a note stays where it was. */
  whistle(game: Game, p: Player) {
    const { object } = p.data;
    const at = V.add(object.pos, [0, object.size[1], 0]);
    object.during(1, { shake: 0.8 });
    game.fx('ring', object, { size: 2, color: GOLD, sound: 'whistle' });
    const note = game.spawn({ model: 'note', pos: V.add(at, [0, 0.2, 0]), color: GOLD, solid: false, spin: 0.6, tag: 'note' });
    note.moveTo(V.add(at, [0, 1.1, 0]), 2.5);
    note.remove(3);
    p.data.nervous = game.time + rand(0.3, 1.5);
    for (const o of game.players) {
      const h = o.data.heard;
      // The nearest one is the loudest.
      if (!h || game.time > h.until || V.flat(o, object) <= V.flat(o, h.at)) o.data.heard = { at: object.pos, until: game.time + 3.5 };
    }
  },

  // --- Seeking ---
  onShot(game, { player, thing }) {
    if (!this.hunting(game)) return;
    if (thing?.tag !== 'object') player.tip('Missed!');
    else if (thing.data.who) this.found(game, thing.data.who, player);
    else {
      game.fx('dust', thing, { sound: 'break' });
      player.tip('That was only ' + thing.data.kind + '!');
      thing.remove();
    }
    if (!this.hides(game).length) this.over(game, 'Everybody is found!');
    else if (game.state.seekers.every((p: Player) => p.ammo === 0)) this.over(game, 'No bullets left!');
  },
  onHit: () => false,

  found(game: Game, p: Player, by: Player) {
    const { object } = p.data;
    game.fx('confetti', object, { sound: 'pop' });
    game.banner(p.name + ' was ' + object.data.kind + '!', { color: GOLD, secs: 2 });
    this.show(p);
    Object.assign(p, { ghost: true, speed: 1 });
    p.banner('Found!', { sub: 'Now help the seeker: poke things and listen', color: '#ff9b42', secs: 3 });
    by.gain(2, 'and ' + game.settings.back + ' bullets for ' + p.name);
    by.setAmmo(by.ammo + game.settings.back);
  },
  /** Is a person again. */
  show(p: Player) {
    this.rise(p);
    p.data.object.remove();
    p.data.object = null;
    Object.assign(p, { hidden: false, nameHidden: false });
  },

  onTimeUp(game) {
    this.over(game, 'Time is up!');
  },
  over(game: Game, text: string) {
    if (!game.live) return;
    const left: Player[] = this.hides(game);
    for (const p of left) {
      this.show(p);
      p.glow = GOLD;
      p.emote('dance', 4);
    }
    const sub = left.length ? 'Still hidden: ' + left.map((p) => p.name).join(', ') : 'The seeker wins';
    game.endRound({ winners: left.length ? left : game.state.seekers, points: 3, text, sub });
  },

  /** The object in front of somebody. */
  ahead(game: Game, p: Player): Thing | undefined {
    const others = game.find('object').filter((t) => t !== p.data.object);
    return p.within(others, { far: 2.4, wide: 0.5 })[0];
  },

  onAction(game, { player: p, action }) {
    if (!game.live || p.role === 'seeker') return;
    const { object } = p.data;
    if (action === 'ability' && object && this.hunting(game)) {
      if (!game.state.seekers.some((o: Player) => V.flat(o, p) < CHEEKY)) return p.tip('Go closer to the seeker first');
      if (!p.ready('cheeky', REST)) return p.tip('Again in ' + Math.ceil(p.wait('cheeky')) + ' s');
      this.whistle(game, p);
      p.gain(1, 'for being cheeky');
    }
    if (action !== 'primary') return;
    const thing = this.ahead(game, p);
    if (object) {
      if (!thing) return p.tip('Go to an object first');
      if (!p.ready('form', 1)) return;
      this.become(game, p, thing.data.kind);
      game.fx('dust', p, { sound: 'pop', volume: 0.4 });
      p.tip('Now you are ' + thing.data.kind);
    } else if (this.hunting(game) && p.ready('poke', 3)) {
      // Whoever was found helps: a poked player squeaks.
      p.emote('point', 0.8);
      const who: Player | undefined = thing?.data.who;
      if (!who) return p.tip('Nobody in there');
      this.whistle(game, who);
      who.tip(p.name + ' has poked you!');
      if (who.ready('poked', 12)) p.gain(1, 'for a good nose');
    }
  },

  hud(game, p) {
    const s = game.state;
    const { object, heard } = p.data;
    // Large and at the thing itself: what one would turn into.
    const next = object && this.ahead(game, p);
    const other = game.live && next && next.data.kind !== object.data.kind ? next : null;
    p.point(other, { up: other ? other.size[1] + 0.3 : 0 });
    const draw: Hud['draw'] = other ? [{ x: 0, y: 66, size: 4.5, align: 'center', color: GOLD, text: 'Become ' + other.data.kind }] : [];
    const wait = Math.ceil(s.from - game.time);
    const lines = ['Hidden: ' + this.hides(game).length];
    if (p.role === 'seeker') {
      if (game.live && wait > 0) {
        const text = 'No peeking! ' + wait + ' s';
        return { crosshair: false, dark: 1, draw: [{ x: 0, y: 45, size: 5, align: 'center', text }] };
      }
      const hud: Hud = { objective: 'Shoot the objects that are players', lines, off: { Q: 'Only who hides can whistle' } };
      if (heard && game.time < heard.until) {
        const side = SIDES[Math.round(V.bend(p.turn, V.turn(p, heard.at)) / 90) & 3];
        const text = 'Whistle ' + side + (V.flat(p, heard.at) < 8 ? ', very near!' : '!');
        hud.draw = [{ x: 0, y: 70, size: 5, align: 'center', color: GOLD, text }];
      }
      return hud;
    }
    if (!object)
      return {
        objective: 'Poke objects to help the seeker',
        lines,
        crosshair: false,
        slots: [{ key: 'Click', label: 'Poke', active: !p.wait('poke') }],
        off: { Q: 'You have been found, but you can poke' },
      };
    const name = object.data.kind;
    if (wait > 0) return { objective: 'Hide! The seeker comes in ' + wait + ' s', lines: ['You are ' + name], crosshair: false, draw };
    return {
      objective: 'Stand still like ' + name,
      lines,
      bars: [{ label: 'Next whistle', value: Math.max(0, Math.ceil(s.next - game.time)), max: s.every, color: GOLD }],
      crosshair: false,
      draw,
      slots: [{ key: 'Q', label: 'Cheeky whistle', color: GOLD, active: !p.wait('cheeky') }],
    };
  },

  // --- Bots ---
  bot(game, p) {
    if (!game.live) return p.stop();
    if (p.role === 'seeker') return this.seek(game, p);
    if (p.data.object) return this.hide(game, p);
    p.wander({ around: p.data.heard?.at ?? [0, 0, 0], radius: 6 });
    if (chance(0.1)) p.press('primary');
  },

  /** Goes to a room, takes the shape of something there, and stays, until a whistle gives the place away. */
  hide(game: Game, p: Player) {
    const d = p.data;
    const far = Math.min(...game.state.seekers.map((o: Player) => V.flat(o, p)));
    if (!d.spot || (game.time > d.nervous && far > 2.5 && far < 18 && chance(0.85))) {
      const where = d.spot ? { at: p, radius: 7, inner: 3 } : pick(ROOMS);
      d.spot = game.freePlace({ ...where, gap: 1, avoid: DOORS }) ?? p.pos;
      d.fresh = true;
      p.goTo(d.spot, { run: !this.hunting(game), near: 0.4 });
    }
    if (game.time > d.nervous) d.nervous = Infinity;
    if (!p.arrived) return;
    if (d.fresh) {
      d.fresh = false;
      const like = p.nearest(game.find('object').filter((t) => t !== d.object));
      if (like && chance(0.8)) this.become(game, p, like.data.kind);
    } else if (far < CHEEKY && far > 3 && !p.wait('cheeky') && chance(0.012)) p.press('ability');
  },

  /** It knows what a person knows: what walks, and what stands where a note was. */
  seek(game: Game, p: Player) {
    if (!this.hunting(game)) return;
    const d = p.data;
    const objects = game.find('object');
    const sees = (t: Thing, far: number) => V.flat(p, t) < far && game.canSee(V.add(p.pos, [0, 1.4, 0]), t);
    if (!d.goal?.exists || game.time > d.until) {
      const walks = objects.find((t) => t.data.who && !t.data.who.data.home && sees(t, 13));
      d.goal = walks && chance(0.04) ? walks : null;
      const { heard } = d;
      const since = heard ? game.time - heard.until : 99;
      // It takes a moment to turn around, and the note is soon gone.
      if (!d.goal && since > -2 && since < 0 && V.flat(p, heard.at) < 8) {
        // Not always the right one of two that are close to each other.
        const there = best(objects, (t) => -V.flat(t, heard.at) - rand(1.6));
        if (there && sees(there, 8)) {
          d.goal = there;
          d.heard = null;
        }
      }
      // Now and then something just looks odd.
      if (!d.goal && p.ammo > 4 && chance(0.008)) d.goal = p.nearest(objects);
      d.until = game.time + 6;
      if (!d.goal) return since < 6 ? p.goTo(heard.at, { near: 4 }) : p.wander({ around: pick(ROOMS).at, radius: 5 });
    }
    const goal: Thing = d.goal;
    if (!sees(goal, 5)) return p.goTo(goal.pos, { near: 3 });
    p.stop();
    const mid = V.add(goal.pos, [0, goal.size[1] / 2, 0]);
    p.lookAt(mid);
    if (p.facing(goal) > 0.98 && p.ready('aim', 1.2)) p.press('primary', V.add(mid, [rand(-0.4, 0.4), rand(-0.2, 0.2), rand(-0.4, 0.4)]));
  },
});

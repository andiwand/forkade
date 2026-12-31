// Spaghetti Factory: two teams build belts from four hoppers to a pot, and from the pot to the
// window. The dish changes all the time, and what is not in it spoils the pot. Belts are easy to turn, also
// those of the others.
const C = 1.3; // size of a cell
const COLS = 15;
const DIRS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
]; // east, south, west, north
const KINDS = ['noodles', 'sauce', 'cheese', 'mushrooms'];
const ROWS = [1, 3, 4, 6]; // where the hoppers stand
const DISHES = [
  { name: 'Spaghetti Classico', of: ['noodles', 'sauce', 'cheese'] },
  { name: 'Carbonara', of: ['noodles', 'cheese'] },
  { name: 'Napoli', of: ['noodles', 'sauce'] },
  { name: 'Funghi', of: ['noodles', 'cheese', 'mushrooms'] },
  { name: 'Boscaiola', of: ['noodles', 'sauce', 'mushrooms'] },
  { name: 'Quattro', of: KINDS, worth: 2 },
];
const ITEM = Object.fromEntries([...KINDS, 'spaghetti'].map((k) => [k, k === 'mushrooms' ? { model: 'mushroom', size: [0.6, 0.45, 0.6] } : { model: k }]));
/** After a new dish, what is still on its way does no harm. */
const GRACE = 8;
const RINSE = 2.5;
/** Their belts: how near one has to be, how often it works, and how long it lasts. In seconds and metres. */
const MISCHIEF = { reach: 3.2, every: 9, lasts: 6 };
const REACH = 9;
const key = (x, z) => x + ',' + z;
const at = (x, z, y = 0) => [(x - 7) * C, y, (z - 8) * C];

defineGame({
  name: 'Spaghetti Factory',
  about:
    'Build conveyor belts from the hoppers to your pot, and from the pot to the window. The dish changes: stop the belts with what is not in it, or the pot spoils. The first team with enough plates wins. You can’t break the belts of the others, but nobody says you can’t turn one around for a moment.',
  story: `
    You are cooks in one of two kitchens in a toy factory, and conveyor belts do the work.
    Aim: be the first team with enough plates of spaghetti at its window.

    1. The floor is empty. Lay belts from the hoppers to the pot, and from the pot to the window. Each team has a mirror image of the same place.
    2. The pot cooks when everything for the dish is in it. Too much of one thing does no harm.
    3. The dish changes again and again. What is not in it spoils the pot, which then has to be rinsed, so stop or turn that belt in time.
       The dish with everything in it counts twice.
    4. Crates fall onto the floor, on the same place in both kitchens, and break the belt below. Clear them away, and mend the line.
    5. Walk over to the others and turn one of their belts by hand. It works only now and then, and the belt soon jumps back.
       Shoving is fine, too.

    Tense: mend one's own line, or go over and turn one of theirs? Is the wrong belt stopped before the pot spoils?
    The end: enough plates, or the time is up and the team with more plates wins. The same number is a draw. Nobody is ever out.
    A smaller team is quicker on its feet.
    Never: breaking the belts of the others, or building on their floor. A pot that spoils right after the dish has changed.
  `,
  realm: 'toyfactory',
  rating: 'everyone',
  players: { min: 1, max: 8, fill: 6 },
  duration: 270,
  teams: [
    { name: 'Al Dente', color: '#e4572e' },
    { name: 'Al Forno', color: '#17bebb' },
  ],
  use: [bounds({ size: [21.3, 23.9] }), shove({ button: 'ability', every: 2, range: 2, stun: 1 })],
  settings: {
    plates: { type: 'number', label: 'Plates to win', default: 30, min: 3, max: 50, step: 1 },
    speed: { type: 'number', label: 'Speed of the belts', default: 1.8, min: 0.8, max: 4, step: 0.2 },
    menu: { type: 'number', label: 'A new dish every … seconds', default: 30, min: 20, max: 120, step: 5 },
    crates: { type: 'boolean', label: 'Crates fall on the belts', default: true },
    sabotage: { type: 'boolean', label: 'Others can turn your belts', default: true },
  },
  controls: [
    { key: 'Drag', label: 'Lay a line of belts' },
    { key: 'Click', label: 'Lay one belt, or turn the one that is there' },
    { key: 'R', label: 'Turn the next belt' },
    { key: 'Right click', label: 'Take belts away' },
    { key: 'Hold E', label: 'Clear a crate away' },
    { key: 'Q', label: 'Shove' },
  ],
  tags: ['building', 'teams', 'top-down'],

  setup(game) {
    const s = (game.state = {
      crates: [],
      belts: new Map(),
      fixed: new Map(),
      items: new Set(),
      pots: [],
      plates: [0, 0],
      emit: 1,
      dish: DISHES[0],
      until: 0,
      grace: 0,
    });
    game.world({ height: 17 });
    const w = COLS * C;
    for (const t of [0, 1]) {
      const z = t ? 12.5 : 3.5;
      game.spawn({ pos: at(7, z, 0.01), size: [w, 0.04, 8 * C], color: t ? '#cfe9e6' : '#f7ddd0', pattern: 'checker' });
      // A mirror image for the second team.
      const row = (r) => (t ? 16 - r : r);
      KINDS.forEach((kind, i) => {
        const r = row(ROWS[i]);
        s.fixed.set(key(0, r), { type: 'hopper', kind, team: t, x: 0, z: r });
        game.spawn({ model: 'hopper', pos: at(0, r), turn: 0, color: ['#ffc914', '#e4572e', '#ffe9a3', '#a9745b'][i], size: [1.1, 1.6, 1.1] });
        game.spawn({ ...ITEM[kind], pos: at(0, r, 1.65), spin: 0.15, size: [0.7, 0.45, 0.7] });
      });
      const pot: any = { type: 'pot', team: t, has: { noodles: 0, sauce: 0, cheese: 0, mushrooms: 0 }, spoiled: 0, cooking: 0, ready: [], x: 8, z: t ? 12 : 3 };
      s.pots.push(pot);
      for (const x of [8, 9]) for (const r of [3, 4]) s.fixed.set(key(x, row(r)), pot);
      pot.thing = game.spawn({ model: 'pot', pos: at(8.5, t ? 12.5 : 3.5), size: [2.4, 1.6, 2.4], color: game.teams[t].color });
      const wz = row(3);
      s.fixed.set(key(14, wz), { type: 'window', team: t });
      game.spawn({ model: 'window', pos: at(14, wz), color: game.teams[t].color, label: 'Plates', size: [1.25, 2, 1.25] });
    }
    // Walls, with two gaps in the one between the teams.
    const wall = (x, z, sx, sz, h = 1) => game.block(at(x, z), [sx, h, sz], '#b5835a', { pattern: 'bricks' });
    wall(7, -1.2, w + 3, 0.5);
    wall(7, 17.2, w + 3, 0.5);
    wall(-1.2, 8, 0.5, 18.6 * C);
    wall(15.2, 8, 0.5, 18.6 * C);
    wall(7, 8, 6 * C, 0.4, 0.8);
    wall(1, 8, 3 * C, 0.4, 0.8);
    wall(13, 8, 3 * C, 0.4, 0.8);
    for (const [x, z] of [
      [-1.9, -2],
      [16, -2],
      [-1.9, 18],
      [16, 18],
    ])
      game.spawn({ model: 'gear', pos: at(x, z, 0.4), size: [2, 2, 0.4], tilt: [70, 0, 0], spin: 0.1, color: '#8d99ae' });
    this.plan = [0, 1].map((t) => {
      const cells = [];
      const add = (x, r, d, kind?) => cells.push({ x, z: t ? 16 - r : r, d: t && d % 2 ? (d + 2) % 4 : d, kind });
      KINDS.forEach((kind, i) => {
        for (let x = 1; x < 8; x++) add(x, ROWS[i], 0, kind);
      });
      add(8, 1, 1, KINDS[0]);
      add(8, 2, 1, KINDS[0]);
      add(8, 6, 3, KINDS[3]);
      add(8, 5, 3, KINDS[3]);
      for (let x = 10; x < 14; x++) add(x, 3, 0);
      return cells;
    });
    const sizes = [0, 1].map((t) => game.team(t).length);
    for (const p of game.players) {
      p.data = { cursor: null, d: 0, drag: null };
      // A smaller team is quicker on its feet.
      if (sizes[p.team] < sizes[1 - p.team]) p.speed = 1.25;
    }
  },

  spawnPoint(game, p) {
    const i = game.team(p.team).indexOf(p);
    const z = 2 + Math.floor(i / 4) * 3.5;
    return at(3 + (i % 4) * 2.5, p.team ? 16.5 - z : z, 0.1);
  },

  start(game) {
    const s = game.state;
    s.until = game.time + game.settings.menu;
    if (game.settings.crates) game.after(rand(15, 22), () => this.crate(game));
    game.every(1, () => {
      if (game.time >= s.until) this.menu(game);
    });
  },

  menu(game: Game) {
    const s = game.state;
    s.dish = pick(DISHES.filter((d) => d !== s.dish));
    s.until = game.time + game.settings.menu;
    s.grace = game.time + GRACE * Math.max(1, 1.8 / game.settings.speed);
    game.banner(s.dish.name + '!', { sub: s.dish.of.join(' + ') + (s.dish.worth ? '. Counts twice' : ''), color: '#ffc914' });
    game.sound('horn', null, { volume: 0.5 });
  },

  /** One for each team at the same place. Who stands there had better look up. */
  crate(game: Game) {
    const s = game.state;
    game.after(rand(16, 24), () => this.crate(game));
    if (s.crates.length > 5) return;
    const [x, r] = [randInt(2, 12), randInt(0, 7)];
    const cells = [r, 16 - r];
    if (cells.some((z) => s.fixed.has(key(x, z)))) return;
    cells.forEach((z, team) => {
      const shadow = game.spawn({ shape: 'cyl', pos: at(x, z, 0.24), size: [C, 0.03, C], color: '#30343f', mat: 'ghost' });
      const thing = game.spawn({ model: 'crate', pos: at(x, z, 11), size: [1.05, 1, 1.05], turn: rand(-14, 14) });
      thing.moveTo(at(x, z, 0.05), 1.1);
      game.after(1.1, () => {
        shadow.remove();
        const b = s.belts.get(key(x, z));
        if (b) this.scrap(game, b);
        Object.assign(thing, { solid: true, use: 'Clear away', hold: 1.2, reach: 2, emote: 'hammer' });
        const crate = { type: 'crate', team, x, z, thing };
        s.fixed.set(key(x, z), crate);
        s.crates.push(crate);
        game.fx('dust', thing, { sound: 'break' });
        for (const p of game.players) if (V.flat(p, thing) < 1.1) p.hit({ dir: V.sub(p.pos, thing.pos), push: 7, up: 3, stun: 0.6 });
      });
    });
  },
  onUse(game, { player, thing }) {
    const s = game.state;
    const c = s.crates.find((o) => o.thing === thing);
    if (!c) return;
    s.crates = s.crates.filter((o) => o !== c);
    s.fixed.delete(key(c.x, c.z));
    game.fx('dust', thing, { sound: 'break' });
    thing.remove();
    if (c.team === player.team) player.tip('Now mend the belt');
  },

  hud(game) {
    const s = game.state;
    return {
      objective: s.dish.name + ' = ' + s.dish.of.join(' + ') + '. Nothing else into the pot!',
      lines: ['First to ' + game.settings.plates + ' plates', 'Next dish in ' + Math.max(0, Math.ceil((s.until || game.settings.menu) - game.time)) + ' s'],
      bars: game.teams.map((t, i) => ({ label: t.name + ' ' + s.plates[i], value: s.plates[i], max: game.settings.plates, color: t.color })),
      keys: [
        { key: 'Drag', label: 'Lay belts' },
        { key: 'Click', label: 'Turn a belt' },
        { key: 'R', label: 'Turn the next one' },
        { key: 'Right click', label: 'Remove' },
      ],
    };
  },

  /** The cell under the mouse of somebody. */
  target(p: Player) {
    const c = p.cursor ?? p.pos;
    const x = Math.round(c[0] / C + 7);
    const z = Math.round(c[2] / C + 8);
    return { x, z, near: V.flat(p, c) < REACH };
  },

  /** While the button is down, the belts follow the mouse, one cell after the other. */
  drag(game: Game, p: Player) {
    const s = game.state;
    const d = p.data;
    if (!p.input.primary) d.drag = null;
    const to = this.target(p);
    for (let i = 0; i < 6 && d.drag && to.near; i++) {
      const [dx, dz] = [to.x - d.drag.x, to.z - d.drag.z];
      if (!dx && !dz) return;
      d.d = Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? 0 : 2) : dz > 0 ? 1 : 3;
      const last = s.belts.get(key(d.drag.x, d.drag.z));
      if (last) this.build(game, p, last.x, last.z, d.d);
      const next = { x: d.drag.x + DIRS[d.d][0], z: d.drag.z + DIRS[d.d][1] };
      const free = next.x >= 0 && next.x < COLS && this.half(next.z) === p.team && !s.fixed.has(key(next.x, next.z));
      // The line ends at a pot, a window or a wall.
      d.drag = free ? next : null;
      if (free) this.build(game, p, next.x, next.z, d.d);
    }
  },

  half: (z) => (z >= 0 && z <= 7 ? 0 : z >= 9 && z <= 16 ? 1 : -1),

  /** Lays or turns a belt. Returns whether something changed. */
  build(game: Game, p: Player, x, z, d) {
    const s = game.state;
    const side = this.half(z);
    const k = key(x, z);
    if (x < 0 || x >= COLS || side < 0 || s.fixed.has(k)) return false;
    const old = s.belts.get(k);
    if (side !== p.team && (!old || !game.settings.sabotage)) {
      if (!old) p.tip('That is their floor. You can only turn their belts.');
      return false;
    }
    if (old) {
      if (old.d === d) return false;
      if (side !== p.team && !this.mischief(game, p, old)) return false;
      old.d = d;
      old.thing.turn = -90 * d;
      if (side === p.team) {
        old.by = p;
        old.back = null;
        old.thing.shake = 0;
      }
    } else
      s.belts.set(k, {
        x,
        z,
        d,
        team: side,
        by: p,
        item: null,
        thing: game.spawn({ model: 'belt', pos: at(x, z, 0.03), size: [C, 0.2, C], turn: -90 * d, color: game.teams[side].color }),
      });
    game.sound('pop', at(x, z), { volume: 0.5 });
    return true;
  },

  /** Turning a belt of the others: only by hand, now and then, and the belt jumps back by itself. */
  mischief(game: Game, p: Player, b) {
    if (V.flat(p, b.thing) > MISCHIEF.reach) p.tip('Their belts turn only by hand. Go right up to it');
    else if (b.back) p.tip('That one is turned already');
    else if (!p.ready('mischief', MISCHIEF.every)) p.tip('Again in ' + Math.ceil(p.wait('mischief')) + ' s');
    else {
      const back = (b.back = { d: b.d });
      b.thing.shake = 0.5;
      game.sound('click', b.thing);
      game.after(MISCHIEF.lasts, () => {
        if (b.back !== back || !b.thing.exists) return;
        b.d = back.d;
        b.thing.turn = -90 * b.d;
        b.thing.shake = 0;
        b.back = null;
        game.sound('pop', b.thing);
      });
      return true;
    }
    return false;
  },

  onAction(game, { player, action }) {
    const c = this.target(player);
    if (action === 'reload') player.data.d = (player.data.d + 1) % 4;
    if (action === 'primary') {
      if (!c.near) return player.tip('Too far away. Walk closer.');
      const old = game.state.belts.get(key(c.x, c.z));
      this.build(game, player, c.x, c.z, old ? (old.d + 1) % 4 : player.data.d);
      player.data.drag = this.half(c.z) === player.team ? c : null;
    }
  },

  scrap(game: Game, b) {
    if (b.item) this.drop(game, b.item);
    b.thing.remove();
    game.state.belts.delete(key(b.x, b.z));
    game.sound('click', at(b.x, b.z));
  },

  drop(game: Game, item) {
    if (item.belt) item.belt.item = null;
    item.thing.remove();
    game.state.items.delete(item);
  },

  /** Puts a new item on a belt when there is room. */
  feed(game: Game, kind, x, z, from) {
    const b = game.state.belts.get(key(x, z));
    if (!b || b.item) return false;
    const item = { kind, belt: b, t: 0, thing: game.spawn({ ...ITEM[kind], pos: V.add(from, [0, 0.24, 0]) }) };
    b.item = item;
    game.state.items.add(item);
    item.thing.moveTo(at(x, z, 0.24), 0.5 / game.settings.speed);
    return true;
  },

  tick(game, dt) {
    const s = game.state;
    s.emit -= dt;
    if (s.emit <= 0) {
      s.emit = 2.2;
      for (const f of s.fixed.values()) if (f.type === 'hopper') this.feed(game, f.kind, f.x + 1, f.z, at(f.x + 0.5, f.z));
    }
    for (const pot of s.pots) this.cook(game, pot, dt);
    const speed = game.settings.speed;
    for (const item of [...s.items]) {
      const b = item.belt;
      item.t += dt * speed;
      if (item.t < 0.5) continue;
      const [dx, dz] = DIRS[b.d];
      const nx = b.x + dx;
      const nz = b.z + dz;
      const next = s.belts.get(key(nx, nz));
      const fixed = s.fixed.get(key(nx, nz));
      if (next && !next.item && (next.d + 2) % 4 !== b.d) {
        b.item = null;
        next.item = item;
        item.belt = next;
        item.t = -0.5;
        item.thing.moveTo(at(nx, nz, 0.24), 1 / speed);
      } else if (fixed && fixed.type === 'pot' && item.kind !== 'spaghetti') {
        // Too much of one thing just boils away. What is not in the dish ruins it.
        if (s.dish.of.includes(item.kind)) fixed.has[item.kind] = Math.min(4, fixed.has[item.kind] + 1);
        else if (game.time > s.grace) this.spoil(game, fixed, item.kind);
        this.drop(game, item);
      } else if (fixed && fixed.type === 'window') {
        this.drop(game, item);
        if (item.kind === 'spaghetti') this.plate(game, fixed.team, b, item.worth);
        else game.fx('smoke', at(nx, nz, 1), { size: 0.6, sound: 'error' });
      }
    }
    for (const p of game.players) {
      if (p.isBot) continue;
      this.drag(game, p);
      const c = this.target(p);
      const old = s.belts.get(key(c.x, c.z));
      if (p.input.secondary && c.near && old?.team === p.team) this.scrap(game, old);
      const ok = c.near && c.x >= 0 && c.x < COLS && (this.half(c.z) === p.team || !!old) && !s.fixed.has(key(c.x, c.z));
      const d = old ? old.d : p.data.d;
      if (!p.data.cursor)
        p.data.cursor = game.spawn({ model: 'belt', pos: at(c.x, c.z), size: [C * 0.96, 0.3, C * 0.96], color: '#ffffff', mat: 'ghost', only: p });
      const now = ok + key(c.x, c.z) + d;
      if (now !== p.data.seen) {
        p.data.seen = now;
        p.data.cursor.hidden = !ok;
        p.data.cursor.pos = at(c.x, c.z, 0.05);
        p.data.cursor.turn = -90 * d;
      }
    }
  },

  spoil(game: Game, pot, kind) {
    if (pot.spoiled < game.time) {
      game.fx('smoke', V.add(pot.thing.pos, [0, 1.8, 0]), { size: 1.4, color: '#7c9a4b', sound: 'error' });
      for (const p of game.team(pot.team)) p.tip('Yuck, ' + kind + '! Turn that belt around.');
    }
    pot.spoiled = game.time + RINSE;
    pot.yuck = kind;
  },

  cook(game: Game, pot, dt: number) {
    const { of } = game.state.dish;
    if (pot.cooking > 0) {
      pot.cooking -= dt;
      if (pot.cooking <= 0) {
        pot.ready.push(pot.worth);
        pot.thing.shake = 0;
        game.fx('smoke', V.add(pot.thing.pos, [0, 1.8, 0]), { size: 1, color: '#ffffff', sound: 'ding' });
      }
    } else if (pot.ready.length < 3 && game.time > pot.spoiled && of.every((k) => pot.has[k] > 0)) {
      for (const k of of) pot.has[k]--;
      pot.worth = game.state.dish.worth ?? 1;
      pot.cooking = 1.4;
      pot.thing.shake = 0.12;
    }
    const label =
      pot.cooking > 0
        ? 'Cooking …'
        : pot.spoiled > game.time
          ? 'Yuck, ' + pot.yuck + '! Rinsing …'
          : pot.ready.length
            ? 'Ready: ' + pot.ready.length
            : of.some((k) => !pot.has[k])
              ? 'Needs ' + of.filter((k) => !pot.has[k]).join(', ')
              : '';
    if (label !== pot.label) pot.thing.label = pot.label = label;
    if (!pot.ready.length) return;
    // Out on any belt next to the pot that leads away from it.
    for (let i = 0; i < 2; i++)
      for (const [x, z] of [
        [10, pot.z + i],
        [7, pot.z + i],
        [8 + i, pot.z - 1],
        [8 + i, pot.z + 2],
      ]) {
        const b = game.state.belts.get(key(x, z));
        if (!b || b.item) continue;
        const [dx, dz] = DIRS[b.d];
        if (game.state.fixed.get(key(x + dx, z + dz)) === pot) continue;
        if (this.feed(game, 'spaghetti', x, z, at(x, z))) {
          b.item.worth = pot.ready.shift();
          return;
        }
      }
  },

  plate(game: Game, team, belt, worth = 1) {
    const s = game.state;
    s.plates[team] += worth;
    // Everybody who has built something has a part in it.
    const who = pick([...s.belts.values()].filter((b) => b.by.team === team)).by;
    who.score += worth;
    game.fx('hearts', V.add(belt.thing.pos, [0, 1.5, 0]), { sound: 'coin' });
    if (s.plates[team] >= game.settings.plates) game.end({ team, reason: s.plates.join(' : ') + ' plates' });
  },

  onTimeUp(game) {
    const [a, b] = game.state.plates;
    if (a === b) game.end({ winners: [], reason: 'Both kitchens made ' + a });
    else game.end({ team: a > b ? 0 : 1, reason: a + ' : ' + b + ' plates' });
  },

  bot(game, p) {
    const s = game.state;
    const d = p.data;
    if (game.time < (d.wait ?? 0)) return;
    if (d.job) {
      const j = d.job;
      if (V.flat(p, at(j.x, j.z)) < 1.6) {
        this.build(game, p, j.x, j.z, j.d);
        d.job = null;
        d.wait = game.time + rand(1.3, 2.8);
      } else if (game.time > d.until) d.job = null;
      return;
    }
    const mess = best(
      s.crates.filter((c) => c.team === p.team),
      (c) => -p.distance(c.thing),
    );
    if (mess && !game.team(p.team).some((o) => o !== p && o.isBot && o.distance(mess.thing) < p.distance(mess.thing)))
      return p.useThing(mess.thing, { run: true });
    const taken = game.team(p.team).map((o) => o !== p && o.isBot && o.data.job && key(o.data.job.x, o.data.job.z));
    const todo = this.plan[p.team].flatMap((c) => {
      const k = key(c.x, c.z);
      const b = s.belts.get(k);
      // The line with what is not in the dish is stopped right at the hopper.
      const off = c.kind && !s.dish.of.includes(c.kind);
      if (taken.includes(k) || s.fixed.has(k) || (off && (c.x > 1 || !b))) return [];
      const d = off ? 2 : c.d;
      return b?.d === d ? [] : [{ ...c, d }];
    });
    if (todo.length) d.job = best(todo, (o) => -V.flat(p, at(o.x, o.z)));
    else if (game.settings.sabotage && chance(0.08)) {
      const b = pick([...s.belts.values()].filter((x) => x.team !== p.team));
      if (b) d.job = { x: b.x, z: b.z, d: randInt(0, 3) };
    } else p.wander({ around: at(7, p.team ? 12.5 : 3.5), radius: 5 });
    if (d.job) {
      d.until = game.time + 9;
      p.goTo(at(d.job.x, d.job.z), { near: 1, run: chance(0.5) });
    }
  },
});

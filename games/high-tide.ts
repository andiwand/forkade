// High Tide: climb faster than the sea. The heads of the others are steps, too.
const HALF = 11;
const TOP = 62;
const SKIES = [
  {
    sky: { top: '#3d4fa8', bottom: '#ff9d6c', stars: true, clouds: true },
    fog: { color: '#f7a57e', near: 40, far: 170 },
    sun: { color: '#ffd2a0', intensity: 3 },
    ambient: { sky: '#ffd9c7', ground: '#8a6aa0', intensity: 1.7 },
    water: { color: '#2a5b8c' },
  },
  {
    sky: { top: '#0a1030', bottom: '#3c5aa8', stars: true, clouds: false },
    fog: { color: '#3b539a', near: 40, far: 170 },
    sun: { color: '#cdd9ff', intensity: 2.6 },
    ambient: { sky: '#b4c6ff', ground: '#4b4a8a', intensity: 1.8 },
    water: { color: '#143a6b' },
  },
  {
    sky: { top: '#58b4e6', bottom: '#ffe3ef', stars: false, clouds: true },
    fog: { color: '#f3dcec', near: 45, far: 180 },
    sun: { color: '#fff3d8', intensity: 3 },
    ambient: { sky: '#ffffff', ground: '#b99bc0', intensity: 1.5 },
    water: { color: '#2f9ab0' },
  },
];

defineGame({
  name: 'High Tide',
  about:
    'The sea is rising, and there is only one way: up. Jump from ledge to ledge, bounce off heads, shove, and be the last one who is dry, or the first at the lamp.',
  story: `
    You stand at the foot of a cliff with a lighthouse on top, and the sea rises.
    Aim: be the last one who is dry, or the first at the lamp. It takes a few rounds, seen from the side.

    1. All start on the same broad ledge. After a moment the sea comes, faster and faster, and it hurries when everybody is far above it.
    2. Jump from ledge to ledge. Each round has a new way up, and the ledges get smaller towards the top.
       Some slide, some crumble soon after somebody steps on them, and a mushroom throws one up high.
    3. The others are in the way, and of use: who lands on a head bounces up, and the one below is pushed down. One can also shove.
    4. The second round has gusts of wind, which are worse in the air. In the third, lightning breaks ledges. Then it starts over.
       The host can turn this weather off.
    5. Stars lie around the way and score a little.

    Tense: the short way up, or first a star, or somebody who stands near the edge?
    The end: a round ends when one is left, or one team, or when somebody stands at the lamp, which counts more.
    Who is in the water is out for the rest of the round. Points also for who sent somebody there. The most points win.
    Never: wind without a sign before it. Lightning at a ledge that has not shaken before, or that has no other about as high.
  `,
  realm: 'north',
  rating: 'everyone',
  camera: 'side',
  players: { min: 1, max: 8, fill: 7 },
  modes: ['alone', 'teams'],
  music: { style: 'bouncy' },
  use: [
    rounds({ count: 3, last: true, points: 5, sub: 'Up! Heads are steps' }),
    shove({ button: 'primary', every: 1.2, range: 1.7, push: 8, up: 4, stun: 0.3 }),
    collect({ tag: 'star', count: 0 }),
    credit({ points: 2, within: 4, text: (by, who) => by + ' left ' + who + ' to the fish', alone: (who) => who + ' got wet' }),
  ],
  settings: {
    weather: { type: 'boolean', label: 'Wind and thunder in the later rounds', default: true },
    speed: { type: 'choice', label: 'The sea rises', default: 'briskly', options: ['gently', 'briskly', 'madly'] },
  },
  controls: [
    { key: 'A D', label: 'Run' },
    { key: 'Space', label: 'Jump. Land on a head to bounce' },
    { key: 'Click', label: 'Shove' },
  ],
  tags: ['2D', 'climbing', 'last one standing'],

  setup(game) {
    game.killY = -30;
    game.world({ ...SKIES[0], air: 'none', height: 17, move: { speed: 6, sprint: 7.6, jump: 12.2, gravity: 27 } });
    for (const k of [-1, 1]) game.spawn({ shape: 'none', pos: [k * (HALF + 0.6), -4, 0], size: [1, TOP + 30, 4], solid: true });
    game.spawnPoints = Array.from({ length: 8 }, (_, i) => [-7 + i * 2, 0.1, 0]);
    game.state = { level: -3, ledges: [] };
    this.scenery(game);
    this.build(game, 1);
  },

  /** Rocks and far islands behind the way up, in layers. */
  scenery(game: Game) {
    game.spawn({ shape: 'sphere', pos: [-38, 6, -130], size: [30, 30, 30], color: '#fff0c8', mat: 'glow' });
    for (let i = 0; i < 9; i++)
      game.spawn({ model: 'island', pos: [(i - 4) * 26 + rand(-6, 6), -4, -70 - (i % 3) * 14], size: [22, rand(8, 18), 16], solid: false });
    for (const k of [-1, 1])
      for (let y = -4; y < TOP + 6; y += 5) {
        const w = rand(4, 7);
        game.spawn({
          shape: 'box',
          pos: [k * (HALF + 3.4 + rand(0, 1.2)), y, -3 - rand(0, 2)],
          size: [w, 5.6, 5],
          tilt: [0, 0, rand(-6, 6)],
          turn: rand(-14, 14),
          color: pick(['#5b5f8a', '#666a98', '#52577f']),
        });
        if (chance(0.55))
          game.spawn({
            model: 'bush',
            pos: [k * (HALF + 1.6), y + 4.9, -1.5],
            size: [2.2, 1.2, 1.6],
            color: pick(['#4fae8b', '#e2718c', '#f0b34f']),
            solid: false,
          });
      }
    for (let i = 0; i < 16; i++)
      game.spawn({
        shape: 'sphere',
        pos: [rand(-50, 50), rand(12, TOP + 16), rand(-60, -28)],
        size: [rand(9, 18), rand(1.6, 3), 6],
        color: '#ffffff',
        mat: 'ghost',
      });
    game.spawn({ shape: 'cyl', pos: [0, TOP - 0.6, -2.4], size: [5, 9, 5], color: '#f5efe6' });
    game.spawn({ shape: 'cyl', pos: [0, TOP + 2.6, -2.4], size: [5.1, 1.6, 5.1], color: '#e4572e' });
    game.spawn({ shape: 'cone', pos: [0, TOP + 10.6, -2.4], size: [5.6, 3, 5.6], color: '#e4572e' });
    game.spawn({
      shape: 'cyl',
      pos: [0, TOP + 8.4, -2.4],
      size: [3.6, 2.2, 3.6],
      color: '#ffe9a8',
      mat: 'glow',
      light: { color: '#ffd98a', power: 60, range: 30 },
    });
  },

  ledge(game: Game, x, y, w, kind = 'plain') {
    const look = {
      plain: ['#8a5a4a', '#5fbf8c'],
      loose: ['#9a8f86', '#cfc4b4'],
      slide: ['#6a5fa8', '#b7a4ff'],
      spring: ['#8a5a4a', '#5fbf8c'],
    }[kind];
    const t = game.spawn({ pos: [x, y - 0.5, 0], size: [w, 0.5, 2.4], color: look[0], solid: 'top', data: { kind, w, x, y } });
    game.spawn({ on: t, pos: [x, y - 0.12, 0], size: [w + 0.16, 0.16, 2.56], color: look[1] });
    if (kind === 'spring') game.spawn({ on: t, model: 'mushroom', pos: [x, y, 0], size: [1.3, 0.9, 1.3], color: '#ff5d8f', solid: false });
    else if (chance(0.3))
      game.spawn({
        on: t,
        model: pick(['flower', 'bush', 'lantern']),
        pos: [x + rand(-w / 3, w / 3), y, -0.8],
        solid: false,
        ...(chance(0.5) ? { size: [0.6, 0.6, 0.6] } : {}),
      });
    if (kind === 'slide') t.data.phase = rand(0, 6);
    game.state.ledges.push(t);
    return t;
  },
  onRound(game, { round }) {
    if (round > 1) this.build(game, round);
    Object.assign(game.state, { began: game.time, wind: 0, next: game.time + 7 });
    for (const p of game.players) p.data = {};
    const news = [null, 'Mind the wind', 'Thunder breaks the ledges'][this.kind(game)];
    if (news) game.inRound.after(2.8, () => game.banner(news, { secs: 2 }));
  },
  /** What the weather does in this round: 0 nothing, 1 wind, 2 lightning. */
  kind: (game: Game) => (game.settings.weather ? (game.round - 1) % 3 : 0),

  /** A new way up for every round. */
  build(game: Game, round) {
    const s = game.state;
    game.world(SKIES[(round - 1) % SKIES.length]);
    for (const t of s.ledges) t.remove();
    game.clear('star');
    s.ledges = [];
    s.level = -3.2;
    game.killY = s.level - 0.7;
    this.ledge(game, 0, 0, HALF * 2, 'plain');
    let y = 2.1;
    let last = 0;
    while (y < TOP - 1.5) {
      const hard = y / TOP;
      const n = chance(0.65 - hard * 0.35) ? 2 : 1;
      const w = rand(4.6, 6) - hard * 1.9;
      const kinds = ['plain', 'plain', 'plain', 'loose', 'slide', 'spring'];
      const x = clamp(last + pick([-1, 1]) * rand(3, 6), -HALF + w / 2, HALF - w / 2);
      const x2 = x > 0 ? x - w - rand(3, 6) : x + w + rand(3, 6);
      const two = n > 1 && Math.abs(x2) < HALF - 1.5;
      // One that falls is never the only way up.
      const first = y <= 5 ? 'plain' : pick(two ? kinds : kinds.filter((k) => k !== 'loose'));
      this.ledge(game, x, y, w, first);
      if (two) this.ledge(game, x2, y + rand(-0.4, 0.4), w * 0.8, y <= 5 ? 'plain' : pick(first === 'loose' ? kinds.filter((k) => k !== 'loose') : kinds));
      if (chance(0.35))
        game.spawn({
          model: 'star',
          pos: [clamp(x + rand(-5, 5), -9, 9), y + 1.2, 0],
          size: [0.8, 0.8, 0.8],
          touch: true,
          solid: false,
          spin: 0.4,
          bob: 0.2,
          tag: 'star',
        });
      last = x;
      y += rand(1.9, 2.35);
    }
    this.ledge(game, 0, TOP, 9, 'plain');
  },

  /** The second round has gusts of wind, the third has lightning, and then again. */
  weather(game: Game, dt: number) {
    const s = game.state;
    const kind = this.kind(game);
    // In the air it carries one away, on the ground one can stand against it.
    if (s.wind && game.time < s.calm) for (const p of game.alive) p.push([s.wind * (p.onGround ? 7 : 11) * dt, 0, 0]);
    if (!kind || game.time < s.next) return;
    if (kind === 1) {
      const to = pick([-1, 1]);
      s.next = game.time + rand(5, 8);
      for (const p of game.alive) p.tip(to < 0 ? '← Wind' : 'Wind →');
      game.sound('whoosh', null, { volume: 0.7 });
      game.after(0.8, () => Object.assign(s, { wind: to, calm: game.time + 1.6 }));
      return;
    }
    s.next = game.time + rand(2.5, 4.5);
    const top = Math.max(...game.alive.map((p) => p.pos[1]));
    const whole = s.ledges.filter((l) => !l.falling && !l.shake && l.data.y > 1 && l.data.y < TOP - 1);
    // Only where there is another way up.
    const near = whole.filter((l) => l.data.y > s.level + 2 && l.data.y < top + 6 && whole.some((o) => o !== l && Math.abs(o.data.y - l.data.y) < 1.3));
    if (!near.length) return;
    const t = pick(near);
    t.shake = 0.35;
    game.sound('crack', t);
    game.after(1.3, () => {
      if (!t.exists || t.falling) return;
      game.fx('lightning', V.add(t.pos, [0, 0.5, 0]), { sound: 'thunder' });
      for (const p of game.alive)
        if (Math.abs(p.pos[0] - t.pos[0]) < t.data.w / 2 + 0.3 && Math.abs(p.pos[1] - t.data.y) < 1)
          p.hit({ dir: [p.pos[0] - t.pos[0], 0, 0], push: 6, up: 9, stun: 0.5 });
      t.collapse({ after: 0.1, secs: 1.2 });
    });
  },

  tick(game, dt) {
    const s = game.state;
    if (!game.live) return;
    this.weather(game, dt);
    const age = game.time - s.began;
    const pace = { gently: 0.7, briskly: 1, madly: 1.45 }[game.settings.speed];
    // The sea hurries when everybody is far ahead of it.
    const lead = Math.min(...game.alive.map((p) => p.pos[1])) - s.level;
    if (age > 4) s.level += dt * pace * Math.min(2.3, 0.8 + age * 0.03) * clamp(lead / 7, 1, 2.2);
    game.killY = s.level - 0.7;
    game.world({ water: { level: Math.round(s.level * 20) / 20 } });

    for (const t of s.ledges) {
      const d = t.data;
      if (d.kind === 'slide') {
        const x = clamp(d.x + Math.sin(game.time * 0.9 + d.phase) * 3, -HALF + d.w / 2, HALF - d.w / 2);
        t.moveTo([x, d.y - 0.5, 0], 1 / 30);
      }
    }
    for (const p of game.alive) {
      const [x, y] = p.pos;
      const fall = p.vel[1];
      if (y >= TOP - 0.05 && p.onGround) {
        game.feed(p.name + ' reached the lamp');
        game.sound('fanfare');
        return game.endRound({ winners: [p], text: p.name + ' lights the lamp', points: 8 });
      }
      if (p.onGround) {
        const t = s.ledges.find((l) => !l.falling && Math.abs(l.data.y - y) < 0.1 && Math.abs(l.pos[0] - x) < l.data.w / 2 + 0.3);
        if (t?.data.kind === 'loose') t.collapse({ after: 0.9, secs: 1.4 });
        if (t?.data.kind === 'spring' && Math.abs(x - t.pos[0]) < 0.8) {
          p.push([0, 19, 0]);
          game.fx('ring', p, { color: '#ff5d8f', sound: 'jump' });
        }
      }
      if (fall < -1 && !p.wait('head')) {
        const o = game.alive.find((q) => q !== p && Math.abs(q.pos[0] - x) < 0.75 && y - q.pos[1] > 0.9 && y - q.pos[1] < 1.9);
        if (o) {
          p.ready('head', 0.35);
          p.push([0, 15.5, 0]);
          o.hit({ by: p, up: -7, stun: 0.45, sound: 'squish' });
          game.fx('ring', o, { color: '#ffd23f' });
          p.tip('Bounce!');
        }
      }
    }
  },

  hud(game, p) {
    if (!p.alive) return { objective: 'Wet. Watch the others climb.' };
    const [, y] = p.pos;
    const over = y - game.state.level;
    return {
      objective: 'Climb! The first at the lamp wins, too.',
      bars: [
        { label: 'To the lamp', value: Math.max(0, Math.round(y * 4) / 4), max: TOP, color: '#ffd23f' },
        { label: 'Above the sea', value: clamp(Math.round(over * 2) / 2, 0, 15), max: 15, color: over < 4 ? '#ff5d5d' : '#4db8ff' },
      ],
    };
  },

  onDeath(game, { player }) {
    game.fx('splash', [player.pos[0], game.state.level, 0], { size: 1.8, sound: 'splash' });
  },

  bot(game, bot, dt) {
    if (!game.live) return;
    const d = bot.data;
    const [x, y] = bot.pos;
    const near = game.alive.find((o) => o !== bot && Math.abs(o.pos[1] - y) < 0.8 && Math.abs(o.pos[0] - x) < 1.5);
    if (near && chance(0.12)) bot.press('primary', near);
    if (!bot.onGround && d.goal?.exists) return this.steer(bot, d.goal);
    d.idle = (d.idle ?? 0) - dt;
    if (d.idle > 0) return;
    // Nobody climbs without a pause, and some are braver than others.
    if (y - game.state.level > (d.calm ??= rand(3, 9)) && chance(0.45)) d.idle = rand(0.4, 1.6);
    const ways = game.state.ledges.filter((l) => {
      const up = l.data.y - y;
      return !l.falling && up > 0.8 && up < 2.6 && Math.abs(l.pos[0] - x) < l.data.w / 2 + 6.5;
    });
    d.goal = ways.length ? ways.sort((a, b) => Math.abs(a.pos[0] - x) - Math.abs(b.pos[0] - x))[chance(0.2) ? ways.length - 1 : 0] : null;
    if (d.goal) this.steer(bot, d.goal);
    else bot.goTo([clamp(-x, -6, 6), y, 0], { run: true });
  },
  steer(bot: Player, ledge) {
    const w = ledge.data.w / 2 - 0.5;
    bot.goTo([clamp(bot.pos[0], ledge.pos[0] - w, ledge.pos[0] + w), ledge.data.y, 0], { run: true, near: 0.3 });
  },
});

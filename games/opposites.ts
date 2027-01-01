// Opposites: everybody is a magnet on a round platform, and all of them pull and push at the same moment, on the beat.
const BEAT = 3.2; // seconds from one pulse to the next
const LAST = 2.4; // and in the end
const LATE = 0.55; // who switches so short before the pulse is charged
const REACH = 6.5;
const PLUS = '#ff4d5e';
const MINUS = '#3f8cff';
const FLY = 0.75; // about how long one flies, in seconds
const { cyl, cone, box, ball, ring } = PART;
const hue = (q: number) => (q > 0 ? PLUS : MINUS);
/** What one magnet does to another: the same poles push away, others pull. */
const act = (from: Pos, to: Pos, same: boolean): Pos => {
  const d = V.flat(from, to);
  return d > REACH ? [0, 0, 0] : (V.scale(V.norm(V.sub([to[0], 0, to[2]], [from[0], 0, from[2]])), (1 - d / REACH) ** 0.7 * (same ? 1 : -1)) as Pos);
};

defineGame({
  name: 'Opposites',
  about:
    'Everybody is a magnet, plus or minus, and all of them go off at the same moment, on the beat. The same poles throw each other apart, others pull each other over. So near the edge you want to be different from your neighbour, and near the middle the same. You have one switch for each beat: use it at the last moment and you hit twice as hard.',
  story: `
    You are magnets on a round platform in space, plus or minus, and all of you go off at the same moment, on the beat.
    Aim: send the others over the edge, and stay on the platform. Most points at the end win.

    1. A ring draws together until the beat, so everybody sees when it comes. An arrow shows each player where it would throw them.
    2. On the beat the same poles push each other away, and different ones pull. The nearer they are, the stronger.
    3. The big magnet in the middle does the same: it pushes who has its pole and pulls the others. After a beat it may change.
    4. Everybody can switch their pole once for each beat. Who does it just before the beat hits harder, and is moved less.
    5. The platform gets smaller all the time. Towards the end the beat is faster, and points count double.

    Tense: switch early and be safe, or at the last moment? Then the others may switch too, and all is different again.
    The end: the time is up. Who falls is soon back, and the point goes to who gave the strongest push outwards.
    Who falls without such a push only loses time.
    Teams: a push over the edge by the own team gives nobody a point.
    Never: somebody who is pushed before the others: first all forces are counted, then all fly. A second switch in the same beat.
  `,
  realm: 'moon',
  camera: 'top',
  rating: 'everyone',
  players: { min: 2, max: 8, fill: 6 },
  modes: ['alone', 'teams'],
  duration: 120,
  respawn: 2,
  use: [credit({ points: 1, text: (by, who) => by + ' sent ' + who + ' into space' })],
  controls: [{ key: 'Click', label: 'Switch your pole' }],
  tags: ['party', 'physics', 'timing'],

  start(game) {
    game.finale(30, { text: 'Double points', sub: 'And the beat is faster', music: { tempo: 150, energy: 1 } }, () => (game.state.late = true));
  },
  setup(game) {
    const n = game.players.length;
    const r = Math.max(4.6, 3 + n * 0.5);
    const s = (game.state = { r, wide: r, next: BEAT, q: 1, ticks: 3, k: 9.8 * (4 / n) ** 0.3, mid: (6 / n) ** 0.4 } as any);
    game.world({ ground: { on: false } });
    game.killY = -9;
    game.model('bigmagnet', {
      solid: 'cyl',
      size: [2.4, 1.5, 2.4],
      parts: [
        cyl([0, 0.2, 0], [2.4, 0.4, 2.4], '#e9ecf5'),
        cyl([0, 0.55, 0], [1.3, 0.5, 1.3], '#8f96ad', { mat: 'metal' }),
        ...[0.5, 0.72].map((y) => ring([0, y, 0], [1.6, 0.2, 1.6], '#ff9b42')),
        ball([0, 0.95, 0], [1.5, 1.1, 1.5], 'A', { mat: 'glow' }),
      ],
    });
    game.model('pointer', {
      size: [0.9, 0.05, 1],
      parts: [box([0, 0.02, -0.3], [0.36, 0.04, 0.6], 'A'), cone([0, 0.02, -0.8], [0.9, 0.4, 0.06], 'A', { turn: [-90, 0, 0] })],
    });
    s.floor = game.spawn({ shape: 'cyl', pos: [0, -0.6, 0], size: [r * 2, 0.6, r * 2], color: '#c9cde0', pattern: 'tiles', solid: true });
    s.rim = game.spawn({ shape: 'cyl', pos: [0, -0.75, 0], size: [r * 2 + 0.5, 0.6, r * 2 + 0.5], color: '#ffd23f' });
    s.core = game.spawn({ model: 'bigmagnet', pos: [0, 0, 0], color: PLUS });
    // It draws together until the beat, so everybody sees when.
    s.wave = game.spawn({ shape: 'ring', pos: [0, 0.04, 0], size: [r * 2, 0.06, r * 2], color: '#ffffff', mat: 'glow' });
    for (const at of V.ring(r + 7, 9, -9))
      game.spawn({
        model: 'rock',
        pos: V.add(at, [rand(-2, 2), rand(-3, 2), rand(-2, 2)]),
        size: V.scale([1, 0.8, 1], rand(1.5, 4)),
        color: '#8c8aa0',
        solid: false,
        spin: rand(0.01, 0.04),
      });
    game.spawnPoints = V.ring(r * 0.62, 8, 0.1);
    game.players.forEach((p, i) => {
      Object.assign(p.data, { q: i % 2 ? 1 : -1, at: -9 });
      p.data.sign = game.spawn({ shape: 'ring', size: [1.2, 0.1, 1.2], mat: 'glow' });
      p.data.sign.attach(p, [0, 0.06, 0]);
      // Where the next pulse would throw them, if nobody switched any more.
      this.onSwap(game, { player: p });
      p.mark();
      // The whole platform, and nobody has to look for it.
      p.camera({ mode: 'top', at: [0, r * 1.75 + 3, r * 1.35 + 2], to: [0, 0, r * 0.12], fov: 50 });
      this.show(p);
    });
    this.show(null, s);
  },
  onSwap(game, { player: p }) {
    p.data.arrow?.remove();
    p.data.arrow = p.isBot ? null : game.spawn({ model: 'pointer', pos: [0, 0.05, 0], only: p, mat: 'glow', hidden: true });
  },
  /** What the pulse would do to somebody, and who does the most of it. pole says what everybody is, for the plans of bots. */
  force(game: Game, p: Player, pole = (o: Player) => o.data.q as number) {
    const s = game.state;
    // Who would switch right now is in time, or too early.
    const hot = (o: Player) => (pole(o) === o.data.q ? this.hot(game, o) : s.next < LATE);
    const far = V.flat(p, [0, 0, 0]);
    const mid = V.norm([p.pos[0], 0, p.pos[2]]);
    let v = V.scale(mid, (s.q === pole(p) ? 5 : -1.5) * s.mid * clamp(1.4 - far / s.wide, 0.3, 1));
    let by: Player | null = null;
    let most = 1.2;
    for (const o of game.alive) {
      if (o === p || o.pos[1] < -1) continue;
      const f = V.scale(act(o.pos, p.pos, pole(o) === pole(p)), s.k * (hot(o) ? 1.8 : 1) * (hot(p) ? 0.6 : 1));
      v = V.add(v, f);
      const out = V.dot(f, mid);
      if (out > most && !p.mate(o)) [most, by] = [out, o];
    }
    return { v: V.len(v) > 12 ? V.scale(V.norm(v), 12) : v, by };
  },
  hot: (game: Game, p: Player) => game.time - p.data.at < LATE,
  /** How badly it ends for somebody: 0 is safe, more than 1 is over the edge. */
  danger: (game: Game, p: Player, v: Pos) => clamp((V.len(V.at(V.add(p.pos, V.scale(v, FLY)))) / game.state.r - 0.4) / 0.6, 0, 1.5) ** 2,

  tick(game, dt) {
    const s = game.state;
    if (!game.playing) return;
    s.next -= dt;
    const beat = s.late ? LAST : BEAT;
    // The platform gets smaller and smaller.
    const r = s.wide * lerp(0.62, 1, game.timeLeft! / this.duration);
    if (s.r - r > 0.1) {
      s.r = r;
      s.floor.size = [r * 2, 0.6, r * 2];
      s.rim.size = [r * 2 + 0.5, 0.6, r * 2 + 0.5];
    }
    if (s.next < s.ticks * 0.4 && s.ticks > 0) game.synth([{ from: 520 - s.ticks-- * 60, secs: 0.07, type: 'square' }], null, { volume: 0.35 });
    if (s.next <= 0) this.pulse(game, beat);
    if (game.time < (s.draw ?? 0)) return;
    s.draw = game.time + 0.09;
    const wide = Math.max(2.6, 2.6 + (s.r * 2 - 2.6) * (s.next / beat));
    s.wave.size = [wide, 0.06, wide];
    for (const p of game.players) {
      const a = p.data.arrow;
      if (!a) continue;
      const v: Pos = p.alive ? this.force(game, p).v : [0, 0, 0];
      const long = Math.min(5, V.len(v) * FLY);
      a.hidden = long < 0.5 || !p.onGround;
      if (a.hidden) continue;
      a.pos = V.go(p, V.norm(v), 0.5);
      a.turn = V.turn(v);
      a.size = [0.9, 0.05, long];
      a.color = this.danger(game, p, v) > 0.95 ? '#ff5d5d' : '#ffffff';
    }
  },
  pulse(game: Game, beat: number) {
    const s = game.state;
    // First all of them, and then the pushes, so that nobody is first.
    const all = game.alive.filter((p) => p.pos[1] > -0.6).map((p) => ({ p, ...this.force(game, p) }));
    for (const { p, v, by } of all) {
      p.data.by = by ? { p: by, until: game.time + 2.6 } : null;
      p.push([v[0], V.len(v) * 0.32, v[2]]);
      const hot = this.hot(game, p);
      game.fx('ring', p, { color: hue(p.data.q), size: hot ? 3 : 1.4 });
      if (hot) p.sound('powerup', { volume: 0.4 });
      if (hot && !p.data.told) {
        p.data.told = true;
        p.tip('In time: twice as strong');
      }
    }
    for (const p of game.players) p.data.used = false;
    Object.assign(s, { next: beat, ticks: 3 });
    game.fx('ring', s.core, { color: hue(s.q), size: 7 });
    game.sound('thunder', null, { volume: 0.35 });
    game.synth([{ from: 90, to: 45, secs: 0.35, type: 'sine' }]);
    if (chance(0.5)) s.q = -s.q;
    this.show(null, s);
  },
  onAction(game, { player: p, action }) {
    if (action !== 'primary' || !game.playing || p.data.used) return;
    p.data.used = true;
    p.data.q = -p.data.q;
    p.data.at = game.time;
    this.show(p);
    game.sound('click', p);
    game.fx('sparks', V.add(p.pos, [0, 1, 0]), { color: hue(p.data.q), size: 0.6 });
  },
  onFall(game, { player: p }) {
    if (!p.data.warned) {
      p.data.warned = true;
      p.tip('A red arrow means: over the edge at the next beat. Switch!');
    }
    const by = p.data.by?.until > game.time ? p.data.by.p : null;
    p.data.by = null;
    game.sound('whoosh', p);
    p.kill(by);
    if (by && game.playing && game.state.late) by.gain(1);
    by?.sound('coin');
  },
  spawnPoint: (game, p) => (game.playing ? V.circle(game.state.r * 0.5, p.id, 8, 3) : null),
  hud(game, p) {
    const same = p.data.q === game.state.q;
    return {
      objective: same ? 'The big magnet has your pole: it will push you' : 'The big magnet pulls you to the middle',
      bars: [
        {
          label: 'Next pulse',
          value: clamp(1 - game.state.next / (game.state.late ? LAST : BEAT), 0, 1),
          max: 1,
          color: game.state.next < LATE ? '#ffd23f' : hue(p.data.q),
        },
      ],
      slots: [{ key: 'Click', label: 'Switch', active: !p.data.used, color: hue(p.data.q) }],
      crosshair: false,
    };
  },

  bot(game, bot) {
    const s = game.state;
    const d = bot.data;
    if (d.beat !== s.next > 1.5) Object.assign(d, { beat: s.next > 1.5, when: rand(0.15, 1), done: false });
    if (!d.done && s.next < d.when) {
      d.done = true;
      const worth = (q: number) => {
        const pole = (o: Player) => (o === bot ? q : o.data.q);
        const own = this.danger(game, bot, this.force(game, bot, pole).v);
        return (
          bot
            .foes()
            .slice(0, 3)
            .reduce((sum, o) => sum + this.danger(game, o, this.force(game, o, pole).v), 0) -
          own * 1.6
        );
      };
      if (chance(0.85) && worth(-d.q) > worth(d.q) + 0.05) bot.press('primary');
    }
    // Inside of somebody who stands near the edge, and never too far out.
    const out = (p: Player) => V.flat(p, [0, 0, 0]);
    const foe = bot.claim(bot.foes(), (o) => 9 + out(o) - bot.distance(o) * 0.6);
    const way = foe && out(bot) < s.r * 0.72 ? foe.pos : bot.pos;
    bot.goTo(V.go([0, 0, 0], V.norm([way[0], 0, way[2]]), clamp((foe ? out(foe) : 0) - 2, 2.3, s.r * 0.6)), { run: true, near: 0.5 });
  },

  show(p: Player | null, s?: any) {
    const o = p ? p.data.sign : s.core;
    const { q } = p ? p.data : s;
    o.color = hue(q);
    o.label = q > 0 ? '+' : '–';
    if (p) p.glow = hue(q);
  },
});

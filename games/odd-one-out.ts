// Odd One Out: a town full of people with things to do. Some of them are players. One hunts, or two when there are many.
const JOBS = [
  { name: 'Sweep the square', emote: 'sweep', model: 'broom', at: [-6, 0, 4.5] },
  { name: 'Water the flowers', emote: 'water', model: 'flower', at: [7, 0, 6], color: '#e76f51' },
  { name: 'Read the notice', emote: 'read', model: 'sign', at: [-10.5, 0, -3], turn: 90 },
  { name: 'Look at the melons', emote: 'browse', model: 'stall', at: [10, 0, -6], turn: -90, color: '#2a9d8f' },
  { name: 'Look at the cheese', emote: 'browse', model: 'stall', at: [10, 0, 1], turn: -90, color: '#e9c46a' },
  { name: 'Look at the hats', emote: 'browse', model: 'stall', at: [-3, 0, -11], turn: 0, color: '#e76f51' },
  { name: 'Mend the cart', emote: 'hammer', model: 'cart', at: [4.5, 0, 11], turn: 20 },
  { name: 'Make a wish', emote: 'pray', model: 'well', at: [-10, 0, 9] },
  { name: 'Admire the statue', emote: 'clap', model: 'statue', at: [5, 0, -11] },
  { name: 'Water the tree', emote: 'water', model: 'plant', at: [-11.5, 0, -9] },
];

/** What everybody does when the clock strikes. A person has a key for each of them, and Q always does the right one. */
const CUSTOMS = ['bow', 'wave', 'laugh', 'dance'] as const;
/** So many seconds it takes. */
const CUSTOM = 3;

defineGame({
  name: 'Odd One Out',
  about:
    'Everybody in town looks like an NPC. Do your three secret errands without looking like a player, because a hunter is watching. When the clock strikes, the whole town does the same thing at once: join in. When the hunter says hello, wave back. When you hunt: who does not belong here?',
  story: `
    You are in a small town where everybody walks about and has things to do. Some of them are players, and one or two hunt.
    Aim: do your secret errands without being noticed. As the hunter: find out who does not belong here.

    1. In each round somebody else is the hunter, and everybody can see who that is. The others get a new look, like any citizen.
    2. An errand takes a moment, and looks like what the citizens do there. Soon after it a bell rings, and the hunter sees where.
    3. Now and then the clock strikes, and the whole town does the same thing at once. Who doesn't join in, or is late, stands out.
    4. The hunter can say hello. Citizens who are near wave back, so a player has to do that too.
    5. The hunter has only a few bullets. A citizen who is shot costs a point, and after a shot the people near it run away.
    6. Who has done all errands slips away, and is safe for the rest of the round.

    Tense: do the next errand now, or first walk around like the others? For the hunter: shoot now, or wait to be sure?
    The end: a round is over when nobody is left in the crowd, the bullets are gone, or the time is up. Who was not found gets
    points for it and glows. Who was found is out until the next round. Most points at the end of the match win.
    Never: a match in which somebody never hunts. A clock that strikes while there is shooting.
    A town in which all citizens react at the same moment: some are slow, so a slow player is not found out at once.
  `,
  realm: 'plaza',
  players: { min: 2, max: 8, fill: 5 },
  use: [
    bounds({ radius: 18 }),
    rounds({ count: 3, seconds: 110, pause: 5.5, roles: { hunter: (n) => (n >= 6 ? 2 : 1) }, turns: true, banner: false, reason: 'The town goes to sleep' }),
  ],
  settings: {
    crowd: { type: 'number', label: 'NPCs', default: 18, min: 8, max: 50, step: 1 },
    bullets: { type: 'number', label: 'Bullets', default: 8, min: 1, max: 20, step: 1 },
    clock: { type: 'number', label: 'Seconds until the clock strikes', default: 20, min: 10, max: 60, step: 5 },
  },
  controls: [
    { key: 'Hold E', label: 'Do an errand (golden rings, only you see them)' },
    { key: 'Click', label: 'Shoot, when you are the hunter' },
    { key: 'Q', label: 'Join in when the clock strikes, or greet' },
    { key: 'Walk', label: 'NPCs never run. Usually.' },
  ],
  tags: ['deception', 'stealth'],

  setup(game) {
    game.anonymous = true;
    game.state = { panic: 0, spots: [], hunters: [], strike: null, custom: null, until: 0 };
    game.spawn({ model: 'fountain', pos: [0, 0, 0] });
    const houses = ['#f4a261', '#fdf6e3', '#e9c46a', '#e07a5f', '#a8c5b5', '#f2cc8f', '#d8a48f', '#c9d6df'];
    for (let i = 0; i < 12; i++) {
      const p = V.circle(20.5, i, 12);
      game.spawn({
        model: 'house',
        pos: p,
        turn: V.turn(p, [0, 0, 0]),
        size: [8, rand(5.5, 8), 5],
        color: houses[i % 8],
        color2: pick(['#b5533c', '#7a5c58', '#3d5a6c']),
      });
    }
    for (let i = 0; i < 6; i++) {
      game.spawn({ model: 'streetlamp', pos: V.circle(14.6, i + 0.5, 6) });
      game.spawn({ model: 'tree', pos: V.circle(15.4, i, 6), color: pick(['#6a994e', '#7fb069', '#a7c957']) });
      game.spawn({ model: 'bench', pos: V.circle(4.6, i + 0.25, 6), turn: -((i + 0.25) / 6) * 360 + 90 });
    }
    game.scatter(['bin', 'barrel', 'crate'], 7, { radius: 14, inner: 7, gap: 3.4, avoid: JOBS.map((j) => j.at) });
    for (const j of JOBS) {
      const len = Math.hypot(j.at[0], j.at[2]);
      const front = V.scale(j.at, (len - 1.7) / len);
      game.state.spots.push({ ...j, front });
      if (j.model === 'flower')
        for (let i = 0; i < 9; i++)
          game.spawn({ model: 'flower', pos: V.add(j.at, [rand(-0.9, 0.9), 0, rand(-0.9, 0.9)]), color: pick(['#e76f51', '#ff8fab', '#ffd166']) });
      else
        game.spawn({
          model: j.model,
          pos: j.at,
          turn: j.turn ?? 0,
          ...(j.color ? { color: j.color } : {}),
          ...(j.model === 'broom' ? { tilt: [0, 0, 12] } : {}),
        });
    }
    game.spawnPoints = game.state.spots.map((s) => V.add(s.front, [rand(-1, 1), 0.1, rand(-1, 1)]));
    this.crowd(game);
  },

  crowd(game: Game) {
    while (game.npcs.length < game.settings.crowd) {
      const n = game.npc({ pos: V.add(V.circle(rand(6, 13), rand(1), 1), [0, 0.1, 0]) });
      n.data.wait = rand(0, 4);
      this.errand(game, n);
    }
  },

  /** An NPC walks to a place, does what one does there, and goes on. */
  errand(game: Game, n) {
    if (!n.alive) return;
    n.data.spot = chance(0.8) ? pick(game.state.spots) : null;
    n.goTo(n.data.spot ? V.add(n.data.spot.front, [rand(-1.1, 1.1), 0, rand(-1.1, 1.1)]) : V.circle(rand(4, 13), rand(1), 1));
  },

  onArrive(game, { npc }) {
    if (game.time < game.state.panic) return void this.errand(game, npc);
    const s = npc.data.spot;
    const secs = s ? rand(3.5, 7) : rand(0.5, 3);
    this.later(game, npc, secs);
    const { plan } = npc.data;
    if (s) {
      npc.lookAt(s.at);
      game.after(0.4, () => npc.alive && npc.data.plan === plan && npc.emote(s.emote, secs - 0.6));
    }
  },
  /** The next errand, in a while. Only the last one that was planned counts. */
  later(game: Game, n, secs: number) {
    const k = (n.data.plan = (n.data.plan ?? 0) + 1);
    game.after(secs, () => n.data.plan === k && this.errand(game, n));
  },

  // --- The clock ---

  tick(game) {
    const s = game.state;
    if (!game.live) return void (s.strike = null);
    s.strike ??= game.time + game.settings.clock * 0.7;
    // Nobody keeps to a custom while there is shooting.
    if (game.time < s.panic) s.strike = Math.max(s.strike, s.panic + 2);
    if (game.time >= s.strike) this.strike(game);
  },
  /** Everybody in town stops and does the same thing. Who doesn't, or is late, is somebody else. */
  strike(game: Game) {
    const s = game.state;
    const began = game.time;
    s.custom = pick(CUSTOMS.filter((c) => c !== s.custom));
    s.until = began + CUSTOM;
    s.strike = began + game.settings.clock;
    game.synth(
      [0, 0.7].flatMap((at) => [
        { from: 392, secs: 0.9, at, type: 'triangle', volume: 0.3 },
        { from: 988, secs: 0.5, at, type: 'sine', volume: 0.12 },
      ]),
    );
    for (const n of game.npcs) {
      if (!n.alive) continue;
      // A few are slow, so a slow player is not found out at once.
      game.after(chance(0.12) ? rand(1.2, 1.7) : rand(0.3, 1.1), () => {
        if (!n.alive || game.time < s.panic) return;
        n.stop();
        n.emote(s.custom, s.until - game.time + rand(0.2));
        this.later(game, n, s.until - game.time + rand(0.2, 1.8));
      });
    }
    for (const p of game.players) {
      if (!p.alive || p.data.out) continue;
      if (!p.isBot) p.banner('The clock strikes', { sub: p.data.hunts ? 'Who does not join in?' : 'Do what everybody does', color: '#ffd23f', secs: 1.6 });
      else if (!p.data.hunts && chance(0.75))
        game.after(rand(0.6, 1.8), () => {
          if (!p.alive || p.data.out || game.time < s.panic) return;
          p.stop();
          p.data.wait = s.until + rand(0.5);
          this.join(game, p);
        });
    }
    game.after(CUSTOM - 0.4, () => {
      if (!game.live || game.time < s.panic) return;
      const odd = game.players.filter((p) => !p.data.hunts && p.alive && !p.data.out && !(p.data.joined >= began));
      for (const h of s.hunters) {
        const seen = h.isBot && h.alive ? odd.filter((o) => h.canSee(o, 18)) : [];
        if (seen.length && chance(0.6)) Object.assign(h.data, { target: pick(seen), until: game.time + 5 });
      }
    });
  },
  join(game: Game, p: Player) {
    p.data.joined = game.time;
    p.emote(game.state.custom, Math.max(1, game.state.until - game.time));
  },
  onEmote(game, { player, emote }) {
    const s = game.state;
    if (game.live && game.time < s.until && emote === s.custom) player.data.joined = game.time;
  },

  spawnPoint: (game, p) => (p.role === 'hunter' ? [game.players.filter((o) => o.role === 'hunter').indexOf(p) * 1.2, 0.1, 3.4] : null),

  onRound(game, { round }) {
    const s = game.state;
    game.clear('mark');
    for (const n of game.npcs) if (!n.alive) n.removeNpc();
    // Or whoever looks new would be a player.
    for (const n of game.npcs) n.look = game.randomLook();
    this.crowd(game);
    s.hunters = game.players.filter((p) => p.role === 'hunter');
    for (const p of game.players) {
      const hunts = p.role === 'hunter';
      p.data = { hunts, jobs: [], left: 0, out: false, target: null, wait: 0 };
      p.hidden = false;
      p.ghost = false;
      p.glow = hunts ? '#ff3b30' : null;
      if (hunts) {
        p.look = {
          ...game.randomLook(),
          outfit: 'suit',
          hat: 'tophat',
          shirt: '#22242e',
          pants: '#22242e',
          face: 'monocle',
          back: 'cape',
          accent: '#c0392b',
          shape: 'normal',
        };
        p.give({ ...WEAPONS.pistol, damage: 100, ammo: game.settings.bullets, spread: 0.1, cooldown: 0.8 });
        p.banner('You are the hunter', { sub: 'Who does not join in when the clock strikes, or wave back?', color: '#ff5d5d' });
      } else {
        p.look = game.randomLook();
        p.give(null);
        const jobs = shuffle(s.spots).slice(0, 3);
        p.data.left = 3;
        for (const j of jobs)
          p.data.jobs.push(
            game.spawn({
              shape: 'ring',
              pos: V.add(j.front, [0, 0.05, 0]),
              size: [1.5, 0.12, 1.5],
              color: '#ffd23f',
              mat: 'glow',
              solid: false,
              only: p,
              use: j.name,
              hold: 4,
              emote: j.emote,
              reach: 1.7,
              tag: 'mark',
              bob: 0.05,
              data: { p, job: j },
            }),
          );
        p.banner('Blend in', { sub: "Do your three errands. Walk, don't run.", color: '#9be37a' });
      }
    }
    game.feed('Round ' + round + ' of ' + game.rounds);
  },

  hud(game, p) {
    const s = game.state;
    const secs = game.live && s.strike ? Math.ceil(s.strike - game.time) : 99;
    const clock = secs <= 5 ? ['The clock strikes in ' + Math.max(1, secs)] : [];
    if (p.data.hunts) return { objective: 'Find who does not belong here', lines: clock };
    return {
      off: { Click: 'Only the hunter can shoot' },
      objective: p.data.left ? 'Errands left: ' + p.data.left : 'Done! Just keep walking.',
      lines: [...clock, ...(p.data.jobs ?? []).filter((t) => t.exists).map((t) => '• ' + t.data.job.name)],
    };
  },

  onUse(game, { player, thing }) {
    if (thing.tag !== 'mark' || !game.live) return;
    const job = thing.data.job;
    thing.remove();
    player.data.left--;
    player.score += 1;
    player.sound('coin');
    // Everybody hears it, a moment later, and the hunter sees where.
    game.after(rand(1, 2), () => {
      if (!game.live) return;
      game.sound('bell', job.at);
      game.feed('Somebody was busy: ' + job.name.toLowerCase());
      for (const h of game.state.hunters) {
        h.data.hint = { at: job.front, until: game.time + 6 };
        const beam = game.spawn({ shape: 'cyl', pos: job.front, size: [0.5, 14, 0.5], color: '#ff5d5d', mat: 'ghost', only: h, tag: 'mark' });
        beam.remove(6);
      }
    });
    if (player.data.left === 0) {
      player.score += 3;
      player.banner('All done!', { sub: '+3. You slip away.', color: '#ffd23f' });
      game.after(2, () => {
        if (!player.alive || !game.live) return;
        player.data.out = true;
        player.hidden = true;
        player.ghost = true;
        game.feed('A player has slipped away');
        this.check(game);
      });
    }
  },

  /** The hunter says hello. Citizens wave back at once: who doesn't, or is late, is somebody else. */
  onAction(game, { player, action }) {
    if (action !== 'ability' || !game.live || !player.alive || player.data.out) return;
    if (!player.data.hunts) {
      if (game.time < game.state.until) this.join(game, player);
      else if (player.ready('wave', 1)) player.emote('wave', 1.6);
      return;
    }
    if (!player.ready('hello', 9)) return player.tip('Again in ' + Math.ceil(player.wait('hello')) + ' s');
    player.emote('wave', 1.6);
    player.say('Good day!');
    for (const o of game.everyone) {
      if (o === player || !o.alive || o.hidden || o.data.hunts || o.distance(player) > 8) continue;
      if (o.isNpc || o.isBot) {
        // A bot is not always awake.
        if (o.isNpc || chance(0.7)) game.after(o.isNpc ? rand(0.5, 1.5) : rand(0.8, 2.6), () => o.alive && o.emote('wave', 1.6));
      } else o.banner('Good day!', { sub: 'Wave back, like everybody else', color: '#9be37a', secs: 1.6 });
    }
  },

  onWork(game, { player, thing }) {
    if (thing.tag === 'mark') player.lookAt(thing.data.job.at);
  },

  onShot(game, { player, target }) {
    game.state.panic = game.time + 5;
    for (const n of game.npcs) if (n.alive && n.distance(player) < 14) game.after(rand(0.1, 0.7), () => n.alive && n.flee(player));
    if (!target) player.tip('Missed. ' + player.ammo + ' left');
    game.after(0.1, () => this.check(game));
  },

  onHit: (game, { player }) => game.live && !player.data.hunts,

  onDeath(game, { player, by }) {
    if (!by || !by.data.hunts) return;
    if (player.isNpc) {
      by.score -= 1;
      by.tip('That was a citizen (-1)');
      by.sound('error');
      game.feed('An innocent citizen was shot');
    } else {
      by.score += 5;
      game.banner(player.name + ' was found!', { color: '#ff5d5d', secs: 2 });
      game.fx('confetti', player);
    }
    game.after(0.2, () => this.check(game));
  },

  check(game: Game) {
    const s = game.state;
    if (!game.live || !s.hunters.length) return;
    const hidden = game.players.filter((p) => !p.data.hunts && p.alive && !p.data.out);
    if (!hidden.length) this.over(game, 'Nobody is left in the crowd');
    else if (s.hunters.every((h) => !h.alive || h.ammo === 0)) this.over(game, 'The hunter has no bullets left');
  },

  onTimeUp(game) {
    this.over(game, 'The sun goes down');
  },

  over(game: Game, why) {
    if (!game.live) return;
    const winners = game.players.filter((p) => !p.data.hunts && p.alive);
    for (const p of winners) {
      p.hidden = false;
      p.ghost = false;
      p.glow = '#ffd23f';
      if (!p.data.out) p.emote('dance', 4);
    }
    game.endRound({ winners, points: 2, text: why, sub: 'The players are glowing' });
  },

  bot(game, p) {
    if (!game.live || p.data.out) return;
    if (!p.data.hunts) {
      if (game.time < game.state.panic && chance(0.3)) return p.flee(game.state.hunters[0] ?? [0, 0, 0]);
      if (game.time < p.data.wait) return;
      const t = p.data.jobs.find((x) => x.exists);
      if (t) p.useThing(t);
      else p.wander({ around: [0, 0, 0], radius: 11 });
      if (p.arrived && t && chance(0.3)) p.data.wait = game.time + rand(1, 5);
      return;
    }
    const d = p.data;
    if (d.target && (!d.target.alive || d.target.hidden || game.time > d.until)) {
      d.target = null;
      p.attack(null);
    }
    if (!d.target) {
      const near = game.everyone.filter((o) => o !== p && o.alive && !o.hidden && !o.data.hunts && p.canSee(o, 18));
      if (d.hint?.until < game.time) d.hint = null;
      const hint = d.hint ? near.filter((o) => o.distance(d.hint.at) < 3.2) : [];
      if (chance(0.01)) p.press('ability');
      if (hint.length && chance(0.05)) d.target = pick(hint);
      else if (near.length && chance(0.003)) d.target = pick(near);
      d.until = game.time + 4;
      p.wander({ around: d.hint ? d.hint.at : [0, 0, 0], radius: 7 });
      return;
    }
    p.goTo(d.target, { near: 5 });
    p.attack(d.target, { error: 1.5, delay: 0.8 });
  },
});

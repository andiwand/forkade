// Kits: rules that many games share, ready to use. They run in the sandbox after prelude.ts and use
// only what every game can use, so a game can read them, replace them, or bring its own.
// A kit is an object with the same hooks as a game. Kits come first in every hook; when one returns
// false, the rest is skipped. What they add to `game` is documented in games/forkade.d.ts.

type Own<T> = { -readonly [K in keyof T]: T[K] };
/** The game as a kit sees it: what belongs to the kit is there to be set. */
type G = Own<Game> & { zone: { began?: number } };
type Hook<F> = F extends (game: Game, ...rest: infer A) => infer R ? (game: G, ...rest: A) => R : F;
type Rules = { [K in keyof Hooks]: Hook<Hooks[K]> } & Pick<Kit, 'settings' | 'counts' | 'duration'>;
type Make<F extends (...a: any) => Kit> = (...a: Parameters<F>) => Rules;
/** Each kit takes what games/forkade.d.ts says. */
interface Kits {
  rounds(o?: Parameters<typeof rounds>[0]): Rounds;
  credit: Make<typeof credit>;
  bounds: Make<typeof bounds>;
  collect: Make<typeof collect>;
  loot: Make<typeof loot>;
  zone: Make<typeof zone>;
  shove: Make<typeof shove>;
  floor: Make<typeof floor>;
  arcade: Make<typeof arcade>;
  archery: Make<typeof archery>;
  parachutes: Make<typeof parachutes>;
  race: Make<typeof race>;
  jumping: Make<typeof jumping>;
  lobby: Make<typeof lobby>;
  football: Make<typeof football>;
  horses: Make<typeof horses>;
  pets: Make<typeof pets>;
  felling: Make<typeof felling>;
  rescue: Make<typeof rescue>;
  cars: Make<typeof cars>;
  /** For games that say nothing about their bots. */
  brain(): Rules;
}
type Later = 'archery' | 'loot' | 'lobby' | 'football' | 'horses' | 'pets' | 'felling' | 'rescue' | 'cars';
type Win = NonNullable<Parameters<Game['endRound']>[0]>;
/** The rounds have steps of their own, which the races change. */
interface Rounds extends Rules {
  counts: number;
  settings: NonNullable<Kit['settings']>;
  setup(game: G): void;
  ready(game: G): void;
  go(game: G): void;
  next(game: G): void;
  standing(game: G): Player[][];
  finish(game: G, e: Win): void;
}
/** What the race kit keeps for itself in game.race. */
interface Course extends Own<Game['race']> {
  /** When the race began. */
  began: number;
}
interface Arrow {
  player: Player;
  thing: Thing;
  v: Pos;
  /** How far the bow was drawn. */
  pull: number;
  age: number;
  hits: number;
  seen: Set<Thing>;
  done?: boolean;
}
type Walker = Game['pets']['all'][number];
/** The API's, because the kit has a class of the same name. */
type ApiCar = Car;
interface Inside extends Own<Pick<Car, 'base' | 'at' | 'turn' | 'v' | 'speed' | 'on' | 'seats' | 'idle'>> {
  game: G;
  places: Point[];
  axle: number;
  long: number;
  wheels: Thing[];
  _steer: number;
  /** What the wheels show of it. */
  _shown?: number;
  _roll: number;
  /** Seconds that it wants to go and can't, and that it goes back. */
  _stuck: number;
  _back: number;
  _side: number;
  /** The time of the next crash. */
  _crash: number;
  /** What shows the way, and for whom. */
  _way?: { arrows: Thing[]; ring: Thing; over: Thing; only: string };
}
type Area = NonNullable<Parameters<typeof collect>[0]>['area'];

(() => {
  const { V, rand, randInt, chance, pick, shuffle, clamp, WEAPONS } = globalThis as unknown as Api;
  /** What an option says, or its function. */
  const of = <T>(game: G, v: T | ((game: Game) => T) | null | undefined, other: T): T =>
    (typeof v === 'function' ? (v as (game: Game) => T)(game) : v) ?? other;
  /** A free place on the floor of an area: a radius, [width, depth], or a function that gives points. */
  const freePoint = (game: G, area: Area = 12, up = 0): Pos | null => {
    if (typeof area !== 'function') return game.freePlace({ ...(Array.isArray(area) ? { size: area } : { radius: area }), up, high: 1.2 });
    for (let i = 0; i < 12; i++) {
      const p = area();
      const y = game.floorAt(p[0], p[2]);
      if (y !== null && y < 1.2) return [p[0], y + up, p[2]];
    }
    return null;
  };

  const kits = {
    /** Rounds with a start, an end, a pause, points and roles. */
    rounds(o = {}) {
      const setting = o.wins ? 'wins' : 'rounds';
      const stops: (() => void)[] = [];
      /** So many players have a role. */
      const many = (game: G, n: number | ((players: number) => number)) =>
        Math.min(game.players.length - 1, typeof n === 'function' ? n(game.players.length) : n);
      const live = (game: G) => {
        game.live = true;
        if (o.seconds) game.setTimer(game.settings.seconds ?? o.seconds);
      };
      const kit: Rounds = {
        duration: 0,
        // The first time one also reads what the game is about.
        counts: o.ready ? Math.max(6, o.ready) : 0,
        settings: { [setting]: { type: 'number', label: o.wins ? 'Rounds to win' : 'Rounds', default: o.wins ?? o.count ?? 3, min: 1, max: 12, step: 1 } },
        setup(game) {
          game.round = 0;
          game.rounds = game.settings[setting];
          game.live = false;
          // For each team, or for each player when there are none.
          game.roundWins = (game.teams.length ? game.teams : game.players).map(() => 0);
          game.endRound = (e) => kit.finish(game, e ?? {});
          // Timers that end with the round.
          const until = (make: G['after']) => (secs: number, f: () => void) => {
            const stop = make(secs, f);
            stops.push(stop);
            return stop;
          };
          game.inRound = { after: until(game.after), every: until(game.every) };
        },
        /** Everybody stands still until 3, 2, 1 is over. */
        ready(game) {
          const secs = game.round === 1 ? kit.counts : Math.max(3, o.ready!);
          for (const p of game.players) p.frozen = true;
          [3, 2, 1].forEach((n) =>
            game.inRound.after(secs - n * 0.8, () => {
              game.banner(String(n), { secs: 0.7 });
              game.synth([{ from: 330, to: 330, secs: 0.18, type: 'square', volume: 0.3 }]);
            }),
          );
          game.inRound.after(secs, () => {
            for (const p of game.players) p.frozen = false;
            game.banner('Go!', { color: '#9be37a', secs: 0.9 });
            game.synth([{ from: 660, to: 660, secs: 0.45, type: 'square', volume: 0.35 }]);
            kit.go(game);
          });
        },
        go(game) {
          live(game);
          game.hook('onGo', { round: game.round });
        },
        start(game) {
          kit.next(game);
        },
        next(game) {
          if (game.ended) return;
          // What was begun in the pause belongs to the round before.
          if (game.round) for (const stop of stops.splice(0)) stop();
          if (!game.round && o.turns && !o.wins) {
            // As many rounds as it takes until everybody has had the role. When it does not come out even, some have it once more.
            for (const n of Object.values(o.roles ?? {})) {
              const count = many(game, n);
              const once = Math.ceil(game.players.length / count);
              if (count > 0) game.rounds = Math.ceil(game.rounds / once) * once;
            }
          }
          game.round++;
          let at = 0;
          for (const p of game.players) p.role = 'player';
          for (const [role, n] of Object.entries(o.roles ?? {})) {
            const count = many(game, n);
            // Everybody gets a turn: the next round goes on where this one stopped.
            for (let i = 0; i < count; i++) {
              const turn = (k: number) => game.players[((game.round - 1) * count + at + i + k) % game.players.length];
              // Whoever has a role already keeps it, and the next one gets this one.
              let k = 0;
              while (k < game.players.length && turn(k).role !== 'player') k++;
              if (k < game.players.length) turn(k).role = role;
            }
            at += count;
          }
          for (const p of game.players) if (game.round > 1 || !p.alive || o.roles) p.revive();
          if (!o.ready) live(game);
          if (o.banner !== false)
            game.banner('Round ' + game.round + (o.wins ? '' : ' of ' + game.rounds), { sub: Array.isArray(o.sub) ? pick(o.sub) : o.sub, secs: 2.5 });
          game.hook('onRound', { round: game.round });
          if (o.ready) kit.ready(game);
          else game.hook('onGo', { round: game.round });
        },
        /** Who still stands: players, or the players of teams. */
        standing(game) {
          return game.teams.length ? game.teams.map((_, i) => game.team(i).filter((p) => p.alive)).filter((l) => l.length) : game.alive.map((p) => [p]);
        },
        tick(game) {
          if (!game.live || !o.last) return;
          const sides = game.teams.length ? game.teams.filter((_, i) => game.team(i).length).length : game.players.length;
          const up = kit.standing(game);
          if (up.length > (sides > 1 ? 1 : 0)) return;
          if (o.slow) game.slow(0.25, 1.3);
          game.endRound({ winners: up[0] ?? [] });
        },
        onTimeUp(game) {
          if (!game.live || game.has('onTimeUp')) return;
          // In teams that are not of the same size, the share that still stands counts.
          const share = (l: Player[]) => l.length / (game.teams.length ? game.team(l[0].team).length : 1);
          const up = kit.standing(game).sort((a, b) => share(b) - share(a));
          game.endRound({ winners: o.last && up[0] && (!up[1] || share(up[0]) > share(up[1])) ? up[0] : [], text: 'Time is up' });
          return false;
        },
        finish(game, e) {
          if (!game.live) return;
          game.live = false;
          for (const stop of stops.splice(0)) stop();
          game.setTimer(null);
          // In teams one wins for all, also for who is out already.
          const one = game.teams.length && e.winners?.length && e.winners.every((p) => p.team === e.winners![0].team);
          const team = e.team ?? (one ? e.winners![0].team : undefined);
          const winners = team !== undefined ? game.team(team) : (e.winners ?? []);
          if (team !== undefined) game.roundWins[team]++;
          else for (const i of new Set(winners.map((p) => (game.teams.length ? p.team : game.players.indexOf(p))))) game.roundWins[i]++;
          for (const p of winners) {
            p.score += e.points ?? o.points ?? 0;
            if (p.alive && !p.hidden) game.fx('confetti', p);
          }
          const name =
            team !== undefined
              ? 'The round goes to ' + game.teams[team].name
              : winners.length
                ? winners.map((p) => p.name).join(', ') + (winners.length > 1 ? ' win' : ' wins')
                : 'Nobody wins';
          game.banner(e.text ?? name, {
            sub: e.sub ?? (winners.length && (e.points ?? o.points) ? '+' + (e.points ?? o.points) : ''),
            color: e.color ?? (team !== undefined ? game.teams[team].color : '#ffd23f'),
            secs: 3.5,
          });
          game.sound(winners.length ? 'fanfare' : 'lose');
          game.hook('onRoundEnd', { round: game.round, winners });
          game.after(o.pause ?? 4, () => {
            const n = game.rounds;
            if (o.wins) {
              const best = Math.max(...game.roundWins);
              const first = game.roundWins.indexOf(best);
              const tie = game.roundWins.lastIndexOf(best) !== first;
              // With many sides nobody may get there. Then who is ahead has won, and a tie goes on for some more rounds.
              if (best >= n || game.round >= n * 3 + (tie ? 4 : 0)) {
                if (game.teams.length) game.end({ ...(tie ? { winners: [] } : { team: first }), reason: game.roundWins.join(' : ') });
                else
                  game.end({
                    winners: tie && best < n ? [] : game.players.filter((_, i) => game.roundWins[i] === best),
                    reason: best + (best === 1 ? ' round won' : ' rounds won'),
                  });
              } else kit.next(game);
            } else if (game.round >= n) game.end({ reason: o.reason ?? '' });
            else kit.next(game);
          });
        },
      };
      if (o.seconds) kit.settings.seconds = { type: 'number', label: 'Seconds per round', default: o.seconds, min: 10, max: 600, step: 5 };
      return kit;
    },

    /** Remembers who hit whom last, so that a fall counts for who gave the shove. */
    credit(o = {}) {
      const hits = new Map<number, { by: Player; at: number }>();
      const note = (game: G, player: Player, by: Player | null) => {
        if (by && by !== player) hits.set(player.id, { by, at: game.time });
      };
      return {
        setup(game) {
          game.lastHitter = (p) => {
            const h = hits.get(p.id);
            return h && game.time - h.at < (o.within ?? 5) ? h.by : null;
          };
        },
        onRound: () => hits.clear(),
        // Only what counted: a game may have said no in onHit.
        onStruck: (game, e) => note(game, e.player, e.by),
        onDeath(game, { player, by }) {
          if (player.isNpc || game.live === false) return;
          const who = by ?? game.lastHitter(player);
          hits.delete(player.id);
          if (who && who !== player && !who.isNpc && !who.mate(player)) {
            who.score += o.points ?? 1;
            game.feed(o.text ? o.text(who.name, player.name) : who.name + ' got ' + player.name);
          } else game.feed(o.alone ? o.alone(player.name) : player.name + ' is out');
        },
      };
    },

    /** An invisible fence around the place. */
    bounds(o = {} as Parameters<typeof bounds>[0]) {
      const high = (o.high ?? 8) + 1;
      return {
        setup(game) {
          const wall = (pos: Point, turn: number, size: Point) => game.spawn({ shape: 'none', pos, turn, size, solid: true });
          const [cx, , cz] = o.at ?? [0, 0, 0];
          if (o.size) {
            const [w, d] = o.size;
            for (const k of [-1, 1]) {
              wall([cx, -1, cz + (k * d) / 2], 0, [w + 1, high, 0.5]);
              wall([cx + (k * w) / 2, -1, cz], 0, [0.5, high, d + 1]);
            }
            return;
          }
          const r = o.radius ?? 24;
          for (let i = 0; i < 24; i++) {
            const p = V.circle(r, i, 24, -1);
            wall([p[0] + cx, p[1], p[2] + cz], V.turn(p, [0, -1, 0]), [r * 0.275, high, 0.5]);
          }
        },
      };
    },

    /** Things to run over. onCollect decides what they do; without it they give points. */
    collect(o = {}) {
      const tag = o.tag ?? 'collect';
      const more = (game: G) => {
        const pos = freePoint(game, o.area, o.up ?? 0.25);
        if (pos)
          game.spawn({
            model: o.model ?? 'star',
            spin: 0.4,
            bob: 0.15,
            ...o.thing,
            pos,
            touch: true,
            solid: false,
            tag,
            data: { value: o.value ?? 1, ...o.data },
          });
      };
      return {
        start(game) {
          for (let i = 0; i < (o.count ?? 8); i++) more(game);
          game.every(o.every ?? 1, () => {
            if (game.live !== false && game.find(tag).length < (o.count ?? 8)) more(game);
          });
        },
        onTouch(game, { player, thing }) {
          if (thing.tag !== tag || !player.alive || player.isNpc) return;
          if (game.hook('onCollect', { player, thing }) === false) return false;
          if (!game.has('onCollect')) {
            player.score += thing.data.value ?? o.value ?? 1;
            game.sound(o.sound ?? 'coin', player);
            game.fx('sparks', thing, { color: thing.color === '#cccccc' ? '#ffd23f' : thing.color });
          }
          thing.remove();
        },
      };
    },

    /** A circle to stay in. It shrinks, or the game moves it: game.zone.at and game.zone.radius. */
    zone(o = {}) {
      let ring: Thing;
      let from: number;
      let drawn = '';
      const out = new Set<Player>();
      const draw = (game: G) => {
        const { at, radius } = game.zone;
        const pos = [at[0], (o.at?.[1] ?? 0) + 0.06, at[2]];
        const size = Math.round(radius * 20) / 10;
        const now = pos.map((v) => Math.round(v * 50)) + '|' + size;
        if (now === drawn) return;
        drawn = now;
        if (V.dist(ring.pos, pos) > 0.01) ring.pos = pos;
        if (size !== ring.size[0]) ring.size = [size, 0.08, size];
      };
      return {
        setup(game) {
          from = of(game, o.from, 24);
          game.zone = { at: (o.at ?? [0, 0, 0]) as Pos, radius: from };
          game.inZone = (p) => V.flat(p, game.zone.at) < game.zone.radius;
          ring = game.spawn({
            shape: 'ring',
            pos: V.add(game.zone.at, [0, 0.06, 0]),
            size: [from * 2, 0.08, from * 2],
            color: o.color ?? '#7a5cff',
            mat: 'glow',
          });
        },
        onRound(game) {
          game.zone.radius = from;
          // Not before the countdown is over.
          game.zone.began = Infinity;
          draw(game);
          out.clear();
        },
        onGo(game) {
          game.zone.began = game.time;
        },
        tick(game, dt) {
          if (game.live === false) return;
          if (o.seconds !== null) {
            const k = clamp((game.time - (game.zone.began ?? 0)) / (o.seconds ?? 90), 0, 1);
            game.zone.radius = from + ((o.to ?? 4) - from) * k;
          }
          draw(game);
          for (const p of game.players) {
            const inside = !p.alive || game.inZone(p);
            if (inside === out.has(p)) {
              if (inside) out.delete(p);
              else out.add(p);
              if (!inside) p.sound('hurt');
              if (game.has('onZone')) game.hook('onZone', { player: p, inside });
              else if (!inside) p.tip('Back into the circle!');
            }
            if (!p.alive) continue;
            if (inside) {
              if (o.heal) p.heal(o.heal * dt);
              continue;
            }
            if (!p.maxHp) p.maxHp = p.hp = 100;
            p.hp = Math.max(0, p.hp - of(game, o.damage, 8) * dt);
            if (p.hp <= 0) p.kill(null, 'the zone');
          }
        },
      };
    },

    /** Everybody can shove: a push for all who stand right in front. */
    shove(o = {}) {
      return {
        setup(game) {
          game.shove = (p) => {
            if (!p.alive || p.stunned || p.frozen || !p.ready('shove', o.every ?? 1)) return false;
            game.sound('swing', p);
            const dir = V.dir(p.turn);
            for (const t of game.alive) {
              const d = V.sub(t.pos, p.pos);
              const far = Math.hypot(d[0], d[2]);
              if (t === p || t.ghost || t.hidden || (p.mate(t) && !o.friends)) continue;
              if (far > (o.range ?? 1.8) || Math.abs(d[1]) > 1.3 || (far > 0.4 && p.facing(t) < 0.35)) continue;
              if (!t.hit({ by: p, dir, push: o.push ?? 10, up: o.up ?? 3, stun: o.stun ?? 0.4, friends: o.friends })) continue;
              game.fx('dust', t);
              game.hook('onShove', { player: t, by: p, dir });
            }
            return true;
          };
        },
        onAction(game, { player, action }) {
          if (action === (o.button ?? 'secondary') && !player.holding) game.shove(player);
        },
      };
    },

    /** A floor of tiles that falls apart from the outside. What stands on a tile falls with it. */
    floor(o = {}) {
      const w = o.tile ?? 3;
      const [cx, cy, cz] = o.at ?? [0, 0, 0];
      const n = o.size ?? [0, 0].map(() => Math.floor((o.radius ?? 12) / w) * 2 + 1);
      let up = new Map<string, Thing>();
      let all: Thing[] = [];
      let next: number | null = null;
      let gap = 1;
      const cell = (x: number, z: number) => Math.round((x - cx) / w + (n[0] - 1) / 2) + ',' + Math.round((z - cz) / w + (n[1] - 1) / 2);
      const wind = (game: G) => {
        next = game.time + of(game, o.first, 6);
        gap = of(game, o.every, 1.7);
      };
      const lay = (game: G) => {
        for (const t of all) t.remove();
        all = [];
        up = new Map();
        for (let i = 0; i < n[0]; i++)
          for (let j = 0; j < n[1]; j++) {
            const x = (i - (n[0] - 1) / 2) * w;
            const z = (j - (n[1] - 1) / 2) * w;
            const far = Math.hypot(x, z);
            if (o.radius && far > o.radius) continue;
            const look = o.look?.(x, z, i, j) ?? {};
            const t = game.block([cx + x, cy - 0.5, cz + z], [w - 0.05, 0.5, w - 0.05], '#8d5d39', { tag: 'floor', ...look, data: { ...look.data, far } });
            all.push(t);
            up.set(i + ',' + j, t);
          }
      };
      return {
        setup(game) {
          game.floor = {
            get tiles() {
              return [...up.values()];
            },
            at(p) {
              const q = (p as Thing).pos ?? p;
              return up.get(cell(q[0], q[2])) ?? null;
            },
            drop(t) {
              const at = t && cell(t.pos[0], t.pos[2]);
              if (!t || up.get(at!) !== t) return;
              up.delete(at!);
              if (o.warn) t.color = o.warn;
              const how = { after: o.after ?? 1.2, fx: o.fx ?? 'dust', depth: o.depth ?? 26 };
              const near = (a: number, b: number) => Math.abs(a - b) < w / 2 + 0.4;
              for (const x of game.things)
                if (
                  x.solid === true &&
                  !x.loose &&
                  !x.holder &&
                  x.shape !== 'none' &&
                  !all.includes(x) &&
                  Math.abs(x.pos[1] - cy) < 0.3 &&
                  near(x.pos[0], t.pos[0]) &&
                  near(x.pos[2], t.pos[2])
                )
                  x.collapse({ ...how, fx: null, sound: null, tumble: true });
              t.collapse(how);
            },
            escape(p) {
              if (this.at(p) || !up.size) return false;
              const to = this.tiles.sort((a, b) => V.flat(a, p) - V.flat(b, p))[randInt(0, Math.min(2, up.size - 1))];
              p.goTo([to.pos[0] + rand(-0.6, 0.6), cy, to.pos[2] + rand(-0.6, 0.6)], { run: true });
              return true;
            },
          };
          lay(game);
        },
        start(game) {
          if (next === null) wind(game);
        },
        onRound(game, { round }) {
          if (round > 1) lay(game);
          next = Infinity;
        },
        onGo(game) {
          wind(game);
        },
        tick(game) {
          if (game.live === false || o.every === null || next === null || game.time < next) return;
          next = game.time + gap;
          gap = Math.max(o.least ?? 0.35, gap * (o.faster ?? 0.985));
          // The outer ones go first, more or less.
          const mix = new Map(game.floor.tiles.map((t) => [t, t.data.far + rand(o.mix ?? w * 1.5)]));
          const t = [...mix.keys()].sort((a, b) => mix.get(b)! - mix.get(a)!)[0];
          if (t) game.floor.drop(t);
        },
      };
    },

    /** The screen of an old machine: a dark field in a frame, a camera that stands still, lives and a big score. */
    arcade(o = {}) {
      const [w, h] = o.size ?? [16, 11];
      const top = o.view === 'top';
      const color = o.color ?? '#00e5ff';
      /** A place on the screen: x from the middle, y from below. */
      const at = (x: number, y: number, z = 0): Pos => (top ? [x, z, h / 2 - y] : [x, y, z]);
      return {
        duration: 0,
        setup(game) {
          game.state = { level: 1 };
          game.world({
            ground: { on: false },
            sky: { top: '#05030f', bottom: '#160a2e', stars: true, clouds: false },
            fog: { color: '#0b0618', near: 60, far: 200 },
            air: 'none',
            style: 'pixel',
          });
          if (!top)
            game.spawnPoints = [
              [-1.5, 0, 0],
              [1.5, 0, 0],
            ];
          const f = 0.4;
          const bar = (x: number, y: number, sx: number, sy: number) => game.block(at(x, y, 0), top ? [sx, 0.7, sy] : [sx, sy, 2], color, { tag: 'frame' });
          for (const k of [-1, 1]) bar(k * (w / 2 + f / 2), top ? h / 2 : 0, f, h);
          if (top) for (const y of [-f / 2, h + f / 2]) bar(0, y, w + f * 2, f);
          else for (const y of [-f, h]) bar(0, y, w + f * 2, f);
          if (top) game.block([0, -0.5, 0], [w, 0.5, h], '#0e0a22', { pattern: 'grid' });
          else game.block([0, 0, -1.6], [w, h, 0.3], '#0e0a22');
          // The score stands above the frame.
          const far = Math.max(h, w * 0.6) * 1.55;
          const up = h * 0.13;
          for (const p of game.players) {
            p.nameHidden ||= game.players.length === 1;
            p.data = { ...p.data, lives: o.lives ?? 3 };
            p.camera(top ? { at: [0, far, 0.1 - up], to: [0, 0, -up], fov: 50 } : { at: [0, h / 2 + up, far], to: [0, h / 2 + up, 0], fov: 50 });
          }
          game.lose = (p) => {
            if (p.data.lives <= 0) return true;
            p.data.lives--;
            p.shake(0.5);
            p.sound(p.data.lives ? 'hurt' : 'lose');
            if (!p.data.lives) {
              p.hidden = p.ghost = p.frozen = true;
              if (game.players.some((x) => x.data.lives > 0)) p.banner('Game over', { sub: p.score + ' points' });
              else
                game.after(0.8, () => {
                  const top = game.ranking()[0].score;
                  game.end({ winners: game.players.filter((x) => x.score === top), reason: game.players.length > 1 ? 'Game over' : p.score + ' points' });
                });
            }
            return p.data.lives <= 0;
          };
          game.loseAll = () => game.players.map((p) => game.lose(p)).every(Boolean);
          game.nextLevel = (e = {}) => {
            game.state.level++;
            if (e.points) for (const p of game.players) if (p.data.lives > 0) p.score += e.points;
            game.banner(e.text ?? 'Level ' + game.state.level, { sub: e.sub ?? (e.points ? '+' + e.points : ''), secs: 1.4 });
            game.sound('fanfare');
            game.after(e.pause ?? 1.6, () => game.ended || game.hook('onLevel', { level: game.state.level }));
          };
        },
        hud: (game, p) => ({
          lines: ['Level ' + game.state.level],
          draw: [
            { kind: 'text', x: 0, y: 7, size: 6, text: String(Math.round(p.score)).padStart(5, '0'), color: '#ffffff', align: 'center' },
            { kind: 'text', x: 0, y: 13.5, size: 3, text: '♥'.repeat(Math.max(0, p.data.lives)), color: '#ff5d8f', align: 'center' },
          ],
        }),
      };
    },

    /** A parachute over everybody who glides. With from it also opens for who falls from so many metres. */
    parachutes(o = {}) {
      const up = new Map<Player, Thing>();
      /** Since when somebody has been in the air. */
      const since = new Map<Player, number>();
      /** Who has got it from here, and not from the game. */
      const falls = new Set<Player>();
      const fold = (p: Player) => {
        up.get(p)?.remove();
        up.delete(p);
      };
      return {
        tick(game) {
          const all = game.everyone;
          for (const p of [...up.keys()]) if (!all.includes(p)) fold(p);
          for (const p of since.keys()) if (!all.includes(p)) since.delete(p);
          for (const p of all) {
            if (o.from && !p.ride && p.alive && !p.onGround && p.vel[1] < -4 && (!o.when || o.when(p, game))) {
              const y = game.floorAt(p.pos[0], p.pos[2]);
              if (y !== null && p.pos[1] - y > o.from) {
                p.ride = 'glide';
                falls.add(p);
              }
            }
            if (falls.has(p) && (p.onGround || p.ride !== 'glide')) {
              falls.delete(p);
              if (p.ride === 'glide') p.ride = null;
            }
            if (p.onGround) since.delete(p);
            else if (!since.has(p)) since.set(p, game.time);
            const open = p.ride === 'glide' && p.alive && !p.onGround && game.time - since.get(p)! > 0.15 && (falls.has(p) || !o.when || o.when(p, game));
            if (open && !up.has(p)) {
              const t = game.spawn({ model: 'parachute', color: o.color ?? p.look.shirt, color2: '#fff3e0' });
              t.attach(p);
              up.set(p, t);
              game.sound('whoosh', p);
            } else if (!open && up.has(p)) fold(p);
          }
        },
      };
    },

    /** Races on closed courses: the road through some corners, laps, places, points, back to the road, a map. */
    race(o = {} as Parameters<typeof race>[0]) {
      const points = o.points ?? [10, 8, 6, 5, 4, 3, 2, 1];
      const wide = o.wide ?? 9;
      const tracks = o.tracks ?? [];
      const kit = kits.rounds({ count: tracks.length, banner: false, pause: 5, ready: 4.9, ...o.rounds });
      const base = { ...kit };
      kit.settings.laps = { type: 'number', label: 'Laps', default: o.laps ?? 3, min: 1, max: 6, step: 1 };
      let road: Pos[] = [];
      let play: G;
      const near = (i: number) => ((i % road.length) + road.length) % road.length;
      /** A smooth way through the corners, with a point every five metres. */
      const smooth = (way: number[] | [number, number][]) => {
        const flat = way.flat() as number[];
        const corners = flat.flatMap((x, i): Pos[] => (i % 2 ? [] : [[x, 0, flat[i + 1]]]));
        const out: Pos[] = [];
        let last: Pos | null = null;
        let far = 5;
        for (let i = 0; i < corners.length; i += 0.025) {
          const p = V.curve(corners, i);
          if (last) far += V.flat(p, last);
          last = p;
          if (far < 5) continue;
          far -= 5;
          out.push(p);
        }
        return out;
      };
      const race = {
        wide,
        get road() {
          return road;
        },
        /** The point i of the road; it goes on over the line. */
        at: (i) => road[near(i)],
        heading: (i) => V.turn(road[near(i)], road[near(i + 1)]),
        /** How much the road turns there, in degrees: more than 0 to the left. */
        bend(i) {
          return V.bend(race.heading(i - 1), race.heading(i + 1));
        },
        /** A place beside the middle of the road, to the right. */
        beside: (i, side, up = 0) => V.add(V.add(race.at(i), V.scale(V.dir(race.heading(i) - 90), side)), [0, up, 0]),
        /** How far a place is from the road. */
        off(p) {
          const [x, , z] = V.at(p);
          let best = Infinity;
          // Asked thousands of times while the country is filled.
          for (const q of road) best = Math.min(best, (q[0] - x) ** 2 + (q[2] - z) ** 2);
          return Math.sqrt(best);
        },
        done: [],
        /** Who is through, and then who is farther. */
        order(game) {
          return [...race.done, ...game.players.filter((p) => !race.done.includes(p)).sort((a, b) => b.race.at - a.race.at)];
        },
        /** For bots: along the road, each in a lane that changes now and then. false when there is nothing to drive. */
        follow(p, to) {
          const r = p.race;
          if (!play.live || r.end) {
            p.stop();
            return false;
          }
          // First straight on, each on their own side, and then where there is room.
          if (play.time > race.began + 9 && chance(0.03)) r.lane = rand(-0.3, 0.3) * wide;
          p.goTo(to ?? race.beside(r.at + 3, r.lane), { near: 0.5 });
          return true;
        },
        /** Fills the country beside the road: make(place, metres to the road) for so many places. */
        land(count, far, make) {
          for (let i = count * 6; i > 0 && count > 0; i--) {
            const at: Pos = [rand(-88, 88), 0, rand(-78, 78)];
            const off = race.off(at);
            if (off < far) continue;
            count--;
            make(at, off);
          }
        },
        /** Back on the road, where somebody left it. */
        back(p) {
          p.teleport(V.add(race.at(p.race.at), [0, 0.3, 0]), race.heading(p.race.at));
          p.race.lost = p.race.still = 0;
        },
      } as Omit<Course, 'track' | 'began'> as Course;
      /** What the game has built for this track with a tag of its own. */
      let extra: Thing[] = [];
      const build = (game: G, round: number) => {
        const track = tracks[(round - 1) % tracks.length];
        race.track = track;
        game.clear('road');
        for (const t of extra) t.remove();
        road = smooth(track.way);
        const laid = game.things.length;
        const n = road.length;
        const line = o.line ?? {};
        // The road, unless the game lays it itself.
        if (o.road !== false)
          road.forEach((p, i) => {
            const q = race.at(i + 1);
            const lay = { color: (o.road ?? '#6b5a58') as Color, tag: 'road' };
            game.spawn({ shape: 'cyl', pos: V.add(p, [0, 0.01, 0]), size: [wide, 0.05, wide], ...lay });
            game.spawn({ pos: V.add(V.lerp(p, q, 0.5), [0, 0.01, 0]), turn: V.turn(p, q), size: [wide, 0.05, V.dist(p, q) + 0.1], ...lay });
          });
        // A chequered line under an arch.
        const turn = race.heading(0);
        const cells = Math.floor(wide);
        for (let i = 0; i < cells; i++)
          for (const k of [0, 1])
            game.spawn({
              pos: V.add(race.beside(0, i - (cells - 1) / 2), V.scale(V.dir(turn), k)),
              turn,
              size: [1, 0.09, 1],
              color: (i + k) % 2 ? '#ffffff' : '#22222c',
              tag: 'road',
            });
        const pole = { color: line.poles ?? '#fff3e0', tag: 'road' };
        for (const k of [-1, 1]) game.spawn({ shape: 'cyl', pos: race.beside(0, k * (wide / 2 + 1.1)), size: [0.7, 9, 0.7], solid: true, ...pole });
        // High enough for a camera to pass below it.
        game.spawn({ pos: race.beside(0, 0, 8), turn, size: [wide + 3.4, 1.3, 0.5], color: line.color ?? '#e4572e', label: 'Start', tag: 'road' });
        if (o.world || track.world) game.world({ ...o.world, ...track.world });
        game.hook('onTrack', { track, road, round });
        // What the game has built for this track goes with it.
        const own = game.things.slice(laid).filter((t) => t.tag !== 'road');
        for (const t of own) t.tag ??= 'road';
        extra = own.filter((t) => t.tag !== 'road');
        // In rows behind the line, two by two unless the game says so. Who is last so far starts in front.
        const [across, apart] = o.grid ?? [2, 1];
        const luck = new Map(game.players.map((p) => [p, rand()]));
        const order = [...game.players].sort((a, b) => a.score - b.score || luck.get(a)! - luck.get(b)!);
        order.forEach((p, i) => {
          const at = -1 - Math.floor(i / across) * apart;
          const side = ((i % across) - (across - 1) / 2) * Math.min(4, (wide - 1) / across);
          (p as Own<Player>).race = {
            at,
            from: at,
            lap: 0,
            place: i + 1,
            near: 0,
            out: false,
            help: 1,
            lane: side,
            skill: p.race?.skill ?? rand(...(o.skill ?? [0.86, 0.96])),
            end: 0,
            lost: 0,
            still: 0,
            start: [...race.beside(at, side, 0.05), race.heading(at)],
          };
        });
        race.done = [];
        if (n < 12) throw new Error('race: this track is too short');
      };
      /** The own best time on this track, with as many laps. */
      const record = (game: G) => race.track.name + ' x' + game.settings.laps;
      const best = (game: G, p: Player): number | undefined => p.saved.best?.[record(game)];
      const through = (game: G, p: Player) => {
        const r = p.race;
        r.end = game.time;
        race.done.push(p);
        const place = race.done.length;
        const secs = game.time - race.began;
        const gain = points[place - 1] ?? 0;
        const old = best(game, p);
        const better = !p.isBot && !p.race.shared && (!old || secs < old);
        if (better) p.save({ best: { ...p.saved.best, [record(game)]: Math.round(secs * 100) / 100 } });
        p.score += gain;
        p.frozen = true;
        game.fx('confetti', p, { sound: 'fanfare' });
        game.feed(p.name + ' is number ' + place + ', ' + secs.toFixed(1) + ' s');
        p.banner(place === 1 ? 'You win the race!' : 'Number ' + place, {
          sub: '+' + gain + (better ? (old ? ', and ' + (old - secs).toFixed(1) + ' s faster than ever' : ', ' + secs.toFixed(1) + ' s to beat') : ''),
          color: '#ffd23f',
          secs: 3,
        });
        game.hook('onThrough', { player: p, place, secs });
        if (place === game.players.length) return over(game);
        // Nobody waits for long, and not at all for bots alone.
        const time = game.players.every((x) => x.isBot || race.done.includes(x)) ? 5 : 25;
        if (place === 1 || time < (game.timeLeft ?? 99)) game.setTimer(time);
      };
      const over = (game: G) => {
        if (!game.live) return;
        // Who is still on the way gets the points of the place, too.
        const order = race.order(game);
        order.slice(race.done.length).forEach((p, i) => (p.score += points[race.done.length + i] ?? 0));
        for (const p of game.players) p.frozen = true;
        game.endRound({ winners: [order[0]] });
      };
      return Object.assign(kit, {
        setup(game) {
          base.setup(game);
          play = game;
          game.race = race;
        },
        // The game has set up its models by now.
        spawnPoint(game, p) {
          if (!race.track) build(game, 1);
          return p.race?.start;
        },
        next(game) {
          if (!game.ended && (game.round || !race.track)) build(game, game.round + 1);
          for (const p of game.players) {
            p.speed = p.grip = 1;
            p.effect(null);
          }
          base.next(game);
          if (game.ended) return;
          for (const p of game.players) p.teleport(p.race.start, p.race.start[3]);
          game.setTimer(null);
          game.banner(race.track.name, { sub: 'Race ' + game.round + ' of ' + game.rounds, secs: 2.2 });
        },
        go(game) {
          race.began = game.time;
          for (const p of game.players) p.frozen = false;
          base.go(game);
        },
        tick(game, dt) {
          if (!game.live) return;
          const n = road.length;
          const { laps } = game.settings;
          const lead = race.order(game).find((p) => !p.race.end)?.race.at ?? 0;
          // Somebody alone who has gone away would keep the race open for ever.
          if (game.timeLeft === null && game.time - race.began > 120 * (laps + 1)) game.setTimer(30);
          for (const p of game.players) {
            const r = p.race;
            // A record is for who has driven all of it.
            r.shared ||= p.isBot;
            // Only the next points count, so nobody gets ahead by a short cut.
            let best = Infinity;
            let at = r.at;
            for (let i = r.at - 4; i <= r.at + 8; i++) {
              const far = V.flat(p, race.at(i));
              if (far < best) [best, at] = [far, i];
            }
            r.at = Math.max(at, r.from);
            r.near = best;
            r.out = best > wide / 2 + 0.6;
            if (r.end) continue;
            // Too far away from the road, or stuck: back to where one left it.
            const slow = p.pace < 0.8;
            r.lost = best > (o.far ?? 24) ? r.lost + dt : 0;
            r.still = slow && !p.stunned && (p.isBot || r.out) ? r.still + dt : 0;
            if (r.lost > 1.5 || r.still > (p.isBot ? 3 : 6)) race.back(p);
            const lap = Math.floor(r.at / n);
            if (r.at >= n * laps) through(game, p);
            else if (lap > r.lap) {
              if (lap === laps - 1) p.banner('Last lap', { secs: 1.4 });
              p.sound('bell');
              game.hook('onLap', { player: p, lap });
            }
            r.lap = Math.max(r.lap, lap);
            if (!game.live) return;
            if (r.end) continue;
            // Who is behind gets a little help, and no bot is perfect.
            r.help = (1 + clamp((lead - r.at) / n, 0, 0.5) * 0.3) * (p.isBot ? r.skill : 1);
            p.speed = r.help * (r.out ? 0.6 : 1);
            game.hook('onDrive', { player: p, dt });
          }
          race.order(game).forEach((p, i) => (p.race.place = i + 1));
        },
        onTimeUp(game) {
          over(game);
          return false;
        },
        bot: (game, p) => void race.follow(p),
        /** The lap, the place, and a map. */
        hud(game, p) {
          const r = p.race;
          const { laps } = game.settings;
          const at = (v: Pos) => ({ x: -66 + v[0] * 0.19, y: 62 + v[2] * 0.19 });
          const every = Math.ceil(road.length / (39 - game.players.length));
          return {
            crosshair: false,
            objective: r.end ? 'Through!' : 'Lap ' + clamp(r.lap + 1, 1, laps) + ' of ' + laps + ', place ' + r.place + ' of ' + game.players.length,
            draw: [
              ...road.filter((_, i) => i % every === 0).map((v) => ({ kind: 'circle' as const, ...at(v), w: 1.1, h: 1.1, color: '#8f8aa8' })),
              ...game.players.map((x) => ({
                kind: 'circle' as const,
                ...at(x.pos),
                w: x === p ? 2.6 : 1.8,
                h: x === p ? 2.6 : 1.8,
                color: x === p ? '#ffd23f' : x.look.shirt,
              })),
              ...(best(game, p)
                ? [{ kind: 'text' as const, x: -66, y: 44, size: 1.9, text: 'Your best: ' + best(game, p)!.toFixed(1) + ' s', color: '#e4e2ee' }]
                : []),
            ],
          };
        },
      } as Partial<Rounds>);
    },

    /** Fences on the road of a race, and horses that jump them. */
    jumping({
      exact = () => 3,
      stumble = () => 0.9,
      straight: [limit, after] = [13, 2],
      bots: { good, miss, worse = 0 } = { good: [0.8, 1.3], miss: [0.1, 0.45] },
    } = {}) {
      const HIGH: Record<string, number> = { rails: 0.85, hedge: 1, wall: 1.05, brook: 0.6, row: 1 };
      type Fence = Game['jumps']['fences'][number];
      let play: G;
      /** The fence ahead of everybody, how far it was a moment ago, and for bots how many seconds before it they jump. */
      const ahead = new Map<Player, { f?: Fence; far: number; leap: number | null }>();
      let start = 1;
      let most = 3;
      const fall = (p: Player, text: string, more = 0) => {
        p.data.row = 0;
        p.effect('slow', stumble(p) + more);
        p.effect('fast', 0);
        p.tip(text);
      };
      /** Builds one across the road, with a flag on each side. Gives back what a horse can knock over. */
      const build = (kind: string, i: number, tall: number): Thing[] => {
        const { race } = play;
        const { row, brook = '#3fa9d6' } = race.track;
        const turn = race.heading(i);
        const at = race.at(i);
        const add = (o: ThingOptions) => play.spawn({ turn, solid: false, ...o });
        for (const k of [-1, 1]) add({ model: 'flag', pos: race.beside(i, k * 5), color: k > 0 ? '#e4572e' : '#ffffff' });
        if (kind === 'hedge') add({ model: 'hedge', pos: at });
        if (kind === 'wall') add({ model: 'stones', pos: at, size: [8, 1.05 * tall, 0.8] });
        if (kind === 'row') for (let k = -3; k <= 3; k++) add({ ...row, pos: race.beside(i, k * 1.18), size: [row.size[0], row.size[1] * tall, row.size[2]] });
        if (kind === 'brook') {
          add({ pos: V.add(at, [0, 0.03, 0]), size: [9.4, 0.09, 3.2], color: brook, mat: 'glow' });
          for (const k of [-1, 1]) add({ pos: V.go(at, turn, k * 1.7), size: [9.4, 0.18, 0.3], color: '#a7a3b3' });
        }
        if (kind !== 'rails') return [];
        for (const k of [-1, 1]) add({ pos: race.beside(i, k * 4.1), size: [0.24, 1.3, 0.4], color: '#ffffff' });
        return [0.35, 0.75].map((y, k) => add({ pos: V.add(at, [0, y, 0]), size: [8.1, 0.2, 0.2], color: k ? '#e4572e' : '#ffffff' }));
      };
      const crash = (p: Player, f: Fence) => {
        const wet = f.kind === 'brook';
        fall(p, wet ? 'Splash! Jump right before the water' : 'Ouch! Jump right before it');
        play.sound(wet ? 'splash' : 'neigh', p, { volume: 0.7 });
        play.fx(wet ? 'splash' : 'dust', p, { color: wet ? play.race.track.brook : '#ffffff', size: 1.4 });
        if (!f.things.length) return;
        // The rails lie on the ground for a while, and are in nobody's way.
        f.down = play.time + 3;
        f.things.forEach((t, k) => {
          const up = t.pos;
          t.moveTo(V.at(V.go(up, play.race.heading(f.i), 0.5 + k * 0.6), 0.06), 0.25);
          play.inRound.after(2.6, () => t.moveTo(up, 0.3));
        });
      };
      const over = (p: Player, f: Fence) => {
        const d = p.data;
        if (f.down > play.time) return;
        // Around it is no jump, and no fall.
        if (p.race.out) return void (d.row = 0);
        if (p.pos[1] < f.high * 0.72) return crash(p, f);
        // Near the top it goes neither up nor down.
        if (Math.abs(p.vel[1]) > exact(p)) return p.sound('ding', { volume: 0.5 });
        d.row++;
        p.effect('fast', 0.7 + Math.min(6, d.row) * 0.1);
        play.fx('sparks', p, { color: '#ffd23f' });
        p.sound('powerup');
        p.tip(d.row > 1 ? 'Perfect, ' + d.row + ' in a row!' : 'Perfect!');
        play.hook('onJump', { player: p, row: d.row });
      };
      return {
        setup(game) {
          play = game;
          game.jumps = { fences: [], stumble: fall };
          const { ball, box, rock } = PART;
          const leaf = (_: unknown, i: number) =>
            ball([i * 0.72 - 3.6, 0.55 + (i % 2) * 0.05, (i % 3) * 0.08 - 0.08], [1, 0.85, 0.95], i % 2 ? '#3f8f4f' : '#4ea35c');
          const stone = (_: unknown, i: number) => {
            const y = Math.floor(i / 7);
            const at = [((i % 7) - 3) * 1.13 + (y % 2 ? 0.25 : -0.1), 0.18 + y * 0.33, 0];
            return rock(at, [1.1, 0.32, 0.75 - y * 0.08], ['#a7a3b3', '#8f8b9e', '#bcb8c6'][((i % 7) + y) % 3]);
          };
          game.models({
            hedge: [[8, 0.95, 1], box([0, 0.14, 0], [8, 0.28, 0.8], '#7a5236'), ...Array.from({ length: 11 }, leaf)],
            stones: [[8, 1.05, 0.8], ...Array.from({ length: 21 }, stone)],
          });
        },
        onTrack(game, { track, road }) {
          const { race } = game;
          const { gap = 5, high = 1, carrots = {} } = track;
          const { every = 7, both = false } = carrots;
          ({ start = 1, most = 3 } = carrots);
          // Fences where the road goes straight on, never two in one jump.
          const kinds: string[] = shuffle(track.kinds ?? ['rails', 'hedge', 'wall', 'brook']);
          const fences: Fence[] = [];
          game.jumps = { fences, stumble: fall };
          for (let i = 5; i < road.length - 3; i++) {
            if (i - (fences.at(-1)?.i ?? -9) < gap || Array.from({ length: after + 2 }, (_, k) => race.bend(i + k - 1)).some((b) => Math.abs(b) > limit))
              continue;
            const kind = kinds[fences.length % kinds.length];
            const tall = kind === 'brook' ? 1 : high;
            fences.push({ i, kind, high: HIGH[kind] * tall, things: build(kind, i, tall), down: 0 });
          }
          // Carrots in the curves, on the way that is a little longer.
          const look = {
            shape: 'cone',
            size: [0.34, 0.8, 0.34],
            tilt: [180, 0, 0],
            color: '#ff8c2e',
            bob: 0.12,
            spin: 0.4,
            touch: true,
            tag: 'carrot',
          } as const;
          for (let i = 3; i < road.length; i += every)
            if (fences.every((f) => Math.abs(f.i - i) >= 2))
              for (const k of both ? [-2.6, 2.6] : [race.bend(i) > 0 ? 2.6 : -2.6]) game.spawn({ ...look, pos: race.beside(i, k, 0.7) });
          ahead.clear();
          for (const p of game.players) Object.assign(p.data, { carrots: start, row: 0 });
        },
        onDrive(game, { player: p, dt }) {
          const d = p.data;
          const { race } = game;
          const n = race.road.length;
          const here = ((p.race.at % n) + n) % n;
          // The nearest fence, and the metres to it: less than 0 behind it, and then one is over it or through it.
          const f = game.jumps.fences.find((x) => Math.abs(x.i - here - 2) <= 3);
          const far = f ? V.dot(V.sub(race.at(f.i), p.pos), V.dir(race.heading(f.i))) : 0;
          const was = ahead.get(p) ?? { far: 0, leap: null };
          if (f && was.f === f && was.far > 0 && far <= 0) over(p, f);
          Object.assign(was, { f, far });
          ahead.set(p, was);
          if (p.isBot && f && p.onGround) {
            // Seconds from the ground to the top of a jump.
            const { jump = 8.4, gravity = 22 } = race.track.world?.move ?? {};
            was.leap ??= (jump / gravity) * rand(...((chance(p.race.skill - worse) ? good : miss) as [number, number]));
            if (far > 0 && far < p.pace * was.leap) {
              p.press('jump');
              was.leap = null;
            }
          }
          // Where there are many carrots they spend them faster.
          if (p.isBot && d.carrots && chance(dt * most * 0.08) && Math.abs(race.bend(p.race.at + 3)) < 8) p.press('primary');
          p.speed *= p.wait('slow') ? 0.45 : p.wait('fast') ? 1.36 : 1 + Math.min(6, d.row) * 0.03;
        },
        onTouch(_, { player: p, thing: t }) {
          if (t.tag !== 'carrot') return;
          if (t.hidden || p.data.carrots >= most) return false;
          p.data.carrots++;
          p.sound('coin');
          t.during(6, { hidden: true });
        },
        onAction(game, { player: p, action }) {
          if (action !== 'primary' || !game.live || p.race.end || !p.data.carrots || !p.ready('spur', 1)) return;
          p.data.carrots--;
          p.effect('slow', 0);
          p.effect('fast', 1.6);
          game.sound('neigh', p, { volume: 0.5 });
        },
        onBump(game, { player, other, force }) {
          if (force > 5 && player.ready('bump', 1)) game.sound('neigh', other, { volume: 0.4 });
        },
        hud: (_, { data: d }) => ({
          slots: [{ key: 'Click', label: 'Carrots', color: '#ff8c2e', count: d.carrots ?? 0, active: d.carrots > 0 }],
          lines: d.row > 1 ? [d.row + ' perfect jumps in a row'] : [],
        }),
      };
    },

    /** A bot for games that don't bring one: it fights, collects, uses and wanders. */
    brain() {
      return {
        bot(game, p) {
          if (game.live === false) return;
          if (game.inZone && !game.inZone(p)) return p.goTo(game.zone.at, { run: true, near: game.zone.radius * 0.6 });
          const foe = p.foes()[0];
          if (p.holding) return void (foe && p.fight(foe));
          if (p.weapon && p.ammo !== 0 && foe && (p.weapon.kind !== 'melee' || p.distance(foe) < 9)) return p.fight(foe);
          const goal = p.nearest(game.things.filter((t) => t.touch && !t.solid && !t.hidden && !t.holder && p.distance(t) > Math.max(0.5, t.size[0] / 2)));
          if (goal) return p.goTo(goal, { run: p.distance(goal) > 5, near: 0.2 });
          const job = p.arrived ? p.nearest(game.things.filter((t) => (t.use || t.carry) && !t.holder && !t.hidden)) : null;
          if (job && chance(0.4)) return p.useThing(job);
          p.wander({ around: [0, 0, 0], radius: 10 });
        },
      };
    },
  } as Omit<Kits, Later> as Kits;
  /** Bows: arrows that fly in a curve, and what they hit. */
  kits.archery = (o = {}) => {
    const tags = o.hits ?? ['target'];
    let arrows: Arrow[] = [];
    const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    /** Where on its way (0 to 1) a step goes through a thing, or null. off: metres from the middle. */
    const meets = (t: Thing, from: Pos, to: Pos) => {
      const r = t.size[1] / 2;
      const mid = V.add(t.pos, [0, r, 0]);
      const step = V.sub(to, from);
      if (t.model === 'target') {
        // A target counts from the front.
        const n = V.dir(t.turn);
        const [a, b] = [dot(V.sub(from, mid), n), dot(V.sub(to, mid), n)];
        if (a <= 0 || b > 0) return null;
        const u = a / (a - b);
        const off = V.dist(V.add(from, V.scale(step, u)), mid);
        return off <= r * 1.02 ? { t, u, off, ring: Math.max(1, 5 - Math.floor((off / r) * 5)) } : null;
      }
      const u = clamp(dot(V.sub(mid, from), step) / (dot(step, step) || 1), 0, 1);
      const off = V.dist(V.add(from, V.scale(step, u)), mid);
      return off <= r + 0.2 ? { t, u, off, ring: 0 } : null;
    };
    /** Where an arrow has to go to, so that it meets what the crosshair is on. What an arrow flies through, such as a flower or
     *  another arrow, doesn't count. And it never turns to something right beside the bow: it starts in the middle of the body,
     *  and the line of the crosshair beside it, so it would fly off to the side. */
    const aimed = (game: G, p: Player): Pos => {
      const { from, pos } = p.aim(60);
      const dir = V.norm(V.sub(pos, from));
      const end = V.add(from, V.scale(dir, 60));
      let dist = o.walls ? (game.raycast(from, dir, 60, { solid: true })?.dist ?? 60) : 60;
      for (const t of game.things) {
        if (!tags.includes(t.tag!) || t.hidden) continue;
        const m = meets(t, from, end);
        if (m) dist = Math.min(dist, m.u * 60);
      }
      return V.add(from, V.scale(dir, Math.max(3, dist)));
    };
    const land = (game: G, a: Arrow) => {
      a.done = true;
      a.thing.remove(4);
      if (!a.hits) game.hook('onMiss', { player: a.player });
    };
    const fly = (game: G, a: Arrow, dt: number, all: Thing[]) => {
      const from = a.thing.pos;
      a.v = V.add(a.v, [0, -6 * dt, 0]);
      const to = V.add(from, V.scale(a.v, dt));
      const found = all
        .filter((t) => Math.abs(t.pos[0] - to[0]) < 6 && Math.abs(t.pos[2] - to[2]) < 6 && t.exists && tags.includes(t.tag!) && !t.hidden && !a.seen.has(t))
        .map((t) => meets(t, from, to))
        .filter((m) => m !== null)
        .sort((x, y) => x.u - y.u);
      const wall = o.walls && game.raycast(from, a.v, V.dist(from, to), { solid: true });
      a.thing.pos = wall ? wall.pos : to;
      a.thing.turn = V.turn(a.v);
      a.thing.tilt = [V.pitch(a.v), 0, 0];
      for (const { t, u, off, ring } of found) {
        const pos = V.lerp(from, to, u);
        // Behind the wall that stops it. A target may be the wall itself.
        if (wall && wall.thing !== t && V.dist(from, pos) > wall.dist + 0.05) break;
        a.seen.add(t);
        const says = game.hook('onArrow', { player: a.player, thing: t, pos, off, ring, pull: a.pull });
        if (says === false) continue;
        a.hits++;
        if ((t.model !== 'target' && says !== true) || !t.exists) continue;
        // It stays in there, and goes where that goes.
        a.done = true;
        a.thing.pos = V.sub(pos, V.scale(V.norm(a.v), 0.3));
        a.thing.on = t;
        const stuck = (t.data.arrows ??= []);
        if (stuck.push(a.thing) > 7) stuck.shift().remove();
        return;
      }
      if (wall || to[1] < (o.floor ?? 0.05) || (a.age += dt) > 5) land(game, a);
    };
    return {
      setup(game) {
        // It lies along -z, like everything that looks somewhere.
        game.model('arrow', {
          size: [0.14, 0.14, 0.9],
          parts: [
            { at: [0, 0.07, 0], size: [0.03, 0.03, 0.8], color: '#d9b27c' },
            { shape: 'cone', at: [0, 0.07, -0.44], size: [0.07, 0.12, 0.07], turn: [-90, 0, 0], color: '#4b5160' },
            { at: [0, 0.07, 0.34], size: [0.14, 0.012, 0.16], color: 'A' },
            { at: [0, 0.07, 0.34], size: [0.012, 0.14, 0.16], color: 'A' },
          ],
        });
        game.model('target', {
          size: [1.7, 1.7, 0.24],
          parts: ['#f5efe6', '#30343f', '#3f8cff', '#ff5d5d', '#ffd23f'].map((color, i) => ({
            ...{ shape: 'cyl', at: [0, 0.85, -i * 0.012], turn: [90, 0, 0], color },
            size: [1.7 - i * 0.34, 0.2, 1.7 - i * 0.34],
          })),
        });
        game.shoot = (p, to, pull = 1) => {
          const from = V.add(p.pos, [0, 1.38, 0]);
          const color = pick(['#ffd23f', '#ff7a59', '#5fe0ff', '#ff8ad1', '#9be37a']);
          const thing = game.spawn({ model: 'arrow', pos: from, color, trail: color });
          arrows.push({ player: p, thing, v: V.scale(V.norm(V.sub(to, from)), 16 + pull * 34), pull, age: 0, hits: 0, seen: new Set() });
          game.synth([{ from: 210, to: 90, secs: 0.16, volume: 0.35, type: 'triangle' }], p);
          game.sound('whoosh', p, { volume: 0.7 });
        };
      },
      onLoose: (game, { player, pull }) => game.shoot(player, aimed(game, player), pull),
      tick(game, dt) {
        if (!arrows.length) return;
        const all = game.things.filter((t) => tags.includes(t.tag!));
        for (const a of arrows) fly(game, a, dt, all);
        arrows = arrows.filter((a) => !a.done);
      },
    };
  };
  /** Weapons that lie around. */
  kits.loot = (o = {}) => {
    const list = o.weapons ?? ['pistol', 'shotgun', 'rifle', 'club', 'sword'];
    const tag = o.tag ?? 'loot';
    /** Every kind comes once before one comes again. */
    let bag: (string | Weapon)[] = [];
    /** What somebody had in their hands before the first weapon: fists, or nothing. */
    const bare = new WeakMap<Player, Weapon | null>();
    /** by: who has put it down. They don't take it again just by standing there. */
    const lay = (game: G, weapon: Weapon, pos: Point, dropped: boolean, by: Player | null = null) => {
      const t = game.spawn({
        ...{ model: weapon.model, spin: 0.3, bob: 0.15, use: 'Take this one', reach: 1.6 },
        ...o.thing,
        ...{ pos, touch: true, solid: false, tag, data: { weapon, dropped, by } },
      });
      t.size = V.scale(t.size, weapon.kind === 'gun' ? 1.8 : 1.3);
    };
    /** Puts down what somebody has. An empty gun is thrown away. */
    const put = (game: G, p: Player, far: number) => {
      const w = p.weapon;
      if (!w?.model) return false;
      if (w.kind === 'melee' || p.ammo !== 0) {
        const at = V.go(p.pos, p.turn, far);
        const y = game.floorAt(at[0], at[2]);
        const free = y !== null && Math.abs(y - p.pos[1]) < 1;
        lay(game, w.kind === 'melee' ? w : { ...w, ammo: p.ammo }, free ? [at[0], y + 0.4, at[2]] : V.add(p.pos, [0, 0.4, 0]), true, p);
      }
      p.give(bare.get(p) ?? null);
      return true;
    };
    const take = (game: G, player: Player, thing: Thing) => {
      if (game.hook('onCollect', { player, thing }) === false) return false;
      if (!put(game, player, 0)) bare.set(player, player.weapon);
      player.give(thing.data.weapon);
      game.sound('reload', player);
      thing.remove();
    };
    const own = (game: G) => game.find(tag).filter((t) => !t.data.dropped);
    const more = (game: G) => {
      // Of some free places, the one that is farthest from all the others.
      const old = game.find(tag);
      const far = (p: Pos) => Math.min(99, ...old.map((t) => V.flat(t, p)));
      const pos = Array.from({ length: 8 }, () => freePoint(game, o.area, 0.4))
        .filter((p) => p !== null)
        .sort((a, b) => far(b) - far(a))[0];
      if (!pos) return;
      if (!bag.length) bag = shuffle(list);
      const w = bag.pop()!;
      lay(game, typeof w === 'string' ? WEAPONS[w] : w, pos, false);
    };
    const fill = (game: G) => {
      while (own(game).length < (o.count ?? 6)) {
        const n = own(game).length;
        more(game);
        if (own(game).length === n) break;
      }
    };
    return {
      start(game) {
        fill(game);
        game.every(o.every ?? 6, () => {
          if (game.live !== false && own(game).length < (o.count ?? 6)) more(game);
        });
      },
      onRound(game, { round }) {
        if (round === 1) return;
        game.clear(tag);
        fill(game);
      },
      onDeath(game, { player }) {
        const w = player.weapon;
        if (!o.drop || !w?.model || (w.kind === 'gun' && player.ammo === 0)) return;
        const y = game.floorAt(player.pos[0], player.pos[2]);
        if (y === null) return;
        lay(game, w.kind === 'gun' ? { ...w, ammo: player.ammo } : w, [player.pos[0], y + 0.4, player.pos[2]], true);
        player.give(null);
      },
      onTouch(game, { player, thing }) {
        if (thing.tag !== tag || !player.alive || player.isNpc) return;
        // Everybody keeps what they have while it still works, or swaps it on purpose.
        if (thing.data.by === player || (player.weapon?.model && (player.weapon.kind !== 'gun' || player.ammo !== 0))) return false;
        return take(game, player, thing);
      },
      onUse(game, { player, thing }) {
        if (thing.tag === tag && player.alive && !player.isNpc) take(game, player, thing);
      },
      onAction(game, { player, action }) {
        if (o.put && action === 'ability' && player.alive && put(game, player, 1.4)) game.sound('whoosh', player);
      },
      hud: (_, p) => ({ off: { Q: o.put && !p.weapon?.model && 'You have nothing to drop' } }),
    };
  };
  /** What people find in every lobby: panels that open, doors to games that change, and the way back up. */
  kits.lobby = () => {
    let shown = '';
    const look = (game: G) => {
      const games = game.games.filter((g) => !g.arcade && g.status === 'published');
      // A new best score is no reason to build the doors again.
      const now = Math.floor(Date.now() / 864e5) + JSON.stringify(games.map((g) => [g.id, g.title, g.color, g.color2]));
      if (now === shown) return;
      shown = now;
      game.clear('door');
      game.hook('onGames', { games });
    };
    return {
      start(game) {
        look(game);
        game.every(300, () => look(game));
      },
      onData(game, { what }) {
        if (what === 'games') look(game);
      },
      onUse(_, { player, thing }) {
        const { open, id } = thing.data ?? {};
        if (open) player.open(open, id);
      },
      onFall(_, { player }) {
        player.revive();
      },
    };
  };
  /** A field with low boards, a goal on each side, a ball and the score. */
  kits.football = (o = {} as Parameters<typeof football>[0]) => {
    const at = (x: number, y: number, z: number) => V.add(o.at ?? [0, 0, 0], [x, y, z]);
    const [w, l] = (o.size ?? [9.2, 15.2]).map((v) => v / 2);
    const goals = [0, 0];
    const text = () => 'Red ' + goals[0] + ' : ' + goals[1] + ' Blue';
    let ball: Thing, board: Thing, scored: boolean;
    const near = (p: Player) => V.flat(p, ball) <= 1.9 && Math.abs(p.pos[1] - ball.pos[1]) <= 1.6;
    /** Above the boards, only the ball is stopped. */
    const fence = (game: G, x: number, z: number, dx: number, dz: number, y = 0) =>
      game.spawn({ shape: 'none', pos: at(x, y, z), size: [dx, 14 - y, dz], solid: 'things' });
    const side = (game: G, x: number, z: number, dx: number, dz: number) => {
      game.block(at(x, 0, z), [dx, 0.3, dz], '#f5ead8');
      fence(game, x, z, dx, dz);
    };
    return {
      setup(game) {
        ball = game.spawn({ model: 'ball', pos: at(0, 1, 0), loose: true, stay: l + 2.4, bounce: 0.82, color: '#f5efe6', color2: '#ff5d5d', ...o.ball });
        game.spawn({ pos: at(0, 0.01, 0), size: [2 * w - 0.2, 0.03, 2 * l - 0.2], color: '#6fa866', pattern: 'stripes' });
        const end = w - 1.8;
        for (const k of [-1, 1]) {
          side(game, k * w, 0, 0.2, 2 * l + 0.2);
          for (const x of [-1, 1]) {
            side(game, x * (1.7 + end / 2), k * l, end, 0.2);
            fence(game, x * 1.75, k * (l + 0.6), 0.2, 1.4);
          }
          fence(game, 0, k * (l + 1.3), 3.6, 0.2);
          fence(game, 0, k * l, 3.4, 0.2, 2.1);
          const color = k < 0 ? '#ff5d5d' : '#3f8cff';
          for (const x of [-1.6, 1.6]) game.block(at(x, 0, k * l), [0.18, 2, 0.18], color);
          game.block(at(0, 2, k * l), [3.4, 0.18, 0.18], color);
          game.spawn({ pos: at(0, 0, k * (l + 0.5)), size: [3.2, 2, 0.5], color, mat: 'ghost' });
        }
        board = game.spawn({ model: 'sign', pos: at(-w - 1, 0, 2.4), turn: 90, label: text(), solid: false });
      },
      hud: (_, p) => ({ off: { Click: !p.weapon && !p.holding && !near(p) && 'Go to a ball first, or take something to throw' } }),
      onAction(game, { player, action }) {
        if (action !== 'primary' || player.weapon || !near(player)) return;
        ball.push(V.add(V.scale(V.dir(player.turn), 11), [0, 4.5, 0]));
        game.fx('dust', ball, { sound: 'punch' });
      },
      tick(game) {
        const z = ball.pos[2] - at(0, 0, 0)[2];
        if (scored || Math.abs(z) < l + 0.3 || Math.abs(z) > l + 2.4) return;
        scored = true;
        goals[z > 0 ? 0 : 1]++;
        board.label = text();
        game.feed('Goal! ' + text());
        game.fx('confetti', ball, { sound: 'fanfare' });
        // The ball stays in the net for a moment, then the next kick-off.
        game.after(1.5, () => {
          ball.pos = at(0, 1.5, 0);
          scored = false;
        });
      },
    };
  };
  /** Horses to ride. Each waits where one leaves it, and is back at its place after a while. */
  kits.horses = (o = {}) => {
    const riders = new Map<Player, Thing>();
    const getOff = (game: G, p: Player) => {
      const horse = riders.get(p);
      if (!horse) return;
      const { pos, turn } = p;
      riders.delete(p);
      p.ride = null;
      p.speed = 1;
      p.teleport(V.go(pos, turn + 90, 1.2), turn);
      horse.pos = [pos[0], p.onGround ? pos[1] : Math.min(pos[1], game.floorAt(pos[0], pos[2]) ?? 0), pos[2]];
      horse.turn = turn;
      Object.assign(horse, { use: 'Ride', reach: 2 });
      const secs = o.back ?? 60;
      const leave = (horse.data.leave = game.time + secs);
      horse.data.by = null;
      game.after(secs, () => {
        if (horse.data.leave !== leave) return;
        Object.assign(horse, horse.data.coat);
        if (V.flat(horse, horse.data.home) < 2) return;
        game.fx('dust', horse, { size: 1.6 });
        horse.pos = horse.data.home;
        horse.turn = horse.data.turn;
        game.fx('dust', horse, { size: 1.6 });
      });
    };
    const mount = (game: G, p: Player, horse: Thing) => {
      if (horse.data.by || p.weapon || p.ride || game.hook('onMount', { player: p, horse }) === false) return;
      Object.assign(horse.data, { by: p, leave: null });
      riders.set(p, horse);
      p.teleport(horse.pos, horse.turn);
      p.ride = 'gallop';
      p.speed = o.speed ?? 2.3;
      horse.turn = 0;
      horse.attach(p);
      // Whoever has a horse of their own rides that one.
      Object.assign(horse, { use: 'Get off', reach: 0.8, ...horse.data.coat, ...p.horse?.look });
      if (o.tip !== null) p.tip(o.tip ?? 'Jump over whatever is in the way');
      game.sound('neigh', p);
    };
    return {
      setup(game) {
        game.horses = {
          add: (pos, turn, coat = {}, more = {}) =>
            game.spawn({
              model: 'horse',
              pos,
              turn,
              ...coat,
              ...more,
              use: 'Ride',
              reach: 2,
              tag: 'steed',
              // All of it, so that nothing of the horse of a rider stays on it.
              data: { home: pos, turn, coat: { color2: null, color3: null, style: null, ...coat }, by: null, leave: null },
            }),
          of: (p) => riders.get(p) ?? null,
          getOff: (p) => getOff(game, p),
        };
      },
      onUse(game, { player, thing }) {
        const own = riders.get(player);
        if (own === thing) getOff(game, player);
        if (own) return false;
        if (thing.tag === 'steed') mount(game, player, thing);
      },
      onDress(game, { player }) {
        const horse = riders.get(player);
        if (horse) Object.assign(horse, horse.data.coat, player.horse?.look);
      },
      onPart: (game, { player }) => getOff(game, player),
    };
  };
  /** Dogs and cats that run around, and the pets of the people who are here. */
  kits.pets = (o = {}) => {
    let all: Walker[] = [];
    /** An animal is somebody who can't be seen, with a dog on them: so it finds its way like everybody. */
    const add = (game: G, pos: Point, look: ThingOptions, owner: Player | null = null, area: { at: Point; radius: number } | null = null) => {
      const use = owner ? 'Pet ' + owner.pet!.name : 'Pet';
      const npc = game.npc({ pos, name: ' ' });
      npc.hidden = npc.ghost = npc.nameHidden = true;
      const pet = game.spawn({
        ...look,
        use,
        reach: 1.6,
        tag: 'pet',
        data: { owner, area, friend: owner, until: owner ? Infinity : 0, says: use },
      });
      pet.attach(npc);
      all.push({ npc, pet });
    };
    const idle = ({ data }: Thing) => !data.friend && !data.area;
    /** Only dogs play with the ball. */
    const fetches = (pet: Thing) => pet.model === 'dog' || pet.model === 'husky';
    const voice = (game: G, pet: Thing, volume?: number) => {
      if (pet.model !== 'sheep') return game.sound(pet.model === 'cat' ? 'meow' : 'bark', pet, { volume });
      const tones = [0, 1, 2, 3, 4].map((i): Tone => ({ from: i % 2 ? 330 : 370, secs: 0.09, at: i * 0.08, type: 'sawtooth', volume: 0.25 }));
      game.synth(tones, pet, { volume });
    };
    /** Hearts, its voice, and now and then a trick. */
    const happy = (game: G, pet: Thing) => {
      const { npc } = all.find((a) => a.pet === pet)!;
      if (!pet.data.fetch && npc.ready('trick', 1.2)) {
        if (chance(0.5)) npc.press('jump');
        else pet.during(0.8, { spin: 1.25 });
      }
      game.fx('hearts', V.add(pet.pos, [0, 0.3, 0]));
      voice(game, pet, 0.6);
    };
    const letGo = (ball: Thing, npc: Player) => {
      ball.pos = V.add(V.go(npc.pos, npc.turn, 0.8), [0, 0.4, 0]);
      ball.carry = true;
    };
    /** The one that somebody has chosen comes along with them, if they want that. */
    const own = (game: G, p: Player, pet: Animal | null = p.pet?.follows ? p.pet : null) => {
      const old = all.find((a) => a.pet.data.owner === p);
      if (old && pet) return void Object.assign(old.pet, { ...pet.look, use: (old.pet.data.says = 'Pet ' + pet.name) });
      if (pet) return add(game, V.go(p.pos, p.turn + 90, 1.6), pet.look, p);
      if (!old) return;
      all = all.filter((a) => a !== old);
      if (old.pet.data.fetch?.has) letGo(old.pet.data.fetch.ball, old.npc);
      old.pet.remove();
      old.npc.removeNpc();
    };
    /** true while an animal runs for the ball, or comes back with it. */
    const fetch = (game: G, npc: Player, pet: Thing) => {
      const f = pet.data.fetch;
      if (!f) return false;
      const { ball, to, has } = f;
      const over = game.time > f.end || !game.players.includes(to);
      if (over || ball.holder || !fetches(pet) || (has && V.flat(npc, to) < 2.3)) {
        if (has) letGo(ball, npc);
        if (has && !over) game.fx('hearts', npc);
        pet.data.fetch = null;
        return false;
      }
      npc.goTo(has ? to : ball, { run: true, near: has ? 1.6 : 0.3 });
      if (has || V.flat(npc, ball) > 1.2 || Math.abs(ball.pos[1] - npc.pos[1]) > 1) return true;
      f.has = true;
      ball.carry = false;
      ball.attach(npc, [0, 0.72, -0.62]);
      return true;
    };
    const live = (game: G, { npc, pet }: Walker) => {
      const d = pet.data;
      const other = (when: string) => game.hook('onPet', { npc, pet, when });
      if (d.friend && (game.time > d.until || !game.players.includes(d.friend))) d.friend = null;
      if (other('first') || fetch(game, npc, pet) || other('busy')) return;
      const close = npc.nearest(game.players);
      const far = d.friend ? V.flat(npc, d.friend) : 0;
      // Nobody's pet is left behind.
      if (d.owner && far > 22 && d.owner.onGround && !d.owner.ride && d.owner.pos[1] < 1.5)
        return npc.teleport(V.go(d.owner.pos, d.owner.turn + 150, 1.8), d.owner.turn);
      if (close && V.flat(npc, close) < 1.1) {
        // Never in the way of somebody.
        const away = V.flat(npc, close) > 0.1 ? V.norm(V.sub(npc.pos, close.pos)) : V.dir(rand(360));
        npc.goTo(V.go(close.pos, [away[0], 0, away[2]], 1.8), { near: 0.3 });
      } else if (d.friend) {
        if (far < 7 && npc.ready('chase', 6) && other('follows')) return;
        if (far > 2.6) npc.goTo(d.friend, { near: 1.7, run: far > 4 });
        else if (!npc.moving) npc.lookAt(d.friend);
      } else if (npc.ready('walk', 11)) {
        if (other('alone')) return;
        const { at = [0, 0, 0], radius = 24 } = d.area ?? o;
        npc.wander({ around: at, radius, run: !d.area && chance(0.4) });
      }
      if (chance(0.008)) voice(game, pet, 0.5);
    };
    return {
      setup(game) {
        game.pets = {
          get all() {
            return all;
          },
          add: (pos, look, area) => add(game, pos, look, null, area),
          happy: (pet) => happy(game, pet),
        };
      },
      tick(game) {
        for (const a of all) if (a.npc.ready('think', 0.5)) live(game, a);
      },
      onUse(game, { player, thing }) {
        if (thing.tag !== 'pet' || (player.ride && player.ride !== 'glide')) return;
        const { npc } = all.find((a) => a.pet === thing)!;
        if (game.hook('onPet', { npc, pet: thing, when: 'use', player })) return;
        // It comes along for a while.
        if (!thing.data.owner && !thing.data.area) Object.assign(thing.data, { friend: player, until: game.time + 60 });
        player.emote('wave', 1);
        // It is content now, and nobody is asked to do it again at once.
        thing.use = null;
        game.after(10, () => (thing.use = thing.data.says));
        happy(game, thing);
      },
      /** Somebody has thrown the small ball: a dog that is with them, or a free one, brings it back. */
      onDrop(game, { player, thing, thrown }) {
        if (thing.tag !== 'throw' || !thrown) return;
        const dogs = all.filter(({ pet }) => fetches(pet));
        const near = player.nearest(dogs.filter(({ pet }) => pet.data.friend === player || idle(pet)).map((a) => a.npc));
        const a = dogs.find(({ pet }) => pet.data.owner === player) ?? dogs.find(({ npc }) => npc === near);
        if (!a || player.distance(a.npc) > 25) return;
        // Only one goes for it: another would take it out of the mouth of this one, or out of a hand.
        for (const { pet } of all) if (pet.data.fetch?.ball === thing) pet.data.fetch = null;
        a.pet.data.fetch = { ball: thing, to: player, end: game.time + 25 };
        voice(game, a.pet);
      },
      /** One's own pet is there, or another comes to say hello. */
      onJoin(game, { player }) {
        if (player.pet) return own(game, player);
        const free = all.filter(({ pet }) => idle(pet));
        if (free.length) Object.assign(pick(free).pet.data, { friend: player, until: game.time + 25 });
      },
      onDress: (game, { player }) => own(game, player),
      // In a match nobody comes: they are here from the start.
      start(game) {
        for (const p of game.players) if (p.pet) own(game, p);
      },
      onPart: (game, { player }) => own(game, player, null),
    };
  };
  /** Who has no hearts left sits down until a friend helps. */
  kits.rescue = ({ near = 1.8, secs = 1.5, alone = 10 } = {}) => ({
    setup(game) {
      game.fall = (p: Own<Player>) => {
        if (p.down) return;
        Object.assign(p, { down: 0.01, help: 0, frozen: true, pose: 'sit' });
        p.say('Help me up!', 4);
      };
    },
    onRound(game) {
      for (const p of game.players as Own<Player>[]) if (p.down) Object.assign(p, { down: 0, help: 0, frozen: false, pose: 'stand' });
    },
    tick(game, dt) {
      for (const p of game.players as Own<Player>[]) {
        if (!p.down || !p.alive) continue;
        p.down += dt;
        const friend = game.players.find((o) => o !== p && o.alive && !o.down && V.flat(o, p) < near) ?? null;
        p.help = friend ? p.help + dt / secs : 0;
        if (friend && p.ready('rescue hearts', 0.27)) game.fx('hearts', p, { size: 0.6 });
        if (p.help < 1 && p.down < alone) continue;
        Object.assign(p, { down: 0, help: 0, frozen: false, pose: 'stand' });
        game.fx('hearts', p, { sound: 'powerup' });
        game.hook('onRise', { player: p, friend });
      }
    },
  });
  /** Trees and masts that fall over: game.topple(f, dt) is one step of one, and what happens then is up to the game. */
  kits.felling = () => {
    const DEG = 180 / Math.PI;
    const right = (d: Point): Pos => [-d[2], 0, d[0]];
    const noise = (from: number, to: number, secs: number, at: number, volume: number): Tone => ({ from, to, secs, at, volume, type: 'noise' });
    /** No two sound the same: r is how high. */
    const SOUNDS: Record<'chop' | 'creak' | 'crash', (r: number) => Tone[]> = {
      // The edge goes in, chips fly, and the trunk answers: wood rings with tones that stay as high as they are, the high ones shortest.
      chop: (r) => [
        noise(3800 * r, 1700, 0.022, 0, 0.45),
        noise(950 * r, 480, 0.06, 0.004, 0.4),
        { from: 176 * r, to: 164 * r, secs: 0.19, at: 0.002, type: 'sine', volume: 0.52 },
        { from: 415 * r, to: 402 * r, secs: 0.1, at: 0.002, type: 'sine', volume: 0.25 },
        { from: 790 * r, to: 775 * r, secs: 0.055, at: 0.002, type: 'sine', volume: 0.13 },
        noise(2600 * r, 1500, 0.05, 0.05 + rand(0.03), 0.12),
      ],
      // A crack, fibres that tear faster and faster, and the wind in the leaves on the way down.
      creak: (r) => [
        noise(1500 * r, 500, 0.07, 0, 0.9),
        { from: 190 * r, to: 70, secs: 0.12, at: 0, type: 'triangle', volume: 0.6 },
        ...[0.2, 0.37, 0.51, 0.62, 0.71, 0.78, 0.84, 0.89].map((at, i) => noise((800 + (i % 3) * 330) * r, 420, 0.045, at + rand(0.03), 0.5 + i * 0.06)),
        noise(420 * r, 1700 * r, 1.1, 0.5, 0.3),
      ],
      // The ground, the trunk on it, twigs that break, and leaves that settle.
      crash: (r) => [
        { from: 82 * r, to: 34, secs: 0.42, at: 0, volume: 0.9 },
        noise(300 * r, 90, 0.4, 0, 0.8),
        ...[0.05, 0.11, 0.2, 0.27].map((at, i) => noise((1300 + (i % 2) * 600) * r, 600, 0.04, at + rand(0.03), 0.4 - i * 0.07)),
        noise(3200 * r, 1100, 0.85, 0.04, 0.24),
      ],
    };
    return {
      setup(game) {
        game.woodSound = (name, at, o) => game.synth(SOUNDS[name](rand(0.88, 1.12)), at, o);
        game.stump = (cut, { wide, high, root, bark, wood }) => {
          const { cyl, cone, slant } = PART;
          const base = (y: number) => cone([0, y / 2, 0], [root[0], y, root[0]], bark);
          if (!cut) return [base(root[1]), cyl([0, high / 2, 0], [wide, high, wide], bark), cyl([0, high, 0], [wide * 0.87, 0.03, wide * 0.87], wood)];
          // A wedge from one side: how deep it goes, how wide it is open, and two cuts at a slant that meet at its end.
          const deep = [0.34, 0.54, 0.74][Math.min(cut, 3) - 1];
          const open = Math.min(high * 0.6, wide * (0.2 + deep * 0.75));
          const low = high * 0.62 - open / 2;
          const up = low + open;
          const tall = open / 2 / deep;
          /** The bark, and inside of it the fresh wood, a little higher. */
          const half = (y: number, side: 1 | -1): Part[] => {
            const more = side > 0 ? {} : { turn: [180, 180, 0] as Point };
            return [
              slant([0, y + (side * tall) / 2, 0], [wide, tall, wide], bark, more),
              slant([0, y + side * (tall * 0.5 + 0.012), 0], [wide * 0.86, tall * 0.86, wide * 0.86], wood, more),
            ];
          };
          // The tip of the foot must not come out of the cut.
          const below = [base(Math.min(root[1], low + tall * 0.42)), cyl([0, low / 2, 0], [wide, low, wide], bark), ...half(low, 1)];
          if (cut < 4) return [...below, ...half(up, -1), cyl([0, (up + high) / 2, 0], [wide, high - up, wide], bark)];
          // What held it last has torn, and stands up at the back.
          return [
            ...below,
            ...[-0.27, -0.08, 0.1, 0.26].map((x, i) =>
              cone([wide * x, low + tall * 0.95, wide * (-0.3 + (i % 2) * 0.06)], [wide * 0.2, high * [0.34, 0.5, 0.28, 0.4][i], wide * 0.14], wood, {
                turn: [-8, 0, x * -30],
              }),
            ),
          ];
        };
        game.topple = (f, dt) => {
          const { at, tall, k = 1, foot = 0 } = f;
          f.w += (3.2 / k) * Math.sin(f.a) * dt;
          f.a += f.w * dt;
          for (const m of f.meets ?? []) {
            if (tall * Math.sin(f.a) < m.far - 0.9) continue;
            f.meets = f.meets!.filter((o) => o !== m);
            f.onMeet!(m);
          }
          if (f.to) f.d = V.dir(V.turn(f.d) + clamp(V.bend(V.turn(f.d), V.turn(f.to)), -140 * dt, 140 * dt));
          for (const p of game.players) {
            const v = V.sub(p.pos, at);
            const [far, off] = [V.dot(v, f.d), V.dot(v, right(f.d))];
            // The crown is wider than the trunk.
            if (far < 0.3 || far > tall - 0.6 * k || Math.abs(off) > (far > 3.2 * k ? 1.3 : 0.65) * k) continue;
            if (foot + far / Math.tan(f.a) < p.pos[1] + 1.4) f.onHead?.(p, V.scale(right(f.d), Math.sign(off) || 1));
          }
          const end = f.end?.(f.d as Pos) ?? Math.PI / 2;
          f.thing.tilt = V.lean(V.turn(f.d), Math.min(f.a, end) * DEG, f.thing.turn);
          return f.a < end;
        };
      },
    };
  };
  /** Cars for a whole crew: who sits in front steers, and the others stand on it and have their hands free. And streets, so
   *  that bots find the way. */
  kits.cars = () => {
    const on = new Map<Player, Car>();
    interface Car extends Inside {}
    class Car implements ApiCar {
      constructor(game: G, o: CarOptions) {
        const [, , deep] = o.size;
        Object.assign(this, { game, at: V.at(o.pos), turn: o.turn ?? 0, v: 0, on: false, speed: o.speed ?? 10.5, places: o.seats ?? [], idle: 0 });
        Object.assign(this, { axle: o.axle ?? deep * 0.3, long: o.long ?? deep * 0.6, _steer: 0, _roll: 0, _stuck: 0, _back: 0 });
        this.seats = this.places.map(() => null);
        this.base = game.spawn({ shape: 'none', pos: this.at, turn: this.turn, size: o.size, solid: true, tag: o.tag, data: { car: this } });
        const { at: [x, y] = [], ...look } = o.wheels ?? {};
        this.wheels = !x ? [] : [-1, 1].flatMap((k) => [this.axle - this.long, this.axle].map((z) => this.add({ turn: 90, ...look, pos: [k * x, y!, z] })));
      }
      add(o: ThingOptions & { pos: Point }) {
        return this.game.spawn({ ...o, on: this.base, pos: V.from(this.at, this.turn, o.pos), turn: this.turn + (o.turn ?? 0) });
      }
      spot(p: Point) {
        return V.from(this.at, this.turn, p);
      }
      put(p: Player, i: number) {
        this.game.cars.of(p)?.leave(p, true);
        const old = this.seats[i];
        if (old) this.leave(old);
        this.seats[i] = p;
        on.set(p, this);
        p.speed = p.jump = 0;
        p.teleport(this.spot(this.places[i]), this.turn);
        p.sound('step');
      }
      /** A person gets the wheel before a bot does, and whoever comes gets the best free place. */
      enter(p: Player) {
        const driver = this.seats[0];
        if (on.get(p) === this) {
          if (!p.isBot && driver?.isBot) this.wheel(p);
          return this.seats.indexOf(p);
        }
        const free = this.seats.findIndex((o, i) => !o && (i || !p.isBot));
        if (!p.isBot && driver?.isBot) {
          if (free > 0) this.put(driver, free);
          else this.leave(driver);
          this.put(p, 0);
          return 0;
        }
        const i = free < 0 ? this.seats.indexOf(null) : free;
        if (i >= 0) this.put(p, i);
        return i;
      }
      /** Changes places with who steers. */
      wheel(p: Player) {
        const i = this.seats.indexOf(p);
        const driver = this.seats[0];
        if (i < 1) return;
        if (driver) this.leave(driver, true);
        this.put(p, 0);
        if (driver) this.put(driver, i);
        this.idle = 0;
      }
      leave(p: Player, stay?: boolean) {
        const i = this.seats.indexOf(p);
        if (i < 0) return;
        this.seats[i] = null;
        on.delete(p);
        p.speed = p.jump = 1;
        if (stay) return;
        const [w, , d] = this.base.size;
        const [x, , z] = this.places[i];
        const [side, end] = [w / 2 + 0.95, d / 2 + 1.1];
        const free = (q: Pos) => (this.game.floorAt(q[0], q[2]) ?? 0) < 0.3;
        const list = [z > d * 0.38 ? [x, 0.1, end] : [(Math.sign(x) || 1) * side, 0.1, z], [-(Math.sign(x) || 1) * side, 0.1, z], [x, 0.1, end + 0.2]];
        const spots = list.map((q) => this.spot(q));
        p.teleport(spots.find(free) ?? spots[2], this.turn);
      }
      /** What the keys of somebody mean for it, however they look around. */
      wants(p: Player, dt = 0) {
        const { x, z } = p.input;
        this.idle = x || z ? 0 : this.idle + dt;
        const [d, r] = [V.dir(p.turn), V.dir(p.turn - 90)];
        return { go: x * d[0] + z * d[2], side: x * r[0] + z * r[2] };
      }
      /** How a bot steers to a place. far: how far it still is to where it stops. wait: something is in the way for a moment. */
      pilot(to: Point, far: number, dt: number, wait = false) {
        if (this._back > 0) {
          this._back -= dt;
          return { go: -1, side: this._side };
        }
        const bend = V.bend(this.turn, V.turn(this.spot([0, 0, this.axle]), to));
        if (far < 3.4) return { go: 0, side: 0 };
        const side = clamp(-bend / 24, -1, 1);
        this._stuck = Math.abs(this.v) < 0.7 && !wait ? this._stuck + dt : 0;
        if (this._stuck > 0.9) Object.assign(this, { _stuck: 0, _back: 1.3, _side: -side });
        return { go: Math.abs(bend) > 50 ? 0.45 : far < 11 ? 0.5 : 0.92, side };
      }
      /** One step. go and side: -1 to 1. brake: it has to stop now. */
      drive({ go = 0, side = 0 }: { go?: number; side?: number }, dt: number, brake = false) {
        const { game, axle, long } = this;
        const want = brake ? 0 : go > 0.1 ? go * this.speed : go < -0.1 ? go * this.speed * 0.38 : 0;
        this.v += clamp(want - this.v, -(brake ? 16 : 11) * dt, 8 * dt);
        if (Math.abs(this.v) < 0.05 && !want) this.v = 0;
        this._steer += clamp(side * 36 - this._steer, -190 * dt, 190 * dt);
        const rate = clamp((this.v / long) * Math.tan(this._steer / 57.3) * 57.3, -62, 62);
        if (this.v) {
          const turn = this.turn - rate * dt;
          // It turns around the rear axle.
          const rear = V.go(this.spot([0, 0, axle]), V.dir(turn), this.v * dt);
          const to = V.go(rear, V.dir(turn), axle);
          const at = this.base.slide(V.at(to), turn);
          const off = V.flat(at, to);
          if (off > 0.02) {
            const speed = Math.abs(this.v);
            const hard = off > 0.09 && speed > 4 && !(game.time < this._crash);
            if (hard) {
              this._crash = game.time + 1;
              game.fx('dust', this.spot([0, 0.6, (-this.base.size[2] / 2) * Math.sign(this.v)]), { size: 1.6, sound: 'punch' });
              for (const p of this.seats) p?.shake(0.4);
            }
            this.v *= 1 - Math.min(0.6, off * 5);
            if (hard) game.hook('onCrash', { car: this, speed });
          }
          Object.assign(this, { at: V.at(at), turn });
          this._roll = (this._roll - ((this.v * dt) / 0.5) * 57.3 * 0.55) % 360;
          this.base.moveTo(this.at, dt, turn);
        }
        if (this.v || Math.abs(this._steer - (this._shown ?? 0)) > 1) {
          this._shown = this._steer;
          this.wheels.forEach((w, i) => (w.tilt = [0, i % 2 ? 0 : -this._steer, this._roll]));
        }
        // One hears how fast it goes.
        const motor = this.on ? Math.round(Math.abs(this.v) * 2) / 2 : null;
        if (this.base.motor !== motor) this.base.motor = motor;
      }
      /** To another place at once, with everybody who is on it. */
      place(pos: Point, turn = this.turn) {
        Object.assign(this, { at: V.at(pos), turn, v: 0, _steer: 0, _stuck: 0, _back: 0 });
        this.base.pos = this.at;
        this.base.turn = turn;
        this.seats.forEach((p, i) => p?.teleport(this.spot(this.places[i]), turn));
      }
      show(route: Route | null, { look, only = null }: { look?: Point; only?: Player[] | null } = {}) {
        const { game } = this;
        if (!route) {
          if (this._way) for (const t of [...this._way.arrows, this._way.ring, this._way.over]) if (!t.hidden) t.hidden = true;
          return;
        }
        const [, , deep] = this.base.size;
        const all = (this._way ??= {
          arrows: Array.from({ length: 9 }, () => game.spawn({ model: 'way-arrow', color: '#ffb52e', hidden: true })),
          ring: game.spawn({ shape: 'ring', size: [8, 0.12, 8], color: '#7dff9a', mat: 'glow', hidden: true }),
          over: this.add({ model: 'way-pointer', pos: [0, 3.4, -deep * 0.35], color: '#ffd23f', bob: 0.2, hidden: true }),
          only: '',
        });
        const { arrows, ring, over } = all;
        const who = only ? only.map((p) => p.id).join() : '';
        if (who !== all.only) {
          all.only = who;
          for (const t of [...arrows, ring, over]) t.only = only;
        }
        const { start, way } = route;
        const end = way.at(-1)!;
        if (ring.hidden || V.flat(ring, end) > 0.05) Object.assign(ring, { pos: V.at(end, 0.1), hidden: false });
        // Along the middle of the street, not from wherever the car is right now.
        const long = way.reduce((n, q, i) => n + V.flat(q, way[i - 1] ?? start), 0);
        const along = (far: number) => {
          let a = start;
          for (const b of way) {
            const d = V.flat(a, b);
            if (far <= d && d) return { at: V.lerp(a, b, far / d), turn: V.turn(a, b) };
            far -= d;
            a = b;
          }
          return null;
        };
        // It looks ahead, so it turns before the corner comes. And its flat side is for who looks from behind.
        const turn = V.turn(this.at, along(clamp(6 + Math.abs(this.v), 9, 16))?.at ?? look ?? end);
        Object.assign(over, { turn, tilt: V.lean(this.turn + 180, 40, turn) });
        if (over.hidden) over.hidden = false;
        // They are counted from the end, so each one stays where it is until the car is over it.
        const [step, n] = [5, arrows.length];
        const first = Math.max(1, Math.ceil((long - 6 - n * step) / step));
        arrows.forEach((t, i) => {
          const far = long - (first + ((i - (first % n) + n) % n)) * step;
          const q = far > 6 ? along(far) : null;
          if (t.hidden === !!q) t.hidden = !q;
          if (!q) return;
          if (V.flat(t, q.at) > 0.05) t.pos = V.at(q.at, 0.1);
          if (t.turn !== q.turn) t.turn = q.turn;
        });
      }
      remove() {
        for (const p of this.seats) if (p) this.leave(p);
        if (this._way) for (const t of [...this._way.arrows, this._way.ring]) t.remove();
        (this.game.cars as Own<Game['cars']>).all = this.game.cars.all.filter((c) => c !== this);
        this.base.remove();
      }
    }
    /** nodes: [[x, z], ...]. edges: which of them are joined. */
    const streets = (nodes: Point[], edges: Point[]): Streets => {
      const p = nodes.map(([x, z]): Pos => [x, 0, z]);
      const shut = new Set<number>();
      /** The street that is nearest to a place, by its two ends, and the place on it. */
      const street = (q: Place) => {
        let best: ReturnType<Streets['street']> | null = null;
        edges.forEach(([a, b], i) => {
          const d = V.sub(p[b], p[a]);
          const on = V.lerp(p[a], p[b], clamp(V.dot(V.sub(V.at(q), p[a]), d) / V.dot(d, d), 0, 1));
          const far = V.flat(on, q);
          if (!best || far < best.far) best = { i, a, b, on, far };
        });
        return best!;
      };
      const cost = (i: number, far: number) => far + (shut.has(i) ? 500 : 0);
      return {
        nodes: p,
        shut,
        street,
        /** The ways from a place to everywhere. To turn around costs extra. */
        from(at, turn) {
          const A = street(at);
          const back = (q: Pos) => (turn !== undefined && V.flat(at, q) > 3 && Math.abs(V.bend(turn, V.turn(at, q))) > 100 ? 45 : 0);
          const long = p.map(() => Infinity);
          const prev: number[] = [];
          for (const i of [A.a, A.b]) long[i] = V.flat(A.on, p[i]) + back(p[i]);
          const open = new Set(p.keys());
          while (open.size) {
            let i = -1;
            for (const k of open) if (i < 0 || long[k] < long[i]) i = k;
            open.delete(i);
            edges.forEach(([a, b], e) => {
              const j = a === i ? b : b === i ? a : -1;
              const far = j < 0 ? 0 : long[i] + cost(e, V.flat(p[i], p[j]));
              if (j >= 0 && far < long[j]) [long[j], prev[j]] = [far, i];
            });
          }
          const route = (way: Pos[], long: number): Route => ({ start: A.on, way, long, next: (q, far) => way.find((c) => V.flat(c, q) > far) ?? way.at(-1)! });
          return {
            to(place) {
              const B = street(place);
              if (A.i === B.i && !back(B.on)) return route([B.on], V.flat(at, B.on));
              const [x, y] = [B.a, B.b].map((i) => long[i] + V.flat(p[i], B.on));
              const way = [B.on];
              for (let i = x < y ? B.a : B.b; i !== undefined; i = prev[i]) way.unshift(p[i]);
              return route(way, Math.min(x, y));
            },
          };
        },
        /** The place so far along a way: { at, turn, rest: how far the next corner is }. null behind its end. */
        along(at, way, far) {
          let a = V.at(at);
          for (const b of way as Pos[]) {
            const d = V.flat(a, b);
            if (far <= d) return { at: V.lerp(a, b, far / d), turn: V.turn(a, b), rest: Math.min(far, d - far) };
            far -= d;
            a = b;
          }
          return null;
        },
      };
    };
    return {
      setup(game) {
        const { box } = PART;
        const more = { turn: [0, 45, 0], mat: 'glow', both: true } as const;
        game.model('way-arrow', { size: [2.2, 0.08, 1.6], parts: [box([0.55, 0.04, 0], [0.62, 0.06, 1.75], 'A', more)] });
        game.model('way-pointer', {
          size: [1.3, 0.3, 1.9],
          parts: [
            box([0, 0.15, 0.5], [0.42, 0.24, 0.9], 'A', { mat: 'glow' }),
            PART.cone([0, 0.15, -0.4], [1.3, 1, 0.3], 'A', { turn: [-90, 0, 0], mat: 'glow' }),
          ],
        });
        game.streets = streets;
        game.cars = {
          all: [],
          add(o) {
            const car = new Car(game, o);
            this.all.push(car);
            return car;
          },
          of: (p) => on.get(p) ?? null,
        };
      },
      onPart: (game, { player }) => game.cars.of(player)?.leave(player, true),
      onDeath: (game, { player }) => game.cars.of(player)?.leave(player, true),
      // Somebody takes over from a bot: a person has the wheel.
      onSwap: (game, { player }) => void (player.isBot || game.cars.of(player)?.enter(player)),
      tick(game) {
        for (const car of game.cars.all)
          car.seats.forEach((p, i) => {
            if (p && V.flat(p, car.spot(car.places[i])) > 0.7) p.teleport(car.spot(car.places[i]));
          });
      },
    };
  };
  Object.assign(globalThis, kits);
  globalThis.__brain = kits.brain();
})();

// Kits: rules that many games share, ready to use. They run in the sandbox after prelude.js and use
// only what every game can use, so a game can read them, replace them, or bring its own.
// A kit is an object with the same hooks as a game. Kits come first in every hook; when one returns
// false, the rest is skipped. What they add to `game` is documented in games/forkade.d.ts.
(() => {
  const { V, rand, chance, pick } = globalThis;
  const areaPoint = (area) => {
    if (typeof area === 'function') return area();
    if (Array.isArray(area)) return [rand(-area[0] / 2, area[0] / 2), 0, rand(-area[1] / 2, area[1] / 2)];
    const p = V.circle(Math.sqrt(rand(0, 1)) * (area ?? 12), rand(1), 1);
    return p;
  };
  /** A free place on the floor of an area. */
  const freePoint = (game, area, up = 0) => {
    for (let i = 0; i < 12; i++) {
      const p = areaPoint(area);
      const y = game.floorAt(p[0], p[2]);
      if (y !== null && y < 1.2) return [p[0], y + up, p[2]];
    }
    return null;
  };

  const kits = {
    /** Rounds with a start, an end, a pause, points and roles. */
    rounds(o = {}) {
      const setting = o.wins ? 'wins' : 'rounds';
      const kit = {
        settings: { [setting]: { type: 'number', label: o.wins ? 'Rounds to win' : 'Rounds', default: o.wins ?? o.count ?? 3, min: 1, max: 12, step: 1 } },
        setup(game) {
          game.round = 0;
          game.rounds = game.settings[setting];
          game.live = false;
          game.roundWins = game.teams.map(() => 0);
          game.endRound = (e) => kit.finish(game, e ?? {});
        },
        start(game) {
          kit.next(game);
        },
        next(game) {
          if (game.ended) return;
          if (!game.round && o.turns && !o.wins) {
            // At least as many rounds as it takes until everybody has had the role.
            for (const n of Object.values(o.roles ?? {})) {
              const count = Math.min(game.players.length - 1, typeof n === 'function' ? n(game.players.length) : n);
              if (count > 0) game.rounds = Math.max(game.rounds, Math.ceil(game.players.length / count));
            }
          }
          game.round++;
          let at = 0;
          for (const p of game.players) p.role = 'player';
          for (const [role, n] of Object.entries(o.roles ?? {})) {
            const count = Math.min(game.players.length - 1, typeof n === 'function' ? n(game.players.length) : n);
            // Everybody gets a turn: the next round goes on where this one stopped.
            for (let i = 0; i < count; i++) game.players[((game.round - 1) * count + at + i) % game.players.length].role = role;
            at += count;
          }
          for (const p of game.players) if (game.round > 1 || !p.alive || o.roles) p.revive();
          game.live = true;
          if (o.seconds) game.setTimer(game.settings.seconds ?? o.seconds);
          if (o.banner !== false)
            game.banner('Round ' + game.round + (o.wins ? '' : ' of ' + game.rounds), { sub: Array.isArray(o.sub) ? pick(o.sub) : o.sub, secs: 2.5 });
          game.hook('onRound', { round: game.round });
        },
        /** Who still stands: players, or the players of teams. */
        standing(game) {
          return game.teams.length ? game.teams.map((_, i) => game.team(i).filter((p) => p.alive)).filter((l) => l.length) : game.alive.map((p) => [p]);
        },
        tick(game) {
          if (!game.live || !o.last) return;
          const sides = game.teams.length ? game.teams.filter((_, i) => game.team(i).length).length : game.players.length;
          const up = kit.standing(game);
          if (up.length <= (sides > 1 ? 1 : 0)) game.endRound({ winners: up[0] ?? [] });
        },
        onTimeUp(game) {
          if (!game.live || game.has('onTimeUp')) return;
          // In teams that are not of the same size, the share that still stands counts.
          const share = (l) => l.length / (game.teams.length ? game.team(l[0].team).length : 1);
          const up = kit.standing(game).sort((a, b) => share(b) - share(a));
          game.endRound({ winners: o.last && up[0] && (!up[1] || share(up[0]) > share(up[1])) ? up[0] : [], text: 'Time is up' });
          return false;
        },
        finish(game, e) {
          if (!game.live) return;
          game.live = false;
          game.setTimer(null);
          const team = e.team ?? (game.teams.length && e.winners?.length ? e.winners[0].team : undefined);
          const winners = e.winners ?? (team !== undefined ? game.team(team) : []);
          if (team !== undefined) game.roundWins[team]++;
          for (const p of winners) {
            p.score += e.points ?? o.points ?? 0;
            if (p.alive && !p.hidden) game.fx('confetti', p);
          }
          const name =
            team !== undefined
              ? game.teams[team].name + ' takes the round'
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
              if (best >= n || game.round >= n * 3) {
                const first = game.roundWins.indexOf(best);
                const tie = game.roundWins.lastIndexOf(best) !== first;
                game.end({ ...(tie ? { winners: [] } : { team: first }), reason: game.roundWins.join(' : ') });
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
      const hits = new Map();
      const note = (game, player, by) => {
        if (by && by !== player) hits.set(player.id, { by, at: game.time });
      };
      return {
        setup(game) {
          game.lastHitter = (p) => {
            const h = hits.get(p.id);
            return h && game.time - h.at < (o.within ?? 5) ? h.by : null;
          };
        },
        onHit: (game, e) => note(game, e.player, e.by),
        onThrowHit: (game, e) => note(game, e.player, e.by),
        onDeath(game, { player, by }) {
          if (player.isNpc || game.live === false) return;
          const who = by ?? game.lastHitter(player);
          hits.delete(player.id);
          if (who && who !== player && !who.isNpc) {
            who.score += o.points ?? 1;
            game.feed(o.text ? o.text(who.name, player.name) : who.name + ' got ' + player.name);
          } else game.feed(o.alone ? o.alone(player.name) : player.name + ' is out');
        },
      };
    },

    /** An invisible fence around the place. */
    bounds(o = {}) {
      return {
        setup(game) {
          const wall = (pos, turn, size) => game.spawn({ shape: 'none', pos, turn, size, solid: true });
          const [cx, , cz] = o.at ?? [0, 0, 0];
          if (o.size) {
            const [w, d] = o.size;
            for (const k of [-1, 1]) {
              wall([cx, -1, cz + (k * d) / 2], 0, [w + 1, 9, 0.5]);
              wall([cx + (k * w) / 2, -1, cz], 0, [0.5, 9, d + 1]);
            }
            return;
          }
          const r = o.radius ?? 24;
          for (let i = 0; i < 24; i++) {
            const p = V.circle(r, i, 24, -1);
            wall([p[0] + cx, p[1], p[2] + cz], V.turn(p, [0, -1, 0]), [r * 0.275, 9, 0.5]);
          }
        },
      };
    },

    /** Things to run over. onCollect decides what they do; without it they give points. */
    collect(o = {}) {
      const tag = o.tag ?? 'collect';
      const more = (game) => {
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
            player.score += thing.data.value;
            game.sound(o.sound ?? 'coin', player);
            game.fx('sparks', thing, { color: thing.color === '#cccccc' ? '#ffd23f' : thing.color });
          }
          thing.remove();
        },
      };
    },

    /** A circle that shrinks; outside one takes damage. */
    zone(o = {}) {
      let ring;
      let from;
      return {
        setup(game) {
          from = o.from ?? 24;
          game.zone = { at: o.at ?? [0, 0, 0], radius: from };
          game.inZone = (p) => V.flat(p, game.zone.at) < game.zone.radius;
          ring = game.spawn({
            shape: 'ring',
            pos: V.add(game.zone.at, [0, 0.08, 0]),
            size: [from * 2, 0.1, from * 2],
            color: o.color ?? '#7a5cff',
            mat: 'glow',
          });
        },
        onRound(game) {
          game.zone.radius = from;
          game.zone.began = game.time;
        },
        tick(game, dt) {
          if (game.live === false) return;
          const k = Math.min(1, (game.time - (game.zone.began ?? 0)) / (o.seconds ?? 90));
          game.zone.radius = from + ((o.to ?? 4) - from) * k;
          const size = Math.round(game.zone.radius * 20) / 10;
          if (Math.abs(size - ring.size[0]) > 0.1) ring.size = [size, 0.1, size];
          for (const p of game.alive) {
            if (game.inZone(p)) continue;
            if (!p.maxHp) p.maxHp = p.hp = 100;
            p.hp = Math.max(0, p.hp - (o.damage ?? 8) * dt);
            if (p.hp <= 0) p.kill(null, 'the zone');
          }
        },
      };
    },

    /** A bot for games that don't bring one: it fights, collects, uses and wanders. */
    brain(o = {}) {
      return {
        bot(game, p) {
          if (game.live === false) return;
          if (game.inZone && !game.inZone(p)) return p.goTo(game.zone.at, { run: true, near: game.zone.radius * 0.6 });
          const foe = p.foes()[0];
          if (p.holding) {
            if (!foe) return;
            // Who still swings at somebody doesn't throw.
            p.attack(null);
            p.lookAt(foe);
            if (p.distance(foe) < 7 && chance(0.3)) p.press('primary');
            else p.goTo(foe, { near: 4 });
            return;
          }
          if (p.weapon && p.ammo !== 0 && foe && (p.weapon.kind === 'gun' || p.distance(foe) < (o.temper ?? 9))) return p.fight(foe);
          const goal = p.nearest(game.things.filter((t) => t.touch && !t.solid && !t.hidden && !t.holder && p.distance(t) > Math.max(0.5, t.size[0] / 2)));
          if (goal) return p.goTo(goal, { run: p.distance(goal) > 5, near: 0.2 });
          const job = p.arrived ? p.nearest(game.things.filter((t) => (t.use || t.carry) && !t.holder && !t.hidden)) : null;
          if (job && chance(0.4)) return p.useThing(job);
          p.wander({ around: [0, 0, 0], radius: 10 });
        },
      };
    },
  };
  /** Weapons that lie around. */
  kits.loot = (o = {}) => {
    const list = o.weapons ?? ['pistol', 'shotgun', 'rifle', 'club', 'sword'];
    const tag = o.tag ?? 'loot';
    const more = (game) => {
      const pos = freePoint(game, o.area, 0.4);
      const w = pick(list);
      const weapon = typeof w === 'string' ? WEAPONS[w] : w;
      const s = weapon.kind === 'gun' ? 1.8 : 1.3;
      if (pos) {
        const t = game.spawn({ model: weapon.model, spin: 0.3, bob: 0.15, ...o.thing, pos, touch: true, solid: false, tag, data: { weapon } });
        t.size = V.scale(t.size, s);
      }
    };
    return {
      start(game) {
        for (let i = 0; i < (o.count ?? 6); i++) more(game);
        game.every(o.every ?? 6, () => {
          if (game.live !== false && game.find(tag).length < (o.count ?? 6)) more(game);
        });
      },
      onTouch(game, { player, thing }) {
        if (thing.tag !== tag || !player.alive || player.isNpc) return;
        if (game.hook('onCollect', { player, thing }) === false) return false;
        // Bots and people keep what they have while it still works.
        if (player.weapon && player.ammo !== 0 && player.weapon.kind === 'gun') return;
        player.give(thing.data.weapon);
        game.sound('reload', player);
        thing.remove();
      },
    };
  };
  Object.assign(globalThis, kits);
  globalThis.__brain = kits.brain();
})();

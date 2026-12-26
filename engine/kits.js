// Kits: rules that many games share, ready to use. They run in the sandbox after prelude.js and use
// only what every game can use, so a game can read them, replace them, or bring its own.
// A kit is an object with the same hooks as a game. Kits come first in every hook; when one returns
// false, the rest is skipped. What they add to `game` is documented in games/forkade.d.ts.
(() => {
  const { V, rand, randInt, chance, pick, shuffle } = globalThis;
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
      let ring;
      let from;
      let drawn = '';
      const out = new Set();
      const of = (game, v, other) => (typeof v === 'function' ? v(game) : v) ?? other;
      const draw = (game) => {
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
          game.zone = { at: o.at ?? [0, 0, 0], radius: from };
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
          game.zone.began = game.time;
          out.clear();
        },
        tick(game, dt) {
          if (game.live === false) return;
          if (o.seconds !== null) {
            const k = Math.min(1, (game.time - (game.zone.began ?? 0)) / (o.seconds ?? 90));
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
              if (t === p || t.ghost || t.hidden || (p.team >= 0 && t.team === p.team && !o.friends)) continue;
              if (far > (o.range ?? 1.8) || Math.abs(d[1]) > 1.3 || (far > 0.4 && (d[0] * dir[0] + d[2] * dir[2]) / far < 0.35)) continue;
              if (!t.hit({ by: p, dir, push: o.push ?? 10, up: o.up ?? 3, stun: o.stun ?? 0.4 })) continue;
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
      const of = (game, v, other) => (typeof v === 'function' ? v(game) : v) ?? other;
      let up = new Map();
      let all = [];
      let next = null;
      let gap = 1;
      const cell = (x, z) => Math.round((x - cx) / w + (n[0] - 1) / 2) + ',' + Math.round((z - cz) / w + (n[1] - 1) / 2);
      const wind = (game) => {
        next = game.time + of(game, o.first, 6);
        gap = of(game, o.every, 1.7);
      };
      const lay = (game) => {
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
              const q = p.pos ?? p;
              return up.get(cell(q[0], q[2])) ?? null;
            },
            drop(t) {
              const at = t && cell(t.pos[0], t.pos[2]);
              if (!t || up.get(at) !== t) return;
              up.delete(at);
              if (o.warn) t.color = o.warn;
              const how = { after: o.after ?? 1.2, fx: o.fx ?? 'dust', depth: o.depth ?? 26 };
              const near = (a, b) => Math.abs(a - b) < w / 2 + 0.4;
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
          wind(game);
        },
        tick(game) {
          if (game.live === false || o.every === null || next === null || game.time < next) return;
          next = game.time + gap;
          gap = Math.max(o.least ?? 0.35, gap * (o.faster ?? 0.985));
          // The outer ones go first, more or less.
          const mix = new Map(game.floor.tiles.map((t) => [t, t.data.far + rand(o.mix ?? w * 1.5)]));
          const t = [...mix.keys()].sort((a, b) => mix.get(b) - mix.get(a))[0];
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
      const at = (x, y, z = 0) => (top ? [x, z, h / 2 - y] : [x, y, z]);
      const show = (game, p) => {
        const d = p.data;
        const now = p.score + '/' + d.lives + '/' + game.state.level;
        if (d.shown === now) return;
        d.shown = now;
        p.hud({
          lines: ['Level ' + game.state.level],
          draw: [
            { kind: 'text', x: 0, y: 7, size: 6, text: String(Math.round(p.score)).padStart(5, '0'), color: '#ffffff', align: 'center' },
            { kind: 'text', x: 0, y: 13.5, size: 3, text: '♥'.repeat(Math.max(0, d.lives)), color: '#ff5d8f', align: 'center' },
          ],
        });
      };
      return {
        setup(game) {
          game.state = { level: 1 };
          game.world({
            ground: { on: false },
            sky: { top: '#05030f', bottom: '#160a2e', stars: true, clouds: false },
            fog: { color: '#0b0618', near: 60, far: 200 },
            air: 'none',
            style: 'pixel',
          });
          const f = 0.4;
          const bar = (x, y, sx, sy) => game.block(at(x, y, 0), top ? [sx, 0.7, sy] : [sx, sy, 2], color, { tag: 'frame' });
          for (const k of [-1, 1]) bar(k * (w / 2 + f / 2), top ? h / 2 : 0, f, h);
          if (top) for (const y of [-f / 2, h + f / 2]) bar(0, y, w + f * 2, f);
          else for (const y of [-f, h]) bar(0, y, w + f * 2, f);
          if (top) game.block([0, -0.5, 0], [w, 0.5, h], '#0e0a22', { pattern: 'grid' });
          else game.block([0, 0, -1.6], [w, h, 0.3], '#0e0a22');
          // The score stands above the frame.
          const far = Math.max(h, w * 0.6) * 1.55;
          const up = h * 0.13;
          for (const p of game.players) {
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
                game.after(0.8, () => game.end({ winners: game.ranking().slice(0, 1), reason: game.players.length > 1 ? 'Game over' : p.score + ' points' }));
            }
            return p.data.lives <= 0;
          };
        },
        tick(game) {
          for (const p of game.players) if (!p.isBot) show(game, p);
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
    /** Every kind comes once before one comes again. */
    let bag = [];
    const lay = (game, weapon, pos, dropped) => {
      const t = game.spawn({ model: weapon.model, spin: 0.3, bob: 0.15, ...o.thing, pos, touch: true, solid: false, tag, data: { weapon, dropped } });
      t.size = V.scale(t.size, weapon.kind === 'gun' ? 1.8 : 1.3);
    };
    const own = (game) => game.find(tag).filter((t) => !t.data.dropped);
    const more = (game) => {
      // Of some free places, the one that is farthest from all the others.
      const old = game.find(tag);
      const far = (p) => Math.min(99, ...old.map((t) => V.flat(t, p)));
      const pos = Array.from({ length: 8 }, () => freePoint(game, o.area, 0.4))
        .filter(Boolean)
        .sort((a, b) => far(b) - far(a))[0];
      if (!pos) return;
      if (!bag.length) bag = shuffle(list);
      const w = bag.pop();
      lay(game, typeof w === 'string' ? WEAPONS[w] : w, pos, false);
    };
    const fill = (game) => {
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
        for (const t of game.find(tag)) t.remove();
        fill(game);
      },
      onDeath(game, { player }) {
        const w = player.weapon;
        if (!o.drop || !w?.model || (w.kind === 'gun' && player.ammo === 0)) return;
        const y = game.floorAt(player.pos[0], player.pos[2]);
        if (y === null) return;
        lay(game, w.kind === 'gun' ? { ...w, ammo: player.ammo } : w, [player.pos[0], y + 0.4, player.pos[2]], true);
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

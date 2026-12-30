import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { readManifest } from '../engine/manifest.ts';
import { randomLook } from '../shared/look.ts';
import { Room } from '../engine/room.ts';
import { playtest } from '../engine/playtest.ts';
import { SolidWorld, makeSolid, newCharState, stepChar } from '../shared/physics.ts';

const GAMES = readdirSync('games').filter((f) => f.endsWith('.ts') && f !== 'forkade.d.ts' && !f.endsWith('lobby.ts'));
const game = (body: string) => `defineGame({ name: 'T', about: 'x', realm: 'plaza', players: { min: 1, max: 4, fill: 3 }, ${body} });`;

describe('built-in games', () => {
  for (const f of GAMES)
    test(f, { timeout: 90_000 }, async () => {
      // One without a fixed end takes long on a busy machine.
      const r = await playtest(readFileSync('games/' + f, 'utf8'), { seed: 5, realMs: 80_000 });
      expect(r.errors).toEqual([]);
      expect(r.ok).toBe(true);
      expect(r.text).toContain('Ended:');
    });
});

test('each built-in game says what it is meant to be', () => {
  const all = readdirSync('games').filter((f) => f.endsWith('.ts') && f !== 'forkade.d.ts');
  expect(all.filter((f) => !/\n {2}story: `\n/.test(readFileSync('games/' + f, 'utf8')))).toEqual([]);
});

describe('the guide', () => {
  const games = [...readFileSync('docs/making-games.md', 'utf8').matchAll(/```js\n(defineGame[\s\S]*?)```/g)].map((m) => m[1]!);
  test('has games', () => expect(games.length).toBeGreaterThan(1));
  for (const code of games)
    test(/name: '(.+?)'/.exec(code)![1]!, { timeout: 60_000 }, async () => {
      const r = await playtest(code, { seed: 3 });
      expect(r.errors).toEqual([]);
      if (code.includes('lobby: true')) return expect(r.text).toContain('A lobby');
      expect(r.text).toContain('Ended:');
      expect(r.text).toMatch(/Scores: .* [1-9]/);
    });
});

describe('sandbox', () => {
  test('sees nothing of the server', async () => {
    const names = ['process', 'require', 'fetch', 'Buffer', 'setTimeout', 'WebSocket', 'Deno'];
    const r = await playtest(
      game(
        `duration: 3, setup() { const seen = ${JSON.stringify(names)}.filter((n) => typeof globalThis[n] !== 'undefined'); if (seen.length) throw new Error('sees ' + seen); }`,
      ),
    );
    expect(r.errors).toEqual([]);
  });
  test('stops an endless loop', { timeout: 20_000 }, async () => {
    const r = await playtest(game('duration: 3, tick() { for (;;); }'));
    expect(r.errors.join()).toContain('took too long');
  });
  test('stops a script that eats memory', { timeout: 20_000 }, async () => {
    const r = await playtest(game("duration: 3, setup() { const a = []; for (;;) a.push('x'.repeat(100000) + a.length); }"));
    expect(r.errors.join()).toMatch(/memory|took too long/);
  });
  test('says where an error is', async () => {
    const r = await playtest("defineGame({\n name: 'T', about: 'x', realm: 'plaza', duration: 3,\n setup() { nope(); },\n});");
    expect(r.errors.join()).toContain('nope');
    expect(r.errors.join()).toMatch(/3/);
  });
});

describe('manifest', () => {
  test('a game without a rating is not for children', async () => {
    expect((await readManifest(game('duration: 5'))).manifest.rating).toBe('12');
    expect((await readManifest(game("rating: 'everyone'"))).manifest.rating).toBe('everyone');
    expect((await readManifest(game("rating: 'all ages'"))).manifest.rating).toBe('12');
    expect((await readManifest(game("scores: 'time'"))).manifest.scores).toBe('time');
    expect((await readManifest(game("scores: 'miles'"))).manifest.scores).toBe('points');
  });
  test('the story is for who works on the game, and not among the facts that every browser gets', async () => {
    const { manifest, story } = await readManifest(game('duration: 5, story: `\n    One.\n\n    Two.\n  `'));
    expect(story).toBe('One.\n\nTwo.');
    expect(JSON.stringify(manifest)).not.toContain('Two.');
    expect((await readManifest(game('duration: 5'))).story).toBe('');
  });
  test('kits bring their settings', async () => {
    const { manifest } = await readManifest(game('duration: 0, use: [rounds({ count: 5, seconds: 40 })]'));
    expect(manifest.settings.rounds?.default).toBe(5);
    expect(manifest.settings.seconds?.default).toBe(40);
  });
});

describe('kits', () => {
  test('a game out of kits alone plays and ends', async () => {
    const r = await playtest(game("rating: 'everyone', duration: 20, use: [collect({ model: 'star', count: 8, area: 9 }), bounds({ radius: 14 })]"), {
      seed: 2,
    });
    expect(r.errors).toEqual([]);
    expect(r.text).toMatch(/Scores: .* [1-9]/);
  });
  test('roles take turns, and a round ends by time', async () => {
    const r = await playtest(
      game(`duration: 0, use: [rounds({ count: 3, seconds: 10, roles: { boss: 1 }, pause: 1 })],
        setup(game) { game.state = { boss: [] }; },
        onRound(game) { const b = game.players.filter((p) => p.role === 'boss'); if (b.length !== 1) throw new Error('bosses: ' + b.length); game.state.boss.push(b[0].id); },
        onRoundEnd(game, { round }) { if (round === 3 && new Set(game.state.boss).size !== 3) throw new Error('the same boss again'); }`),
    );
    expect(r.errors).toEqual([]);
    expect(r.text).toContain('Ended:');
  });
  test('a kit that returns false stops the hook', async () => {
    const r = await playtest(game("duration: 3, use: [{ onX: () => false }], onX() { throw new Error('reached'); }, start(game) { game.hook('onX'); }"));
    expect(r.errors).toEqual([]);
  });
});

describe('freedom', () => {
  test('own models, tones, cameras, drawings and input', async () => {
    const r = await playtest(
      game(`duration: 4, music: 'boss',
        setup(game) {
          game.model('blob', { solid: 'box', parts: [{ shape: 'sphere', at: [0, 0.4, 0], size: [0.8, 0.8, 1], color: '#ffd23f' }] });
          const d = game.spawn({ model: 'blob', pos: [3, 0, 3] });
          if (Math.abs(d.size[1] - 0.8) > 0.01) throw new Error('size ' + d.size);
          game.synth([{ from: 200, to: 400 }], d);
          game.music({ energy: 1 });
          game.hud({ draw: [{ kind: 'text', x: 0, y: 50, text: 'hi' }] });
        },
        start(game) { for (const p of game.players) { p.camera({ at: [0, 9, 9], to: p }); if (typeof p.input.x !== 'number') throw new Error('no input'); } }`),
    );
    expect(r.errors).toEqual([]);
  });
});

describe('the less used parts', () => {
  test('save, sight, floor, explosions, landing and leaving', async () => {
    const r = await playtest(
      game(`duration: 8,
        setup(g) { g.state = { n: {} }; g.spawnPoints = [[0, 0.1, 0], [3, 0.1, 0], [6, 0.1, 0]]; g.block([0, 0, -6], [4, 3, 0.5], '#ffffff');
          g.spawn({ shape: 'box', pos: [0, 0, 0], size: [1, 1, 1], touch: true }); g.spawn({ model: 'ball', pos: [8, 5, 8], loose: true }); },
        start(g) { const [a, b] = g.players; a.save({ best: 7 }); b.score = 5; const n = g.state.n;
          n.saved = a.saved.best === 7; n.wall = !g.canSee([0, 0, -4], [0, 0, -9]); n.open = g.canSee(a, b); n.rank = g.ranking()[0] === b; n.floor = g.floorAt(5, 5) === 0;
          g.after(1, () => { a.maxHp = a.hp = 100; a.teleport([3, 0.1, 3]); g.after(0.3, () => { g.explode([3.5, 0, 3], { radius: 4, push: 9, damage: 20 }); g.after(0.2, () => (n.hurt = a.hp < 100)); }); });
          g.after(2, () => a.teleport([0, 0.1, 0])); g.after(2.5, () => a.teleport([3, 0.1, 3])); g.after(3, () => b.teleport([6, 9, 6])); },
        bot() {}, onTouch(g) { g.state.n.touch = true; }, onLeave(g) { g.state.n.leave = true; }, onLand(g) { g.state.n.land = true; }, onThingLand(g) { g.state.n.thing = true; },
        onTimeUp(g) { console.log(Object.keys(g.state.n).filter((k) => g.state.n[k]).sort().join(' ')); g.end(); }`),
    );
    expect(r.errors).toEqual([]);
    expect(r.text).toContain('floor hurt land leave open rank saved thing touch wall');
  });
});

describe('physics', () => {
  const params = { speed: 4.6, sprint: 7, jump: 8, gravity: 22, grip: 1, frozen: false, height: 1.6 };
  const still = { mx: 0, mz: 0, jump: false, sprint: false };
  test('falls onto a box and stays', () => {
    const w = new SolidWorld();
    w.ground = null;
    w.set(makeSolid(1, 'box', [0, -1, 0], [10, 1, 10], 0));
    const c = newCharState(0, 2, 0);
    for (let i = 0; i < 240; i++) stepChar(c, still, params, w);
    expect(c.y).toBeCloseTo(0, 2);
    expect(c.ground).toBe(true);
  });
  test('walks up a step, but not through a wall', () => {
    const w = new SolidWorld();
    w.set(makeSolid(1, 'box', [0, 0, -3], [4, 0.4, 2], 0));
    w.set(makeSolid(2, 'box', [0, 0, -6], [4, 3, 1], 0));
    const c = newCharState(0, 0, 0);
    let top = 0;
    for (let i = 0; i < 300; i++) {
      stepChar(c, { ...still, mz: -1 }, params, w);
      top = Math.max(top, c.y);
    }
    expect(top).toBeCloseTo(0.4, 1);
    expect(c.z).toBeGreaterThan(-5.5);
  });
  test('who crouches is slow, also with the key for running', () => {
    const far = (o: object) => {
      const c = newCharState(0, 0, 0);
      for (let i = 0; i < 120; i++) stepChar(c, { ...still, mz: -1, ...o }, params, new SolidWorld());
      return -c.z;
    };
    expect(far({ down: true, sprint: true })).toBeLessThan(far({}));
    expect(far({ down: true })).toBeCloseTo(far({}) / 2, 0);
  });
});

describe('people', () => {
  const open = async (extra: string) => {
    const sent: { t: string; scene?: { you: number | null } }[] = [];
    const look = randomLook(() => 0);
    const room = await Room.open({
      code: game(extra),
      match: null,
      settings: {},
      seats: [],
      lobby: true,
      send: (_, m) => void sent.push(m as (typeof sent)[0]),
    } as Parameters<typeof Room.open>[0]);
    room.connect('p', 'Kim', look);
    let s = 1;
    const walk = (n: number, y = sent.findLast((m) => m.t === 'scene')!.scene!.you) => {
      for (let i = 0; i < n; i++) {
        room.message('p', { t: 'in', k: 0, y, i: [0, 1].map(() => ({ s: s++, mx: 1, mz: 0, b: 0, r: 0, p: 0 })) });
        room.tick();
      }
    };
    room.tick();
    return { room, walk, skip: (to: number) => (s = to) };
  };
  test('steps that were meant for the last room do not block the next ones', async () => {
    const { room, walk, skip } = await open('duration: 0');
    const at = room.peek()[0]!.x;
    skip(50_000);
    walk(3, 1);
    expect(room.peek()[0]!.x).toBeCloseTo(at, 1);
    skip(1);
    walk(20);
    expect(room.peek()[0]!.x).toBeGreaterThan(at + 1);
    room.close();
  });
  test('who walks does not stay in a gesture', async () => {
    const { room, walk } = await open('duration: 0');
    const emote = () => [...(room as unknown as { actors: Map<number, { emote: string | null }> }).actors.values()][0]!.emote;
    room.message('p', { t: 'emote', n: 'sit' });
    room.tick();
    expect(emote()).toBe('sit');
    walk(12);
    expect(emote()).toBeNull();
    room.message('p', { t: 'emote', n: 'wave' });
    walk(12);
    expect(emote()).toBe('wave');
    room.close();
  });
});

describe('arcade machines', () => {
  test('a machine is for small games, not for a lobby', async () => {
    const read = async (more: string) => (await readManifest(`defineGame({ name: 'T', about: 'x', realm: 'neon', ${more} });`)).manifest.arcade;
    expect(await read('arcade: true')).toBe(true);
    expect((await readManifest(`defineGame({ name: 'T', about: 'x', realm: 'neon', endless: true, duration: 0 });`)).manifest.endless).toBe(true);
    expect(await read("arcade: true, lobby: true, rating: 'everyone'")).toBe(false);
    expect(await read('')).toBe(false);
  });
  test('it ends when the last life is gone', { timeout: 20_000 }, async () => {
    const r = await playtest(
      `defineGame({ name: 'T', about: 'x', realm: 'neon', arcade: true, players: { min: 1, max: 1, fill: 1 }, duration: 0,
        use: [arcade({ lives: 2 })],
        setup(game) { game.every(1, () => { const p = game.players[0]; p.score += 10; game.lose(p); }); } });`,
    );
    expect(r.errors).toEqual([]);
    expect(r.text).toContain('Ended: 20 points');
  });
});

describe('weapons that lie around', () => {
  const lying = (more: string, body: string) =>
    playtest(
      `defineGame({ name: 'T', about: 'x', realm: 'plaza', players: { min: 2, max: 2, fill: 2 }, duration: 6,
        use: [loot({ count: 10, area: 24, ${more} })], bot() {}, ${body} });`,
    );
  test('each kind is there, and they are not in a heap', async () => {
    const r = await lying(
      '',
      `tick(game) {
        if (game.state.seen) return;
        game.state.seen = true;
        const all = game.find('loot');
        const kinds = new Set(all.map((t) => t.data.weapon.model)).size;
        if (all.length !== 10 || kinds !== 5) throw new Error(all.length + ' of ' + kinds);
        const near = all.filter((t) => all.some((o) => o !== t && V.flat(o, t) < 3)).length;
        if (near) throw new Error(near + ' in a heap');
      }`,
    );
    expect(r.errors).toEqual([]);
  });
  test('one swaps a weapon, or puts it down', async () => {
    const r = await lying(
      'put: true',
      `setup(game) {
        game.after(1, () => {
          const p = game.players[0];
          const is = (what, ok) => { if (!ok) throw new Error(what + ': ' + p.weapon?.model + ' ' + p.ammo); };
          const [a] = game.find('loot').filter((t) => t.data.weapon.model === 'shotgun');
          const [b] = game.find('loot').filter((t) => t.data.weapon.model === 'rifle');
          const mine = () => game.find('loot').filter((t) => t.data.by === p);
          p.give({ ...WEAPONS.fists });
          game.hook('onUse', { player: p, thing: a });
          is('shotgun', p.weapon.model === 'shotgun' && !mine().length);
          p.setAmmo(3);
          is('keeps', game.hook('onTouch', { player: p, thing: b }) === false && p.weapon.model === 'shotgun');
          game.hook('onUse', { player: p, thing: b });
          is('rifle', p.weapon.model === 'rifle' && mine().length === 1 && mine()[0].data.weapon.ammo === 3);
          game.hook('onAction', { player: p, action: 'ability' });
          is('fists', p.weapon && !p.weapon.model && mine().length === 2);
          is('does not take its own', game.hook('onTouch', { player: p, thing: mine()[0] }) === false);
        });
      }`,
    );
    expect(r.errors).toEqual([]);
  });
  test('who dies leaves the weapon with what is left in it', async () => {
    const r = await lying(
      'drop: true',
      `setup(game) {
        game.after(1, () => {
          const p = game.players[0];
          p.give({ ...WEAPONS.rifle, ammo: 7 });
          game.after(0.5, () => p.kill());
          game.after(1, () => {
            const t = game.find('loot').find((x) => x.data.dropped);
            if (t?.data.weapon.ammo !== 7) throw new Error('nothing there');
          });
        });
      }`,
    );
    expect(r.errors).toEqual([]);
  });
});

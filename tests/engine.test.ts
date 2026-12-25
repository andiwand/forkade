import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { readManifest } from '../engine/manifest.ts';
import { playtest } from '../engine/playtest.ts';
import { SolidWorld, makeSolid, newCharState, stepChar } from '../shared/physics.ts';

const GAMES = readdirSync('games').filter((f) => f.endsWith('.js') && f !== 'lobby.js');
const game = (body: string) => `defineGame({ name: 'T', about: 'x', realm: 'plaza', players: { min: 1, max: 4, fill: 3 }, ${body} });`;

describe('built-in games', () => {
  for (const f of GAMES)
    test(f, { timeout: 90_000 }, async () => {
      const r = await playtest(readFileSync('games/' + f, 'utf8'), { seed: 5 });
      expect(r.errors).toEqual([]);
      expect(r.ok).toBe(true);
      expect(r.text).toContain('Ended:');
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
    expect(r.ok).toBe(false);
  });
  test('stops a script that eats memory', { timeout: 20_000 }, async () => {
    const r = await playtest(game("duration: 3, setup() { const a = []; for (;;) a.push('x'.repeat(100000) + a.length); }"));
    expect(r.ok).toBe(false);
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
          game.model('duck', { solid: 'box', parts: [{ shape: 'sphere', at: [0, 0.4, 0], size: [0.8, 0.8, 1], color: '#ffd23f' }] });
          const d = game.spawn({ model: 'duck', pos: [3, 0, 3] });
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
});

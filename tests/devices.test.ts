import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { DEVICES, acts, fits, idle, touchButtons } from '../shared/devices.ts';
import { readManifest } from '../engine/manifest.ts';

const c = (key: string, label = 'Do it') => ({ key, label });

describe('devices', () => {
  test('keys are understood the way people write them', () => {
    expect(acts('Right click')).toEqual(['secondary']);
    expect(acts('Hold E')).toEqual(['use']);
    expect(acts('1 2 3 4')).toEqual(['1', '2', '3', '4']);
    expect(acts('Wheel')).toEqual(['pick']);
    expect(acts('A D')).toEqual(['move']);
    expect(acts('Walk over it')).toEqual([]);
    expect(acts('constructor')).toEqual([]);
  });

  test('the guess, and what a game says itself', () => {
    expect(fits('third', [c('Click', 'Shoove')], null)).toEqual({ phone: 'good', tablet: 'good', laptop: 'good', pc: 'good', gamepad: 'good' });
    expect(fits('third', [c('Click', 'Shoot')], null)).toMatchObject({ phone: 'ok', laptop: 'ok', pc: 'good', gamepad: 'ok' });
    expect(fits('top', [c('Click', 'Shoot')], null).tablet).toBe('good');
    // Only known words for known devices count.
    expect(fits('third', [], { phone: 'hard', pc: '<b>', toaster: 'good', tablet: { toString: () => 'hard' } })).toEqual({
      ...{ phone: 'hard', tablet: 'good', laptop: 'good', pc: 'good', gamepad: 'good' },
    });
  });

  test('every key of a game has a button', () => {
    const list = (camera: 'third' | 'top', controls: { key: string; label: string }[], gun = false, slots = false) =>
      touchButtons(camera, controls, { gun, slots }).map((b) => b.act + ':' + b.text);
    expect(list('third', [c('Click', 'Fire your bullet'), c('Right click', 'Shove: the enemy drops it'), c('Hold E', 'Row')], true)).toEqual([
      ...['primary:Fire', 'jump:Jump', 'secondary:Shove', 'reload:Reload'],
    ]);
    expect(list('top', [c('Drag', 'Lay belts'), c('Click', 'Lay one'), c('R', 'Turn')])).toEqual(['reload:Turn']);
    expect(list('third', [c('1 2', 'All, head')])).toEqual(['jump:Jump', '1:All', '2:head']);
    expect(list('third', [c('1 2', 'All, head')], false, true)).toEqual(['jump:Jump']);
    // Where nobody can jump, only what the game itself does with the key.
    const still = (key: string) => touchButtons('third', [c(key, 'Roar')], { gun: false, slots: false, jump: false }).map((b) => b.act);
    expect(still('Click')).toEqual(['primary']);
    expect(still('Space')).toEqual(['jump']);
  });

  test('a button that does nothing right now says why', () => {
    const controls = [c('E', 'Doors, computer'), c('Click', 'Kick'), c('Q', 'Heal')];
    expect(idle(controls, {}, { near: true, ammo: null })).toEqual({});
    expect(idle(controls, {}, { near: false, ammo: 0 })).toEqual({ use: 'Get closer first: doors, computer', primary: 'Empty! No shots left' });
    const slots = [
      { ...c('Q', 'Heal'), active: false },
      { ...c('Click', 'Carrots'), active: false, count: 0 },
      { ...c('1', 'Axe'), active: false },
      c('R', 'Turn'),
    ];
    expect(idle([], { slots }, { near: false, ammo: null })).toEqual({ ability: 'Not ready yet', primary: 'You have none left' });
    // What the game says itself comes first.
    expect(idle([], { slots, off: { Q: 'Only the king' } }, { near: false, ammo: null }).ability).toBe('Only the king');
  });

  test('all built-in games can be played by touch', () => {
    for (const f of readdirSync('games').filter((f) => f.endsWith('.ts') && f !== 'forkade.d.ts')) {
      const controls = /controls: \[([\s\S]*?)\],\n/.exec(readFileSync('games/' + f, 'utf8'))![1]!;
      const keys = [...controls.matchAll(/key: '([^']+)'/g)].map((m) => m[1]!);
      expect(keys.length, f).toBeGreaterThan(0);
      for (const k of keys) if (!/^Walk/.test(k)) expect(acts(k), f + ' ' + k).not.toEqual([]);
    }
  });

  test('the field goes through the engine and gets checked', async () => {
    const { manifest } = await readManifest(
      "defineGame({ name: 'T', about: 'x', realm: 'plaza', duration: 2, controls: [{ key: 'Click', label: 'Shoot' }], devices: { phone: 'hard', pc: 5 } });",
    );
    expect(Object.keys(manifest.devices)).toEqual([...DEVICES]);
    expect(manifest.devices).toMatchObject({ phone: 'hard', pc: 'good', gamepad: 'ok' });
  });
});

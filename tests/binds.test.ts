import { describe, expect, test } from 'vitest';
import { ACTIONS, bind, choose, keyOf, normal, readBinds, rename } from '../web/src/game/binds.ts';

const X = { code: 'KeyX', name: 'X' };

describe('keys of one’s own', () => {
  test('a chosen key does what the normal one did, and that one does nothing', () => {
    const b = bind({}, 'KeyE', X);
    expect(normal(b, 'KeyX', 'x')).toEqual({ code: 'KeyE', letter: 'e' });
    expect(normal(b, 'KeyE', 'e').code).toBe('');
    expect(normal(b, 'ArrowUp').code).toBe('ArrowUp');
    expect(normal({}, 'KeyR', 'r')).toEqual({ code: 'KeyR', letter: 'r' });
    expect(normal(bind({}, 'KeyR', X), 'KeyR', 'r')).toEqual({ code: '', letter: '' });
  });

  test('a key that is taken changes places, so no action is without one', () => {
    let b = bind({}, 'KeyC', { code: 'KeyF', name: 'F' });
    expect(keyOf(b, 'KeyF').name).toBe('C');
    b = bind(b, 'KeyE', { code: 'KeyF', name: 'F' });
    expect(new Set(ACTIONS.map((a) => keyOf(b, a.code).code)).size).toBe(ACTIONS.length);
    // Back on the normal keys, nothing is left to keep.
    expect(bind(bind({}, 'KeyE', X), 'KeyE', { code: 'KeyE', name: 'E' })).toEqual({});
  });

  test('keys of the menus and of the browser are not for choosing', () => {
    expect(choose({ code: 'KeyT', key: 't' })).toContain('chat');
    for (const code of ['Escape', 'Enter', 'Tab', 'ControlLeft', 'MetaLeft', 'Digit1', 'F5']) expect(typeof choose({ code, key: code })).toBe('string');
    expect(choose({ code: 'Slash', key: '-' })).toEqual({ code: 'Slash', name: '-' });
  });

  test('games show the keys that somebody has', () => {
    const b = bind(bind({}, 'KeyE', X), 'KeyW', { code: 'ArrowUp', name: '↑' });
    expect(rename('Hold E', b)).toBe('Hold X');
    expect(rename('W A S D', b)).toBe('↑ A S D');
    expect(rename('Click', b)).toBe('Click');
    expect(rename('Walk', b)).toBe('Walk');
  });

  test('who had something on the key for looking around keeps it', () => {
    const b = readBinds('{"KeyE":{"code":"KeyV","name":"V"},"KeyQ":{"code":"KeyE","name":"E"}}');
    expect(keyOf(b, 'KeyE').code).toBe('KeyV');
    expect(keyOf(b, 'KeyQ').code).toBe('KeyE');
    expect(keyOf(b, 'KeyV').code).toBe('KeyQ');
  });

  test('what the browser kept is not trusted', () => {
    const b = bind({}, 'KeyE', X);
    expect(readBinds(JSON.stringify(b))).toEqual(b);
    for (const t of [null, 'no', 'null', '[]', '{"KeyE":5}', '{"KeyE":{"code":"Escape","name":"x"}}', '{"KeyE":{"code":"KeyW","name":"W"}}'])
      expect(readBinds(t)).toEqual({});
  });
});

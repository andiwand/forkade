// What spectators get to know: nicknames, and nothing about the accounts.
import { expect, test } from 'vitest';
import { Nicknames } from '../server/watch.ts';

const names = () => {
  const n = new Nicknames();
  n.meet([
    { id: 'u1', name: 'Anna' },
    { id: 'u2', name: 'Anna-Lena' },
    { id: 'u3', name: 'Dr. X' },
    { id: 'u4', name: 'Örs' },
    { id: 'u5', name: 'box' },
  ]);
  return n;
};
const hide = (n: Nicknames, v: unknown) => JSON.parse(n.hide(JSON.stringify(v)));

test('a name is hidden wherever a script writes it', () => {
  const n = names();
  const [anna, lena, x, ors] = ['u1', 'u2', 'u3', 'u4'].map((id) => n.of(id));
  expect(new Set([anna, lena, x, ors]).size).toBe(4);
  expect(hide(n, { hud: { lines: ['ANNA beats Anna-Lena', "Anna's turn\nÖrs: 3", 'dr. x!'] } })).toEqual({
    hud: { lines: [anna + ' beats ' + lena, anna + "'s turn\n" + ors + ': 3', x + '!'] },
  });
  expect(hide(n, { t: 's', a: { 3: { name: 'Anna (bot)', look: { hat: 'cap' } } } }).a[3].name).toBe(anna + ' (bot)');
  // Also right after a line break, where the text of the message has a letter before it.
  expect(hide(n, { text: 'a\nAnna' }).text).toBe('a\n' + anna);
});
test('other words stay, and so does what the engine needs', () => {
  const n = names();
  const m = { t: 's', e: { 1: { shape: 'box', model: 'box', label: 'Annabel, Örsted and boxes' } } };
  expect(hide(n, m)).toEqual(m);
});
test('no ids of accounts', () => {
  const n = names();
  expect(hide(n, { top: { scores: [{ name: 'Bot', pid: 'u1' }] } }).top.scores[0].pid).toBe(null);
  // Also for whoever has no nickname yet.
  expect(n.hide('{"pid":"u99"}')).toBe('{"pid":null}');
});
test('who comes later gets a nickname, and the others keep theirs', () => {
  const n = names();
  const old = n.of('u1');
  n.meet([{ id: 'u6', name: 'Zoe' }]);
  expect(hide(n, { text: 'Zoe and Anna' }).text).toBe(n.of('u6') + ' and ' + old);
});
test('there are nicknames for everybody', () => {
  const n = new Nicknames();
  expect(new Set(Array.from({ length: 300 }, (_, i) => n.of('u' + i))).size).toBe(300);
});

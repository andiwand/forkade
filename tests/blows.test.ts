// One's own weapon answers in the browser before the server has heard of it. Both have to agree on when it strikes.
import { expect, test } from 'vitest';
import { Room } from '../engine/room.ts';
import { Raw } from '../engine/view.ts';
import { DEFAULT_LOOK } from '../shared/look.ts';
import { BTN, type GameEvent, type MeState, type ServerMsg } from '../shared/protocol.ts';
import { Blows } from '../web/src/game/blows.ts';

const game = (give: string) => `defineGame({
  name: 'T', about: 'x', realm: 'plaza', players: { min: 1, max: 4 }, duration: 600, countdown: false,
  start(game) { for (const p of game.players) p.give(${give}); },
  onAction(game, { player, action }) { if (action === 'freeze') { player.frozen = true; game.after(0.5, () => (player.frozen = false)); } },
});`;

/** Plays with a delay of so many ticks each way. presses: whether the button is down in this step. */
async function play(give: string, steps: number, late: number, down: (step: number) => boolean, at: (step: number) => string | null = () => null) {
  let me = null as MeState | null;
  const mail: { due: number; m: Extract<ServerMsg, { t: 's' }> }[] = [];
  let tick = 0;
  const room = await Room.open({
    code: game(give),
    match: 't',
    settings: {},
    seed: 3,
    seats: ['a', 'b'].map((pid) => ({ pid, name: pid, look: DEFAULT_LOOK })),
    send: (pid, m) => {
      const s = JSON.parse(m instanceof Raw ? m.json : JSON.stringify(m)) as ServerMsg;
      if (pid === 'a' && s.t === 's') mail.push({ due: tick + late, m: s });
    },
  });
  for (const pid of ['a', 'b']) room.connect(pid, pid, DEFAULT_LOOK, {});
  for (let i = 0; i < 140 && room.phase === 'countdown'; i++) room.tick();
  const blows = new Blows();
  const sent: { due: number; f: () => void }[] = [];
  const out = { early: 0, told: 0, late: 0, wrong: 0 };
  let open = 0;
  for (let s = 1; s <= steps; s++) {
    const b = down(s) ? BTN.primary : 0;
    if (blows.step(b, me?.blow, me?.ammo ?? null)) {
      out.early++;
      open++;
    }
    sent.push({ due: tick + late, f: () => room.message('a', { t: 'in', i: [{ s, mx: 0, mz: 0, b, r: 0, p: 0 }], k: 0 }) });
    const n = at(s);
    if (n) sent.push({ due: tick + late, f: () => room.message('a', { t: 'act', n }) });
    if (s % 2) continue;
    while (sent[0] && sent[0].due <= tick) sent.shift()!.f();
    room.tick();
    tick++;
    while (mail[0] && mail[0].due <= tick) {
      const { m } = mail.shift()!;
      if (m.me) me = m.me;
      for (const e of (m.ev ?? []) as GameEvent[]) {
        if (e.e !== 'swing' || !e.own) continue;
        out.told++;
        if (blows.told(s - me!.ack)) open--;
        else out.late++;
      }
    }
  }
  room.close();
  out.wrong = open;
  return out;
}
const dice = (seed: number) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
/** Presses of all lengths, as somebody makes them who is in a hurry. */
const hurry = (seed: number, least = 2) => {
  const rnd = dice(seed);
  const all: boolean[] = [];
  for (let on = false; all.length < 6000; on = !on) for (let n = least + Math.floor(rnd() * 24); n > 0; n--) all.push(on);
  return (s: number) => s > 60 && s < 5400 && all[s]!;
};

for (const late of [0, 3, 6])
  test(
    'the browser strikes when the server does, ' + late + ' ticks away',
    async () => {
      for (const w of [
        "'axe'",
        "'club'",
        "'sword'",
        "'fists'",
        "{ kind: 'gun', model: 'rifle', cooldown: 0.12, auto: true }",
        "{ kind: 'gun', model: 'pistol', cooldown: 0.4 }",
      ]) {
        const r = await play(w, 5700, late, hurry(7));
        expect(r.told, w).toBeGreaterThan(50);
        // It is only silent when it is close, and nearly never strikes where the server does not.
        expect(r.early / r.told, w + JSON.stringify(r)).toBeGreaterThan(0.6);
        expect(r.wrong, w + JSON.stringify(r)).toBe(0);
      }
    },
    60000,
  );

test('what one throws leaves the hand when the button goes up', async () => {
  const r = await play("{ kind: 'bow', model: 'bun', cooldown: 0.6 }", 5700, 3, hurry(5, 3));
  expect(r.told).toBeGreaterThan(50);
  expect(r.early).toBe(r.told);
});

test('without ammunition, or frozen, nothing happens before the server says so', async () => {
  const few = await play("{ kind: 'gun', model: 'pistol', cooldown: 0.2, ammo: 5 }", 3000, 4, (s) => s > 60 && s % 40 < 10);
  expect(few).toMatchObject({ early: 5, told: 5, wrong: 0 });
  const ice = await play(
    "'axe'",
    3000,
    0,
    (s) => s > 60 && s % 40 < 4,
    (s) => (s % 300 === 0 ? 'freeze' : null),
  );
  expect(ice.wrong).toBeLessThanOrEqual(3);
});

test('who presses once in a while sees every strike at once', async () => {
  for (const w of ["'axe'", "'sword'", "{ kind: 'gun', model: 'pistol', cooldown: 0.4 }"]) {
    const r = await play(w, 3000, 5, (s) => s > 60 && s < 2800 && s % 70 < 8);
    expect(r.told, w).toBeGreaterThan(30);
    expect(r, w).toMatchObject({ early: r.told, late: 0, wrong: 0 });
  }
});

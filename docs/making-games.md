# Make a game

A Forkade game is one TypeScript file that calls `defineGame({ ... })` once. Your file holds the rules.
The engine does the rest: movement, physics, collisions, the camera, networking, drawing, sounds, bots,
names, scores, the countdown and the results.

This page shows how to start, how a game is built, and what you can rely on today. The full list of
names is in [`games/forkade.d.ts`](../games/forkade.d.ts). That file is the contract: what is not in it
does not exist for a game.

## The smallest game

```js
defineGame({
  name: 'Star Rush',
  about: 'Touch the most stars.',
  realm: 'plaza',
  rating: 'everyone',
  players: { max: 8, fill: 6 },
  duration: 60,
  use: [collect({ model: 'star', count: 8, area: 12 }), bounds({ radius: 20 })],
  setup() {},
});
```

It has a world, bots, points, a timer and a winner. `collect` and `bounds` are *kits*: rules that many
games share.

## TypeScript, or not

The types are there for you and your editor. The server takes them out before a script runs, so nothing on it checks
them, and a game in plain JavaScript works just as well. Types from the API, such as `Game`, `Player`, `Thing`,
`Pos` (three numbers that you get) and `Point` (any list of numbers that you give), are known everywhere:

```ts
  crown(game: Game, player: Player) { … },
```

The hooks of `defineGame` know their types without a word from you. What only TypeScript can do when it runs does not
work: `enum`, `namespace` and `<Type>value` (write `value as Type`). `npm run check` checks the games in `games/`.

## Where to write it

**In the browser.** Open a game, press *Code*, change it and save, or fork it. The editor knows the
whole API and completes it while you type. In the lobby, the computer has *Write code* for a new game.
Or tell the computer what you want and let Claude write it; that needs a Claude API key on the server.

**Beside the running game.** *Play it here* puts the match next to its code, with bots. Change something and press *Run*: the
match goes on from the same moment with the new code. Stop the time, go back to any moment and play on from there. *Console* shows
`console.log` and every mistake with its line, also those from real matches. *State* shows `game.state` and the `data` of the players.
*Line by line* shows what the script did in one step, with the values. Click to the left of a line number, and the match stops when it gets there.
*Build* stops the time at the beginning and lets you build the world by hand: drag things, turn, lift and size them with the handles, copy
them, and take new ones from the list below. The script changes with it. Where a thing has its place written down as numbers, those numbers
change. A thing that comes out of a loop gets an entry in the list `handmade` of the game, and so does a new one:

```js
handmade: [
  { was: 'streetlamp 4 0 8.5', pos: [6, 0, 8.5] }, // the one that the script puts there stands here
  { was: 'bench -9.4 0 -9', gone: true },
  { model: 'tree', pos: [2, 0, 3] }, // a new one
],
```

What the game places by chance stands somewhere else in each match, so it can't be moved by hand.
Under *Claude* you say what should be different, and it changes the same text while you play and type. Nothing is saved
until you save it.

**In a file.** Put it in `games/` and let bots play it:

```sh
npm run playtest -- games/my-game.ts            # a whole match, in a few seconds
npm run playtest -- games/my-game.ts 4 60 7     # 4 bots, 60 seconds, random seed 7
```

The report says whether the match ended, who scored, what happened how often, which bots hardly moved,
and every error with its line. Start the server with `npm run dev` to play it yourself: files in
`games/` are copied into the library when the server starts.

Saving in the browser runs the same playtest. A game with an error is not saved.

## A game step by step

This is a complete game with a rule of its own.

```js
defineGame({
  name: 'Hot Potato',
  about: 'One of you has the potato. Run into somebody to get rid of it before it goes off.',
  realm: 'plaza',
  rating: 'everyone',
  players: { min: 1, max: 8, fill: 6 },
  use: [rounds({ count: 3, last: true, points: 3 }), bounds({ radius: 12 })],
  settings: {
    fuse: { type: 'number', label: 'Seconds until it goes off', default: 10, min: 5, max: 30, step: 1 },
  },
  controls: [{ key: 'Run into somebody', label: 'Pass the potato' }],

  // Builds the world, once.
  setup(game) {
    game.spawnPoints = V.ring(8, 8, 0.1);
    game.scatter(['crate', 'barrel', 'plant'], 10, { radius: 10, inner: 3, gap: 2.5 });
  },

  // From the rounds kit: everybody is alive and in place again.
  onRound(game) {
    game.hud({ objective: 'Stay away from the potato' });
    this.light(game, pick(game.alive));
  },

  // Helpers of your own are fine.
  light(game, player) {
    game.state.bang = game.time + game.settings.fuse;
    this.pass(game, player);
  },
  pass(game, player) {
    for (const p of game.players) {
      p.glow = p === player ? '#ff5d5d' : null;
      p.speed = p === player ? 1.15 : 1;
    }
    game.state.holder = player;
    game.state.since = game.time;
    player.tip('You have the potato! Run into somebody.');
    game.sound('pop', player);
  },

  onBump(game, { player, other }) {
    const { holder, since } = game.state;
    if (game.live && player === holder && other.alive && game.time - since > 0.6) this.pass(game, other);
  },

  // 30 times a second.
  tick(game) {
    const { holder, bang } = game.state;
    if (!game.live || !holder || game.time < bang) return;
    game.state.holder = null;
    game.fx('explosion', holder, { sound: 'explosion' });
    game.feed(holder.name + ' kept the potato');
    holder.kill();
    game.inRound.after(1.5, () => {
      if (game.alive.length > 1) this.light(game, pick(game.alive));
    });
  },

  // 5 times a second for each bot.
  bot(game, bot) {
    const { holder } = game.state;
    if (bot === holder) bot.goTo(bot.foes()[0] ?? [0, 0, 0], { run: true, near: 0 });
    else if (holder && bot.distance(holder) < 5) bot.flee(holder, { run: true });
    else bot.wander({ radius: 9 });
  },
});
```

What it shows:

1. **The facts** come first: name, realm, players, settings. The host changes `settings` before the
   match, and you read them from `game.settings`.
2. **`setup`** builds the place. Set `game.spawnPoints` there.
3. **Hooks** such as `onRound` and `onBump` say what happened. You answer by changing things:
   `player.speed = 1.15`, `thing.color = '#ff0000'`, `player.kill()`. The engine sends it to everybody.
4. **`game.state`** and `player.data` are for your own notes.
5. **`bot`** gives orders, not steps. `goTo`, `flee`, `useThing` and `fight` find their own way.
   Without this hook the engine plays for the bots: they fight, run to things with `touch`, use things
   and wander.

## The story

Before the code, write down what the game is meant to be, in the field `story` under `about`:

```ts
  story: `
    You stand in a circle, and one of you holds a potato that is about to go off.
    Aim: don't be the one who has it. The last one left wins the round.

    1. Somebody gets the potato, and everybody runs.
    2. Whoever has it is a little faster, and passes it on by running into somebody.
    3. It ticks faster and faster, and whoever has it at the end is out.

    Tense: run away from everybody, or stay close to people to get rid of it?
    The end: one is left. Who is out waits for the rest of a short round.
    Never: a potato that goes off right after it was passed on.
  `,
```

Ten to twenty plain lines are enough: who one is and wants what, how it goes, what makes it tense, how it ends, and what must
never happen. It is for people and for Claude when they work on the game. Players don't see it, though everybody who may read the code does.

When a rule changes, change the story first and then the code. Nothing can test whether a story is true, but the playtest shows it
again under its report, so read the two together. Leave out numbers that stand in the code: they are what gets out of date first.

## The basics

- `V` does the sums with places and directions: `V.go(p, p.turn, 2)` is two metres in front of somebody,
  `V.bend(a, b)` how far one has to turn, `V.lean(turn, 20)` the tilt of something that leans that way,
  `V.at(p)` the floor below somebody, and `V.from(car, car.turn, [1, 0, 2])` a place as seen from the car.
- `best(list, (one) => …)` is the one of a list that is worth most, and `player.point(place)` shows an arrow over it
  to this player alone.
- `game.world({ sun: {...}, fog: {...}, fade: 20 })` lets the light go over in 20 seconds: a sunset in one call.
- `game.world({ wind: [4, 0, 1] })` carries leaves, snow and dust along. What it does to the game is up to you.
- `const land = game.grey({ size: [80, 60] })` takes the colour out of the world. `land.paint(p, 2)` brings it back in soft
  patches around somebody, `land.wash(place, 3)` takes it away again, and `land.share()` says how much is done.
- `game.slow(0.3, 2)` is slow motion for everybody, for 2 seconds on the clock on the wall: the goal that decides, or the last one
  who falls. `game.time`, timers and the `dt` of `tick` run slower with it, so a game needs nothing else. With the kit,
  `rounds({ last: true, slow: true })` shows the end of each round that way.
- Units are metres, seconds and degrees. A position is `[x, y, z]` with y up, and means the middle of
  the *bottom* of a thing. Turn 0 looks to -z.
- A character is 1.6 m tall. In most realms it walks 4.6 m/s and jumps about 1.5 m high.
- Colours are `'#rrggbb'` and nothing else.
- Set a position as a whole: `thing.pos = [1, 0, 2]`. Changing `thing.pos[0]` does nothing.
- `onTouch` needs a thing with `touch: true`; `onUse` needs one with `use: 'Text of the prompt'`.
- There is no `import`, no network, no page and no `setTimeout`. Use `game.after` and `game.every`.

### Realms

A realm is a world of its own: the look, the light, the music, how one moves, how the picture is drawn,
and what the characters are there. `game.world({ ... })` changes any of it. `costume: 'robot'` in
`defineGame` puts everybody into other clothes, and `costume: 'own'` leaves them as they are. Faces and
colours always stay, so friends know each other.

The drawing styles are `soft`, `ink` (a comic), `paint` (a painting), `grid` (shining edges) and `pixel`
(an old console). Take another one with `game.world({ style: 'pixel' })`. Players can turn them off, so no
rule may depend on them.

| Realm | What it is | Costume, style | Good to know |
| --- | --- | --- | --- |
| `arcade` | the lobby's dusk, grass | own, soft | |
| `manor` | posh, above the clouds | guest, paint | no ground: build a floor, falling is deadly |
| `plaza` | a sunny town | own, soft | one walks slower |
| `gallery` | a bright studio | own, soft | |
| `nightwood` | a dark forest | ranger, ink | needs lights |
| `neon` | a rooftop at night | robot, grid | faster, and glow looks great |
| `toyfactory` | seen from above | worker, pixel | `player.cursor` is the floor under the mouse |
| `north` | a ship at sea | viking, ink | no ground, water at y = -1.1 |
| `canyon` | warm rock and dust | racer, ink | flat and wide |
| `lagoon` | small islands in bright water | pilot, soft | no ground, water at y = -0.6 |
| `moon` | grey dust under the stars | astronaut, soft | one jumps 2.5 m high and is in the air for long |
| `candy` | hills of cake and sprinkles | baker, soft | |
| `castle` | a green hill for walls and towers | knight, paint | |
| `reef` | the floor of a warm sea | diver, soft | one jumps high and sinks slowly, and sees less far |

### Kits

| Kit | What it does |
| --- | --- |
| `rounds` | rounds with a banner, a pause, points, roles in turn, and the end of the match |
| `credit` | points and a line of text for who knocked somebody out, also by a shove over the edge |
| `shove` | everybody can push who stands in front of them |
| `floor` | tiles that fall apart from the outside, with what stands on them |
| `collect` | things to run over that come back |
| `loot` | weapons that lie around, far from each other, and E swaps them; with `drop: true` who dies leaves one, with `put: true` Q puts it down |
| `arcade` | the screen of an old arcade machine: a frame, a still camera, a big score and lives |
| `archery` | arrows that fly in a curve, targets with rings, and arrows that stay where they hit |
| `zone` | a circle that hurts outside; it shrinks, or your game moves it |
| `race` | a cup of races: the road, laps, places, points, a map, and the way back for who is lost |
| `jumping` | after `race`, for horses: fences, perfect jumps in a row, and carrots to spur with |
| `rescue` | nobody is out: `game.fall(player)` makes somebody sit down until a friend helps or some time has passed |
| `parachutes` | a parachute over everybody who glides, or who falls from high up |
| `lobby` | what a lobby needs: panels that open, doors that follow the list of games, and the way back for who falls |
| `football` | a field with two goals, a ball that stays in it, and a board that counts |
| `felling` | `game.topple`, a tree or a mast that falls over, step by step, `game.stump` for the notch in it, and `game.woodSound` for the axe |
| `cars` | cars for a whole crew: one steers, the others stand on it with their hands free. `car.wheel(player)` takes the wheel, and a person gets it from a bot by themselves. `game.streets` finds the way for bots, and `route.next(from, far)` is the corner that comes next |
| `horses` | horses to ride, that go home when one leaves them |
| `pets` | animals that walk around and come along, and the own pets of the people |
| `bounds` | an invisible fence; with `high: 1.7` what is thrown flies over it |

A kit only uses the public API. When one is in your way, leave it out and write the rule yourself, or
read [`engine/script/kits.ts`](../engine/script/kits.ts) and take what you need. An object with hooks is a kit too.

### Small helpers

Things that nearly every game needs, so you don't write them again:

| Instead of | Use |
| --- | --- |
| a time in `player.data` for what one may do every 2 s | `if (!player.ready('dash', 2)) return;` and `player.wait('dash')` |
| `push`, `stun`, a sound and `damage` in a row | `player.hit({ by, push: 9, stun: 0.5 })`, which asks `onHit` and counts for `credit` |
| shaking, falling and removing a thing with timers | `thing.collapse({ after: 1 })` |
| moving five things with the same numbers | `game.spawn({ on: other, ... })` makes a part that goes along |
| looking where the ball has gone | `stay: 20` brings a loose thing back |
| filling up a gun | `reload: 5` in the weapon |
| `player.hud` in every place where something changes | the hook `hud(game, player)`, which returns what is to be seen |
| `if (game.live)` in a timer | `game.inRound.after(5, ...)`, which ends with the round |
| a loop that removes things with a tag | `game.clear('crate')` |
| bots that all run to the same thing | `bot.claim(list)` |
| sparks, a ring, dust, a sound and a shake for a strong blow | `game.impact(place, { size: 2 })` |
| discs in other greens all over the lawn | `game.patches({ size: [60, 40], colors: [...] })` |
| a sound right after an effect at the same place | `game.fx('dust', thing, { sound: 'punch' })` |
| a bot that looks at somebody and then presses | `bot.press('primary', foe)` |
| a flag for the last half minute, with a banner and a bell | `game.finale(30, { text: 'Double points' }, () => …)` |
| who stands in front of a blow, and the nearest first | `player.within(list, { far: 2.5, wide: 0.3 })` |
| the curve of something that is thrown | `V.lob(from, to, secs)` for its speed, `V.flown(from, speed, t)` for where it is |
| adding up a team that may be smaller | `game.teamScore(0)`, which gives a smaller team as much more as it has fewer players |
| a load on the back that turns who carries it | `thing.attach(player, at, { turns: false })` |
| a crowd that walks through things and itself | `V.around(to, thing, 1)`, the place beside it, before `moveTo` |
| long lists of `{ shape, at, size, color }` | `const { ball, cyl, box } = PART`, and `game.models({ name: [size, ...parts] })` |
| moving the legs of a monster, or shaking it when it is hit | `limb: 'leg'` on its parts, and `foe.act('hurt')`. See [Monsters](#monsters) |
| each eye and wheel of a model twice | `both: true` in a part of `game.model` puts it at x and at -x |
| a gesture for who works at something | `emote: 'hammer'` next to `use` and `hold` |

### Teams

`modes: ['alone', 'teams']` lets the host choose, and the first is the usual one. `'together'` is for everybody against the world. Without teams `game.teams` is empty. Many games need
nothing else for it, when they

- give points to players: the points of a team count together, and bots make the teams the same size,
- ask `player.foes()` for whom to go after, and `player.mate(other)` where somebody of the own team is no target,
- use `player.hit()`, weapons, throwing or the kits, which leave the own team alone,
- take names and colours from `game.teams`. A game night can have its own teams.

### Monsters

A model of your own is alive as soon as some of its parts have a `limb`. Nothing else has to be done for it: it walks as fast as
the thing goes, breathes, blinks and swings its arms.

```js
const { ball } = PART;
game.model('grump', {
  parts: [
    ball([0, 0.6, 0], [0.9, 0.9, 0.8], 'A'),
    ball([0.17, 0.7, -0.36], [0.2, 0.24, 0.1], '#ffffff', { both: true, limb: 'eye' }),
    ball([0.5, 0.6, -0.1], [0.16, 0.44, 0.16], 'A', { turn: [0, 0, 24], both: true, limb: 'arm' }),
    ball([0.2, 0.1, -0.05], [0.24, 0.18, 0.36], '#5d4a3a', { both: true, limb: 'leg' }),
  ],
});
```

With a `wing` it flies, on a `foot` it crawls like a snail, with only a `tail` it swims, and without any of them it hops. Say what
happens to it with `act`: `foe.act('wind', 0.6)` before a blow, so that people can get away, then `foe.act('strike')`, `foe.act('hurt')`
when it is hit, and `foe.act('fall').remove(0.7)` at the end.

### Fights

What somebody does should be seen, not only its result. For each blow, shot and ability take three things together:

- the body: `player.act('strike')`, `'slam'`, `'spin'`, `'cast'` or `'thrust'`. Whoever loses health flinches by itself
- the effect: `game.fx('slash', at, { to, size })` for a blade, `'ring'` for a wave on the ground, `'pillar'` for what heals or makes
  stronger, `'charge'` before something big, and `'sparks'` where it hits
- `trail: color` on everything that flies. When it hits, set its `pos` to that place before you `remove` it, so that it is seen to arrive

Let people aim by themselves. Only where `player.input.touch` is true, on a touch screen, aiming is hard: help them there.

### Ships, trains and carousels

A solid thing that glides is a floor like any other. Whoever stands on it moves and turns along, with their
view, and so do balls and boxes. Move it with `moveTo(place, seconds, turn)`; everything that is `on` it goes
along too:

```js
setup(game) {
  const ship = game.spawn({ pos: [0, 0, 0], size: [6, 0.6, 14], color: '#8a5a3c', solid: true });
  game.spawn({ on: ship, model: 'barrel', pos: [0, 0.6, 5], solid: true });
  game.state = { ship, at: ship.pos, turn: 0 };
},
tick(game, dt) {
  const s = game.state;
  s.turn += 15 * dt; // degrees
  s.at = V.go(s.at, s.turn, 4 * dt);
  s.ship.moveTo(s.at, dt, s.turn);
}
```

- In every tick with `dt` for a way that you steer, or once with some seconds for a lift or a door.
- Who jumps up comes down on the same place. Who steps off or falls keeps the speed of the floor, and slides
  a little on the ground. Things that are dropped or thrown get it as well.
- `thing.pos = …` and `thing.turn = …` jump at once and take nobody along. `tilt`, `spin` and `bob` are for
  the eyes only.
- Bots and NPCs ride along, but they don't know when a platform comes. Tell them in `bot`.
- `player.vel` counts from the floor that one stands on.

### Karts, horses, sleds and helicopters

`player.ride` changes how somebody moves. The buttons stay the same, and people feel their own steering at
once, as they do when they walk. The model is only what one sees, so attach it to the player:

```js
setup(game) {
  game.world({ move: { speed: 16 } });
  for (const p of game.players) {
    p.ride = 'drive';
    game.spawn({ model: 'kart', color: p.look.shirt }).attach(p);
  }
}
```

| `ride` | How it moves |
| --- | --- |
| `'drive'` | forward and back, and left and right steer. Holding jump makes it slide. It needs ground to push. |
| `'gallop'` | steers like a car, and jump jumps. The models `horse` and `dog` move their legs by themselves. |
| `'sled'` | steers like a car and slides far. Holding jump brakes. The rider stands 2.4 m behind `pos`, so attach the model `sled` at `[0, 0, 1.4]`, and what pulls it in front. All of it bends into the curve. |
| `'fly'` | jump goes up, crouch goes down, and it hangs in the air without. The rotor is a model of its own: `attach(p, [0, 2.3, 0.2])` with `spin: 3`. With `player.soar = 1.3` it is a bird: it flies where one looks, left and right turn it, and it stays that many metres above the floor. The model `dragon` has a saddle, and flaps, glides and leans by itself. |
| `'plane'` | always flies forward. The stick steers left, right, up and down; jump is a boost that runs empty, crouch a loop. It keeps off the ground, off solid things and off fences that nobody sees. With `player.speed` 0 it lands. The model is `plane`, and `propeller` one of its own: `attach(p, [0, 1.05, -1.98])` with `tilt: [90, 0, 0], spin: 4`. |
| `'glide'` | walks as usual, and sinks slowly in the air. The kit `parachutes` shows one over them. |

- `kart.attach(p, [0, 0, 0], { lean: [1, 1] })` leans it by a degree for each metre per second, around the feet of `p`. All that is attached with the same `lean` stays together.
- `player.speed` makes a turbo, `player.grip` says how well it holds the road, and `player.push` a kick. `null` gets out.
- Karts and helicopters are wider than people, and bounce off each other. `onBump` says who ran into whom.
- Bots go straight to where `goTo` sends them, also up into the air. The way around things is up to your game:
  send them from point to point. Only planes find their way around by themselves; `run: true` is their boost.
- A plane needs room: 120 m from side to side, a fence around it, and a lid (`shape: 'none', solid: true`). `player.tank` is
  what is left for the boost, `player.looping` says who flies a loop, and `onLand` who flew against something.
- `thing.ribbon = { long: 12 }` lets anything pull a paper streamer. When it gets shorter, the rest flutters down.
- `thing.rope = { points: [[1, 0, 2], [3, 0, 2]], to: other }` draws a soft tube from the thing through these places to the other one: a rope, a
  hose, or with `mat: 'glass'` a stream of water. `flow` lets something run through it. How it lies is up to your script.
- `thing.through = other` makes a portal for the eyes: its front, the side to -z at turn 0, shows live what one would see on the way out of the front of the
  other one. Name each other for a pair. `shape: 'none'` makes it oval, `tilt: [90, 0, 0]` lays it on the floor. Who has mirrors turned off, as on most phones,
  sees its color instead, so no rule may depend on the view. Each picture draws the two nearest, so a few are enough. Going through is up to your script:
  `teleport`, and then `push` with the speed that they had.
- `thing.motor = 8` is an engine that one hears all the time, as fast as 8 metres a second. `null` is silence. The cars of the kit `cars` have one while
  `car.on` is true. For a horn give the tones of `game.synth` `hold: true`: they stay loud until their end.
- Name what jump and crouch do in `controls`: `{ key: 'Space', label: 'Up' }` is then the word on the button.

[`dust-devils.ts`](../games/dust-devils.ts), [`giddy-up.ts`](../games/giddy-up.ts),
[`snow-paws.ts`](../games/snow-paws.ts) [`whirlybirds.ts`](../games/whirlybirds.ts) and [`loose-ends.ts`](../games/loose-ends.ts) show them.

### Races

`use: [race({ tracks, laps: 3 })]` does everything that races share. A track is a name and its corners:

```js
const TRACKS = [{ name: 'The Loop', way: [[-40, 30], [-50, 0], [-40, -30], [0, -40], [40, -30], [50, 5], [30, 35]] }];
```

- `onTrack(game, { track, road })` is the place for trees and fences. `game.race.beside(i, 7)` is seven metres
  to the right of point `i`, and there is a point every five metres. All of it goes away with the track.
  `game.race.land(80, 9, (at, far) => …)` calls you for 80 places that are at least nine metres from the road.
- `onDrive(game, { player })` sets the speed: `player.speed = player.race.help * (player.race.out ? 0.6 : 1)`.
- Bots drive by themselves. In a `bot` of your own, `game.race.follow(bot)` does it, and `game.race.bend(i)` says
  how much the road turns.
- `onGo`, `onLap` and `onThrough` say what happens.

## Make a lobby

The lobby is a game too: [`games/lobby.ts`](../games/lobby.ts), which you find as *Forkade* under *All games*.
Fork it, or write one from nothing:

```js
defineGame({
  name: 'Tree House',
  about: 'Our own place to meet.',
  lobby: true,
  rating: 'everyone',
  realm: 'plaza',
  players: { min: 1, max: 32, fill: 0 },
  duration: 0,
  use: [lobby()],

  setup(game) {
    game.spawn({ model: 'mirror', pos: [6, 0, 0], turn: 90, use: 'Change your look', data: { open: 'wardrobe' } });
  },

  // At the start, and when the games have changed.
  onGames(game, { games }) {
    games.forEach((g, i) => {
      const pos = V.circle(9, i, games.length);
      const turn = V.turn(pos, [0, 0, 0]);
      game.spawn({ model: 'door', pos, turn, color: g.color, label: g.title, use: 'Play ' + g.title, tag: 'door', data: { open: 'game', id: g.id } });
    });
  },
});
```

[`games/kids-lobby.ts`](../games/kids-lobby.ts), the *Playground*, is a smaller one for children: everything begins by itself when one
walks up to it, so nobody has to read or press anything. The kits `lobby`, `football`, `horses` and `pets`, `game.path` and `game.fence` are in both.

The kit `lobby` opens what stands in `data: { open: ... }` of a thing (`'wardrobe'`, `'pet'`, `'horse'`, `'computer'`, `'night'`, `'games'`, or
`'game'` and `'mini'` with an `id`), brings back whoever falls, and calls `onGames` when it is time for new doors.

- `lobby: true` makes it a place without a countdown, bots or an end. People come and go: `game.players` changes.
- *Look around* on its card lets you try it alone. Then an admin publishes it and chooses it in the admin panel.
- Everybody is in the lobby, so it needs `rating: 'everyone'`, and it always runs in the version that an admin
  has published. When it crashes, the one that comes with Forkade takes over.
- People have a pet and a horse in the wardrobe: `player.pet` and `player.horse`, or null. Bots have none, and nobody in
  an anonymous game. `game.spawn({ ...player.pet.look, pos })` shows it, `player.mount('gallop', { model: 'horse',
  ...player.horse?.look })` rides it, and `onDress` tells when somebody has changed something. With
  `style: { horn: 'gold', mane: 'rainbow' }` a horse is a unicorn. `player.pet.follows` is false when they don't want the pet to run behind them.
- A player can be something else than a character: `p.hidden = true`, and `thing.attach(p)`. The camera stays with them, and
  the thing looks where it runs. In Counting Sheep everybody is a dog that way, and in Night Shift one is a ghost whose
  thing has `only: p`, so that nobody else sees it.
- Where a `hidden` player is, the browsers of the others are not told, unless they see something that is attached to them or in their hands. Steps are
  silent then too: play `game.sound('step', p)` when they should be heard.
- Races keep the best time of each person for each track by themselves.
- Dogs and cats have a `style`: `{ ears: 'pointed', tail: 'curled', wears: 'harness' }`. A `husky` is a dog with exactly this one.
- Who comes back from a game, or over a new connection, stands where they were in the lobby, not at a spawn point. The engine does that.
- `player.open('night')` plans a game night: several games in a row. The standard lobby has a table for it.
- The menu (Esc) always leads to the games, the wardrobe and the admin panel, also when a lobby has no doors, and the
  list of games has a button for a game night.

## Make a game for the arcade machines

With `scores: 'time'` the score is seconds, and all lists show it as 12:34. With `arcade: true` a game is a small one for the best score, and its card says so. In a lobby of your own, `game.games`
says which ones are `arcade` and what the best score there is, so you can put them on machines. Look at [`games/long-worm.ts`](../games/long-worm.ts):

- The kit `arcade({ size: [w, h], view: 'side' })` builds the screen. `view: 'top'` looks down on it.
- `game.lose(player)` takes a life. It answers true when that was the last one. `game.nextLevel({ points: 100 })`
  goes one level up and then calls `onLevel`.
- One player is enough, and `fill: 1` keeps bots away. It ends when the lives are gone.

The three small games on the machines of the standard lobby are something else: they are part of the web app
(`web/src/arcade/minis.ts`) and need no match.

## Phones, tablets and gamepads

A game runs on all of them without extra code, because the engine turns thumbs and sticks into the usual
keys. For that it reads `controls`:

- List every key that the game needs, and write it like this: `Click`, `Right click`, `Drag`, `E`, `Hold E`,
  `Q`, `R`, `C`, `Space`, `F` (bow), `Wheel`. A key that is not listed has no button on a phone.
- Don't make people press numbers. What one chooses in peace stands in the world, large and with a `label` and `use`. What one
  changes while playing goes into `hud.slots`, with the keys `'1'`, `'2'` and so on, and `active` for the one that is chosen: then the
  mouse wheel, the cross of a gamepad and a tap go from one to the next, and `onAction` gets its number.
- Begin the label with a short verb: "Shove: the enemy drops the bullet" makes a button called "Shove".
- A button stays in its place, also when it does nothing right now: then it is grey, and who presses it reads why. For things to
  use, for slots that are not active and for an empty weapon this happens by itself. For the rest name the key and the reason in
  `hud.off`: `{ off: { Q: !p.data.key && 'Find a key first' } }`.
- Don't write "press Q" in a tip or a banner. Say what to do, and the screen shows how.

The card of a game shows how well it plays on a phone, a tablet, a laptop, a PC and a gamepad. The engine
guesses that from the camera and the controls: shooting and dragging need practice without a mouse. If it is
wrong, say so: `devices: { phone: 'hard', gamepad: 'good' }`, with `good`, `ok` or `hard`.

The card also has pictures. Play a match, open the menu and choose "Take card picture". It keeps the last four.

## What you can rely on

Forkade is young (0.23). There is no promise yet that a name never changes. What we can say is how well
each part is proven.

**Solid.** Several of the built-in games are made of these, and bots play all of them in the tests:

- things: `spawn`, `block`, `scatter`, models, shapes, labels, lights, `use`, `touch`, `moveTo`, `remove`
- `thing.attach(player, at)` for what somebody pushes, wears or carries in a place of your choice. Everybody
  sees it exactly there. Setting `pos` every tick instead looks late, because people see themselves a moment
  ahead of the server
- players: `score` and `gain`, `facing`, `hp`, `alive`, `speed`, `scale`, `glow`, `give`, `push`, `stun`, `kill`, `revive`, `teleport`
- what people see and hear: `hud`, `banner`, `tip`, `feed`, `sound`, `fx`
- flow: `after`, `every`, `setTimer`, `end`, `settings`, teams, and all the kits
- `player.hit`, `ready` and `wait`, `effect` (and `effect(null)`, which ends all of them), `thing.collapse`, parts with `on`
- `freePlace` and `scatter` with `avoid`: places, things, players, and `{ at, radius }` for something big
- floors that move and turn: `moveTo` with a `turn`
- bots: `goTo`, `wander`, `flee`, `useThing`, `lookAt`, `attack`, `fight`
- the cameras `third`, `top` and `side`. From the side everybody stays on one line (z = 0), W jumps too, and
  bots jump over gaps and up to higher ledges. `solid: 'top'` makes a ledge that one can jump through from
  below, and `solid: 'things'` a fence that stops only loose things, to keep a ball in the field

**Works, but little used.** One game or only a test uses these, so look closely when you do:

- `game.impact`: new, and so far only in Bun Fight, Last Circle and One More Night. `game.patches` is also in a few others
- `anonymous`, NPCs, `paint`, `pose`, `cursor`, `input`, `aim`, `raycast`
- things that are `loose` or `carry`, with `onThrowHit` and `onThingLand`; with `solid: true` they are also in the way while they lie still
- big things that people move: `thing.slide(place, turn)` keeps them out of the walls, and `thing.covers(player)` says who is in the way
- `stay`, `reload` and `onWork`
- `thing.rope`, with Where's the Fire?
- `thing.through`, with Last One Walks and Somebody Else's Door
- `game.sheet(thing)`: flat paint on the front of a box, with Scribble Scramble. `line` begins a line, `more` goes on with it,
  `remove` takes it back, and the colour `null` rubs out. A match has room for 12 sheets with 600 lines each
- `ride`, `player.slip` and the kit `race`, with four games and the lobby. A track can be written flat: `way: [x, z, x, z, ...]`
- `counts`, for a game that counts down by itself instead of the engine
- the kit `archery`, with Quiver River and the lobby
- the kits `lobby`, `football`, `horses` and `pets`, `game.path` and `game.fence`, with the two lobbies
- a gamepad. It works in every game without extra code, because it presses the usual keys: A is Space, X is E,
  Y is Q, LB is R, the triggers are the mouse buttons, and the cross chooses from the slots, or is 1 to 4 without them. B is C (crouch) and pressing the right stick is F
- keys of one's own. A game always sees the normal keys, and `controls`, `hud.keys` and slots show those that somebody chose. So write
  keys there, and not in a tip or an objective
- a touch screen. The left thumb walks, the right one looks around, and each key in `controls` and `hud.keys` gets a
  round button. From above, a tap is a click on that place. See [Phones, tablets and gamepads](#phones-tablets-and-gamepads)
- `player.pet`, `player.horse` and `onDress`, with Giddy Up, Snow Paws, Counting Sheep and the lobby
- a `hidden` player with a thing that shows them, with Counting Sheep, Night Shift and Growl Up. `player.foes()` leaves out who is hidden
- a `scale` far from 1, with Growl Up: the body and the camera grow with it
- the models `trex`, `triceratops`, `longneck` and `stegosaurus`, with Growl Up. `size` makes babies and giants of them, and
  attached to a player they roar with the emote `'angry'`, sit, dance, and roll over when stunned
- `game.world({ follow: 1.7 })`: the view turns along with who walks to the side, so that one thumb is enough
- `game.model` (`mirror` is a real mirror), `game.synth`, `game.music` (also old tunes that everybody knows, with `tune`), `game.explode`, `hud.draw`, `player.camera` (also one that flies behind and above a thing, with `follow` and `up`), the camera `first`
- `game.slow`, with One Bullet and Last Circle
- `game.grey`, a world that gets its colour back, with Neigh More Grey. One at a time, and the flowers don't look what stands there: name such places in `bare`
- `player.save` and `player.saved`: up to 8 kB for each person and game, kept between matches

**Not there yet:**

- No voice.
- No things that stay in the world between matches. `player.save` is the only memory.
- No pictures, sound files or 3D files. Models are made of shapes (`game.model`), sounds of tones.

### Limits

| What | Limit |
| --- | --- |
| Players | built for 2 to 8, bots included |
| Things in the world | 2000; stay under about 400, with 20 lights that change |
| NPCs | 80 |
| Own models | 60 |
| Things with `rope` | 60, with 40 places each |
| `game.grey` | 64 cells to each side, 12 colours of flowers, 200 circles without flowers |
| Time for one tick of your script | aim below 10 ms; at 400 ms the match is stopped |
| Memory of the script | 64 MB |
| Errors | the match goes on after an error in a hook; after 60 it is stopped |
| `settings` / `controls` / `teams` / `tags` | 16 / 10 / 4 / 6 |
| `about` / `story` | 400 / 4000 letters |

## What makes it good

- One aim that fits in a sentence, and one twist.
- Short rounds. Nobody should wait long after a mistake.
- Every action that matters makes a sound or an effect.
- It is fun alone with bots.
- Rounds always end. If nothing else ends one, a timer does.

Set the `rating` honestly. `'everyone'` is fine for a child of six. Guns, frights and fights to the
death are `'12'`, and nothing harder belongs here. Without a rating a game counts as `'12'`, and
children don't see it.

Give it a few `tags`, best those that other games have: people filter by them. `'prototype'` marks a game
that is still being tried out. It comes to other servers as a beta, so an admin publishes it there.

### How it feels

- **Three steps for everything big**: one sees it coming, it lands, and something is different afterwards. A giant lifts its arm, the
  ground shakes, and the wall has a hole. A bakery that has lost falls down, and doesn't just stand there under a banner.
- **Small, middle, large.** A usual hit gets a spark and a sound. What counts gets `game.impact(place, { size: 2 })`. What decides the match
  gets slow motion too, `slow: true`, and a look at it for everybody with `player.camera`. When everything shakes, nothing is big.
- **The end stays open.** Let the last part count more, so that who is behind can still win. The playtest says from when on
  the winner was ahead for good: after a third of the match is too early.
- **A reason to go on**: somebody to get back, a best time, one point that was missing. `Last Circle` marks who got you in the round before.
- **It gets harder or faster**, and one notices: a banner, other music, another light.
- **Who is out** waits less than half a minute, or has something to do.

### How it looks

- **One thing stands out in each picture**: the fire, the crown, the cake. It has the strongest light or the colour that nothing else has.
- **People stand out from the ground.** Keep large areas calm and less colourful than who walks on them.
- **No empty plain.** `game.patches({ size: [80, 60], colors: [...] })` breaks up the ground, with colours close to its own; then low
  things along the edge, and large ones far behind. Nothing tall between the camera and the players.
- **Dark places need a light that matters.** Little `ambient`, one warm light, and eyes with `mat: 'glow'`: One More Night does it that way.
- **The middle belongs to the game.** Texts go to the edge, and a banner is for a moment. What `hud.draw` has at the top in the middle stays
  above the banner, and below the buttons of a phone.

### Look at it

From a copy of the repository bots play, and you get pictures of it, with all texts, on a computer, on a phone and from above:

| | |
| --- | --- |
| `npm run look -- games/my-game.ts` | the start, the middle, the biggest moment and the end, all in `data/look/my-game/all.jpg` |
| `npm run look -- games/my-game.ts --at=20,95` | at these seconds. `--seed=2`, `--seat=1` and `--screens=phone,upright` work as well |
| `npm run look -- games/my-game.ts --texts` | whether texts lie over each other when banners come, with pictures of those that do |
| `npm run look -- models dog sword person` | models from all sides, on the way, and in somebody's hand. `animals`, `weapons` and `people` are groups |
| `npm run look -- models --of=games/my-game.ts` | the models that a game makes itself |
| `npm run playtest -- games/my-game.ts --seeds=12` | twelve matches compared: how long, how close, who wins, and how long nothing happens |

It needs a browser once: `npx playwright-core install chromium`. Ask of each picture: where am I, what do I want, and what is dangerous?

## Read these

| Game | Look here for |
| --- | --- |
| [Last Circle](../games/last-circle.ts) | a whole game out of kits |
| [Bad Manners](../games/bad-manners.ts) | shoving, throwing, the `floor` kit |
| [Odd One Out](../games/odd-one-out.ts) | `anonymous`, NPCs, roles |
| [Wet Paint](../games/wet-paint.ts) | paint, poses, `aim` |
| [One Bullet](../games/one-bullet.ts) | teams and guns |
| [Last Light](../games/last-light.ts) | lights, a monster, a `zone` that moves |
| [Spaghetti Factory](../games/spaghetti-factory.ts) | building with the mouse, seen from above |
| [High Tide](../games/high-tide.ts) | `camera: 'side'`, ledges with `solid: 'top'`, bots that climb |
| [Thin Ice](../games/thin-ice.ts) | things that grow and roll, breaking the `floor` kit yourself |
| [Snowed Under](../games/snowed-under.ts) | throwing in a curve with a drawn weapon, walls that players build, `teams` and `alone` in one game |
| [Tee Party](../games/tee-party.ts) | balls that roll by rules of its own, bots that try a putt in their heads first, the poses `putt` and `puttleft`, a camera that follows a ball |
| [Longship](../games/longship.ts) | playing together, jobs with `hold` |
| [Dust Devils](../games/dust-devils.ts) | `ride: 'drive'` and the kit `race` |
| [Giddy Up](../games/giddy-up.ts) | `ride: 'gallop'`, jumping at the right moment |
| [Neigh More Grey](../games/neigh-more-grey.ts) | `game.grey`, everybody together, help for who forgets to jump, big moments with a name |
| [Snow Paws](../games/snow-paws.ts) | `ride: 'sled'`, many things that follow one player |
| [Quiver River](../games/quiver-river.ts) | the `archery` kit, the camera `first`, a raft that carries everybody |
| [Over the Hill](../games/over-the-hill.ts) | a round hill that one can walk on, shields, arrows that hit people and stay in shields, `onArrow` with `true` |
| [Whirlybirds](../games/whirlybirds.ts) | `ride: 'fly'`, NPCs to pick up, water that rises |
| [Loose Ends](../games/loose-ends.ts) | `ride: 'plane'`, a `ribbon`, finding out who crosses the way of whom |
| [Sheep Thrills](../games/sheep-thrills.ts) | `player.soar` and the model `dragon`, things that fly away under a parachute |
| [Growl Up](../games/growl-up.ts) | `player.scale` that changes, the dinosaurs, `world({ follow })` for one thumb, a start in an egg with `counts` |
| [Night Shift](../games/night-shift.ts), [Counting Sheep](../games/counting-sheep.ts) | one role against the others, players that are `hidden` |
| [Copycat](../games/copycat.ts) | `pose`, walls that come closer |
| [Moving Day](../games/moving-day.ts) | carrying big things together |
| [Where's the Fire?](../games/wheres-the-fire.ts) | a vehicle with room for everybody on it, a hose with `rope`, jobs that bots leave to people |
| [The Way Back](../games/the-way-back.ts) | a jump and run from the side: a flying fox, a swing, a trampoline, a lift and a kick off a wall |
| [Last One Walks](../games/last-one-walks.ts) | portals with `through`, one end of which somebody carries, everybody together |
| [Somebody Else's Door](../games/somebody-elses-door.ts) | a portal for each player, one hunter, a light that goes ahead |
| [Bearing Only](../games/bearing-only.ts) | things that only one player sees, `hidden` players, sound as lines |
| [Three Fuses](../games/three-fuses.ts) | the camera `first`, rooms that lock, bots with habits that one can learn |
| [Bank Holiday](../games/bank-holiday.ts) | the `cars` kit with a chase and closed streets, one game for all together and for teams with different jobs, a safe that one cracks by ear |
| [Nobody Move](../games/nobody-move.ts) | time that runs as fast as people walk, and music that follows it |
| [Snail Derby](../games/snail-derby.ts) | a secret for each player, and guessing it |
| [Timber!](../games/timber.ts) | things that fall over and knock down others, wind, breath, better tools for a while |
| [One More Night](../games/one-more-night.ts) | building on a grid with a ghost of the piece, day and night with `fade`, no fixed end, a score that is a time |
| [Big Feet](../games/big-feet.ts) | several players in one body, and things that only some can see |
| [Hands Off the Cake](../games/hands-off-the-cake.ts) | waves of enemies, towers that one carries |
| [Bun Fight](../games/bun-fight.ts) | two teams with roles, cards to choose, crowds that walk by themselves (`V.around`), a small map with `hud.draw` |
| [Wrong Floor](../games/wrong-floor.ts) | a list of small rules in one game |
| [The House Wins](../games/the-house-wins.ts) | one player with powers of its own, seen from above |
| [High Noon](../games/high-noon.ts) | a role that goes round, shadows as safe places |
| [Same Again](../games/same-again.ts) | recording what players do, and playing it again |
| [Long Worm](../games/long-worm.ts), [Brick Brunch](../games/brick-brunch.ts), [Saucer Season](../games/saucer-season.ts) | the `arcade` kit |

## Versions, forks, and the standard games

Every save in the browser is a commit and a tag (`longship/v3`) in the git repository `data/games` of
your server. It says who made the version, what it was forked from and whose ideas are in it.

The games in `games/` of *this* repository are the standard games. Every server copies them into its
library when it starts, and takes newer ones with an update. When somebody has changed a standard game
on a server, that server keeps its own version from then on, until an admin takes ours in the admin panel.
The one from there stays in the history.

To make a game from your server a standard game, copy it here and open a pull request:

```sh
cp data/games/my-game/game.ts games/my-game.ts
npm run playtest -- games/my-game.ts
```

Write your name in it (`author: 'Uwe'`): the card shows it on every server.
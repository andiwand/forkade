// The API of a Forkade game: one TypeScript or JavaScript file that calls defineGame({ ... }) once.
//
// The script holds the rules only. The engine does the rest: movement, physics, collisions, the
// camera, networking, prediction, drawing, sounds, names, score list, timer, countdown, results.
// The script runs on the server in a sandbox, 30 ticks a second. There is no DOM, no network, no
// import, no setTimeout: use game.after and game.every.
//
// Units: metres, seconds, degrees. Positions are [x, y, z] with y up, and mean the middle of the
// BOTTOM of a thing: y = 0 stands on the ground. turn 0 looks to -z, turn 90 to -x.
// A character is 1.6 m tall and 0.7 m wide, walks 4.6 m/s, runs 7 m/s, jumps about 1.5 m high and
// walks up steps of 0.45 m. Models and characters look to -z at turn 0.
//
// Keep a game small: first see whether a kit already does it (rounds, credit, shove, floor, collect, loot,
// zone, bounds, archery, parachutes, arcade, race, jumping, lobby, football, horses, pets, felling, rescue, cars; see KITS below). Everything a kit does, a game can also do itself with this API.

/** A place or a direction, as the API gives it to you: x to the right, y up, z back. */
type Pos = [number, number, number];
/** The same as the API takes it from you: any list of three numbers. */
type Point = readonly number[];
/** Where something is: a point, a thing or a character. */
type Place = Point | Thing | Player;
type Color = string; // "#rrggbb" and nothing else
type RealmName =
  'arcade' | 'manor' | 'plaza' | 'gallery' | 'nightwood' | 'neon' | 'toyfactory' | 'north' | 'canyon' | 'lagoon' | 'moon' | 'candy' | 'castle' | 'reef';
// arcade: cosy dusk, grass. manor: posh, NO ground (build floors; falling is deadly). plaza: sunny
// town, slower walk. gallery: bright studio. nightwood: dark forest, needs lights. neon: rooftop at
// night, glow looks great. toyfactory: seen from above. north: ship at sea, NO ground, water at y=-1.1.
// canyon: desert at noon, for races. lagoon: islands in warm water, NO ground. moon: jumps are high and slow.
// candy: pink hills of cake. castle: a green hill for walls and towers. reef: the floor of the sea, one sinks slowly.

type ModelName =
  | (string & {}) // or one of your own, from game.model()
  | 'table'
  | 'roundtable'
  | 'chair'
  | 'bench'
  | 'sofa'
  | 'stool'
  | 'bed'
  | 'bookshelf'
  | 'wardrobe'
  | 'counter'
  | 'fridge'
  | 'piano'
  | 'clock'
  | 'lamp'
  | 'chandelier'
  | 'candelabra'
  | 'plant'
  | 'painting'
  | 'statue'
  | 'easel'
  | 'door'
  | 'portal'
  | 'computer'
  | 'cabinet'
  | 'jukebox'
  | 'mirror'
  | 'screen'
  | 'tree'
  | 'pine'
  | 'deadtree'
  | 'bush'
  | 'rock'
  | 'stump'
  | 'log'
  | 'mushroom'
  | 'flower'
  | 'duck' // of rubber
  | 'cactus'
  | 'fence'
  | 'stall'
  | 'fountain'
  | 'streetlamp'
  | 'bin'
  | 'cart'
  | 'sign'
  | 'well'
  | 'house'
  | 'campfire'
  | 'island'
  | 'iceberg'
  | 'snowman'
  | 'lighthouse'
  | 'crate'
  | 'barrel'
  | 'bucket'
  | 'paintbucket'
  | 'bottle'
  | 'plate'
  | 'cake'
  | 'teapot'
  | 'book'
  | 'lantern'
  | 'torch'
  | 'broom'
  | 'wateringcan'
  | 'hammer'
  | 'key'
  | 'gem'
  | 'coin'
  | 'heart'
  | 'star'
  | 'ball'
  | 'bomb'
  | 'bullet'
  | 'trophy'
  | 'flag'
  | 'pistol'
  | 'rifle'
  | 'sniperrifle'
  | 'tommygun'
  | 'shotgun'
  | 'paintgun'
  | 'club'
  | 'axe'
  | 'sword'
  | 'bow'
  | 'putter' // with the pose 'putt'
  | 'belt'
  | 'machine'
  | 'pot'
  | 'hopper'
  | 'gear'
  | 'window'
  | 'noodles'
  | 'sauce'
  | 'cheese'
  | 'spaghetti'
  | 'kart' // for player.ride: attach them to who sits in them, in the middle and on the ground
  | 'helicopter' // without its rotor, which goes 2.32 m above with spin: 3
  | 'rotor'
  | 'plane' // for the ride 'plane'. Without its propeller, which goes to [0, 1.05, -1.98] with tilt: [90, 0, 0], spin: 4
  | 'propeller'
  | 'parachute'
  | 'dragon' // with a saddle for who it is attached to. It flaps, glides and leans by itself, and sits when nobody rides it. color3 is
  // the fire that comes out of its mouth right now, about 7 m far: null is none
  | 'beam' // the light of a torch in the air: from its place 7.5 m to where it looks, 2.4 m to each side at the end
  | 'trex' // dinosaurs: they stomp, chew when they grow, and sit down when they stand for long. With size they are babies (0.4 of the
  // normal size) or giants. They show what who they are attached to does: 'angry' is a roar, 'sit', 'dance', and stunned they roll over
  | 'triceratops'
  | 'longneck'
  | 'stegosaurus'
  | 'sled'
  | 'horse' // horses and dogs move their legs by themselves, as fast as they go
  | 'dog'
  | 'husky' // a dog with pointed ears, a curled tail and a harness
  | 'cat'
  | 'sheep'
  | 'squirrel' // hops, sits up, and climbs with tilt: [90, 0, 0]
  | 'bird' // pecks on the ground, and flies when it is fast or goes up or down
  | 'ship'
  | 'mast'
  | 'oar'
  | 'wave'
  | 'leak'
  | 'tentacle'
  | 'fire'
  | 'cannon';
interface Look {
  /** What somebody is stays the same in every realm. A ghost has no legs, all others are built like a person. Players
   *  and bots are a 'person' for now, and an NPC can be any of them. */
  kind: 'person' | 'cat' | 'bear' | 'bunny' | 'fox' | 'mouse' | 'dragon' | 'ghost';
  skin: Color;
  shirt: Color;
  pants: Color;
  accent: Color;
  hairColor: Color;
  hair: 'none' | 'short' | 'bob' | 'long' | 'ponytail' | 'bun' | 'spiky' | 'curly' | 'mohawk';
  outfit: 'plain' | 'stripes' | 'overalls' | 'hoodie' | 'suit' | 'badge' | 'dress' | 'fur' | 'robot' | 'ranger' | 'knight' | 'diver' | 'space';
  hat:
    | 'none'
    | 'cap'
    | 'tophat'
    | 'beanie'
    | 'cowboy'
    | 'crown'
    | 'viking'
    | 'chef'
    | 'party'
    | 'headphones'
    | 'flower'
    | 'propeller'
    | 'antenna'
    | 'hood'
    | 'helmet'
    | 'knight'
    | 'goggles'
    | 'bubble';
  face: 'smile' | 'happy' | 'cool' | 'grumpy' | 'surprised' | 'sleepy' | 'monocle' | 'cat';
  back: 'none' | 'cape' | 'backpack' | 'wings' | 'jetpack' | 'tail';
  shape: 'normal' | 'round' | 'tall' | 'small';
}
type SoundName =
  | 'pop'
  | 'ding'
  | 'coin'
  | 'error'
  | 'whoosh'
  | 'swing'
  | 'punch'
  | 'hurt'
  | 'shot'
  | 'bigshot'
  | 'reload'
  | 'explosion'
  | 'splash'
  | 'crack'
  | 'break'
  | 'bell'
  | 'fanfare'
  | 'lose'
  | 'tick'
  | 'jump'
  | 'step'
  | 'powerup'
  | 'horn'
  | 'roar'
  | 'thunder'
  | 'hammer'
  | 'squish'
  | 'cough'
  | 'whistle'
  | 'hoof'
  | 'neigh'
  | 'bark'
  | 'meow'
  | 'chirp'
  | 'baa'
  | 'click';
type MusicStyle = 'cosy' | 'waltz' | 'sunny' | 'quirky' | 'dark' | 'synthwave' | 'bouncy' | 'shanty' | 'tense' | 'boss' | 'space' | 'court';
/** Old tunes that everybody knows: Ode to Joy, The Entertainer, the Can-can, In the Hall of the Mountain King, The Blue
 *  Danube, Jingle Bells, Drunken Sailor and When the Saints. none goes back to the music of the style. */
type TuneName = 'none' | 'ode' | 'entertainer' | 'cancan' | 'hall' | 'danube' | 'bells' | 'sailor' | 'saints';
interface Music {
  style?: MusicStyle;
  /** Is played instead of the style, in its own tempo. */
  tune?: TuneName;
  tempo?: number;
  energy?: number;
  key?: number;
}
type FxName =
  'explosion' | 'sparks' | 'smoke' | 'splash' | 'confetti' | 'dust' | 'paint' | 'tracer' | 'ring' | 'hearts' | 'lightning' | 'slash' | 'pillar' | 'charge';
type EmoteName =
  'wave' | 'bow' | 'dance' | 'laugh' | 'cry' | 'point' | 'clap' | 'angry' | 'sit' | 'sweep' | 'water' | 'read' | 'hammer' | 'row' | 'bail' | 'browse' | 'pray'; // players can do the first eight with keys
/** putt: stands 0.62 m to the left of `pos`, where the ball lies, and looks across the way it will go. puttleft: on the right of it.
 *  A weapon of the kind 'bow' whose model ends with 'putter' is then drawn back and swung with both hands. */
type Pose = 'stand' | 'crouch' | 'tpose' | 'curl' | 'flat' | 'lean' | 'star' | 'statue' | 'sit' | 'hang' | 'putt' | 'puttleft';
type Pattern = 'none' | 'checker' | 'tiles' | 'planks' | 'bricks' | 'grass' | 'grid' | 'stripes' | 'dots' | 'carpet' | 'craters';

/** Ears and tail are only for dogs: a cat has its own. Horn and mane are only for horses: with a horn it is a unicorn, and a
 *  'rainbow' goes for the tail too. */
interface AnimalStyle {
  ears?: 'hanging' | 'pointed';
  tail?: 'straight' | 'curled';
  wears?: 'collar' | 'harness' | 'nothing';
  horn?: 'none' | 'gold' | 'silver' | 'pink';
  mane?: 'plain' | 'rainbow';
}
interface Animal {
  name: string;
  look: { model: ModelName; color: Color; color2: Color; color3: Color; style: AnimalStyle };
}

interface ThingOptions {
  pos?: Point;
  /** Degrees around the upright axis. */
  turn?: number;
  /** Width, height, depth. A model has its own normal size when this is left out. At most 400 m each way. */
  size?: Point;
  /** A plain shape, or a model from the list. */
  shape?: 'box' | 'cyl' | 'sphere' | 'cone' | 'ring' | 'none';
  model?: ModelName | null;
  color?: Color;
  /** The second colour of a model. */
  color2?: Color | null;
  /** The third colour of an animal: the blanket of a horse, the collar or the harness of a dog or a cat, the fire of a dragon. */
  color3?: Color | null;
  /** The ears and the tail of a dog, what a dog or a cat wears, and the horn and the mane of a horse. */
  style?: AnimalStyle | null;
  mat?: 'matte' | 'glow' | 'glass' | 'metal' | 'ghost';
  pattern?: Pattern;
  /** A part of another thing: it goes along when you move that one, falls with it and is removed with it. */
  on?: Thing | null;
  /** A loose thing comes back to its first place when it is farther away than this, has fallen out of the
   *  world, or lies too high for anybody. */
  stay?: number | null;
  /** Characters bump into it and stand on it. Furniture-like models are solid by default, shapes are not.
   *  'top': one can jump up through it and stand on it, like a platform in a game seen from the side.
   *  'things': stops only loose things, such as a ball that has to stay in the field.
   *  What is loose or can be carried is in the way only with solid: true, and only while it lies still. */
  solid?: boolean | 'top' | 'things';
  /** Lean, in degrees around x, y, z, about the middle of its bottom. For the eyes only. */
  tilt?: Point | null;
  /** Turns per second and bobbing in metres, for the eyes only. */
  spin?: number;
  bob?: number;
  light?: { color: Color; power?: number; range?: number } | null;
  /** A paper streamer that it pulls behind it, striped in color and color2, for the eyes only. When long gets less, the
   *  piece at the end comes off and flutters down. long: metres, up to 120. wide: 0.05 to 3 (0.5). */
  ribbon?: { long: number; wide?: number } | null;
  /** Light that something leaves behind while it flies, for the eyes only: for arrows, shots and spells. */
  trail?: Color | null;
  /** A soft tube from this thing through up to 40 places, for the eyes only: a rope, a hose, or a stream of water with
   *  mat: 'glass'. With `to` it ends at that thing, and otherwise at the last place. Set all of it again to move it, five or
   *  ten times a second is enough. A match can have 60 of them. wide: 0.02 to 1 (0.12). flow: metres a second that something runs through it, which one
   *  sees. It has the color of the thing, with rings in color2. */
  rope?: { points: Point[]; wide?: number; flow?: number; to?: Thing | null } | null;
  /** Its front shows what one would see on the way out of the front of that thing, as if there were a hole from one to the other,
   *  for the eyes only: a portal, or a window to somewhere else. Two things that name each other are a pair. The front looks to -z
   *  at turn 0, and with tilt: [90, 0, 0] it lies on the floor and looks up. With shape: 'none' it is oval. Who has mirrors turned off sees its color
   *  there, so nothing in a game may depend on the view. Going through is up to the game: teleport, and then push. */
  through?: Thing | null;
  /** An engine that one hears all the time, deeper or higher by how fast it goes, in metres a second. null is silence. */
  motor?: number | null;
  /** Text that floats above it. */
  label?: string | null;
  /** Makes it usable with E; the text is the prompt. Then onUse is called. */
  use?: string | null;
  /** Seconds to hold E for a use. */
  hold?: number;
  /** The gesture of who holds E at it. */
  emote?: EmoteName | null;
  /** How near one must be to use it, in metres (2). */
  reach?: number;
  /** Can be picked up with E and thrown with a click. It is then also loose. */
  carry?: boolean;
  /** Falls, rolls, and can be pushed. */
  loose?: boolean;
  /** 0 to 0.95; a ball has 0.8. */
  bounce?: number;
  /** Calls onTouch and onLeave when a character, or what they ride, goes in and out of its box. A number: already so many metres
   *  around it. What floats, with bob, is there to be taken, and has 0.4 by itself. */
  touch?: boolean | number;
  /** Only these players see it and can use it. null is everybody. */
  only?: Player | Player[] | null;
  hidden?: boolean;
  /** Trembles, 0 to 1. */
  shake?: number;
  /** For game.find(tag). */
  tag?: string | null;
  /** Your own notes; never sent to anybody. */
  data?: any;
}

/** Everything in the world that is not a character. Change its properties at any time. */
interface Thing extends Required<Omit<ThingOptions, 'pos' | 'size'>> {
  readonly id: number;
  /** Set it to jump there, out of the hands of whoever holds it; read it for where it is now. Don't change its
   *  numbers in place. A loose thing that is put somewhere stands still there, until something moves it again. */
  get pos(): Pos;
  set pos(to: Point);
  get size(): Pos;
  set size(to: Point);
  readonly exists: boolean;
  readonly holder: Player | null;
  /** true from collapse() on. */
  readonly falling: boolean;
  /** It trembles, falls after some seconds, and is gone. Its parts fall with it. */
  collapse(o?: { after?: number; depth?: number; secs?: number; tumble?: boolean; fx?: FxName | null; sound?: SoundName | null }): Thing;
  /** Glides there, and to a turn. A solid thing carries who stands on it: people, their view and loose
   *  things move and turn along, with everything that is `on` it. Who jumps or falls off keeps its speed.
   *  The turn may go on over 360. Call it in every tick with dt for a way of your own; `pos` and `turn`
   *  jump at once and leave everybody behind. */
  moveTo(pos: Point, seconds?: number, turn?: number): Thing;
  /** Where it comes to on its way to a place and a turn, when it slides along walls and everything else that is solid
   *  and not loose: t.moveTo(t.slide(to, turn), dt * 2, turn). So furniture that people carry stays out of the walls. */
  slide(pos: Point, turn?: number): Pos;
  /** Whether a place is inside of it, seen from above, or not farther away from its sides than gap. */
  covers(at: Place, gap?: number): boolean;
  /** Adds speed to a loose thing. by: who throws it. It then flies past them at first instead of bouncing off, does nothing to
   *  their team, and is their throw in onThrowHit. */
  push(speed: Point, by?: Player | null): Thing;
  /** Fixes it to a player, who then always looks where they aim. With turns: false they go on looking where they walk, as
   *  with a load that they only carry. `at` counts from the feet: x to the right,
   *  y up, z back, so [0, 0, -1] is one metre ahead. Everybody sees it exactly there, which setting `pos` in
   *  every tick can't do. Parts with `on` come along. lean: how many degrees it leans for each m/s, forward and
   *  to the side, as a helicopter does. null, moveTo or a new `pos` set it free. */
  attach(player: Player | null, at?: Point, o?: { lean?: [number, number]; turns?: boolean }): Thing;
  /** Is different for some seconds, and then as it was: box.during(4, { hidden: true }). */
  during(seconds: number, props: Partial<Omit<ThingOptions, 'tag' | 'data' | 'on' | 'stay' | 'emote'>>): Thing;
  /** What a model with limbs shows, for the eyes only: it winds up for a blow and strikes, is hurt and white for a moment,
   *  cheers, or falls on its back and is gone: foe.act('fall').remove(0.7). Give the seconds when it should take longer. */
  act(what: 'wind' | 'strike' | 'hurt' | 'fall' | 'cheer', seconds?: number): Thing;
  /** Now, or after some seconds. What is already gone does no harm. */
  remove(after?: number): void;
  distance(to: Place): number;
}

/** A piece of a model. */
interface Part {
  /** slant: a cylinder that is cut off at a slant. It is as high as its size at -z, and nothing is left of it at +z. */
  shape?: 'box' | 'cyl' | 'slant' | 'sphere' | 'cone' | 'ring' | 'rock' | (string & {});
  /** 'A' and 'B' are color and color2 of the thing. */
  color?: Color | 'A' | 'B';
  at: Point;
  size: Point;
  turn?: Point;
  mat?: 'matte' | 'glow' | 'metal' | 'glass' | (string & {});
  /** On both sides, also at -x: two eyes, two wheels. */
  both?: boolean;
  /** With a limb on any part a model is alive: it walks when it has a leg, flies with a wing, crawls on a foot, swims or
   *  floats with only a tail, and hops with none of these, all by itself as fast as the thing goes. Arms swing, a tail wags and an eye blinks. Parts of the same limb
   *  on one side move together; the first of them says where they hang. The thing can act(). */
  limb?: 'leg' | 'arm' | 'wing' | 'tail' | 'eye' | 'foot' | (string & {});
}

interface Weapon {
  /** A bow is drawn while the button is held. Letting go calls onLoose, and the game lets the arrow fly.
   *  With any model but 'bow' it is something to throw: the arm goes back while the button is held, and swings. */
  kind: 'melee' | 'gun' | 'bow';
  /** One of your own is held like a gun when its name ends with pistol, rifle or gun, and like an axe with axe. */
  model?: ModelName | null;
  damage?: number;
  /** Metres. Without it 2, also for a gun. */
  range?: number;
  /** Seconds between two. For a bow: until it is fully drawn. */
  cooldown?: number;
  /** Speed that it gives to who is hit, all pellets of a shot together. 9 is a good shove. */
  push?: number;
  /** Seconds on the floor. */
  stun?: number;
  /** For guns: degrees, shots at once, rounds (-1 is endless), fires while held. */
  spread?: number;
  pellets?: number;
  ammo?: number;
  auto?: boolean;
  /** Seconds until an empty gun is full again. Without it, it stays empty. */
  reload?: number;
  /** Colour of the shot. */
  color?: Color;
  [more: string]: any;
}

/** A tone for game.synth. from and to are Hertz. */
interface Tone {
  from: number;
  to?: number;
  secs?: number;
  at?: number;
  volume?: number;
  type?: 'sine' | 'square' | 'triangle' | 'sawtooth' | 'noise';
  /** It stays as loud as it is until its end, like a horn. Without it a tone fades away, like a bell. */
  hold?: boolean;
}

interface Hud {
  /** What to do now, in one line. */
  objective?: string | null;
  lines?: string[];
  bars?: { label: string; value: number; max: number; color?: Color }[];
  /** Choices, or what is ready. Those with the keys "1" to "9" come as onAction with "1" to "9". When one of them is active,
   *  the mouse wheel, the cross of a gamepad and a tap go from one to the next, and the row is large for a moment. */
  slots?: { key: string; label: string; color?: Color; active?: boolean; count?: number }[];
  /** In a match it is there with the cameras third and first, and false hides it. In a lobby only true shows it. */
  crosshair?: boolean;
  keys?: { key: string; label: string }[];
  /** Keys of `controls` that do nothing right now, and why: { Q: 'Only the king can do that' }. On a touch screen every button stays
   *  in its place. This one is grey then, and who presses it reads why. Slots that are not active do the same by themselves, and so
   *  does the button for things to use when there is nothing near. An empty text means that it works. */
  off?: { [key: string]: string | false | null | undefined };
  /** 0 to 1: how black the screen is. The middle stays clearer than the edge, but above 0.95 nothing can be seen. */
  dark?: number;
  /** Text, boxes and circles anywhere on the screen, up to 40. Units are percent of the screen's height;
   *  x counts from the middle, y from the top. */
  draw?: {
    kind?: 'text' | 'box' | 'circle';
    x: number;
    y: number;
    w?: number;
    h?: number;
    size?: number;
    text?: string;
    color?: Color;
    align?: 'left' | 'center' | 'right';
  }[];
}

/** A person, a bot in a person's place, or an NPC. */
interface Player {
  readonly id: number;
  readonly name: string;
  readonly isBot: boolean;
  readonly isNpc: boolean;
  /** Your own notes. */
  data: any;
  /** With the rescue kit: for how many seconds this one is down, and how far a friend has helped, 0 to 1. Both 0 is up. */
  readonly down: number;
  readonly help: number;
  /** With the race kit: { at, lap, place, near, out, help, end }. */
  readonly race: any;
  /** What save() kept for this person in earlier matches of this game. */
  readonly saved: any;

  readonly pos: Pos;
  readonly vel: Pos;
  readonly turn: number;
  readonly pitch: number;
  /** Metres per second along the floor. */
  readonly pace: number;
  /** How fast one slides to the right (or less than 0: to the left) of where one looks. */
  readonly slip: number;
  readonly onGround: boolean;
  readonly moving: boolean;
  readonly running: boolean;
  readonly crouching: boolean;
  readonly stunned: boolean;
  /** Holds E on something. */
  readonly busy: boolean;
  readonly holding: Thing | null;
  readonly weapon: Weapon | null;
  readonly ammo: number;
  /** A bot's order to walk is done. */
  readonly arrived: boolean;

  /** From the roles of the rounds kit: 'player' when there is none. */
  role: string;
  /** What the person holds down right now, for controls of your own. x and z are the wanted direction.
   *  touch: they play on a touch screen. Aiming is hard there, so help them, and leave it to everybody else. */
  readonly input: { x: number; z: number; jump: boolean; sprint: boolean; use: boolean; primary: boolean; secondary: boolean; crouch: boolean; touch: boolean };

  /** With the camera 'top': the place on the floor under the mouse. null for bots and other cameras. */
  readonly cursor: Pos | null;

  team: number;
  score: number;
  /** With maxHp above 0 the player sees their health, and the others see it over their head. */
  hp: number;
  maxHp: number;
  readonly alive: boolean;
  /** Factors: 1 is normal. */
  speed: number;
  jump: number;
  /** 0.3 to 5. The body, the reach for things with touch and the distance of the camera grow with it, the speed does not.
   *  Somebody less than half as big walks between the legs of a giant. */
  scale: number;
  /** Can't walk, jump, click or use anything. Who only has to stay in place gets `speed` and `jump` 0 instead.
   *  `input` still says which way they push. */
  frozen: boolean;
  /** Nobody sees the character, and no weapon hits it. What is attached to it still shows and looks where it goes: so
   *  an NPC can walk for a cart, and a player can be a dog. */
  hidden: boolean;
  /** Walks through others and can't be hit. */
  ghost: boolean;
  nameHidden: boolean;
  pose: Pose;
  /** How well one stands, runs and steers: 1 is normal, 0.2 is ice, more holds better. */
  grip: number;
  /** Moves in another way, with the same buttons: 'drive' is a car (forward, back and steering; jump makes
   *  it slide), 'gallop' a horse (steers like a car, and jumps), 'sled' a sled (slides a lot; jump brakes; one stands 2.4 m behind
   *  `pos`, and what is attached in front and behind follows the curve like a train),
   *  'fly' a helicopter (jump goes up, crouch goes down), 'plane' a plane that always flies forward (left, right, up and
   *  down steer; jump is a boost, crouch a loop; it helps to keep off the ground and off what is solid; with `speed` 0 it
   *  lands), 'glide' a parachute that brakes every fall. `speed` and the speed of the world count here too. Show it with a model: kart.attach(player). */
  ride: 'drive' | 'gallop' | 'sled' | 'fly' | 'plane' | 'glide' | null;
  /** With the ride 'fly': more than 0 makes it a bird and not a helicopter. It stays at least so many metres above the floor
   *  and goes over what is low by itself, so nobody crashes. It flies where one looks, also up and down; left and right turn
   *  it, and jump and crouch help. A lower `grip` makes its turns wider. The model 'dragon' is made for it. */
  soar: number;
  /** Sets `ride`, and fixes a new thing to the player to show it (at and o as in attach):
   *  p.data.kart = p.mount('drive', { model: 'kart' }). */
  mount(ride: Player['ride'], thing: ThingOptions, at?: Point, o?: { lean?: [number, number] }): Thing;
  /** In a plane: how much is left for the boost and for loops (a loop takes 0.4), 0 to 1. */
  readonly tank: number;
  readonly looping: boolean;
  /** Colours over the normal clothes. */
  paint: { head?: Color; top?: Color; legs?: Color } | null;
  look: Look;
  /** The animals of this person from the wardrobe, or null: bots have none, and nobody in an anonymous game.
   *  spawn({ ...p.pet.look, pos }), p.mount('gallop', { model: 'horse', ...p.horse?.look }).
   *  follows: whether this person wants it to run behind them. */
  readonly pet: (Animal & { follows: boolean }) | null;
  readonly horse: Animal | null;
  /** An outline of light in this colour. */
  glow: Color | null;

  teleport(pos: Point, turn?: number): void;
  push(speed: Point): void;
  /** At most 10 seconds. */
  stun(seconds?: number): void;
  damage(amount: number, by?: Player | null, how?: string): void;
  /** A hit of your own: asks onHit first, then pushes, stuns and hurts. It goes away from `by` when there is
   *  no dir. false when onHit said no. Without `by` nobody is asked. */
  hit(o: {
    by?: Player | null;
    dir?: Point;
    push?: number;
    up?: number;
    stun?: number;
    damage?: number;
    /** Also from the same team. */
    friends?: boolean;
    /** How far away it came from, for onHit. */
    dist?: number;
    sound?: SoundName | null;
    how?: string;
    weapon?: Partial<Weapon>;
  }): boolean;
  /** For what one may do only every few seconds: true, and then false for so long. */
  ready(name: string, seconds?: number): boolean;
  /** Something that lasts for some seconds from now on, like a boost. 0 ends it. wait(name) is what is left. */
  effect(name: string, seconds: number): void;
  /** Ends all effects, and makes everything ready again. In a race that happens before each round. */
  effect(name: null): void;
  /** Seconds until ready(name) is true again, or an effect is over; 0 when it is. */
  wait(name: string): number;
  heal(amount: number): void;
  kill(by?: Player | null, how?: string): void;
  /** Back to life, at a spawn point when no place is given. */
  revive(pos?: Point): void;
  give(weapon: Weapon | 'fists' | 'club' | 'axe' | 'sword' | 'pistol' | 'rifle' | 'shotgun' | 'paintgun' | 'bow' | null): void;
  setAmmo(n: number): void;
  pickUp(thing: Thing): void;
  drop(): void;

  /** Adds to the score, and tells them: gain(2, 'for a good throw') shows "+2 for a good throw". */
  gain(points: number, text?: string): void;

  // Only this player sees or hears these.
  /** A ring on the floor that goes along, for a game seen from above: which one am I? */
  mark(color?: Color): Thing;
  tip(text: string): void;
  /** An arrow over a place, for who has to go there: up metres above it. It glides along when you call it again, a few
   *  times a second is enough. null takes it away. Bots have none. */
  point(at: Place | null, o?: { up?: number; color?: Color }): void;
  banner(text: string, o?: { sub?: string; color?: Color; secs?: number }): void;
  hud(hud: Hud): void;
  /** Opens a panel: the card of a game, the computer or the wardrobe. Only for a lobby, and once after somebody used a thing. */
  open(panel: 'game', id: string): void;
  /** A small 2D game that runs on the screen of one player, with a list of the best. */
  open(panel: 'mini', id: 'tall-order' | 'hot-air' | 'space-mop'): void;
  /** 'games' is the list of all games, 'night' plans several of them in a row. */
  open(panel: 'computer' | 'wardrobe' | 'pet' | 'horse' | 'games' | 'night'): void;
  sound(name: SoundName, o?: { volume?: number }): void;
  shake(strength?: number): void;
  /** A camera for this player alone: another mode, a fixed place and what it looks at, or one that flies
   *  `back` metres (3) behind a thing, and `up` metres (0) higher. Then the player still looks around, also with left
   *  and right: steer the thing with `turn` and `pitch` (x and z of `input` are 0). What stands in front of the thing gets faint. null is normal. */
  camera(
    o: { mode?: 'third' | 'first' | 'top' | 'side'; at?: Point; to?: Point | Player; fov?: number; follow?: Thing; back?: number; up?: number } | null,
  ): void;
  // Everybody sees these.
  say(text: string, seconds?: number): void;
  emote(name: EmoteName, seconds?: number): void;
  /** Does something with the whole body once, for the eyes only: strikes from above, jumps and slams the ground, whirls around,
   *  casts a spell with both hands, or lunges. Use it for each ability, together with an effect. */
  act(what: 'strike' | 'slam' | 'spin' | 'cast' | 'thrust', seconds?: number): void;

  // Orders for bots and NPCs; they find their way themselves. An order holds until the next one,
  // so giving the same one again is fine.
  goTo(to: Place, o?: { run?: boolean; near?: number }): void;
  /** Goes to some place around, when the last walk is done. */
  wander(o?: { around?: Place; radius?: number; run?: boolean; force?: boolean }): void;
  flee(from: Place, o?: { run?: boolean }): void;
  /** Goes to a thing and uses it (also with hold) or picks it up. */
  useThing(thing: Thing, o?: { run?: boolean }): void;
  lookAt(to: Place): void;
  /** Aims and strikes or fires whenever it can hit. It doesn't walk: use goTo too. error in degrees, delay in seconds. */
  attack(target: Player | null, o?: { error?: number; delay?: number }): void;
  /** Goes for a foe (the nearest one) with the weapon in hand, or throws what it holds, and moves sensibly. */
  fight(foe?: Player, o?: { error?: number; delay?: number }): void;
  /** Anything else comes as onAction, such as 'ability' or '1'. at: looks there first. */
  press(button: 'jump' | 'primary' | 'secondary' | 'crouch' | 'use' | (string & {}), at?: Place): void;
  stop(): void;

  canSee(what: Place, range?: number): boolean;
  /** What the crosshair is on, with its colour. from: where that line begins, beside the head and not in the middle of the body. */
  aim(range?: number): { from: Pos; pos: Pos; dist: number; color: Color; player: Player | null; thing: Thing | null };
  distance(to: Place): number;
  /** Seen from above: 1 is straight ahead, 0 beside, -1 behind. Above 0.9 it is in a narrow beam. */
  facing(to: Place): number;
  /** Whether both are in the same team; false when there are no teams. */
  mate(other: Player | null): boolean;
  /** Living players who are not on the same team, the nearest first. */
  foes(): Player[];
  nearest<T extends Place = any>(list: T[]): T | null;
  /** Those of a list that a move reaches, the nearest first: not farther than `far`, and in front, as facing() counts it
   *  (what is right beside one counts always). size: how much nearer the side of a big one is than its middle. */
  within<T extends Place = any>(list: T[], o: { far: number; wide?: number; most?: number; size?: (one: T) => number }): T[];
  /** For bots: the nearest of the list, or the one that is worth most, that no other bot has claimed. It is theirs
   *  until they claim again, so do it in each bot() call. With worth the list may also have objects of your own. */
  claim<T extends Thing | Player = any>(list: T[]): T | null;
  claim<T extends object = any>(list: T[], worth: (one: T) => number): T | null;
  /** Keeps a few small values for this person until the next match of this game: at most 8000 letters as JSON. */
  save(values: Record<string, any>): void;
  /** Takes an NPC away. */
  removeNpc(): void;
}

/** What game.world takes. */
type World = Parameters<Game['world']>[0];

interface Game {
  /** People and the bots in their places. Fixed for the match: who leaves becomes a bot. */
  players: Player[];
  /** Players that are alive. */
  readonly alive: Player[];
  readonly bots: Player[];
  readonly npcs: Player[];
  /** Players and NPCs. */
  readonly everyone: Player[];
  readonly things: Thing[];
  readonly settings: Record<string, any>;
  /** Your own notes. */
  state: any;
  /** Empty when everybody plays for themselves. */
  readonly teams: { name: string; color: Color }[];
  /** Players of a team, by its number from 0. People choose before the match, and the others are spread
   *  evenly, before setup. So teams may differ in size, but none is empty when there are enough players. */
  team(n: number): Player[];
  /** The points of a team. When teams differ in size, as if all were as many as the largest one. */
  teamScore(n: number): number;
  /** The same for anything else that the players of a team bring together, not rounded. */
  teamSum(n: number, of: (p: Player) => number): number;
  /** Where players start and revive. Set it in setup. Who comes back into a lobby from a game stands where they left it. */
  spawnPoints: SpawnPoint[];
  /** Below this height a character has fallen (-12). */
  killY: number;
  /** No names and no scores by character: nothing in the picture tells players from NPCs. What they wear still
   *  does, so give everybody another look too (randomLook()). */
  anonymous: boolean;

  readonly time: number;
  /** Seconds left, or null. At 0 onTimeUp is called, or the best score wins. */
  timeLeft: number | null;
  setTimer(seconds: number | null): void;
  /** 3, 2, 1 at the end of so many seconds, and then f. With the rounds kit it ends with the round. */
  countdown(seconds: number, f?: () => void): void;
  /** The last part of a match, once, when so many seconds are left: a banner, a bell, and f for what gets different. */
  finale(seconds: number, o: { text: string; sub?: string; color?: Color; secs?: number; sound?: SoundName; music?: MusicStyle | Music }, f?: () => void): void;
  readonly playing: boolean;
  readonly ended: boolean;

  spawn(o: ThingOptions): Thing;
  /** A solid box. */
  block(pos: Point, size: Point, color: Color, o?: ThingOptions): Thing;
  /** Four walls around [width, depth]. Sides: n is -z, s is +z, e is +x, w is -x. */
  room(o: {
    at?: Point;
    size: [number, number];
    height?: number;
    thick?: number;
    /** One colour, or four for n, e, s, w. */
    color?: Color | Color[];
    pattern?: Pattern;
    floor?: Color;
    floorPattern?: Pattern;
    openings?: { side: 'n' | 'e' | 's' | 'w'; at?: number; width?: number; height?: number }[];
  }): Thing[];
  /** A path on the ground through all the points, with round corners; wide: 2.2. Returns places along it, for `avoid`. */
  path(points: Point[], o?: { color?: Color; wide?: number }): Pos[];
  /** Lighter and darker places on flat ground of `size` [width, depth], so that it isn't one plain colour. Take colours near the one of the
   *  ground, and do it before paths and floors. count: 16. wide: from and to how many metres ([4, 9]). */
  patches(o: { size: [number, number]; colors: Color[]; at?: Point; count?: number; wide?: [number, number] }): Thing[];
  /** A wooden fence from one place to another. It is solid. */
  fence(from: Point, to: Point, o?: { color?: Color }): void;
  /** Models at random places in a circle, not nearer than gap to each other and to avoid, and not inside solid things. */
  scatter(
    model: ModelName | ModelName[],
    count: number,
    o?: { at?: Point; radius?: number; inner?: number; gap?: number; avoid?: (Point | Thing | { at: Point; radius: number })[] } & Omit<ThingOptions, 'pos'>,
  ): Thing[];
  /** A place on the floor in a circle or in `size` [width, depth], where nothing solid is. Not nearer than gap (2) to
   *  what is in avoid, and only where `where` says yes. high: up to this height the top of something counts as
   *  floor (0). up is added. null when nothing was found. */
  freePlace(o?: {
    at?: Place;
    radius?: number;
    inner?: number;
    size?: [number, number];
    gap?: number;
    avoid?: (Place | { at: Point; radius: number })[];
    where?: (p: Pos) => boolean;
    high?: number;
    up?: number;
    tries?: number;
  }): Pos | null;
  npc(o?: { pos?: Point; turn?: number; name?: string; look?: Partial<Look>; data?: any }): Player;
  randomLook(): Look;
  /** Makes a model of your own out of simple parts; then use its name like any other. Do it in setup.
   *  It comes before a built-in one with the same name, but animals and what one rides keep theirs.
   *  at is the middle of a part, y = 0 the floor. The colours 'A' and 'B' are color and color2 of the thing.
   *  A shot hits the whole box of `size` around it, even when nobody bumps into it. So something with a hole, such as a gate,
   *  needs a tiny size, and solid boxes of shape 'none' where it is really in the way. */
  model(
    name: string,
    o: {
      parts: Part[];
      size?: Point;
      solid?: 'box' | 'cyl' | null;
    },
  ): void;
  /** Many models at once, as { name: [size, ...parts] } or without the size. prefix comes before each name. */
  models(table: Record<string, any[]>, o?: { prefix?: string; solid?: 'box' | 'cyl' | null | ((name: string) => 'box' | 'cyl' | null) }): void;
  find(tag: string): Thing[];
  /** Removes everything with one of these tags. */
  clear(...tags: string[]): void;

  /** Changes the realm's look or feel. Only what you name. */
  world(o: {
    ground?: { on?: boolean; color?: Color; pattern?: Pattern };
    fog?: { color?: Color; near?: number; far?: number };
    sky?: { top?: Color; bottom?: Color; stars?: boolean; clouds?: boolean; aurora?: boolean };
    /** dir: where it stands, seen from the middle. */
    sun?: { color?: Color; intensity?: number; dir?: Point };
    ambient?: { sky?: Color; ground?: Color; intensity?: number };
    water?: { on?: boolean; color?: Color; level?: number; waves?: number; flow?: number };
    air?: 'none' | 'dust' | 'fireflies' | 'rain' | 'snow' | 'leaves' | 'bubbles';
    /** Metres a second. It carries what floats in the air along, and pushes nobody: that is up to the game. */
    wind?: Point;
    exposure?: number;
    /** How the picture is drawn: soft (round and calm), ink (a comic), paint (a painting), grid (shining
     *  edges on dark), pixel (an old console). Every realm has its own. */
    style?: 'soft' | 'ink' | 'paint' | 'grid' | 'pixel';
    /** Rocks the picture like a ship, 0 to 1. */
    rock?: number;
    /** How far away the camera is, in metres: above, beside or behind the character. */
    height?: number;
    /** With the camera third: how fast the view turns along with who walks to the side, in radians a second (1.7). So one
     *  thumb is enough, which is good for small children. Without it one looks around by hand only. */
    follow?: number;
    /** Seconds in which colours and light go over from what they are now: a sunset is one call with fade: 20. */
    fade?: number;
    move?: { speed?: number; sprint?: number; jump?: number; gravity?: number; grip?: number };
  }): void;

  /** Slow motion for the whole room: everything runs at this share of its speed, 0.1 to 1 (0.3), the characters, what
   *  flies and falls, the sounds, and also game.time, timers, the clock and the dt of tick. People still look around as fast as
   *  ever, so they can aim. secs: for so long, on the clock on the wall; without it until game.slow(1). */
  slow(share?: number, secs?: number): void;

  banner(text: string, o?: { sub?: string; color?: Color; secs?: number }): void;
  /** One line in the corner. */
  feed(text: string): void;
  hud(hud: Hud): void;
  sound(name: SoundName, at?: Place | null, o?: { volume?: number }): void;
  /** A sound of your own: tones one after the other, or each with its own start (at). from and to are Hertz. */
  synth(tones: Tone[], at?: Place | null, o?: { volume?: number }): void;
  /** Changes the music: a style, or its tempo (beats per minute), energy (0-1) and key (semitones). null is
   *  silence. Every realm has its own style, so do this only for a moment that needs it. */
  music(o: MusicStyle | Music | null): void;
  /** sound: heard at the same place, as loud as volume says. slash: the arc of a blade around `at`, `size` metres far, open to
   *  where `to` is. pillar: light that rises around somebody, to heal or to make stronger. charge: light that gathers, before
   *  something big. ring: a wave on the ground, `size` metres far. sparks: something was hit. */
  fx(name: FxName, at: Place, o?: { color?: Color; size?: number; to?: Point; sound?: SoundName; volume?: number }): void;
  shake(strength?: number): void;
  /** A blow that matters: sparks, a wave on the ground, dust, a sound, and a shake for who is near. size: 1 is a good hit, 3 the fall of a
   *  house. slow: so many seconds of slow motion, for everybody, so only for what decides something (true: 0.5). */
  impact(at: Place, o?: { size?: number; color?: Color; sound?: SoundName; volume?: number; slow?: boolean | number }): void;
  /** Flat paint on the front of a thing, for the eyes only: a canvas, a blackboard, a wall. The front of a box looks to -z at
   *  turn 0, so turn it by 180 when people stand at +z. Take it once for each thing, and keep it. */
  sheet(thing: Thing): Sheet;
  /** Takes the colour out of the world, for the eyes only. It comes back in soft patches where the game paints, and climbs up
   *  what stands there. Things with mat 'glow', animals, characters and streamers keep theirs. What lies outside of size
   *  [width, depth], the sky and the light follow the share of all. cell: how fine it is, in metres (2); at most 64 cells to
   *  each side. flowers: colours of the flowers that grow where there is colour, but not in the circles of bare. null: all
   *  colours are back. There is one at a time: a new one begins grey again. */
  grey(o: GreyOptions): Grey;
  grey(o: null): void;
  explode(at: Place, o?: { radius?: number; push?: number; damage?: number; by?: Player; color?: Color }): void;

  /** Both return a function that cancels. */
  after(seconds: number, f: () => void): () => void;
  every(seconds: number, f: () => void): () => void;

  canSee(a: Place, b: Place): boolean;
  /** The first thing or player on the way. solid: only what stops somebody. */
  raycast(from: Point, dir: Point, range?: number, o?: { solid?: boolean }): { pos: Pos; dist: number; thing: Thing | null; player: Player | null } | null;
  /** Height of the highest floor at a point, or null over a hole. */
  floorAt(x: number, z: number): number | null;
  /** Players, best score first. */
  ranking(): Player[];
  /** Calls a hook of the kits and of this game, also one of your own making. */
  hook(name: string, e?: any): any;
  /** Does this game have a hook of that name itself? For kits. */
  has(name: string): boolean;

  /** In a lobby: what one can play here, for the doors. onData says when it has changed. Show a title as it
   *  is, and the names of games that are not for children are hidden from them. */
  readonly games: {
    id: string;
    title: string;
    status: 'published' | 'beta';
    color: Color;
    color2: Color;
    realm: RealmName;
    /** It belongs on a machine, not behind a door. */
    arcade: boolean;
    /** The best score so far of somebody who may come to this lobby. */
    best: { name: string; score: number } | null;
  }[];

  // With the horses kit:
  readonly horses: {
    add(pos: Point, turn: number, coat?: { color?: Color; color2?: Color; color3?: Color; style?: AnimalStyle }, more?: ThingOptions): Thing;
    /** The horse that somebody rides. */
    of(p: Player): Thing | null;
    getOff(p: Player): void;
  };
  // With the pets kit:
  readonly pets: {
    /** Each animal: the hidden character that walks, and the thing that one sees. */
    readonly all: { npc: Player; pet: Thing }[];
    /** look: { model: 'dog' | 'cat' | 'husky' | 'sheep', color, ... }. With area it lives there and follows nobody. */
    add(pos: Point, look: ThingOptions, area?: { at: Point; radius: number }): void;
    /** Hearts, its voice, and now and then a trick. */
    happy(pet: Thing): void;
  };

  // With the rounds kit:
  readonly round: number;
  /** Set it in setup, when a match needs fewer. */
  rounds: number;
  /** false between rounds. */
  readonly live: boolean;
  /** For each team, or for each player when there are no teams. */
  readonly roundWins: number[];
  endRound(o?: { winners?: Player[]; team?: number; points?: number; text?: string; sub?: string; color?: Color }): void;
  /** Like after and every, but only until this round is over. */
  readonly inRound: { after(seconds: number, f: () => void): () => void; every(seconds: number, f: () => void): () => void };
  // With the zone kit:
  readonly zone: { at: Pos; radius: number };
  inZone(p: Point | Player): boolean;
  // With the shove kit; bots use press:
  shove(p: Player): boolean;
  // With the floor kit:
  readonly floor: {
    /** The tiles that are still there. tile.data.far is how far from the middle. */
    readonly tiles: Thing[];
    at(p: Place): Thing | null;
    drop(tile: Thing | null): void;
    /** Sends a bot that has no tile under it to one near by. true when it had to. */
    escape(bot: Player): boolean;
  };
  /** With the archery kit: lets an arrow fly from a player towards a place. pull: 0 to 1. */
  shoot(p: Player, to: Point, pull?: number): void;
  // With the arcade kit: true when it was the last life. loseAll takes one from everybody.
  lose(p: Player): boolean;
  loseAll(): boolean;
  /** With the rescue kit: this one sits down and waits for a friend. */
  fall(p: Player): void;
  /** One level up: says so, and calls onLevel after a pause. points are for everybody who still plays. */
  nextLevel(o?: { points?: number; text?: string; sub?: string; pause?: number }): void;
  // With the race kit. The road is a list of points, five metres from each other; i goes on over the line.
  readonly race: {
    readonly wide: number;
    readonly road: Pos[];
    /** The one of your tracks that is driven now. */
    readonly track: any;
    at(i: number): Pos;
    /** The turn of the road there. */
    heading(i: number): number;
    /** How much it bends there, in degrees: more than 0 to the left. */
    bend(i: number): number;
    /** A place next to the middle of the road, to the right. */
    beside(i: number, side: number, up?: number): Pos;
    /** How far a place is from the road. */
    off(pos: Point): number;
    order(game: Game): Player[];
    /** Drives a bot along the road in a lane of its own, or to a place. false when it is not racing now. */
    follow(bot: Player, to?: Point): boolean;
    /** Calls make for so many random places that are at least `far` metres from the road. */
    land(count: number, far: number, make: (at: Pos, off: number) => void): void;
    /** Puts somebody back on the road. */
    back(p: Player): void;
    /** Who is through, in this order. */
    readonly done: Player[];
  };
  /** With the jumping kit. i: at which point of the road. down: until then it lies on the ground. stumble: somebody is slow for a moment,
   *  and `more` seconds longer, and their row of perfect jumps is over. */
  readonly jumps: {
    readonly fences: { i: number; kind: string; high: number; things: Thing[]; down: number }[];
    stumble(p: Player, text: string, more?: number): void;
  };
  /** With the felling kit: one step of something that falls over. true for as long as it falls. */
  topple(f: Falling, dt: number): boolean;
  /** With the felling kit: an axe in wood, a tree that begins to fall, and one that has come down. */
  woodSound(name: 'chop' | 'creak' | 'crash', at?: Place | null, o?: { volume?: number }): void;
  /** With the felling kit: the parts for a model of the lowest piece of a tree. cut: 0 is whole, 1 to 3 has a notch that gets
   *  deeper, and 4 is what stays when the tree is down. The notch looks to +z: with turn: V.turn(d) it is on the side of who
   *  hits in the direction d. root: how wide and high the foot is. */
  stump(cut: number, o: { wide: number; high: number; root: [number, number]; bark: Color | 'A' | 'B'; wood: Color }): Part[];
  // With the cars kit:
  readonly cars: {
    add(o: CarOptions): Car;
    readonly all: Car[];
    /** The car that somebody is on. */
    of(p: Player): Car | null;
  };
  /** With the cars kit: streets between places [x, z], and which of them are joined, by their numbers. */
  streets(nodes: Point[], edges: Point[]): Streets;
  // With the credit kit:
  lastHitter(p: Player): Player | null;

  /** Ends the match. Without winners the best score (or team) wins. */
  end(o?: { winners?: Player | Player[]; team?: number; reason?: string }): void;
}

/** A place on a sheet, in metres: x from its middle to the right of who looks at it, y from its lower edge up. */
type Spot = [x: number, y: number];
/** What game.sheet gives. New paint covers the old. A sheet has room for 600 lines with 12000 places, and a match for 12 sheets. */
interface Sheet {
  /** A round brush goes through one or many places. Gives the number of the line. wide: in metres (0.1). color: null rubs out. */
  line(at: Spot | Spot[], o?: { color?: Color | null; wide?: number }): number;
  /** Goes on with a line. Only what is new is sent, so do it in every tick while somebody draws. */
  more(line: number, at: Spot | Spot[]): void;
  /** Takes a line away again, and what was below it is there as before. */
  remove(line: number): void;
  clear(): void;
}

interface GreyOptions {
  size: [number, number];
  at?: Point;
  cell?: number;
  flowers?: Color[];
  bare?: (Point | { at: Point; radius: number })[];
}
/** What game.grey gives. Painting a place again costs nothing, so a game may do it all the time. */
interface Grey {
  /** Brings the colour back in a circle, or takes it away. Returns how many square metres have changed. */
  paint(at: Place, radius: number): number;
  wash(at: Place, radius: number): number;
  /** How much has its colour, 0 to 1: of everything, or of a circle. */
  share(at?: Place, radius?: number): number;
}

/** A place to start at: x, y, z. A fourth number is the turn; without it one looks to the middle. */
type SpawnPoint = Point;

interface GameDefinition extends Hooks {
  name: string;
  /** One or two sentences: the aim and the twist. */
  about: string;
  /** What the game is meant to be, in 10 to 20 plain lines for whoever works on it, up to 4000 letters: who one is and wants what,
   *  how it goes from beginning to end, what makes it tense, how it ends, and what must never happen. Players don't see it.
   *  Write it before the code, and change it before the code. No numbers that stand in the code anyway. */
  story?: string;
  realm: RealmName;
  /** 'everyone': fine for a child of six. '12': guns, frights or fighting to the death, still a cartoon.
   *  Nothing harder than that belongs here. Without a rating it counts as '12'. */
  rating?: 'everyone' | '12';
  /** Ready-made rules: use: [rounds({ count: 3, last: true })]. */
  use?: Kit[];
  music?: MusicStyle | Music;
  /** 'side' is flat: everybody stays at z = 0, x goes right, and W jumps too. Bots walk straight to where
   *  they shall go, and jump over gaps and up to what is higher. */
  camera?: 'third' | 'first' | 'top' | 'side';
  /** What everybody is in this game: each realm dresses the characters for the place (manor guest,
   *  nightwood ranger, neon robot, toyfactory worker, north viking, moon astronaut, castle knight), and here you choose another one, or
   *  'own' for the clothes from the wardrobe. Colours, face and build stay. player.look has the result. */
  costume?: 'own' | 'viking' | 'winter' | 'robot' | 'ranger' | 'worker' | 'guest' | 'racer' | 'pilot' | 'astronaut' | 'knight' | 'diver' | 'baker';
  /** fill: bots join up to this number. */
  players: { min?: number; max: number; fill?: number };
  /** Seconds; 0 for no timer. Without it 180, but 0 with the kits rounds, race and arcade. */
  duration?: number;
  /** Two to four. Take names and colours from game.teams, not from here: a game night can have teams of its own. */
  teams?: { name: string; color?: Color }[];
  /** In which ways it can be played, the usual one first. With several, the host chooses. 'alone' is everybody for
   *  themselves: game.teams is empty then, and player.team -1. 'together' is the same for a game against the world: stop hits
   *  between players in onHit. Without `teams`, 'teams' means red against blue.
   *  A game that only asks player.foes() and gives points to players needs nothing else: the points of a team count
   *  together, a weapon and a shove leave the own team alone, and the names have the colour of the team. */
  modes?: ('alone' | 'together' | 'teams')[];
  /** Not a match but a place to meet, where people come and go: an admin can make it the lobby of the server.
   *  It has no countdown, no end and no bots. Give it rating: 'everyone', because children are there too. */
  lobby?: boolean;
  /** A small game for one or two about the best score, which its card shows, so give points generously. It gets no
   *  door in the standard lobby; it is under "All games". See the arcade kit. */
  arcade?: boolean;
  /** It has no last round: it gets harder until everybody has lost, and the question is how long that takes. The card says
   *  "Endless". Arcade games are that anyway. Give it duration: 0, and an end that comes for certain. */
  endless?: boolean;
  /** 'time': the score is seconds, and all lists show it as 12:34. It is still the more the better. */
  scores?: 'points' | 'time';
  /** Seconds until the dead come back by themselves; leave it out for no revival. */
  respawn?: number;
  /** What the host can change. Read game.settings.<key>. */
  settings?: Record<
    string,
    { type: 'number' | 'boolean' | 'choice'; label: string; default: any; min?: number; max?: number; step?: number; options?: string[] }
  >;
  /** Shown before the start. WASD, mouse, Space, Shift and E are known; name what is special.
   *  The buttons on a touch screen and the names for a gamepad come from here, so list every key that the
   *  game needs and write it like this: 'Click', 'Right click', 'Drag', 'E', 'Hold E', 'Q', 'R', 'C',
   *  'Space', 'F' (bow), and 'Wheel' for choosing one of hud.slots. Better not '1 2 3 4'. The label begins with a short verb, because the button shows it. */
  controls?: { key: string; label: string }[];
  /** How well it plays on each device. The engine guesses it from the camera and the controls; name only
   *  what it gets wrong. 'hard' still works, but others have it much easier. */
  devices?: { [device in 'phone' | 'tablet' | 'laptop' | 'pc' | 'gamepad']?: 'good' | 'ok' | 'hard' };
  /** Up to 6 short words to find it by. Take those that other games have. 'prototype' marks one that is still being tried out:
   *  it comes to a server as a beta. */
  tags?: string[];
  /** Who has made it. The card says so on servers where the game belongs to nobody. */
  author?: string;

  /** For a game that counts 3, 2, 1 by itself: the seconds until it goes. The engine then leaves its own countdown
   *  out, start() comes at once, and one reads meanwhile what the game is about. rounds({ ready }) sets it. */
  counts?: number;

  /** What somebody has built by hand in the workshop, which writes this list. With `was` it is a thing that the script makes: its model
   *  or shape and the place that the script gives it, and here is what is different. `gone` takes it away. Without `was` it is a new thing.
   *  What the script puts somewhere by chance can't be named like this. */
  handmade?: (ThingOptions & { was?: string; gone?: boolean })[];

  /** Builds the world. The players are there and get their places afterwards. */
  setup(game: Game): void;
  /** Own fields and helpers are fine: this.helper(game). */
  [more: string]: any;
}

/** What the engine calls, in a game and in a kit. */
interface Hooks {
  setup?(game: Game): void;
  /** After the countdown of the engine. */
  start?(game: Game): void;
  /** 30 times a second. Keep it small. */
  tick?(game: Game, dt: number): void;
  /** 5 times a second for every living bot: give it orders. Without this hook the engine plays for them:
   *  they fight, run to things with touch, use things and wander. Write it when the game has a trick. */
  bot?(game: Game, bot: Player, dt: number): void;
  /** What a person sees on the edge of the screen: asked a few times a second, and after each button. Kits put
   *  theirs below it, and what the game says wins. Use this instead of player.hud wherever you can. */
  hud?(game: Game, player: Player): Hud | void;
  spawnPoint?(game: Game, player: Player): SpawnPoint | null;

  onUse?(game: Game, e: { player: Player; thing: Thing }): void;
  /** In a lobby: 'games' when game.games has changed. */
  onData?(game: Game, e: { what: string; value: any }): void;
  /** Somebody begins to hold E at a thing with hold. */
  onWork?(game: Game, e: { player: Player; thing: Thing }): void;
  /** Return false when nothing has happened: then it is asked again while they stand there. */
  onTouch?(game: Game, e: { player: Player; thing: Thing }): boolean | void;
  onLeave?(game: Game, e: { player: Player; thing: Thing }): void;
  onPickup?(game: Game, e: { player: Player; thing: Thing }): void;
  /** onPickup and onDrop are for what people do. player.pickUp() and drop() in your script call neither. */
  onDrop?(game: Game, e: { player: Player; thing: Thing; thrown: boolean }): void;
  /** Return false to stop the normal shove. */
  onThrowHit?(game: Game, e: { player: Player; by: Player | null; thing: Thing; speed: number; dir: Pos }): boolean | void;
  onThingLand?(game: Game, e: { thing: Thing; speed: number }): void;
  /** player ran into other. */
  onBump?(game: Game, e: { player: Player; other: Player; force: number }): void;
  /** A weapon hit. Return false to stop its damage, push and stun. */
  onHit?(game: Game, e: { player: Player; by: Player; weapon: Weapon; damage: number; dist: number; dir: Pos }): boolean | void;
  /** A hit or a throw that counted, because neither a kit nor the game has stopped it. */
  onStruck?(game: Game, e: { player: Player; by: Player }): void;
  onHitThing?(game: Game, e: { player: Player; thing: Thing; pos: Pos }): void;
  /** Every shot, with where it ended. */
  onShot?(game: Game, e: { player: Player; pos: Pos; target: Player | null; thing: Thing | null }): void;
  /** Somebody has let go of the string of a bow, or thrown. pull: how far it was drawn, 0.2 to 1 (from 0 for a throw). player.aim() says where to. */
  onLoose?(game: Game, e: { player: Player; pull: number }): void;
  /** With the pets kit, about twice a second for each animal. when: 'first', 'busy' when it fetches nothing, 'follows' next
   *  to its friend, 'alone' when it would walk around; and 'use' when player strokes it. Return true when it does something
   *  of yours instead. */
  onPet?(game: Game, e: { npc: Player; pet: Thing; when: 'first' | 'busy' | 'follows' | 'alone' | 'use'; player?: Player }): boolean | void;
  /** With the horses kit: somebody wants to ride. Return false when they can't. */
  onMount?(game: Game, e: { player: Player; horse: Thing }): boolean | void;
  /** With the archery kit: an arrow has met a thing. ring: 5 is the middle of a target, 1 its edge, 0 anything else.
   *  off: metres from its middle. false: it doesn't count, and the arrow flies on. true: it stays in the thing, as in a target, and
   *  goes where that goes, also with a thing that is attached to somebody. pull: how far the bow was drawn, 0.2 to 1. */
  onArrow?(game: Game, e: { player: Player; thing: Thing; pos: Pos; off: number; ring: number; pull: number }): boolean | void;
  /** With the archery kit: an arrow has hit nothing. */
  onMiss?(game: Game, e: { player: Player }): void;
  onDeath?(game: Game, e: { player: Player; by: Player | null; how: string }): void;
  onRevive?(game: Game, e: { player: Player }): void;
  /** Below killY. Without this hook a player dies. */
  onFall?(game: Game, e: { player: Player }): void;
  /** A hard landing; speed 13 is a fall of about 4 m. Also a plane that flies against something. */
  onLand?(game: Game, e: { player: Player; speed: number }): void;
  /** "primary" (left click), "secondary" (right click), "ability" (Q), "reload" (R), "1" to "9". */
  onAction?(game: Game, e: { player: Player; action: string }): void;
  onEmote?(game: Game, e: { player: Player; emote: EmoteName }): void;
  /** In a lobby, where people come and go: game.players has them already, or not any more. */
  onJoin?(game: Game, e: { player: Player }): void;
  onPart?(game: Game, e: { player: Player }): void;
  /** Somebody takes over from a bot, or a bot from somebody who has left. player.data stays. */
  onSwap?(game: Game, e: { player: Player }): void;
  /** player.look, player.pet and player.horse are new: somebody has changed them, or somebody else plays now
   *  (then it comes after onSwap). */
  onDress?(game: Game, e: { player: Player }): void;
  /** An NPC has done its order. */
  onArrive?(game: Game, e: { npc: Player }): void;
  onTimeUp?(game: Game): void;
  // With the rounds kit: everybody is alive and in place again. Hand out weapons and tasks here.
  onRound?(game: Game, e: { round: number }): void;
  onRoundEnd?(game: Game, e: { round: number; winners: Player[] }): void;
  /** With the rounds kit and in a race: the round runs. With `ready` that is when the countdown is over. */
  onGo?(game: Game, e: { round: number }): void;
  /** With the rescue kit: somebody is up again. friend: who has helped, or null. */
  onRise?(game: Game, e: { player: Player; friend: Player | null }): void;
  /** With the arcade kit, after game.nextLevel(): build the next one. */
  onLevel?(game: Game, e: { level: number }): void;
  /** With the race kit: a new track is there. Build what stands beside it; it goes away with the track. */
  onTrack?(game: Game, e: { track: any; road: Pos[]; round: number }): void;
  /** With the race kit: every step, for everybody who is still racing. Set p.speed here, with p.race.help in it.
   *  Without it the kit does that, slower beside the road. */
  onDrive?(game: Game, e: { player: Player; dt: number }): void;
  onLap?(game: Game, e: { player: Player; lap: number }): void;
  /** With the jumping kit: a perfect jump, and how many there are in a row now. */
  onJump?(game: Game, e: { player: Player; row: number }): void;
  /** With the race kit: over the last line. */
  onThrough?(game: Game, e: { player: Player; place: number; secs: number }): void;
  /** With the collect and loot kits. Without it, collect gives points. false leaves the thing there. */
  onCollect?(game: Game, e: { player: Player; thing: Thing }): boolean | void;
  /** With the cars kit: it has driven into something, at most once a second. */
  onCrash?(game: Game, e: { car: Car; speed: number }): void;
  /** With the shove kit: by has shoved player. */
  onShove?(game: Game, e: { player: Player; by: Player; dir: Pos }): void;
  /** With the lobby kit: these games are published. Build a door for some of them, with the tag 'door'. */
  onGames?(game: Game, e: { games: Game['games'] }): void;
  /** With the zone kit: somebody went in or out. Without it there is a tip. */
  onZone?(game: Game, e: { player: Player; inside: boolean }): void;
}

// --- KITS ---
// Rules that many games share, for use: [...]. A kit is an object with hooks like a game, so
// { onTouch(game, e) { ... } } is one too. Kits come before the game in each hook.
interface Kit extends Hooks {
  settings?: GameDefinition['settings'];
  /** As in a game. */
  counts?: number;
  duration?: number;
  [hook: string]: any;
}

/** Rounds: revives everybody, says which round it is, pauses, counts, ends the match. Adds the settings
 *  "rounds" (or "wins") and "seconds" by itself. Calls onRound and onRoundEnd. */
declare function rounds(o?: {
  count?: number;
  /** Instead of count: the first team, or player when there are no teams, with so many won rounds wins.
   *  When nobody gets there in three times as many rounds, who is ahead. */
  wins?: number;
  /** Ends the round when one player or one team is left. Otherwise call game.endRound(). */
  last?: boolean;
  /** With last: one sees the end of a round in slow motion. */
  slow?: boolean;
  seconds?: number;
  /** Points for each winner of a round. */
  points?: number;
  pause?: number;
  /** Everybody stands still for so many seconds, with a countdown. game.live is true from then on. The match then
   *  has no other countdown: the first round starts at once, with 6 seconds to read what the game is about. */
  ready?: number;
  /** Who is something special, in turn: { hunter: 1 } or { hunter: (n) => (n > 6 ? 2 : 1) }. Read p.role. */
  roles?: Record<string, number | ((players: number) => number)>;
  /** At least so many rounds that everybody has had a role once, and all of them as often when only few play. game.rounds is the number. */
  turns?: boolean;
  sub?: string | string[];
  banner?: false;
  reason?: string;
}): Kit;
/** Points and a line of text for who knocked somebody out, also by a shove off the edge. */
declare function credit(o?: { points?: number; within?: number; text?: (by: string, who: string) => string; alone?: (who: string) => string }): Kit;
/** An invisible fence: a circle or a rectangle [width, depth]. high: 8 metres. With 1.7 nobody jumps over it from the
 *  ground, and what is thrown or aimed higher goes past it. */
declare function bounds(o: { radius?: number; size?: [number, number]; at?: Point; high?: number }): Kit;
/** Things to run over for points; they come back. area: a radius, [width, depth] or a function. */
declare function collect(o?: {
  model?: ModelName;
  count?: number;
  every?: number;
  area?: number | [number, number] | (() => Point);
  value?: number;
  sound?: SoundName;
  tag?: string;
  /** Metres above the floor. */
  up?: number;
  thing?: ThingOptions;
  data?: any;
}): Kit;
/** Weapons that lie around, by name or your own: of each kind about as many, far from each other, and new ones
 *  in each round. Who has nothing that works takes one by walking over it. With E one swaps, and leaves the old one there.
 *  drop: who dies leaves the weapon there, with what is left in it. put: Q puts it down, also for a friend. */
declare function loot(o?: {
  weapons?: (string | Weapon)[];
  count?: number;
  every?: number;
  area?: number | [number, number] | (() => Point);
  tag?: string;
  drop?: boolean;
  put?: boolean;
  /** More for the thing that lies there. */
  thing?: ThingOptions;
}): Kit;
/** A circle that shrinks in some seconds, and hurts outside. It begins again with each round. With
 *  seconds: null you move it: game.zone.at and game.zone.radius. heal is for who is inside. */
declare function zone(o?: {
  from?: number | ((game: Game) => number);
  to?: number;
  seconds?: number | null;
  damage?: number | ((game: Game) => number);
  heal?: number;
  at?: Point;
  color?: Color;
}): Kit;
/** Everybody can shove who stands in front of them, every few seconds. Not the own team, unless friends. */
declare function shove(o?: {
  button?: 'primary' | 'secondary' | 'ability';
  every?: number;
  range?: number;
  push?: number;
  up?: number;
  stun?: number;
  friends?: boolean;
}): Kit;
/** A floor of tiles, round (radius) or [columns, rows] (size). It falls apart from the outside, faster and
 *  faster, and what stands on a tile falls with it. It is whole again in each round. every: null leaves it
 *  to game.floor.drop. */
declare function floor(o?: {
  tile?: number;
  radius?: number;
  size?: [number, number];
  at?: Point;
  /** What a tile looks like, by its place. */
  look?: (x: number, z: number, column: number, row: number) => ThingOptions;
  /** Seconds until the first one falls, and between two. */
  first?: number | ((game: Game) => number);
  every?: number | ((game: Game) => number) | null;
  /** The time between two is multiplied by this (0.985), down to least (0.35). */
  faster?: number;
  least?: number;
  /** How far from strictly outside to inside, in metres. */
  mix?: number;
  /** How a tile falls: the seconds before, the metres, its colour then. */
  after?: number;
  depth?: number;
  warn?: Color;
  fx?: FxName;
}): Kit;

/** The screen of an old arcade machine: a dark field in a frame, a camera that stands still, a big score and
 *  lives. From the side the field goes from -width/2 to width/2 and up from 0; with view 'top' it lies on the
 *  floor around the middle. game.lose(player) takes a life, and the match ends when nobody has one. Each
 *  player's lives are in player.data.lives, and game.state.level is yours to raise. */
declare function arcade(o?: { size?: [number, number]; view?: 'side' | 'top'; lives?: number; color?: Color }): Kit;

/** Arrows for the weapon 'bow': they fly in a curve from whoever lets go, and game.shoot(player, to, pull) shoots one for a
 *  bot. hits: the tags of what they can hit. Those with the model 'target' (which comes with the kit) count from the
 *  front, and the arrow stays in them; everything else is as round as it is high, and the arrow flies on through it,
 *  unless onArrow says true.
 *  walls: they stop at what is solid. floor: the height where they end. onArrow and onMiss say what happened. */
declare function archery(o?: { hits?: string[]; walls?: boolean; floor?: number }): Kit;

/** A parachute to see over everybody whose ride is 'glide'. With from it also opens by itself for who falls
 *  from so many metres. when says who may have one. */
declare function parachutes(o?: { from?: number; color?: Color; when?: (p: Player, game: Game) => boolean }): Kit;

/** Nobody is out for good. game.fall(player) makes somebody sit down and call for help. A friend who stays within `near`
 *  metres (1.8) for `secs` (1.5) gets them up again, and so does waiting for `alone` seconds (10).
 *  onRise says who is up: give them their hearts back there. */
declare function rescue(o?: { near?: number; secs?: number; alone?: number }): Kit;

/** Trees and masts that fall over: call game.topple(f, dt) in each tick for as long as it says true, and then remove f.thing.
 *  Nothing else happens by itself: what is hit, and what is left of it, is up to the game. */
declare function felling(): Kit;

/** Cars for a whole crew, like a fire engine: who has the first seat steers, and the others stand on it, look around and use
 *  what they have in their hands. const car = game.cars.add({ ... }), and in each tick
 *  car.drive(who.isBot ? car.pilot(next, far, dt) : car.wants(who), dt). For one person in a car see player.ride. */
declare function cars(): Kit;
interface CarOptions {
  pos: Point;
  turn?: number;
  /** The floor that they stand on: width, height, length. Nobody sees it; the looks come with car.add. */
  size: [number, number, number];
  /** Where they stand, seen from the middle of the car: x to the right, z to the back. The first one steers. */
  seats?: Point[];
  /** Metres a second (10.5). */
  speed?: number;
  /** How far the rear axle is behind the middle, and from the front one. */
  axle?: number;
  long?: number;
  /** Four of them. at: how far to the side, and how high. A model of yours, with its axle along z: they roll and steer. */
  wheels?: { at: [number, number]; model: ModelName; color?: Color; color2?: Color };
  tag?: string;
}
interface Car {
  /** The floor. Its data.car is the car. */
  readonly base: Thing;
  readonly at: Pos;
  readonly turn: number;
  /** How fast it is right now. Set it to give it a push. */
  v: number;
  speed: number;
  /** The engine runs, and one hears it. */
  on: boolean;
  /** Who is where, or null. */
  readonly seats: (Player | null)[];
  /** Seconds since who steers has touched anything, from wants(p, dt). Let somebody else take the wheel then; don't drive for
   *  a person. */
  readonly idle: number;
  /** Something that goes along, at a place seen from the middle of the car. */
  add(o: ThingOptions & { pos: Point }): Thing;
  /** Where a place on the car is in the world. */
  spot(p: Point): Pos;
  /** Gets on, to the best free seat; a person takes the wheel from a bot. The number of the seat, or -1. */
  enter(p: Player): number;
  put(p: Player, seat: number): void;
  /** Takes the wheel. Who had it gets the seat that is free now. */
  wheel(p: Player): void;
  /** Gets off, beside the car. stay: stays where they are. */
  leave(p: Player, stay?: boolean): void;
  wants(p: Player, dt?: number): { go: number; side: number };
  pilot(to: Point, far: number, dt: number, wait?: boolean): { go: number; side: number };
  /** Drives into something: then onCrash is called. */
  drive(o: { go?: number; side?: number }, dt: number, brake?: boolean): void;
  place(pos: Point, turn?: number): void;
  /** Shows a way to who drives: arrows on the street, a ring where it ends, and an arrow over the car that turns before a corner
   *  comes. Call it a few times a second; null takes it away. look: where the arrow points at the end. only: who sees it. */
  show(route: Route | null, o?: { look?: Point; only?: Player[] | null }): void;
  remove(): void;
  [more: string]: any;
}
interface Route {
  /** The place on the street where it begins, and the corners up to its end. */
  start: Pos;
  way: Pos[];
  long: number;
  /** The next corner that is farther than so many metres from a place, or the end. */
  next(from: Place, far: number): Pos;
}
interface Streets {
  readonly nodes: Pos[];
  /** Numbers of streets where nobody gets through right now. */
  readonly shut: Set<number>;
  street(place: Place): { i: number; a: number; b: number; on: Pos; far: number };
  /** All ways from a place. to: the corners up to the place on the street that is nearest to where one wants to go. */
  from(at: Point, turn?: number): { to(place: Place): Route };
  along(at: Place, way: Point[], far: number): { at: Pos; turn: number; rest: number } | null;
}
interface Falling {
  /** It turns around the middle of its bottom, which is `foot` metres (0) above the ground at `at`. */
  thing: Thing;
  at: Point;
  foot?: number;
  /** Where to, how long it is, and its size compared to a normal tree: a big one falls slower. */
  d: Point;
  tall: number;
  k?: number;
  /** Radians, and radians a second: begin with { a: 0.07, w: 0.3 }. */
  a: number;
  w: number;
  /** It is down at this angle, in radians. Without it, when it lies flat. */
  end?: (d: Pos) => number;
  /** Set it to a direction, and the tree turns there while it falls. */
  to?: Point;
  /** What stands in its way, `far` metres from it. onMeet comes once for each, when it gets there. */
  meets?: { far: number; [more: string]: any }[];
  onMeet?: (m: any) => void;
  /** It comes down on somebody. side: away from it. Comes in every step, so ask player.wait or ready. */
  onHead?: (p: Player, side: Pos) => void;
  [more: string]: any;
}

/** What every lobby needs. Who uses a thing with data: { open: 'wardrobe' } gets that panel, and { open: 'game', id } or
 *  { open: 'mini', id } a game: everything that player.open takes. Who falls comes back. And onGames is called at the start,
 *  when the published games have changed, and once a day: build the doors there. Things with the tag 'door' are gone by then. */
declare function lobby(): Kit;

/** A small football field with two goals, a ball that stays in it, and a board that counts. size: [width, length]. */
declare function football(o: { at: Point; size?: [number, number]; ball?: ThingOptions }): Kit;

/** Horses to ride: E gets on and off. game.horses.add puts one there. A horse that was left goes home after `back`
 *  seconds (60). speed: 2.3. tip: what one reads on it, or null. */
declare function horses(o?: { speed?: number; back?: number; tip?: string | null }): Kit;

/** Animals that walk around, come along and like to be petted, and the own pets of the people who are here. They run
 *  within radius (24) of at, and the dogs bring back a loose thing with the tag 'throw'. game.pets.add puts one there. */
declare function pets(o?: { at?: Point; radius?: number }): Kit;

/** A cup of races, one on each track: the road, the line, laps, places, points, a map, and the way back for who is
 *  lost. Players have player.race = { at, lap, place, near, out, help, end }: how far on the road they are, how far from
 *  its middle, whether that is beside it, and a factor for the speed that helps who is behind (for bots their skill is
 *  in it). Give them their ride in setup. Bots drive by themselves; a bot() of your own calls game.race.follow(bot).
 *  It brings the rounds kit. */
declare function race(o: {
  /** way: the corners in the order in which one drives, [x, z, x, z, ...] or [[x, z], ...]. The road is a smooth
   *  curve through them. */
  tracks: { name: string; way: number[] | [number, number][]; [more: string]: any }[];
  laps?: number;
  /** How wide the road is, in metres. */
  wide?: number;
  /** For each place. */
  points?: number[];
  /** Its colour. false: you lay it yourself in onTrack. */
  road?: Color | false;
  line?: { color?: Color; poles?: Color };
  /** For game.world, before each track; what the track has as `world` comes on top. */
  world?: Parameters<Game['world']>[0];
  /** How well bots drive: from, to. [0.86, 0.96] */
  skill?: [number, number];
  /** So far beside the road one is lost, in metres. */
  far?: number;
  /** How they line up: how many in a row, and how many points of the road (5 m each) from row to row. [2, 1] */
  grid?: [number, number];
  /** More for the rounds kit. */
  rounds?: Parameters<typeof rounds>[0];
}): Kit;

/** For horses in a race, after the race kit: fences where the road is straight, and carrots in its curves. Who is highest right over a
 *  fence is faster for a moment, and faster for each more in a row. Who is too low stumbles, and a carrot spurs the horse.
 *  player.data.carrots and player.data.row say how many somebody has. In `onDrive` the speed is there already: multiply it.
 *  A track can say more: { kinds: ['rails', 'hedge', 'wall', 'brook', 'row'], row: what a row is made of, with its size, gap: points of the
 *  road between two (5), high: so much higher (1), brook: its colour, carrots: { start: 1, most: 3, every: 7, both: false } }. */
declare function jumping(o?: {
  /** How fast one may still go up or down over a fence for a perfect jump (3). */
  exact?: (p: Player) => number;
  /** For how many seconds one is slow after a stumble (0.9). */
  stumble?: (p: Player) => number;
  /** Where a fence may stand: how many degrees the road bends there at most, and up to how many points behind it. [13, 2] */
  straight?: [number, number];
  /** When bots jump, as a share of the right time: from, to. good: [0.8, 1.3], miss: [0.1, 0.45]. worse: so much more often they miss (0). */
  bots?: { good: [number, number]; miss: [number, number]; worse?: number };
}): Kit;

declare function defineGame<T>(definition: GameDefinition & T & ThisType<T & GameDefinition>): void;

/** Random numbers: rand(5) is 0-5, rand(2, 5) is 2-5, randInt(1, 6) is a die. */
declare function rand(a?: number, b?: number): number;
declare function randInt(from: number, to: number): number;
declare function chance(p: number): boolean;
declare function pick<T = any>(list: readonly T[]): T;
declare function shuffle<T = any>(list: readonly T[]): T[];
/** The one of a list that is worth most, or null: best(game.players, (p) => p.score). */
declare function best<T = any>(list: readonly T[], worth: (one: T) => number): T | null;
declare function clamp(v: number, min: number, max: number): number;
declare function lerp(a: number, b: number, t: number): number;
/** A color between two others, all of them as '#rrggbb': 0 is the first one, 1 the second one. */
declare function mix(a: Color, b: Color, t: number): Color;
declare const V: {
  add(a: Point, b: Point): Pos;
  sub(a: Point, b: Point): Pos;
  scale(a: Point, k: number): Pos;
  len(a: Point): number;
  norm(a: Point): Pos;
  lerp(a: Point, b: Point, t: number): Pos;
  dist(a: Place, b: Place): number;
  /** Distance without the height. */
  flat(a: Place, b: Place): number;
  /** The turn that looks from a to b; with one argument the turn of a direction, like a speed. */
  turn(a: Place, b: Place): number;
  turn(direction: Point): number;
  /** How far up a direction goes, in degrees; less than 0 is down. */
  pitch(direction: Point): number;
  /** Where a turn looks to. V.dir(p.turn, p.pitch) is where somebody looks. */
  dir(turn: number, pitch?: number): Pos;
  /** The same place at another height, 0 when there is none: V.at(p) is the floor below p. */
  at(place: Place, y?: number): Pos;
  /** A place as seen from something with a turn: V.from(door, door.turn, [1, 2, -0.5]) is one metre to its right, two up
   *  and half a metre in front of it. */
  from(place: Place, turn: number, by: Point): Pos;
  /** So far from a place: in a direction, or to where a turn looks. V.go(p, p.turn, 2) is two metres in front of p. */
  go(from: Place, to: Point | number, far: number): Pos;
  /** How far one has to turn to get from one turn to another, -180 to 180. */
  bend(from: number, to: number): number;
  /** For what is thrown and moves with moveTo: the speed that brings it from one place to another in so many seconds, and
   *  where it is after t of them. g pulls it down (18). */
  lob(from: Place, to: Place, seconds: number, g?: number): Pos;
  flown(from: Place, speed: Point, t: number, g?: number): Pos;
  /** How much two directions agree, without the height: 1 is the same, 0 is across, -1 is against. */
  dot(a: Point, b: Point): number;
  /** For what walks by itself with moveTo: the place where it wants to go, or one beside the circle when that is inside of
   *  it, a little farther around. So it goes around things instead of through them. */
  around(to: Point, at: Place, r: number): Pos;
  /** The tilt of a thing that leans so many degrees to where the turn `to` looks. turn: its own. */
  lean(to: number, degrees: number, turn?: number): Pos;
  /** Point i of n on a circle. */
  circle(radius: number, i: number, n: number, y?: number): Pos;
  /** All n points of a circle. from: which part of a step it begins with. */
  ring(radius: number, n: number, y?: number, from?: number): Pos[];
  /** A smooth curve through points: at 1.5 it is halfway from the second to the third. closed (true): it goes round. */
  curve(points: Point[], at: number, closed?: boolean): Pos;
};
/** Parts for game.model, short to write: const { ball, box } = PART; ball([0, 1, 0], [0.4, 0.4, 0.4], '#ffd23f', { both: true }).
 *  ball is the shape 'sphere'; the others have the names of their shapes. */
declare const PART: Record<
  'ball' | 'cyl' | 'slant' | 'cone' | 'box' | 'ring' | 'rock',
  (at: Point, size: Point, color: Color | 'A' | 'B', more?: Partial<Part>) => Part
>;
declare const WEAPONS: Record<string, Weapon>;
declare const console: { log(...a: any[]): void; warn(...a: any[]): void; error(...a: any[]): void };

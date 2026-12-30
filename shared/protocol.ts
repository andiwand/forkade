// The messages between the browser and the server, as JSON over one WebSocket.
import type { Fits, Plays } from './devices.ts';
import type { CameraMode, CharParams, Ride, Vec3 } from './physics.ts';
import type { Animals, Style } from './animals.ts';
import type { Costume, Look, Outfit } from './look.ts';
import type { Realm, RealmId } from './realms.ts';

export type Role = 'user' | 'dev' | 'admin';
export type GameStatus = 'draft' | 'review' | 'beta' | 'published';

/** What the browser needs to draw a thing. Only what changed is sent after the first time. */
export interface EntView {
  p?: Vec3;
  /** It was taken away while it moved, and this is where. */
  gone?: boolean;
  /** Turn around the upright axis, in radians. */
  r?: number;
  size?: Vec3;
  shape?: 'box' | 'cyl' | 'sphere' | 'cone' | 'ring' | 'none';
  model?: string | null;
  color?: string;
  color2?: string;
  color3?: string;
  /** How a dog or a cat looks: what is left out is as usual for its model. */
  style?: Partial<Style> | null;
  mat?: 'matte' | 'glow' | 'glass' | 'metal' | 'ghost';
  pattern?: string;
  /** 'top': one can jump up through it. */
  solid?: boolean | 'top';
  tilt?: Vec3;
  spin?: number;
  bob?: number;
  /** A paper streamer behind it, on the way it has gone. */
  ribbon?: { long: number; wide: number } | null;
  /** A trail of light in this colour, behind something that flies. */
  trail?: string | null;
  /** A tube from this thing through these places, to the thing `to` when that is not -1. */
  rope?: { points: Vec3[]; wide: number; flow: number; to: number } | null;
  /** Its front shows the view out of the front of this thing. */
  through?: number | null;
  light?: { color: string; power: number; range: number } | null;
  /** An engine that one hears, and how fast it goes. */
  motor?: number | null;
  label?: string | null;
  /** The prompt of a thing one can use, and how long to hold the key. */
  use?: string | null;
  hold?: number;
  carry?: boolean;
  /** The character that holds it. */
  by?: number | null;
  /** The character that it is fixed to, and where. lean: how far it leans for every metre per second, in radians, forward and to the side. */
  to?: [who: number, x: number, y: number, z: number, lean?: number, side?: number, walks?: number] | null;
  loose?: boolean;
  shake?: number;
  hidden?: boolean;
}

export interface ActorView {
  p?: Vec3;
  r?: number;
  pitch?: number;
  name?: string | null;
  look?: Look;
  team?: number;
  teamColor?: string | null;
  /** Bits: 1 on the ground, 2 stunned, 4 dead, 8 crouched, 16 sprinting, 32 busy (holds use), 64 fallen out and not shown, 128 sat down by the game. */
  f?: number;
  hp?: number | null;
  maxHp?: number;
  emote?: string | null;
  pose?: string;
  ride?: Ride | null;
  paint?: Paint | null;
  weapon?: string | null;
  /** How far a bow is drawn, 0 to 1. */
  draw?: number;
  hidden?: boolean;
  /** The moving thing that carries it, or 0. */
  on?: number;
  say?: string | null;
  scale?: number;
  glow?: string | null;
}

export interface Paint {
  head?: string;
  top?: string;
  legs?: string;
}

export interface Hud {
  objective?: string | null;
  lines?: string[];
  bars?: { label: string; value: number; max: number; color?: string }[];
  slots?: { key: string; label: string; color?: string; active?: boolean; count?: number }[];
  crosshair?: boolean;
  keys?: { key: string; label: string }[];
  /** Why a key does nothing right now. */
  off?: Record<string, string>;
  dark?: number;
  /** Text, boxes and circles anywhere: x, y, w, h and size in percent of the height, x from the middle. */
  draw?: {
    kind?: 'text' | 'box' | 'circle';
    x: number;
    y: number;
    w?: number;
    h?: number;
    size?: number;
    text?: string;
    color?: string;
    align?: 'left' | 'center' | 'right';
  }[];
}

export interface ScoreRow {
  id: number;
  name: string;
  score: number;
  team: number;
  bot: boolean;
  alive: boolean;
  pid: string | null;
}

/** every: seconds from one strike to the next, or until it is drawn. how: 'swing' and the shots are also their sounds. auto: goes on while
 *  the button is held. */
export type Blow = [every: number, how: 'swing' | 'shot' | 'bigshot' | 'throw' | 'bow', auto?: 1];
export interface MeState {
  /** The last input that the server has used. */
  ack: number;
  /** A plane has four more numbers: see CharState. */
  s: [number, number, number, number, number, number, number, number, number, number, number, number?, number?, number?, number?];
  params: CharParams;
  ammo: number | null;
  /** What the own weapon does at once when one presses the button. Without it there is none, or it can't strike now. */
  blow?: Blow;
  /** The own health and how much there can be, in games that have it. */
  hp: [number, number] | null;
  /** How far the held "use" is, 0 to 1. */
  using: number;
  /** The thing that "use" would take now. */
  near: number | null;
}

/** One tone of a sound that a game has made up. */
export interface Tone {
  /** Hertz at the start and the end. */
  from: number;
  to?: number;
  secs?: number;
  at?: number;
  volume?: number;
  type?: 'sine' | 'square' | 'triangle' | 'sawtooth' | 'noise';
  /** As loud as it is until its end. */
  hold?: boolean;
}
export interface CameraShot {
  mode?: CameraMode;
  at?: Vec3;
  to?: Vec3;
  fov?: number;
  /** The id of a thing to stay behind, how far, and how much higher. */
  follow?: number;
  back?: number;
  up?: number;
}
/** Parts of a model that move by themselves, and what a thing with limbs can show. */
export const LIMBS = ['leg', 'arm', 'wing', 'tail', 'eye', 'foot'] as const;
export const ACTS = ['wind', 'strike', 'hurt', 'fall', 'cheer'] as const;
export type Act = (typeof ACTS)[number];
/** What a character can do with its whole body, once. */
export const MOVES = ['strike', 'slam', 'spin', 'cast', 'thrust'] as const;
export interface OwnModel {
  size: Vec3;
  solid: 'box' | 'cyl' | null;
  parts: {
    shape: 'box' | 'cyl' | 'slant' | 'sphere' | 'cone' | 'ring' | 'rock';
    color?: string;
    at: Vec3;
    size: Vec3;
    turn?: Vec3;
    mat?: 'glow' | 'metal' | 'glass';
    limb?: (typeof LIMBS)[number];
  }[];
}
export interface MusicWish {
  style?: string;
  /** Instead of the style: a tune that is written down. */
  tune?: string;
  /** Beats per minute. */
  tempo?: number;
  /** 0 is only a hint of it, 1 is everything. */
  energy?: number;
  /** Semitones up or down. */
  key?: number;
}

export type GameEvent =
  /** own: it goes with the strike of whoever gets this, whose browser may have shown it before. */
  | { e: 'sound'; n: string; p?: Vec3; v?: number; own?: 1 }
  | { e: 'fx'; n: string; p: Vec3; color?: string; to?: Vec3; size?: number }
  | { e: 'banner'; text: string; sub?: string; color?: string; secs?: number }
  | { e: 'feed'; text: string }
  | { e: 'tip'; text: string }
  | { e: 'shake'; v: number }
  | { e: 'swing'; a: number; own?: 1 }
  | { e: 'move'; a: number; n: (typeof MOVES)[number]; secs?: number }
  /** What a thing with limbs does: id is the thing. */
  | { e: 'act'; id: number; n: Act; secs?: number }
  | { e: 'turn'; r: number }
  | { e: 'camera'; cam: CameraShot | null }
  | { e: 'synth'; tones: Tone[]; p?: Vec3; v?: number }
  | { e: 'ui'; panel: string; arg?: unknown };

export type WorldView = Partial<Pick<Realm, 'fog' | 'sky' | 'sun' | 'ambient' | 'ground' | 'water' | 'air' | 'exposure' | 'style'>> & {
  rock?: number;
  wind?: Vec3;
  camera?: CameraMode;
  height?: number;
  follow?: number;
  music?: MusicWish | null;
  /** Seconds in which the light goes over to what it is now. */
  fade?: number;
  /** Slow motion: how fast time runs, 1 without it. Only the engine sets it. */
  pace?: number;
  models?: Record<string, OwnModel>;
};

/** The world without colour: a grid on the ground around `at`, nx cells to the right and nz to the back. */
export interface GreyView {
  at: Vec3;
  nx: number;
  nz: number;
  cell: number;
  /** How much colour each cell has: one digit, 0 to 9, row by row. */
  cells: string;
  flowers: string[];
  /** Circles where nothing grows: x, z and the radius. */
  bare: Vec3[];
}

/** What happens on a sheet of paint, in this order: [0] wipes it, [1, line, colour, width, x, y, x, y, ...] is a new line, [2, line, x, y, ...]
 *  goes on with it, and [3, line] takes it away. Without a colour it rubs out. */
export type SheetNews = (number | string | null)[][];

export type Scores = 'points' | 'time';

export interface SceneInfo {
  match: string | null;
  game: string;
  title: string;
  about: string;
  controls: { key: string; label: string }[];
  realm: RealmId;
  camera: CameraMode;
  you: number | null;
  teams: { name: string; color: string }[];
  scores: Scores;
}

export interface SettingDef {
  type: 'number' | 'boolean' | 'choice';
  label: string;
  default: number | boolean | string;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
}
export type Settings = Record<string, number | boolean | string>;

export interface Manifest {
  name: string;
  about: string;
  realm: RealmId;
  camera: CameraMode;
  costume: Costume;
  players: { min: number; max: number; fill: number };
  duration: number;
  /** The teams it can be played in. */
  teams: { name: string; color: string }[];
  /** Everybody for themselves, all together, in teams, or several: then the setting "sides" says which, and the first is the usual one. */
  modes: ('alone' | 'together' | 'teams')[];
  settings: Record<string, SettingDef>;
  controls: { key: string; label: string }[];
  /** How well it plays on each device: a guess from the controls, or what the game says. */
  devices: Fits;
  tags: string[];
  /** Who has made it, or ''. */
  author: string;
  /** Who it is made for. Games that don't say count as "12". */
  rating: 'everyone' | '12';
  /** A place to meet, with no end: it can be the lobby of a server. */
  lobby: boolean;
  /** A small game for a machine in the lobby. */
  arcade: boolean;
  /** It goes on until one loses: the question is only how long that takes. */
  endless: boolean;
  /** What the score is: points, or seconds that are shown as 12:34. */
  scores: Scores;
  /** It counts 3, 2, 1 by itself when it starts, and takes so many seconds for it. 0: the engine does it. */
  counts: number;
}

/** A key for a program of a player. The key itself is shown once, when it is made. */
export interface AccessKey {
  id: number;
  name: string;
  created: number;
  /** When it was used last; 0 for never. */
  used: number;
}

export interface GameInfo {
  id: string;
  title: string;
  status: GameStatus;
  owner: string | null;
  /** Whose game it is, or who has made it when it came with Forkade. */
  ownerName: string | null;
  version: number;
  from: string[];
  manifest: Manifest | null;
  plays: number;
  /** About how long a match takes, in seconds. null when nobody knows yet. */
  secs: number | null;
  likes: number;
  liked: boolean;
  /** The version that an admin has published. Children play this one. */
  approved: number;
  /** Names of its pictures, the newest first: /api/picture/<game>/<name>. */
  pictures: string[];
  created: number;
}

/** What people have done in a game so far. */
export interface GameRecords {
  matches: number;
  best: { name: string; score: number; at: number }[];
  wins: { name: string; wins: number; played: number }[];
}
export interface PlayerRecords {
  players: { id: string; name: string; played: number; wins: number; favourite: string | null }[];
  /** Everybody that one has played with: who won, or both. */
  against: { name: string; ahead: number; behind: number; together: number }[];
}

export interface MatchInfo {
  /** Somebody tries out code that is not saved. Only they know of it. */
  trial: boolean;
  id: string;
  game: string;
  version: number;
  title: string;
  host: string;
  state: 'gathering' | 'playing' | 'results';
  settings: Settings;
  bots: number;
  /** Empty for a game without teams. */
  teams: { name: string; color: string }[];
  /** The team that somebody has chosen, or null. Fixed: by the host (1) or an admin (2), who can change it. */
  members: { id: string; name: string; team: number | null; fixed: number; plays: Plays }[];
  /** Who is asked and would rather not. Another game asks everybody again. */
  against: { id: string; name: string }[];
  results: MatchResult | null;
  /** What they could play next, and who wants what. Only for who is in it. */
  next: { game: string; title: string }[];
  votes: Record<string, string>;
  night: Night | null;
}

/** own: as each game has it. new: in teams wherever that is possible, and others each time. same: two teams for the whole
 *  night, made before it begins, and only games with teams. */
export type NightTeams = 'own' | 'new' | 'same';

/** Several games in a row for the same people, with points over all of them. */
export interface Night {
  /** How many games, and how many of them are over. */
  of: number;
  played: number;
  /** Seconds until the next one begins by itself, or null. */
  wait: number | null;
  teams: NightTeams;
  rows: { id: string; name: string; points: number; wins: number; team: number | null }[];
  /** With the same teams all night: how many games each has won. */
  sides: { name: string; color: string; wins: number }[];
}

/** What a spectator knows besides the world. */
export interface Watching {
  /** The match on the screen, or null for the lobby. */
  now: string | null;
  games: { id: string; title: string }[];
  night: Night | null;
  /** The last match, until the next one begins. */
  last: { title: string; result: MatchResult } | null;
}

export interface MatchResult {
  rows: (ScoreRow & { won: boolean })[];
  reason: string;
  /** Without it, points. */
  scores?: Scores;
  error?: string;
}

/** One line of what happened while a game was made. */
export interface TalkLine {
  kind: 'say' | 'do' | 'error' | 'you';
  text: string;
  /** Who asked for it, for the lines of people. */
  by?: string;
}
/** What somebody would like to have. A dev or an admin takes it, and then it goes to Claude. */
export interface Idea {
  id: number;
  /** For the work that goes on right now, or for a game. */
  job: string | null;
  game: string | null;
  user: string;
  userName: string;
  text: string;
  /** open: nobody has decided. passed: a dev has let it through to their own Claude. done: it was answered. */
  state: 'open' | 'passed' | 'done';
  /** The dev who has let it through. */
  taker: string | null;
  takerName: string | null;
  /** What the Claude of that dev has said to it. */
  reply: string;
}
/** How a version came to be. log is null when a person wrote the code. */
export interface Chapter {
  version: number;
  author: string;
  note: string;
  at: number;
  /** The versions of other games that it comes from. */
  from: string[];
  /** Whose ideas are in it, when they are not the author's. */
  ideas: string[];
  log: TalkLine[] | null;
}

export interface AiJob {
  id: string;
  user: string;
  userName: string;
  game: string | null;
  /** The games that it reads or mixes. */
  about: string[];
  state: 'working' | 'done' | 'failed';
  /** The workshop of this person in which it works, on what stands in their editor. Nobody else sees it. */
  bench: string | null;
  /** The beginning of the last wish. The talk itself comes in messages of its own. */
  prompt: string;
  costUsd: number;
}

export interface Me {
  id: string;
  name: string;
  role: Role;
  look: Look;
  outfits: Outfit[];
  animals: Animals;
  stars: number;
  /** The account of a child: only games for everyone, and phrases instead of a chat. */
  kid: boolean;
}

/** What children can say. */
export const PHRASES = [
  'Hi!',
  'Yes!',
  'No!',
  'Thank you!',
  'Good game!',
  'Well done!',
  'Help me!',
  'Follow me!',
  'Wait for me!',
  'Over here!',
  'Watch out!',
  'Sorry!',
  'One more round?',
  'That was funny!',
  'I have to go. Bye!',
] as const;

export interface InputStep {
  s: number;
  mx: number;
  mz: number;
  /** Bits: 1 jump, 2 sprint, 4 use, 8 primary, 16 secondary, 32 crouch. */
  b: number;
  r: number;
  p: number;
  /** From above only: the place on the floor under the mouse, x and z. */
  c?: [number, number];
}
/** It comes with the buttons: whether somebody plays with a touch screen. */
export const TOUCHES = 64;
export const BTN = { jump: 1, sprint: 2, use: 4, primary: 8, secondary: 16, crouch: 32 } as const;

export type ClientMsg =
  | { t: 'in'; i: InputStep[]; k: number; y?: number | null }
  | { t: 'act'; n: string }
  | { t: 'emote'; n: string }
  /** Stops the match for everybody, or lets it go on. */
  | { t: 'pause'; on: boolean }
  | { t: 'chat'; text: string }
  | { t: 'phrase'; n: number }
  /** What one plays on right now. */
  | { t: 'plays'; on: Plays['on']; with: Plays['with'] }
  /** Goes to another lobby. */
  | { t: 'lobby'; id: string }
  | { t: 'match.create'; game: string; settings: Settings; bots: number; version?: number }
  | { t: 'match.set'; settings?: Settings; bots?: number }
  /** Another game for the same people. */
  | { t: 'match.game'; game: string }
  /** For oneself, or as the host or an admin for somebody else. null: any team. */
  | { t: 'match.team'; id: string; team: number | null }
  | { t: 'match.join'; id: string }
  /** Not this game: the answer to what somebody proposes. Who is in it already leaves it. game: what they were asked about. */
  | { t: 'match.no'; id: string; game?: string }
  | { t: 'match.leave' }
  /** For the next game: one of those in `next`, or the same again. */
  | { t: 'match.vote'; game: string }
  /** So many games in a row. 0: only this one. Without a match it proposes one. */
  | { t: 'match.night'; of: number; teams?: NightTeams }
  | { t: 'match.start' }
  /** Makes or ends the link for spectators of this lobby. */
  | { t: 'watch.link'; on: boolean }
  /** A spectator says which link it is. */
  | { t: 'watch'; code: string }
  /** What a spectator wants to see. null: the lobby. Who plays becomes a spectator with it, until they play again. */
  | { t: 'see'; id: string | null }
  | { t: 'play' }
  /** For one's own workshop. */
  | { t: 'lab'; order: LabOrder }
  | { t: 'ping'; n: number };

export interface Online {
  id: string;
  name: string;
  role: Role;
  /** The lobby they are in, or came from. */
  lobby: string;
  /** What they do: "Lobby", or the name of a game. */
  where: string;
  plays: Plays;
}

/** Who has stopped the match, and in how many seconds it goes on: null while nobody has said so. */
export interface Paused {
  by: string;
  left: number | null;
}

/** Something that went wrong on the server or in a real match. n: so often. */
export interface JournalLine {
  at: number;
  source: string;
  version: number;
  text: string;
  line: number;
  n: number;
}

/** A line of the console in a workshop. line: where in the script, or 0. n: so many times in a row. */
export interface LabLine {
  kind: 'log' | 'error' | 'note';
  text: string;
  line: number;
  /** The second of the match, or null when nothing was played. */
  at: number | null;
  n: number;
}
/** One moment of a script: the line that comes next, and what the names there stand for. */
export type LabStep = [line: number, names: Record<string, string>];
/** Somebody builds by hand. all: also what else hangs on the same numbers. */
export type BuildChange =
  | { id: number; pos?: Vec3; turn?: number; size?: Vec3; color?: string; gone?: boolean; all?: boolean }
  /** A new thing, as a script would spawn it. like: with all that the script says about that one. */
  | { add: Record<string, unknown>; like?: number };
export interface BuildThing {
  id: number;
  /** Where the script makes it. */
  line: number;
  /** It stands somewhere else in each match, so nobody can move it. */
  chance: boolean;
  /** What moves when its numbers change, itself with it. */
  all: number[];
  /** Somebody has put it there by hand. */
  new: boolean;
}
/** What a workshop tells. frame: so many steps of the world, 30 a second, since the match began. */
export type LabNews =
  | { k: 'log'; lines: LabLine[] }
  | {
      k: 'now';
      frame: number;
      /** How far the match has been played. */
      end: number;
      still: boolean;
      /** What was played before comes again. Whoever watches has no character then. */
      again: boolean;
      busy: boolean;
      over: boolean;
      /** Milliseconds of the script in each step. */
      ms: number;
      stops: number[];
      state: [name: string, value: string][];
      players: [name: string, value: string][];
      things: number;
    }
  /** Claude has changed the code that it had before. */
  | { k: 'draft'; before: string; code: string }
  | { k: 'steps'; frame: number; steps: LabStep[]; cut: boolean; stop: number }
  | { k: 'thing'; thing: BuildThing }
  /** The script with what was built, which runs already. why: it did not work out. */
  | { k: 'built'; before: string; code: string; why?: string };
export type LabOrder =
  /** Stands still, or goes on: with what was played before, as long as there is some, or with `mine` from here on anew. */
  | { do: 'still'; on: boolean; mine?: boolean }
  /** So many steps of the world, forward or back. */
  | { do: 'step'; n: number }
  | { do: 'go'; frame: number }
  /** The script stops where one of these lines is reached. */
  | { do: 'stops'; lines: number[] }
  /** What the script has done in the last step, line by line. */
  | { do: 'steps' }
  /** To the beginning of the match, where one builds, or a change of the world. */
  | { do: 'build'; change?: BuildChange[] }
  | { do: 'about'; id: number };

export type ServerMsg =
  | { t: 'lab'; news: LabNews }
  /** build: the files of the page that the server has now. A page made of others starts again. */
  | { t: 'hello'; me: Me; ai: boolean; build: string }
  | { t: 'me'; me: Me }
  | { t: 'scene'; scene: SceneInfo }
  | {
      t: 's';
      k: number;
      a?: Record<string, ActorView | null>;
      e?: Record<string, EntView | null>;
      me?: MeState;
      ev?: GameEvent[];
      w?: WorldView;
      /** The whole grid, or what has changed in it: a cell, its new value, and so on. null: there is none any more. */
      g?: GreyView | number[] | null;
      /** Paint on things, by the id of the thing. */
      c?: Record<string, SheetNews>;
      hud?: Hud;
      top?: { time: number | null; scores: ScoreRow[] | null; you: number | null; phase: 'countdown' | 'intro' | 'play' | 'over'; paused: Paused | null };
    }
  | { t: 'games'; games: GameInfo[] }
  /** Where one may go, and where one is. */
  | { t: 'lobbies'; now: string; list: { id: string; name: string; game: string }[] }
  | { t: 'matches'; matches: MatchInfo[]; mine: string | null }
  | { t: 'online'; users: Online[] }
  | { t: 'chat'; from: string; text: string; at: number }
  | { t: 'chats'; list: { from: string; text: string; at: number }[] }
  | { t: 'toast'; text: string; match?: string }
  /** Whether this lobby has a link for spectators, how many of them are there, and who one is for them. The code is
   *  not for children. */
  | { t: 'watched'; on: boolean; count: number; nick: string; code: string | null; until: number }
  /** For a spectator: what there is to see. With a link, all names are nicknames. */
  | ({ t: 'watch'; build: string } & Watching)
  /** No spectator any more. */
  | { t: 'play' }
  | { t: 'ai'; jobs: AiJob[]; role: Role }
  | { t: 'ideas'; ideas: Idea[] }
  /** What is new in the talk of a job: from line `from` on it goes like this. The first time only its end comes, and
   *  all of it with GET ai/<id>. */
  | { t: 'talk'; id: string; from: number; lines: TalkLine[] }
  | { t: 'pong'; n: number };

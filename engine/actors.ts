// What a room knows about each character, each thing and each player who looks.
import { RADIUS, rideSize, type CameraMode, type CharState, type PropState, type Ride, type Vec3 } from '../shared/physics.ts';
import type { CameraShot, EntView, GameEvent, InputStep } from '../shared/protocol.ts';
import type { Look } from '../shared/look.ts';

/** A place, and the turn there in degrees. */
export type Place = [x: number, y: number, z: number, turn: number];
export interface Weapon {
  kind: 'melee' | 'gun' | 'bow';
  model: string | null;
  damage: number;
  range: number;
  cooldown: number;
  spread: number;
  pellets: number;
  push: number;
  stun: number;
  auto: boolean;
  [k: string]: unknown;
}

export interface Go {
  a?: number;
  e?: number;
  p?: Vec3;
  run: boolean;
  near: number;
}

export interface Actor {
  id: number;
  /** The number others see. It doesn't tell players from NPCs. */
  pub: number;
  pid: string | null;
  name: string;
  npc: boolean;
  c: CharState;
  yaw: number;
  pitch: number;
  /** Who played this character before a bot took over. */
  last: string | null;
  /** The nearest it has been to its goal, and for how long it has not come nearer. */
  best: number;
  bestT: number;
  /** A place it could not get nearer to, and when. */
  gaveUp: { p: Vec3; at: number } | null;
  /** The mode of the camera that a game has set for this player alone. */
  camera: CameraMode | null;
  /** The picture that the script has chosen for this person. */
  shot: CameraShot | null;
  buttons: number;
  was: number;
  inputs: InputStep[];
  ack: number;
  budget: number;
  silent: number;
  viewTick: number;
  stun: number;
  dead: boolean;
  hold: Ent | null;
  weapon: Weapon | null;
  ammo: number;
  cool: number;
  /** Until this tick a new weapon does nothing. */
  idle: number;
  /** How far the bow is drawn, 0 to 1. */
  draw: number;
  using: Ent | null;
  used: number;
  usedUp: boolean;
  /** When something was used that may open a panel, once. */
  opens: number;
  emote: string | null;
  emoteT: number;
  /** The game has sat this one down, looking to where `turn` says. */
  seated: boolean;
  ride: Ride | null;
  /** With 'fly': so high above the floor it soars, or 0. */
  soar: number;
  /** How long somebody walks in spite of the gesture. */
  walked: number;
  say: string | null;
  sayT: number;
  fell: boolean;
  view: Record<string, unknown>;
  sent: Map<string, string>;
  history: Vec3[];
  // What the script has set.
  team: number;
  score: number;
  hp: number;
  maxHp: number;
  speed: number;
  jump: number;
  grip: number;
  frozen: boolean;
  /** Where the keys want to go. */
  wish: [number, number];
  /** Where it has walked to, for those who must not know more. */
  headed: number;
  /** Pose and place for which there is room. */
  posed: string;
  /** Where it has last stood on something that stays where it is, and how it looked. For coming back into a lobby. */
  stood: Place | null;
  cursor: [number, number] | null;
  hidden: boolean;
  ghost: boolean;
  nameHidden: boolean;
  look: Look;
  scale: number;
  // Orders of a bot.
  go: Go | null;
  path: Vec3[] | null;
  pathT: number;
  /** The way leads to where it wanted to go before. */
  stale: boolean;
  stuckT: number;
  lastD: number;
  side: number;
  lookTo: Vec3 | null;
  useEnt: number | null;
  attack: { a: number; error: number; delay: number; seen: number; off: number } | null;
  press: number;
}

/** Half as wide as somebody is, with what they ride. Who has wings needs more room. */
export const wideOf = (a: Actor) => (a.soar && a.ride === 'fly' ? 1.8 : (rideSize(a.ride)?.radius ?? RADIUS * a.scale));

/** How far a pose reaches ahead and to the sides, in metres. */
export const POSE_ROOM: Record<string, readonly [number, number] | undefined> = {
  crouch: [0.75, 0.4],
  curl: [0.95, 0.4],
  star: [0.4, 0.8],
  tpose: [0.4, 0.8],
  lean: [0.4, 0.85],
  statue: [0.6, 0.5],
  sit: [0.75, 0.4],
};

export interface Ent {
  id: number;
  v: EntView;
  size: Vec3;
  pos: Vec3;
  yaw: number;
  only: Set<number> | null;
  /** What the script says about solid. What only some can see has no body at all, and what is loose only while it lies. */
  firm: boolean | 'top';
  reach: number;
  touch: boolean;
  /** So far around it one touches it already. null: as it is usual. */
  near: number | null;
  inside: Set<number>;
  loose: PropState | null;
  fence: boolean;
  bounce: number;
  holder: Actor | null;
  /** The character that it moves along with, and where: x to the right, y up, -z ahead. */
  stuck: { a: Actor; at: Vec3 } | null;
  thrower: Actor | null;
  thrownT: number;
  /** On its way to a place, and to a turn. A part of something that turns goes in a bow: `off` is where it
   *  will be, seen from the middle of the whole at `to`, and `by` the angle that the whole turns. */
  glide: { from: Vec3; to: Vec3; t: number; secs: number; yaw: [number, number] | null; off: Vec3; by: number } | null;
  dirty: Record<string, unknown> | null;
  moved: boolean;
  /** The last tick in which it glided. */
  glided: number;
}

/** The dead have left their car. */
export const rideOf = (a: Actor) => (a.dead ? null : a.ride);

export interface Viewer {
  pid: string;
  actor: Actor | null;
  things: Set<number>;
  actors: Set<number>;
  /** Those of them who are hidden, and whose place they don't get. */
  blind: Set<number>;
  fresh: boolean;
  events: GameEvent[];
  hud: string;
  top: string;
  me: string;
}

/** Where a thing looks, also when it is fixed to somebody who turns. */
export const yawOf = (e: Ent) => e.yaw + (e.stuck?.a.yaw ?? 0);

/** Turns from one direction to another, the short way, and not further than max. */
export function turnTo(from: number, to: number, max: number): number {
  let d = (to - from) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return from + Math.max(-max, Math.min(max, d));
}

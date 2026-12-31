// What the engine's two scripts share with each other and with sandbox.ts. A game sees none of it.

/** What a game can use without a kit. */
interface Api {
  V: typeof V;
  PART: typeof PART;
  WEAPONS: typeof WEAPONS;
  rand: typeof rand;
  randInt: typeof randInt;
  chance: typeof chance;
  pick: typeof pick;
  shuffle: typeof shuffle;
  best: typeof best;
  clamp: typeof clamp;
  lerp: typeof lerp;
  mix: typeof mix;
}

/** Asks the engine at once. Only the prelude has it. */
declare var __ask: ((what: string, args: unknown[]) => any) | undefined;
/** Where the clock begins, when the same match has to come again. Only the prelude has it. */
declare var __now: number | undefined;
/** What plays for the bots when neither the game nor a kit does. */
declare var __brain: { bot?(game: Game, bot: Player, dt: number): void };
declare var __manifest: () => string;
declare var __setup: (json: string) => string;
declare var __frame: (json: string) => string;
/** For a workshop (lab.ts). The sandbox takes it away before the game begins. */
declare var __game: (() => Game) | undefined;
declare var __line: (line: number, vars: () => Record<string, unknown>) => void;
declare var __lab: (json: string) => string;
declare var console: Record<'log' | 'info' | 'warn' | 'error', (...a: unknown[]) => void>;

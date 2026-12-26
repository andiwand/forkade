/** Small games in 2D that run on the machine's screen, in the browser alone. Nothing depends on their scores. */
export const MINIS = ['tall-order', 'hot-air', 'space-mop'] as const;
export type MiniId = (typeof MINIS)[number];
export const isMini = (v: unknown): v is MiniId => MINIS.includes(v as MiniId);
export interface MiniScores {
  /** The first five. */
  best: MiniScore[];
  /** One's own best, also when it is not among them. */
  mine: number;
}
export interface MiniScore {
  name: string;
  score: number;
  at: number;
}

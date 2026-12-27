import type { Scores } from '../../../shared/protocol.ts';

export const time = (t: number) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
/** A score as one reads it: some games count seconds. */
export const scoreText = (n: number, how: Scores | undefined) => (how === 'time' ? time(n) : String(n));

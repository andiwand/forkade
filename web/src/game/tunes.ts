// Old tunes that belong to everybody, written down as notes: one string for each bar. A note is its name, its octave and
// its length in sixteenths, "f#5/4", and a rest is "-/4". The band of the style in music.ts plays along with the chords.
export interface Tune {
  style: string;
  bpm: number;
  /** For each bar one chord or several of the same length: C, Am, G7. */
  chords: string;
  bars: string[];
  /** Goes faster each time around. */
  faster?: boolean;
}

const again = (n: number, ...bars: string[]) => Array.from({ length: n }, () => bars).flat();
const ODE = ['e5/4 e5/4 f5/4 g5/4', 'g5/4 f5/4 e5/4 d5/4', 'c5/4 c5/4 d5/4 e5/4'];
const SAILOR = ['a4/4 d4/4 f4/4 a4/4', 'g4/4 c4/4 e4/4 g4/4', 'a4/4 b4/4 c5/4 d5/4', 'c5/4 a4/4 g4/4 e4/4', 'd4/8 d4/8'];
const BELLS = ['b4/4 b4/4 b4/8', 'b4/4 b4/4 b4/8', 'b4/4 d5/4 g4/6 a4/2', 'b4/16', 'c5/4 c5/4 c5/6 c5/2', 'c5/4 b4/4 b4/4 b4/2 b4/2'];
const HALL = ['a3/2 b3/2 c4/2 d4/2 e4/2 c4/2 e4/4', 'd#4/2 b3/2 d#4/4 d4/2 a#3/2 d4/4', 'a3/2 b3/2 c4/2 d4/2 e4/2 c4/2 e4/2 a4/2', 'g4/2 e4/2 c4/2 e4/2 g4/8'];
const RAG = ['e4/1 c5/2 e4/1 c5/2 e4/1 c5/6 c5/1 d5/1 d#5/1', 'e5/1 c5/1 d5/1 e5/2 b4/1 d5/2 c5/6 d4/1 d#4/1'];

export const TUNES: Record<string, Tune> = {
  // Ludwig van Beethoven, 1824
  ode: {
    style: 'sunny',
    bpm: 112,
    chords: 'C G C C,G C G C G,C G G,C G,C Am,G C G C G,C',
    bars: [
      ...ODE,
      'e5/6 d5/2 d5/8',
      ...ODE,
      'd5/6 c5/2 c5/8',
      'd5/4 d5/4 e5/4 c5/4',
      'd5/4 e5/2 f5/2 e5/4 c5/4',
      'd5/4 e5/2 f5/2 e5/4 d5/4',
      'c5/4 d5/4 g4/8',
      ...ODE,
      'd5/6 c5/2 c5/8',
    ],
  },
  // Scott Joplin, 1902
  entertainer: {
    style: 'rag',
    bpm: 72,
    chords: 'C C,C,F,F C,G,C,C C,C,F,F D7,D7,G,G C,C,F,F C,G,C,C C C,G,C,C',
    bars: [
      '-/14 d4/1 d#4/1',
      ...RAG,
      'e4/1 c5/2 e4/1 c5/2 e4/1 c5/7 a4/1 g4/1',
      'f#4/1 a4/1 c5/1 e5/2 d5/1 c5/1 a4/1 d5/6 d4/1 d#4/1',
      RAG[0]!,
      'e5/1 c5/1 d5/1 e5/2 b4/1 d5/2 c5/6 c5/1 d5/1',
      'e5/1 c5/1 d5/1 e5/2 c5/1 d5/1 c5/1 e5/1 c5/1 d5/1 e5/2 c5/1 d5/1 c5/1',
      'e5/1 c5/1 d5/1 e5/2 b4/1 d5/2 c5/8',
    ],
  },
  // Jacques Offenbach, 1858
  cancan: {
    style: 'bouncy',
    bpm: 138,
    chords: 'C,G C G C,G C,G C G C',
    bars: [
      'c5/8 d5/2 f5/2 e5/2 d5/2',
      'g5/4 g5/4 g5/2 a5/2 e5/2 f5/2',
      'd5/4 d5/4 d5/2 f5/2 e5/2 d5/2',
      'c5/2 c6/2 b5/2 a5/2 g5/2 f5/2 e5/2 d5/2',
      'c5/8 d5/2 f5/2 e5/2 d5/2',
      'g5/4 g5/4 g5/2 a5/2 e5/2 f5/2',
      'd5/4 d5/4 d5/2 f5/2 e5/2 d5/2',
      'c5/2 g5/2 d5/2 e5/2 c5/8',
    ],
  },
  // Edvard Grieg, 1875
  hall: {
    style: 'tiptoe',
    bpm: 92,
    faster: true,
    chords: 'Am B,A# Am C Am B,A# Am C E Am,E E Am,E Am B,A# Am Am',
    bars: [
      ...again(2, ...HALL),
      ...again(2, 'e4/2 f#4/2 g#4/2 a4/2 b4/2 g#4/2 b4/4', 'c5/2 g#4/2 c5/4 b4/2 g#4/2 b4/4'),
      ...HALL.slice(0, 3),
      'e5/2 c5/2 a4/2 c5/2 a4/8',
    ],
  },
  // Johann Strauss, 1866
  danube: {
    style: 'waltz',
    bpm: 150,
    chords: 'D D D D D D D A7 A7 A7 A7 A7 A7 A7 A7 D D D D D D D D G G G G E7 D D A7 A7 D',
    bars: [
      '-/8 d4/4',
      'd4/4 f#4/4 a4/4',
      'a4/8 a5/4',
      'a5/8 f#5/4',
      'f#5/8 d4/4',
      'd4/4 f#4/4 a4/4',
      'a4/8 a5/4',
      'a5/8 g5/4',
      'g5/8 c#4/4',
      'c#4/4 e4/4 b4/4',
      'b4/8 b5/4',
      'b5/8 g5/4',
      'g5/8 c#4/4',
      'c#4/4 e4/4 b4/4',
      'b4/8 b5/4',
      'b5/8 f#5/4',
      'f#5/8 d4/4',
      'd4/4 f#4/4 a4/4',
      'd5/8 d6/4',
      'd6/8 a5/4',
      'a5/8 d4/4',
      'd4/4 f#4/4 a4/4',
      'd5/8 d6/4',
      'd6/8 b5/4',
      'b5/8 e4/4',
      'e4/4 g4/4 b4/4',
      'b4/12',
      '-/4 g#4/4 a4/4',
      'f#5/12',
      '-/4 d4/4 f#4/4',
      'f#4/8 e4/4',
      'b4/8 a4/4',
      'd4/12',
    ],
  },
  // James Pierpont, 1857
  bells: {
    style: 'bouncy',
    bpm: 104,
    chords: 'G G G G C G A7 D7 G G G G C G D7 G',
    bars: [...BELLS, 'b4/4 a4/4 a4/4 b4/4', 'a4/8 d5/8', ...BELLS, 'd5/4 d5/4 c5/4 a4/4', 'g4/16'],
  },
  // From the ships, around 1830
  sailor: {
    style: 'deck',
    bpm: 116,
    chords: 'Dm Dm C C Dm Dm Am Dm Dm Dm C C Dm Dm Am Dm',
    bars: [
      ...['a4/4 a4/2 a4/2 a4/4 a4/2 a4/2', SAILOR[0]!, 'g4/4 g4/2 g4/2 g4/4 g4/2 g4/2', SAILOR[1]!, 'a4/4 a4/2 a4/2 a4/4 a4/2 a4/2'],
      ...SAILOR.slice(2),
      ...['a4/8 a4/6 a4/2', SAILOR[0]!, 'g4/8 g4/6 g4/2', SAILOR[1]!, 'a4/8 a4/6 a4/2'],
      ...SAILOR.slice(2),
    ],
  },
  // From New Orleans, before 1920
  saints: {
    style: 'swing',
    bpm: 126,
    chords: 'C C C C C C C G7 G7 C C7 F F C G7 C C',
    bars: [
      '-/4 c4/4 e4/4 f4/4',
      'g4/16',
      '-/4 c4/4 e4/4 f4/4',
      'g4/16',
      '-/4 c4/4 e4/4 f4/4',
      'g4/8 e4/8',
      'c4/8 e4/8',
      'd4/16',
      '-/4 e4/4 e4/4 d4/4',
      'c4/12 c4/4',
      'e4/8 g4/4 g4/4',
      'f4/16',
      '-/8 e4/4 f4/4',
      'g4/8 e4/8',
      'c4/8 d4/8',
      'c4/16',
      '-/16',
    ],
  },
};

const NAMES = ['c', 'c#', 'd', 'd#', 'e', 'f', 'f#', 'g', 'g#', 'a', 'a#', 'b'];
/** The notes by the step where they begin: [height, length]. */
export function notes(t: Tune): Map<number, [number, number]> {
  const out = new Map<number, [number, number]>();
  let at = 0;
  for (const n of t.bars.join(' ').split(' ')) {
    const [, name, octave, long] = /^([a-g]#?|-)(\d?)\/(\d+)$/.exec(n)!;
    if (name !== '-') out.set(at, [NAMES.indexOf(name!) + 12 * (Number(octave) + 1), Number(long)]);
    at += Number(long);
  }
  return out;
}
/** Its three notes, or four, above the C below the middle one. */
export function chord(name: string): number[] {
  const [, root, kind] = /^([A-G]#?)(m|7)?$/.exec(name)!;
  const at = 48 + NAMES.indexOf(root!.toLowerCase());
  return [at, at + (kind === 'm' ? 3 : 4), at + 7, ...(kind === '7' ? [at + 10] : [])];
}

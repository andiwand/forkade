// A realm is a world with a look and a feel: the sky, the light, the ground, the music, the camera, how
// one moves, and what one is there: a viking at sea, a robot on the neon roof.
// Every game names one, so games of the same realm belong together.
import type { Costume } from './look.ts';
import type { CameraMode } from './physics.ts';

/** How the picture is drawn, in web/src/game/style.ts. */
export const STYLES = ['soft', 'ink', 'paint', 'grid', 'pixel'] as const;
export type Style = (typeof STYLES)[number];

export interface Realm {
  name: string;
  about: string;
  camera: CameraMode;
  /** What the characters wear here. A game can choose another one. */
  costume: Costume;
  style: Style;
  sky: { top: string; bottom: string; stars?: boolean; clouds?: boolean; aurora?: boolean };
  fog: { color: string; near: number; far: number };
  sun: { color: string; intensity: number; dir: [number, number, number] };
  ambient: { sky: string; ground: string; intensity: number };
  ground: { color: string; pattern: string; on: boolean };
  water: { on: boolean; color: string; level: number; waves: number; flow: number };
  bloom: number;
  exposure: number;
  /** Things that float in the air. */
  air: 'none' | 'dust' | 'fireflies' | 'rain' | 'snow' | 'leaves';
  move: { speed: number; sprint: number; jump: number; gravity: number; grip: number };
  palette: string[];
  /** The style of the music, from web/src/game/music.ts. */
  music: string;
}

const MOVE = { speed: 4.6, sprint: 7, jump: 8.2, gravity: 22, grip: 1 };
const DRY = { on: false, color: '#2f7fa8', level: -2, waves: 0.2, flow: 0 };

export const REALMS = {
  arcade: {
    name: 'The Arcade',
    music: 'cosy',
    about: 'The cosy lobby at dusk.',
    camera: 'third',
    costume: 'own',
    style: 'soft',
    sky: { top: '#3346b8', bottom: '#ffab78', stars: true, clouds: true },
    fog: { color: '#f0ac98', near: 60, far: 190 },
    sun: { color: '#ffe0b4', intensity: 3.4, dir: [-0.6, 0.5, 0.45] },
    ambient: { sky: '#cfd2ff', ground: '#a98a86', intensity: 2.3 },
    ground: { color: '#7fb77a', pattern: 'grass', on: true },
    water: DRY,
    bloom: 0.35,
    exposure: 1.05,
    air: 'fireflies',
    move: MOVE,
    palette: ['#ff7a59', '#ffd23f', '#7a5cff', '#2fb8a6', '#f5efe6', '#4a3b5c'],
  },
  manor: {
    name: 'The Manor',
    music: 'waltz',
    about: 'Velvet, silver and terrible behaviour, high above the clouds.',
    camera: 'third',
    costume: 'guest',
    style: 'paint',
    sky: { top: '#3d3a6b', bottom: '#ffcf9e', clouds: true },
    fog: { color: '#e8b79a', near: 50, far: 150 },
    sun: { color: '#ffdcae', intensity: 2.6, dir: [0.5, 0.8, 0.35] },
    ambient: { sky: '#ffe9d2', ground: '#7d4f56', intensity: 1.2 },
    ground: { color: '#7b2d3b', pattern: 'none', on: false },
    water: DRY,
    bloom: 0.08,
    exposure: 1,
    air: 'dust',
    move: MOVE,
    palette: ['#7b2d3b', '#c9a227', '#f3e9d8', '#2f4b45', '#5a3825', '#1f2233'],
  },
  plaza: {
    name: 'Sunny Plaza',
    music: 'sunny',
    about: 'A bright little town where everybody is busy.',
    camera: 'third',
    costume: 'own',
    style: 'soft',
    sky: { top: '#4aa3e8', bottom: '#d6f1ff', clouds: true },
    fog: { color: '#cfeaf7', near: 60, far: 170 },
    sun: { color: '#fff1d0', intensity: 3, dir: [0.45, 0.8, 0.3] },
    ambient: { sky: '#d8f0ff', ground: '#b59f7e', intensity: 1.3 },
    ground: { color: '#d9c7a3', pattern: 'tiles', on: true },
    water: DRY,
    bloom: 0.1,
    exposure: 1,
    air: 'leaves',
    move: { ...MOVE, speed: 3.4, sprint: 6.4 },
    palette: ['#e76f51', '#f4a261', '#e9c46a', '#2a9d8f', '#fdf6e3', '#8a5a3c'],
  },
  gallery: {
    name: 'The Gallery',
    music: 'quirky',
    about: 'White walls, loud colours, wet paint.',
    camera: 'third',
    costume: 'own',
    style: 'soft',
    sky: { top: '#bcd9e8', bottom: '#fdf6ec' },
    fog: { color: '#f3ece2', near: 60, far: 160 },
    sun: { color: '#ffffff', intensity: 2.2, dir: [0.3, 0.9, 0.4] },
    ambient: { sky: '#ffffff', ground: '#d8cfc4', intensity: 1.9 },
    ground: { color: '#e7ddd0', pattern: 'planks', on: true },
    water: DRY,
    bloom: 0,
    exposure: 0.95,
    air: 'none',
    move: MOVE,
    palette: ['#e63946', '#f4a261', '#ffd166', '#06a77d', '#3a86ff', '#8338ec', '#ff8fab', '#faf3e8'],
  },
  nightwood: {
    name: 'Nightwood',
    music: 'dark',
    about: 'A dark forest. Stay in the light.',
    camera: 'third',
    costume: 'ranger',
    style: 'ink',
    sky: { top: '#050914', bottom: '#16283a', stars: true },
    fog: { color: '#0b1622', near: 6, far: 42 },
    sun: { color: '#7fa6d8', intensity: 0.5, dir: [-0.4, 0.8, -0.3] },
    ambient: { sky: '#6a8fc0', ground: '#22352e', intensity: 1.25 },
    ground: { color: '#2c4233', pattern: 'grass', on: true },
    water: DRY,
    bloom: 0.6,
    exposure: 1.15,
    air: 'fireflies',
    move: MOVE,
    palette: ['#ffb347', '#2c4233', '#5b4636', '#3c5a80', '#1a2530', '#c44536'],
  },
  neon: {
    name: 'Neon Yard',
    music: 'synthwave',
    about: 'A rooftop arena at midnight.',
    camera: 'third',
    costume: 'robot',
    style: 'grid',
    sky: { top: '#0a0618', bottom: '#3a1458', stars: true },
    fog: { color: '#1c0d33', near: 35, far: 110 },
    sun: { color: '#d6caff', intensity: 2.4, dir: [0.3, 0.9, -0.4] },
    ambient: { sky: '#a79cff', ground: '#6a3a8c', intensity: 2.4 },
    ground: { color: '#3a2f60', pattern: 'grid', on: true },
    water: DRY,
    bloom: 0.45,
    exposure: 1.25,
    air: 'dust',
    move: { ...MOVE, speed: 5.4, sprint: 7.6, jump: 8.8 },
    palette: ['#00e5ff', '#ff2e88', '#ffe14d', '#7a5cff', '#2b2250', '#e8e6ff'],
  },
  toyfactory: {
    name: 'Toy Factory',
    music: 'bouncy',
    about: 'Belts, pots and gears, seen from above.',
    camera: 'top',
    costume: 'worker',
    style: 'pixel',
    sky: { top: '#f7c59f', bottom: '#fff1dc' },
    fog: { color: '#fbe3c4', near: 80, far: 200 },
    sun: { color: '#fff3dc', intensity: 2.8, dir: [0.35, 0.9, 0.45] },
    ambient: { sky: '#fff6e6', ground: '#c99f73', intensity: 1.3 },
    ground: { color: '#cfa77a', pattern: 'checker', on: true },
    water: DRY,
    bloom: 0,
    exposure: 1,
    air: 'none',
    move: { ...MOVE, speed: 6, sprint: 8 },
    palette: ['#e4572e', '#17bebb', '#ffc914', '#2e282a', '#76b041', '#f7ede2'],
  },
  north: {
    name: 'The North Sea',
    music: 'shanty',
    about: 'Cold spray, big waves and something underneath.',
    camera: 'third',
    costume: 'viking',
    style: 'ink',
    sky: { top: '#2c3e50', bottom: '#8fa7b3', clouds: true },
    fog: { color: '#7d949f', near: 25, far: 105 },
    sun: { color: '#dfeaf0', intensity: 1.6, dir: [-0.5, 0.6, 0.3] },
    ambient: { sky: '#b7cbd6', ground: '#33454f', intensity: 1.3 },
    ground: { color: '#33454f', pattern: 'none', on: false },
    water: { on: true, color: '#1f4f63', level: -1.1, waves: 0.8, flow: 6 },
    bloom: 0.2,
    exposure: 1,
    air: 'rain',
    move: MOVE,
    palette: ['#8a5a3c', '#c44536', '#e8dcc4', '#33454f', '#5c7a89', '#d9a441'],
  },
  canyon: {
    name: 'Red Canyon',
    music: 'bouncy',
    about: 'Warm rock, dust and long shadows.',
    camera: 'third',
    costume: 'racer',
    style: 'ink',
    sky: { top: '#3f8fc9', bottom: '#ffdca8', clouds: true },
    fog: { color: '#f3c79a', near: 70, far: 230 },
    sun: { color: '#ffe2b0', intensity: 3.2, dir: [-0.6, 0.6, 0.35] },
    ambient: { sky: '#ffe6cf', ground: '#a8603f', intensity: 1.35 },
    ground: { color: '#d98f5c', pattern: 'none', on: true },
    water: DRY,
    bloom: 0.08,
    exposure: 1,
    air: 'dust',
    move: MOVE,
    palette: ['#c8553d', '#f28f3b', '#ffd5a5', '#588b8b', '#5b3a2e', '#fff3e0'],
  },
  lagoon: {
    name: 'The Lagoon',
    music: 'sunny',
    about: 'Small islands in warm, bright water.',
    camera: 'third',
    costume: 'pilot',
    style: 'soft',
    sky: { top: '#2f8fd8', bottom: '#dff6ff', clouds: true },
    fog: { color: '#cdeef5', near: 80, far: 230 },
    sun: { color: '#fff4d8', intensity: 3.1, dir: [0.5, 0.75, 0.35] },
    ambient: { sky: '#e2f6ff', ground: '#5fa8a8', intensity: 1.35 },
    ground: { color: '#e9d8a6', pattern: 'none', on: false },
    water: { on: true, color: '#23a6b5', level: -0.6, waves: 0.3, flow: 0 },
    bloom: 0.08,
    exposure: 1,
    air: 'none',
    move: MOVE,
    palette: ['#e4572e', '#fff3e0', '#23a6b5', '#ffd23f', '#2f6f73', '#e9d8a6'],
  },
} satisfies Record<string, Realm>;

export type RealmId = keyof typeof REALMS;
export const isRealm = (v: unknown): v is RealmId => typeof v === 'string' && Object.hasOwn(REALMS, v);

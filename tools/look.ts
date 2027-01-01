// Pictures of a game, or of models, without playing by hand:
//
//   npm run look -- games/bun-fight.ts              the start, the middle, the biggest moment and the end
//   npm run look -- games/bun-fight.ts --at=20,95   at these seconds of play
//   npm run look -- games/bun-fight.ts --texts      whether texts lie over each other when banners come, with pictures of those that do
//   npm run look -- models dog sword ship           models from all sides, in motion, and in somebody's hand
//   npm run look -- models --of=games/bun-fight.ts  the models that a game makes itself
//
// Bots play the match at full speed, twice with the same seed: once to find out when something happens, and once to keep what the
// server tells the browsers. Then the real page shows it, with all its texts and buttons, on a computer, on a phone and from above.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Browser, type Page } from 'playwright-core';
import { Teller } from '../engine/tale.ts';
import { testRoom, type TestOptions } from '../engine/playtest.ts';
import { Raw } from '../engine/view.ts';
import { DEFAULT_ANIMALS } from '../shared/animals.ts';
import { DEFAULT_LOOK, HAIRS, OUTFITS, randomLook } from '../shared/look.ts';
import { EMOTES, MODELS } from '../shared/models.ts';
import { TICK_HZ } from '../shared/physics.ts';
import type { ActorView, EntView, MatchResult, OwnModel, SceneInfo } from '../shared/protocol.ts';

const ROOT = join(import.meta.dirname, '..');
const OUT = join(ROOT, 'data/look');
const PAGE = join(OUT, 'page');
const URL_ = 'http://localhost/';
/** So many ticks before each picture are drawn, so that everybody is in the middle of a step, and the lights are where they should be. */
const LEAD = 60;
const SCREENS = {
  player: { viewport: { width: 1280, height: 720 } },
  phone: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1.5 },
  upright: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1.5 },
  above: { viewport: { width: 1280, height: 720 } },
  model: { viewport: { width: 1280, height: 500 } },
};
type Screen = keyof typeof SCREENS;
type Tape = [k: number, json: string, yaw: number | null][];
interface LookPage {
  look: {
    connected(): boolean;
    say(m: unknown): void;
    play(tape: Tape, lead: number, above: boolean): Promise<{ calls: number; triangles: number }>;
    clashes(): string[];
    anew(): void;
  };
}
declare const window: LookPage;

// --- The page ---

const newest = (dir: string): number =>
  Math.max(
    ...readdirSync(dir, { withFileTypes: true })
      .filter((f) => f.name !== 'dist' && f.name !== 'node_modules')
      .map((f) => (f.isDirectory() ? newest(join(dir, f.name)) : statSync(join(dir, f.name)).mtimeMs)),
  );

/** Builds the page when something has changed. It lies apart from web/dist, which a server may be using. */
async function build() {
  const done = join(PAGE, 'index.html');
  if (existsSync(done) && statSync(done).mtimeMs > Math.max(newest(join(ROOT, 'web')), newest(join(ROOT, 'shared')))) return;
  const { build } = await import('vite');
  const { svelte } = await import('@sveltejs/vite-plugin-svelte');
  await build({
    configFile: false,
    root: join(ROOT, 'web'),
    plugins: [svelte()],
    logLevel: 'error',
    build: { outDir: PAGE, emptyOutDir: true, minify: false, target: 'es2023', chunkSizeWarningLimit: 20_000 },
  });
}

const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/json',
};
const ME = { id: 'look', name: 'Look', role: 'user', look: DEFAULT_LOOK, outfits: [], animals: DEFAULT_ANIMALS, stars: 0, kid: false };

async function open(browser: Browser, screen: Screen, problems: Set<string>): Promise<Page> {
  const context = await browser.newContext(SCREENS[screen]);
  await context.addInitScript({ path: join(import.meta.dirname, 'look-page.js') });
  // Nothing of it goes to the network.
  await context.route('**/*', (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname.startsWith('/api/')) return route.fulfill({ json: pathname === '/api/session' ? { me: ME } : {} });
    const file = join(PAGE, pathname === '/' ? 'index.html' : pathname);
    if (!file.startsWith(PAGE) || !existsSync(file)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ body: readFileSync(file), contentType: TYPES[extname(file)] ?? 'application/octet-stream' });
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.add(screen + ': ' + e.message));
  page.on('console', (m) => m.type() === 'error' && !m.text().includes('404') && problems.add(screen + ': ' + m.text()));
  await page.goto(URL_ + '?debug');
  await page.waitForFunction(() => window.look.connected(), undefined, { timeout: 20_000 });
  await page.evaluate(
    ([me, watches]) => {
      window.look.say({ t: 'hello', me, ai: false, build: '' });
      const match = { id: 'look', game: 'look', title: '', state: 'playing', teams: [], members: [], against: [], results: null, next: [], votes: {} };
      window.look.say({ t: 'matches', matches: [{ ...match, trial: false, night: null, settings: {}, bots: 0, version: 1, host: '' }], mine: 'look' });
      if (watches) window.look.say({ t: 'watch', build: '', now: 'look', games: [], night: null, last: null });
    },
    [ME, screen === 'above'] as const,
  );
  return page;
}
async function shoot(page: Page, file: string) {
  // The curtain goes up in real time.
  await page.waitForTimeout(350);
  await page.screenshot({ path: file, type: 'jpeg', quality: 85, animations: 'disabled' });
}

/** All pictures on one, because it is quicker to look at. */
async function sheet(browser: Browser, file: string, rows: { title: string; pictures: string[] }[], width: number) {
  const page = await browser.newPage({ viewport: { width, height: 200 } });
  const img = (f: string) => `<img src="data:image/jpeg;base64,${readFileSync(f).toString('base64')}">`;
  const text = (s: string) => s.replace(/[&<]/g, (c) => `&#${c.charCodeAt(0)};`);
  await page.setContent(
    `<style>body{margin:0;background:#15121f;color:#fff;font:600 17px system-ui}h2{font:inherit;margin:8px 10px 4px}div{display:flex;gap:4px}img{flex:1 1 0;min-width:0;height:auto;align-self:flex-start}</style>` +
      rows.map((r) => `<h2>${text(r.title)}</h2><div>${r.pictures.map(img).join('')}</div>`).join(''),
  );
  await page.screenshot({ path: file, type: 'jpeg', quality: 85, fullPage: true });
  await page.close();
}

// --- A game ---

async function game(browser: Promise<Browser>, file: string, o: TestOptions, at: number[], seat: number | null, screens: Screen[], texts: boolean) {
  const code = readFileSync(file, 'utf8');
  const errors = new Set<string>();
  const onLog = (kind: string, t: string) => void (kind === 'error' && errors.add(t));

  // First only to know it.
  let end: MatchResult | null = null;
  let teller: Teller | null = null;
  const banners = new Map<string, number>();
  const scout = await testRoom(code, o, {
    send(_, m) {
      if (!(m instanceof Raw)) return;
      teller?.hear(m.json);
      if (!texts || !m.json.includes('"banner"')) return;
      for (const e of (JSON.parse(m.json) as { ev?: { e: string; text?: string; sub?: string }[] }).ev ?? [])
        if (e.e === 'banner') banners.set(`${e.text} ${e.sub ?? ''}`, scout.room.ticks);
    },
    onEnd: (r) => (end = r),
    onLog,
  });
  teller = new Teller(scout.room);
  scout.room.eyes('scout', seat ?? 0);
  const most = scout.seconds * TICK_HZ;
  for (let t = 0; t < most && !scout.room.finished; t++) {
    scout.room.tick();
    teller.tick();
  }
  const tale = teller.tell(end);
  const rows = scout.room.scores();
  // Through the eyes of who came out best, because more happens there.
  const best = rows.toSorted((a, b) => b.score - a.score)[0]?.name;
  const star =
    seat ??
    Math.max(
      0,
      scout.room.peek().findIndex((p) => p.name === best),
    );
  scout.room.close();
  const long = tale.over - tale.began;
  // The longest need the most room.
  const longest = [...banners].sort((a, b) => b[0].length - a[0].length).slice(0, 10);
  const moments = (
    texts
      ? [...new Set(longest.map(([, k]) => k + 12))].map((k): [string, number] => [Math.round((k - tale.began) / TICK_HZ) + ' s', k])
      : at.length
        ? at.map((s): [string, number] => [s + ' s', tale.began + s * TICK_HZ])
        : ([
            ['start', tale.began + Math.min(long * 0.1, 4 * TICK_HZ)],
            ['middle', tale.began + long / 2],
            ['big moment', tale.peak],
            ['end', tale.over + (tale.ended ? TICK_HZ : -TICK_HZ)],
          ] as [string, number][])
  )
    .map(([name, k]): [string, number] => [name, Math.round(k)])
    .sort((a, b) => a[1] - b[1]);

  // Then once more, to keep it.
  const tapes: Record<'eyes' | 'above', Tape> = { eyes: [], above: [] };
  const scenes: Record<string, unknown> = {};
  let yaw = 0;
  const { room } = await testRoom(code, o, {
    send: (who, m) => {
      if (m instanceof Raw) tapes[who as 'eyes'].push([room.ticks, m.json, who === 'eyes' ? yaw : null]);
      else scenes[who] = m;
    },
    onLog,
  });
  room.eyes('eyes', star);
  room.connect('above', '', DEFAULT_LOOK, {}, true);
  const last = moments.at(-1)?.[1] ?? 0;
  while (room.ticks < last && !room.finished) {
    yaw = room.peek()[star]?.yaw ?? 0;
    room.tick();
  }
  const who = room.peek()[star]?.name ?? '';
  room.close();

  const name = basename(file, '.ts');
  const dir = join(OUT, name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const problems = new Set<string>();
  const b = await browser;
  const shots: Record<string, string[]> = {};
  const costs: string[] = [];
  const clashes = new Map<string, string>();
  await Promise.all(
    screens.map(async (screen) => {
      const page = await open(b, screen, problems);
      const from = screen === 'above' ? 'above' : 'eyes';
      const tape = tapes[from];
      await page.evaluate((m) => window.look.say(m), scenes[from]);
      let i = 0;
      for (const [n, [title, k]] of moments.entries()) {
        let to = i;
        while (to < tape.length && tape[to]![0] <= k) to++;
        if (to === i) continue;
        const cost = await page.evaluate(([t, lead, above]) => window.look.play(t, lead, above), [tape.slice(i, to), LEAD, screen === 'above'] as const);
        if (screen === 'player') costs.push(`${title}: ${cost.calls} draws, ${Math.round(cost.triangles / 1000)}k triangles`);
        i = to;
        const found = await page.evaluate(() => window.look.clashes());
        for (const c of found) if (!clashes.has(screen + c)) clashes.set(screen + c, `Texts lie over each other (${screen}, ${title}): ${c}`);
        if (texts && !found.length) continue;
        const f = join(dir, `${n + 1}-${title.replaceAll(' ', '-')}-${screen}.jpg`);
        await shoot(page, f);
        (shots[title] ??= [])[screens.indexOf(screen)] = f;
      }
      await page.context().close();
    }),
  );
  const all = join(dir, 'all.jpg');
  const time = (k: number) => Math.round((k - tale.began) / TICK_HZ) + ' s';
  const title = (t: string, k: number) => `${name}: ${t === time(k) ? '' : t + ', '}${time(k)}, ${who}`;
  if (Object.keys(shots).length)
    await sheet(
      b,
      all,
      moments.filter(([t]) => shots[t]).map(([t, k]) => ({ title: title(t, k), pictures: shots[t]!.filter(Boolean) })),
      1900,
    );
  console.log(
    `${Object.keys(shots).length ? all + '\n' : ''}A match of ${tale.seconds} s with seed ${o.seed ?? 1}, through the eyes of ${who}. ${costs.join('; ')}.`,
  );
  for (const c of clashes.values()) console.log(c);
  if (texts && !clashes.size) console.log(`No texts lie over each other at ${moments.length} banners.`);
  for (const e of [...errors, ...problems]) console.log('Problem: ' + e);
  return !errors.size && !problems.size;
}

// --- Models ---

const WALKERS = new Set(['horse', 'sheep', 'dog', 'husky', 'cat', 'squirrel', 'bird', 'trex', 'triceratops', 'longneck', 'stegosaurus', 'dragon']);
const GROUPS: Record<string, string[]> = {
  people: ['person'],
  animals: [...WALKERS],
  weapons: Object.keys(MODELS).filter((n) => MODELS[n]!.group === 'weapon'),
};

/** One picture: four of it from different sides. What walks is on its way, and weapons are in somebody's hand. */
function stand(name: string, own: Record<string, OwnModel>): { scene: SceneInfo; tape: Tape } {
  const person = name === 'person';
  const size = person ? [0.8, 2.3, 0.8] : (own[name]?.size ?? MODELS[name]!.size);
  const weapon = MODELS[name]?.group === 'weapon';
  const walks = WALKERS.has(name) || !!own[name]?.parts.some((p) => p.limb === 'leg');
  const wide = Math.max(size[0]!, size[2]!, weapon ? 1.1 : 0) * 1.15 + 0.15;
  const high = Math.max(size[1]!, weapon ? 1.7 : 0);
  const e: Record<string, EntView> = {};
  const a: Record<string, ActorView> = {};
  let n = 0;
  const rnd = Math.random;
  const somebody = (x: number, r: number, more: ActorView = {}) =>
    (a[++n] = { p: [x, 0, 0], r, name: null, look: DEFAULT_LOOK, f: 1, pose: 'stand', team: -1, scale: 1, hp: null, on: 0, ...more });
  const TURNS = [Math.PI * 0.82, Math.PI / 2, 0, -Math.PI * 0.7];
  TURNS.forEach((r, i) => {
    const x = (i - 1.5) * wide;
    if (person)
      somebody(x, r, {
        look: { ...randomLook(rnd), outfit: OUTFITS[Math.floor(rnd() * OUTFITS.length)]!, hair: HAIRS[Math.floor(rnd() * HAIRS.length)]! },
        ...(i === 3 ? { emote: EMOTES[Math.floor(rnd() * 8)]! } : {}),
      });
    else if (weapon && i > 1) somebody(x, r, { weapon: name });
    else e[++n] = { p: [x, 0, 0], r, model: name, size: size as EntView['size'], solid: false };
  });
  // Somebody beside it shows how big it is.
  const scale = !person && !weapon && high > 0.5 && wide < 9;
  if (scale) somebody(-2 * wide - 0.6, Math.PI);
  const half = Math.max((2 * wide + (scale ? 1.1 : 0)) / 2.45, high * 0.6);
  const far = half / Math.tan((12 * Math.PI) / 180) + wide / 2;
  const mid = [scale ? -0.5 : 0, high * 0.46, 0];
  const at = [mid[0]!, mid[1]! + far * 0.26, far * 0.97];
  const scene: SceneInfo = {
    ...{ match: 'look', game: 'look', title: name, about: '', controls: [], realm: 'gallery', camera: 'third', you: null, teams: [], scores: 'points' },
  };
  const top = { time: null, scores: null, you: null, phase: 'play', paused: null };
  const frames = 50;
  const tape: Tape = [];
  for (let k = 1; k <= frames; k++) {
    const m: Record<string, unknown> = { t: 's', k };
    if (k === 1)
      Object.assign(m, {
        ...{ a, e, top },
        w: { models: own, style: 'soft', fog: { color: '#e9e2da', near: far * 2, far: far * 6 } },
        ev: [{ e: 'camera', cam: { mode: 'third', at, to: mid, fov: 24 } }],
      });
    // The last one walks by, and is in its place when the picture is taken. What is shown is a moment late.
    const mover = person || weapon ? null : walks ? '4' : null;
    if (mover) {
      const back = ((frames - 3 - k) / TICK_HZ) * Math.min(4, 1.2 + size[2]!);
      const r = TURNS[3]!;
      m.e = { ...(m.e as object), [mover]: { ...(k === 1 ? e[mover] : {}), p: [1.5 * wide + Math.sin(r) * back, 0, Math.cos(r) * back] } };
    }
    if (weapon && k === frames - 6) m.ev = [{ e: 'swing', a: 4 }];
    tape.push([k, JSON.stringify(m), null]);
  }
  return { scene, tape };
}

async function models(browser: Promise<Browser>, names: string[], of: string | undefined) {
  let own: Record<string, OwnModel> = {};
  if (of) {
    const { room } = await testRoom(readFileSync(of, 'utf8'), {}, { send: () => undefined });
    own = room.shown.view.models ?? {};
    room.close();
  }
  const all = names.length ? names.flatMap((n) => GROUPS[n] ?? [n]) : Object.keys(own);
  const wrong = all.filter((n) => n !== 'person' && !Object.hasOwn(own, n) && !Object.hasOwn(MODELS, n));
  if (wrong.length || !all.length) {
    console.error(
      `There is no model ${wrong.join(', ') || 'to show'}. There are: ${[...Object.keys(GROUPS), 'person', ...Object.keys(own), ...Object.keys(MODELS)].join(' ')}`,
    );
    return false;
  }
  const dir = join(OUT, 'models');
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const problems = new Set<string>();
  const b = await browser;
  const files: string[] = [];
  const left = [...all.entries()];
  await Promise.all(
    Array.from({ length: Math.min(3, all.length) }, async () => {
      const page = await open(b, 'model', problems);
      for (let next = left.shift(); next; next = left.shift()) {
        const [i, name] = next;
        const { scene, tape } = stand(name, own);
        await page.evaluate((s) => (window.look.anew(), window.look.say({ t: 'scene', scene: s })), scene);
        await page.evaluate((t) => window.look.play(t, 99, false), tape);
        files[i] = join(dir, name + '.jpg');
        await shoot(page, files[i]!);
      }
      await page.context().close();
    }),
  );
  const per = all.length > 4 ? 3 : Math.min(2, all.length);
  const rows = Array.from({ length: Math.ceil(all.length / per) }, (_, r) => r * per).map((i) => ({
    title: all.slice(i, i + per).join('  ·  '),
    pictures: files.slice(i, i + per),
  }));
  await sheet(b, join(dir, 'all.jpg'), rows, per === 1 ? 1280 : 1900);
  console.log(join(dir, 'all.jpg'));
  for (const e of problems) console.log('Problem: ' + e);
  return !problems.size;
}

// --- Which of them ---

const { values: v, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    at: { type: 'string' },
    of: { type: 'string' },
    seed: { type: 'string' },
    seat: { type: 'string' },
    players: { type: 'string' },
    seconds: { type: 'string' },
    screens: { type: 'string' },
    settings: { type: 'string' },
    texts: { type: 'boolean' },
  },
});
const [what, ...more] = positionals;
const screens = (v.screens?.split(',') ?? (v.texts ? ['player', 'phone', 'upright'] : ['player', 'phone', 'above'])) as Screen[];
if (!what || screens.some((s) => !(s in SCREENS))) {
  console.error(
    'usage: npm run look -- <game.ts> [--at=20,95] [--seed=1] [--seat=0] [--players=8] [--seconds=60] [--settings={"rounds":2}] [--screens=player,phone,upright,above] [--texts]\n' +
      '       npm run look -- models [people|animals|weapons|<name> ...] [--of=<game.ts>]',
  );
  process.exit(2);
}
mkdirSync(OUT, { recursive: true });
// The page is built while the bots play.
const browser = build().then(() =>
  // The usual one draws without the graphics card, which takes many times as long.
  chromium
    .launch({ channel: 'chromium', args: ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])] })
    .catch(() => chromium.launch({ channel: 'chrome' })),
);
const options: TestOptions = {
  ...(v.seed && { seed: Number(v.seed) }),
  ...(v.players && { players: Number(v.players) }),
  ...(v.seconds && { seconds: Number(v.seconds) }),
  ...(v.settings && { settings: JSON.parse(v.settings) as unknown }),
};
let ok = false;
try {
  ok =
    what === 'models'
      ? await models(browser, more, v.of)
      : await game(browser, what, options, v.at?.split(',').map(Number) ?? [], v.seat === undefined ? null : Number(v.seat), screens, !!v.texts);
} finally {
  await (await browser).close();
}
process.exit(ok ? 0 : 1);

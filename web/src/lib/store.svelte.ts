// Everything the page knows from the server, and the connection to it.
import { isMini, type MiniId } from '../../../shared/minis.ts';
import type {
  BuildThing,
  AiJob,
  Idea,
  ClientMsg,
  LabLine,
  LabNews,
  LabOrder,
  GameEvent,
  GameInfo,
  Hud,
  MatchInfo,
  Me,
  Online,
  Paused,
  Role,
  SceneInfo,
  ScoreRow,
  ServerMsg,
  TalkLine,
  Watching,
} from '../../../shared/protocol.ts';

export async function api<T = { ok: boolean }>(path: string, data?: unknown): Promise<T> {
  const r = await fetch(
    '/api/' + path,
    data === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) },
  );
  const v = (await r.json().catch(() => ({ error: 'The server does not answer' }))) as T & { error?: string };
  if (!r.ok) throw new Error(v.error ?? 'Something went wrong');
  return v;
}

/** What a link brings along. It stands behind the #, so that no log on the way sees it. Older links have it before. */
export const linked = (what: 'invite' | 'reset' | 'watch') =>
  new URLSearchParams(location.hash.slice(1)).get(what) ?? new URLSearchParams(location.search).get(what) ?? '';

/** What a message of the server says. */
type Told<T extends ServerMsg['t']> = Omit<Extract<ServerMsg, { t: T }>, 't'>;

export type Panel =
  | { kind: 'menu' }
  | { kind: 'options' }
  | { kind: 'game'; id: string }
  /** One's own, or with an id what somebody else proposes. */
  | { kind: 'party'; id?: string }
  | { kind: 'night' }
  | { kind: 'watch' }
  | { kind: 'computer'; tab?: 'games' | 'make' | 'ideas'; job?: string; wish?: string; tag?: string }
  | { kind: 'story'; id: string }
  | { kind: 'code'; id: string | null; version?: number; since?: number }
  | { kind: 'wardrobe'; tab?: 'you' | 'pet' | 'horse' }
  | { kind: 'admin' }
  | { kind: 'mini'; id: MiniId }
  | { kind: 'records' }
  | { kind: 'players' }
  | { kind: 'emotes' }
  | { kind: 'phrases' };

interface ChatLine {
  from: string;
  text: string;
  at: number;
  /** When it came in here, for fading out. */
  seen: number;
}

class Store {
  me = $state<Me | null>(null);
  /** The link of a spectator: then there is no account, and nothing but watching. */
  readonly guest = linked('watch');
  /** With an account, but only watching for now. */
  private resting = $state(false);
  /** The workshop: the code beside a match that runs it. id: the game, or null for a new one. */
  lab = $state.raw<{ id: string | null; version?: number } | null>(null);
  /** The keys belong to the code, and not to the match beside it. */
  coding = $state(false);
  labNow = $state.raw<Extract<LabNews, { k: 'now' }> | null>(null);
  labLines = $state.raw<LabLine[]>([]);
  labSteps = $state.raw<Extract<LabNews, { k: 'steps' }> | null>(null);
  trial = $derived.by(() => !!this.lab && !!this.match?.trial);
  order(order: LabOrder) {
    this.send({ t: 'lab', order });
  }
  /** Lines of the console. The same again is only counted. */
  labSay(lines: LabLine[]) {
    const all = [...this.labLines];
    for (const l of lines) {
      const last = all.at(-1);
      if (last && last.text === l.text && last.line === l.line && last.kind === l.kind) all[all.length - 1] = { ...l, n: last.n + l.n };
      else all.push(l);
    }
    this.labLines = all.slice(-500);
  }
  watching = $derived(!!this.guest || this.resting || !!this.labNow?.again);
  seen = $state.raw<Watching>({ now: null, games: [], night: null, last: null });
  /** Why there is nothing to see any more. */
  ended = $state('');
  /** Who watches this lobby, and as whom they see oneself. */
  watched = $state.raw<Told<'watched'>>({
    on: false,
    count: 0,
    nick: '',
    code: null,
    until: 0,
  });
  setup = $state(false);
  loaded = $state(false);
  connected = $state(false);
  replaced = $state(false);
  ai = $state(false);
  games = $state.raw<GameInfo[]>([]);
  /** Where one may go, each with the game that is its world. */
  lobbies = $state.raw<Told<'lobbies'>['list']>([]);
  private at = $state('');
  /** The lobby one is in, also during a match. */
  here = $derived(this.lobbies.find((l) => l.id === this.at) ?? { id: this.at, name: 'Forkade', game: '' });
  matches = $state.raw<MatchInfo[]>([]);
  mine = $state<string | null>(null);
  online = $state.raw<Online[]>([]);
  jobs = $state.raw<AiJob[]>([]);
  /** The end of each talk with Claude, and how many lines there are before it. */
  talks = $state<Record<string, { before: number; lines: TalkLine[] }>>({});
  ideas = $state.raw<Idea[]>([]);
  aiRole = $state<Role>('dev');
  scene = $state.raw<SceneInfo | null>(null);
  hud = $state.raw<Hud>({});
  top = $state.raw<{
    time: number | null;
    scores: ScoreRow[] | null;
    you: number | null;
    phase: 'countdown' | 'intro' | 'play' | 'over';
    paused: Paused | null;
  }>({
    time: null,
    scores: null,
    you: null,
    phase: 'play',
    paused: null,
  });
  ammo = $state<number | null>(null);
  hp = $state.raw<[number, number] | null>(null);
  /** Goes up when something hurts. */
  hurt = $state(0);
  private hurtAt = 0;
  chat = $state.raw<ChatLine[]>([]);
  feed = $state.raw<{ id: number; text: string; match?: string }[]>([]);
  banner = $state.raw<{ id: number; text: string; sub?: string; color?: string } | null>(null);
  tip = $state.raw<{ id: number; text: string } | null>(null);
  /** What is open, each opened from the one before it. */
  private open = $state.raw<Panel[]>([]);
  get panel(): Panel | null {
    return this.open.at(-1) ?? null;
  }
  /** Opens a panel on top of what is there, and null closes everything. */
  set panel(p: Panel | null) {
    const last = this.open.at(-1);
    const old = this.open.at(-2);
    if (!p) this.open = [];
    // The same with something else in it, and what one has just come from, are no new steps.
    else if (last?.kind === p.kind) this.open = [...this.open.slice(0, -1), p];
    else if (old?.kind === p.kind) this.open = [...this.open.slice(0, -2), p];
    else this.open = [...this.open.slice(-7), p];
  }
  /** Whether there is a panel before this one. */
  get deep(): boolean {
    return this.open.length > 1;
  }
  /** To the panel before this one, or back into the world. */
  back() {
    this.open = this.open.slice(0, -1);
  }
  typing = $state(false);
  match = $derived(this.matches.find((m) => m.id === this.mine) ?? null);
  /** The view takes the messages about the world. */
  onWorld: (m: ServerMsg) => void = () => undefined;
  onChat: (from: string, text: string) => void = () => undefined;
  onPing: (ms: number) => void = () => undefined;
  /** Somebody builds by hand in the workshop. */
  building = $state(false);
  thing = $state.raw<BuildThing | null>(null);
  /** So often something could not be built. */
  refused = $state(0);
  /** What was built stands in the script now, or why it does not. */
  onBuilt: (n: Extract<LabNews, { k: 'built' }>) => void = () => undefined;
  /** The world goes back to how it was. */
  onUndo: (again: boolean) => void = () => undefined;
  /** Shows a line of the code. */
  onLine: (line: number) => void = () => undefined;
  /** Something that Claude shall do in the workshop. */
  wish = $state('');
  /** Claude has changed the code of the workshop. */
  onDraft: (before: string, code: string) => void = () => undefined;
  private ws: WebSocket | null = null;
  private n = 0;
  /** The files that this page is made of. A browser may bring back a page from before an update. */
  private build = [...document.querySelectorAll('script[src], link[href]')]
    .map((e) => e.getAttribute('src') ?? e.getAttribute('href')!)
    .filter((f) => f.startsWith('/assets/'))
    .join();
  private waited = 0;
  /** When the server has said something, and when somebody last looked. */
  private heard = 0;
  private looked = 0;

  async load() {
    const s = await api<{ me: Me | null; setup?: boolean }>('session');
    // Whatever was open belongs to whoever was here before.
    if (s.me?.id !== this.me?.id) {
      this.open = [];
      this.feed = [];
      this.typing = this.coding = this.building = false;
      this.lab = null;
      this.chat = [];
    }
    if (s.me) drafts.belongTo(s.me.id);
    this.me = s.me;
    this.setup = !!s.setup;
    this.loaded = true;
  }

  connect() {
    if (this.ws) return;
    const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + (this.guest ? '/watch' : '/ws'));
    this.ws = ws;
    this.heard = performance.now();
    ws.onopen = () => {
      // A new connection tells everything from the beginning.
      this.talks = {};
      this.heard = performance.now();
      this.connected = true;
      this.waited = 0;
      if (this.guest) ws.send(JSON.stringify({ t: 'watch', code: this.guest }));
    };
    ws.onmessage = (e) => {
      this.heard = performance.now();
      this.message(JSON.parse(e.data as string) as ServerMsg);
    };
    ws.onclose = (e) => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.connected = false;
      if (e.code === 4001) this.replaced = true;
      // It is the account of a child now, or no longer: nothing that is loaded may stay.
      else if (e.code === 4004) location.reload();
      else if (e.code === 4010 || e.code === 4011) this.ended = e.reason;
      else if (this.guest) {
        this.waited = Math.min(8000, this.waited * 1.7 + 400);
        setTimeout(() => this.connect(), this.waited);
      } else if (this.me) {
        this.waited = Math.min(8000, this.waited * 1.7 + 400);
        // The session may have ended in the meantime.
        setTimeout(
          () =>
            void this.load().then(
              () => this.me && this.connect(),
              () => this.connect(),
            ),
          this.waited,
        );
      }
    };
  }

  /** Once a second. The server answers each time, so silence means that the way to it is gone, long before the browser
   *  says so. */
  beat() {
    const now = performance.now();
    // A page that was asleep or busy has not listened.
    const awake = now - this.looked < 2500;
    this.looked = now;
    if (!awake) this.heard = Math.max(this.heard, now - 3000);
    const ws = this.ws;
    if (this.connected && ws && awake && now - this.heard > 7000) {
      ws.close();
      ws.onclose?.(new CloseEvent('close'));
    } else this.send({ t: 'ping', n: now });
  }

  send(m: ClientMsg) {
    if (this.guest && m.t !== 'see' && m.t !== 'ping') return;
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m));
  }

  note(text: string, match?: string) {
    const id = ++this.n;
    this.feed = [...this.feed.slice(-5), { id, text, ...(match ? { match } : {}) }];
    setTimeout(() => (this.feed = this.feed.filter((f) => f.id !== id)), match ? 14_000 : 6000);
  }

  /** A short text for a moment, above what one can use. */
  hint(text: string) {
    const id = ++this.n;
    this.tip = { id, text };
    setTimeout(() => this.tip?.id === id && (this.tip = null), 3000 + text.length * 45);
  }
  event(e: GameEvent) {
    const id = ++this.n;
    if (e.e === 'banner') {
      this.banner = { id, text: e.text, ...(e.sub ? { sub: e.sub } : {}), ...(e.color ? { color: e.color } : {}) };
      setTimeout(() => this.banner?.id === id && (this.banner = null), (e.secs ?? 3) * 1000);
    } else if (e.e === 'feed') this.note(e.text);
    else if (e.e === 'tip') this.hint(e.text);
    else if (e.e === 'ui' && !this.guest && !this.panel) {
      if (e.panel === 'game') this.panel = { kind: 'game', id: String(e.arg) };
      else if (e.panel === 'mini' && isMini(e.arg)) this.panel = { kind: 'mini', id: e.arg };
      else if (e.panel === 'games') this.panel = { kind: 'computer', tab: 'games' };
      else if (e.panel === 'pet' || e.panel === 'horse') this.panel = { kind: 'wardrobe', tab: e.panel };
      else if (e.panel === 'computer' || e.panel === 'wardrobe' || e.panel === 'night') this.panel = { kind: e.panel };
    }
  }

  private message(m: ServerMsg) {
    switch (m.t) {
      case 'hello':
        // The server is a newer one than this page. Code that isn't saved yet outlives this.
        if (this.build && m.build && m.build !== this.build && old.once(m.build)) return location.reload();
        this.me = m.me;
        this.ai = m.ai;
        this.resting = false;
        break;
      case 'watch':
        if (this.build && m.build && m.build !== this.build && old.once(m.build)) return location.reload();
        this.seen = m;
        this.resting = !this.guest;
        break;
      case 'play':
        this.resting = false;
        break;
      case 'watched':
        this.watched = m;
        break;
      case 'me':
        this.me = m.me;
        break;
      case 'games':
        this.games = m.games;
        break;
      case 'lobbies':
        this.lobbies = m.list;
        this.at = m.now;
        break;
      case 'matches': {
        const before = this.match;
        this.matches = m.matches;
        this.mine = m.mine;
        const now = this.match;
        if (!now?.trial) {
          this.labNow = null;
          this.building = false;
        }
        // The page was loaded again in the middle of it.
        else if (!this.lab) this.lab = { id: now.game || null };
        if (now?.state === 'results' && before?.state === 'playing') this.panel = { kind: 'party' };
        if (!now && this.panel?.kind === 'party' && !this.panel.id) this.panel = null;
        break;
      }
      case 'online':
        this.online = m.users;
        break;
      case 'ai':
        this.jobs = m.jobs;
        this.aiRole = m.role;
        for (const id of Object.keys(this.talks)) if (!m.jobs.some((j) => j.id === id)) delete this.talks[id];
        break;
      case 'ideas':
        this.ideas = m.ideas;
        break;
      case 'talk': {
        // The first message of a talk says where its end begins.
        const old = this.talks[m.id];
        const before = old && m.from >= old.before ? old.before : m.from;
        this.talks[m.id] = { before, lines: [...(old && before === old.before ? old.lines.slice(0, m.from - before) : []), ...m.lines] };
        break;
      }
      case 'toast':
        this.note(m.text, m.match);
        // Joining did not work out.
        if (!m.match && !this.match && this.panel?.kind === 'party' && !this.panel.id) this.panel = null;
        break;
      case 'chats':
        this.chat = m.list.map((l) => ({ ...l, seen: 0 }));
        break;
      case 'chat':
        this.chat = [...this.chat.slice(-99), { from: m.from, text: m.text, at: m.at, seen: Date.now() }];
        this.onChat(m.from, m.text);
        break;
      case 'lab':
        if (m.news.k === 'now') this.labNow = m.news;
        else if (m.news.k === 'steps') this.labSteps = m.news;
        else if (m.news.k === 'draft') this.onDraft(m.news.before, m.news.code);
        else if (m.news.k === 'thing') this.thing = m.news.thing;
        else if (m.news.k === 'built') {
          if (m.news.why) this.refused++;
          this.onBuilt(m.news);
        } else this.labSay(m.news.lines);
        break;
      case 'pong':
        this.onPing(performance.now() - m.n);
        break;
      case 'scene':
        this.scene = m.scene;
        this.hud = {};
        this.top = { time: null, scores: null, you: null, phase: 'play', paused: null };
        this.ammo = this.hp = null;
        this.hurt = 0;
        this.banner = this.tip = null;
        // What happened in the last match is over; invitations stay.
        this.feed = this.feed.filter((f) => f.match);
        // A match begins: whatever was open is in the way.
        if (m.scene.match) this.panel = null;
        this.onWorld(m);
        break;
      case 's':
        if (m.hud) this.hud = m.hud;
        if (m.top) this.top = m.top;
        if (m.me) {
          this.ammo = m.me.ammo;
          const [old, now] = [this.hp, m.me.hp];
          if (old?.[0] !== now?.[0] || old?.[1] !== now?.[1]) this.hp = now;
          // What hurts all the time shows as a pulse.
          if (old && now && now[0] < old[0] && performance.now() - this.hurtAt > 450) {
            this.hurtAt = performance.now();
            this.hurt++;
          }
        }
        this.onWorld(m);
        break;
    }
  }
}

const old = {
  /** A page that is still the old one after a new start stays, instead of starting again for ever. */
  once(build: string) {
    try {
      if (sessionStorage.getItem('forkade.build') === build) return false;
      sessionStorage.setItem('forkade.build', build);
      return true;
    } catch {
      return false;
    }
  },
};

/** Code that is not saved yet, for each game. It outlives the editor, and a reload of the page. */
interface Draft {
  code: string;
  note: string;
  /** The version that it was made from. */
  base: number;
}
export const drafts = {
  /** Somebody else at this screen doesn't get them. */
  belongTo(user: string) {
    try {
      const old = sessionStorage.getItem('forkade.who');
      if (old && old !== user) for (const k of Object.keys(sessionStorage)) if (k.startsWith('forkade.draft.')) sessionStorage.removeItem(k);
      sessionStorage.setItem('forkade.who', user);
    } catch {
      // Then there are no drafts either.
    }
  },
  get(id: string | null): Draft | null {
    try {
      return JSON.parse(sessionStorage.getItem('forkade.draft.' + (id ?? '')) ?? 'null') as Draft | null;
    } catch {
      return null;
    }
  },
  set(id: string | null, d: Draft | null) {
    try {
      if (d) sessionStorage.setItem('forkade.draft.' + (id ?? ''), JSON.stringify(d));
      else sessionStorage.removeItem('forkade.draft.' + (id ?? ''));
    } catch {
      // No room: then it is as it was before.
    }
  },
};

export const app = new Store();
/** The editor is big, so it comes already when somebody is about to press the button for it. */
export const warm = () => void import('./editor.ts').catch(() => undefined);
/** Who may save a new version of it. */
export const edits = (g: GameInfo | undefined) => !!g && !!app.me && !app.me.kid && (g.owner === app.me.id || rank(app.me.role) >= 1);
export const rank = (r: Role) => ({ user: 0, dev: 1, admin: 2 })[r];
/** For a field that password managers should leave alone. */
export const NO_FILL = { 'data-bwignore': '', 'data-1p-ignore': '', 'data-lpignore': 'true' };
export const STATUS: Record<string, string> = { draft: 'Draft', review: 'Waits for review', beta: 'Beta', published: 'Published' };
export const say = (e: unknown) => app.note(e instanceof Error ? e.message : String(e));

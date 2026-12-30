// Runs in the sandbox after the prelude and the kits, but only in a workshop: it lets the engine look into a script.
// The game text has a call of __line before each statement then (engine/trace.ts).
(() => {
  const game = globalThis.__game!();
  /** So many lines of one step, and letters of one value. */
  const MOST = 2000;
  let stops = new Set<number>();
  let hit = 0;
  let steps: [number, Record<string, string>][] | null = null;
  let left = 0;
  /** Each thing with its place, and where in the script it was made. Only while somebody wants to know. */
  let births: unknown[] | null = null;

  const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n) + '…' : s);
  /** A value as somebody would write it down. It never throws, whatever a script has made. */
  const show = (v: any, most = 60, deep = 0): string => {
    try {
      if (typeof v === 'string') return cut(JSON.stringify(v), most);
      if (typeof v === 'number') return String(Math.round(v * 1000) / 1000);
      if (typeof v === 'function') return (v.name || '') + '()';
      if (typeof v !== 'object' || !v) return String(v);
      if (v === game) return 'game';
      if (v === game.state && deep) return 'game.state';
      if ('isBot' in v && 'name' in v) return cut(String(v.name), 24);
      if ('exists' in v && 'id' in v) return cut(String(v.tag || v.model || 'thing'), 24) + ' #' + v.id;
      const list = v instanceof Set || Array.isArray(v) ? [...v] : null;
      if (deep > 2) return list ? '[' + list.length + ']' : '{…}';
      const pairs: [string, any][] = v instanceof Map ? [...v].map(([k, x]) => [show(k, 20, 3), x]) : list ? [] : Object.entries(v);
      let out = '';
      for (const p of list ?? pairs) {
        if (out.length > most) {
          out += ', … ' + (list ?? pairs).length;
          break;
        }
        out += (out && ', ') + (list ? show(p, most, deep + 1) : p[0] + ': ' + show(p[1], most, deep + 1));
      }
      return list ? '[' + out + ']' : '{' + (out && ' ' + out + ' ') + '}';
    } catch {
      return '?';
    }
  };

  /** From the outermost call to the innermost: [line, column] of each place in the script. */
  const calls = (stack: unknown) => [...String(stack).matchAll(/game\.ts:(\d+)(?::(\d+))?/g)].map((m) => [Number(m[1]), Number(m[2] ?? 1)]).slice(0, 12);
  /** What was said about a thing, as far as it can be written down again. */
  const plain = (o: any) => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(o)) {
      if (k === 'data' || k === 'on' || k === 'only') continue;
      const s = typeof v === 'function' ? undefined : JSON.stringify(v);
      if (s && s.length < 300) out[k] = v;
    }
    return out;
  };
  const watch = () => {
    births = [];
    const spawn = game.spawn;
    game.spawn = (o) => {
      const t = spawn(o);
      if (births && births.length < 4000) {
        let how = {};
        try {
          how = plain(o);
        } catch {
          // It goes round in a circle.
        }
        const at = V.add(o.pos ?? [0, 0, 0], [0, 0, 0]).map((v) => String(Math.round(v * 100) / 100));
        const was = [o.model ?? o.shape ?? 'box', ...at].join(' ');
        births.push([t.id, t.model ?? t.shape, t.pos, t.turn, t.size, calls(new Error().stack), how, was, t.hidden ? 1 : 0]);
      }
      return t;
    };
  };

  globalThis.__line = (line, vars) => {
    if (stops.has(line)) hit ||= line;
    if (!steps) return;
    if (left-- <= 0) return;
    const seen: Record<string, string> = {};
    try {
      for (const [k, v] of Object.entries(vars())) seen[k] = show(v);
    } catch {
      // A name that has no value yet.
    }
    // A short if and what is behind it stand on one line.
    const last = steps.at(-1);
    if (last?.[0] === line && JSON.stringify(last[1]) === JSON.stringify(seen)) return;
    steps.push([line, seen]);
  };

  globalThis.__lab = (json) => {
    const o = JSON.parse(json) as { do: 'stops' | 'hit' | 'record' | 'take' | 'peek' | 'watch' | 'births'; lines?: number[] };
    if (o.do === 'stops') stops = new Set(o.lines);
    else if (o.do === 'watch') watch();
    else if (o.do === 'births') return JSON.stringify(births ?? []);
    else if (o.do === 'record') {
      steps = [];
      left = MOST;
    } else if (o.do === 'take') {
      const all = steps;
      steps = null;
      return JSON.stringify({ steps: all, cut: left < 0 });
    } else if (o.do === 'peek')
      return JSON.stringify({
        state: Object.entries(game.state)
          .slice(0, 60)
          .map(([k, v]) => [cut(k, 40), show(v, 240)]),
        players: game.players
          .slice(0, 16)
          .map((p) => [
            cut(p.name, 24),
            [p.alive ? '' : 'dead', 'score ' + p.score, Object.keys(p.data).length ? show(p.data, 160) : ''].filter(Boolean).join(' · '),
          ]),
        things: game.things.length,
      });
    const was = hit;
    hit = 0;
    return String(was);
  };
})();

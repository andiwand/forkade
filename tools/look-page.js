// Runs in the page before everything else (see look.ts). It puts a clock and a connection in the place of the real ones, so that the
// real page shows a match that was played before, as fast as it can draw.
(() => {
  const real = { now: performance.now.bind(performance), frame: requestAnimationFrame.bind(window) };
  const zero = Date.now() - real.now();
  let held = false;
  let t = real.now();
  let n = 0;
  let frames = new Map();
  const timers = new Map();

  performance.now = () => t;
  Date.now = () => Math.round(zero + t);
  window.requestAnimationFrame = (f) => (frames.set(++n, f), n);
  window.cancelAnimationFrame = (id) => frames.delete(id);
  const timer =
    (every) =>
    (f, ms, ...rest) => {
      const wait = Math.max(every ? 4 : 0, Number(ms) || 0);
      timers.set(++n, { f, at: t + wait, every: every ? wait : 0, rest });
      return n;
    };
  window.setTimeout = timer(false);
  window.setInterval = timer(true);
  window.clearTimeout = window.clearInterval = (id) => timers.delete(id);

  const due = () => {
    for (const [id, x] of [...timers]) {
      if (x.at > t || !timers.has(id)) continue;
      if (x.every) x.at = t + x.every;
      else timers.delete(id);
      if (typeof x.f === 'function') x.f(...x.rest);
    }
  };
  const draw = () => {
    const now = frames;
    frames = new Map();
    for (const f of now.values()) f(t);
  };
  // Until the match begins, time goes on as usual.
  const live = () => {
    if (!held) {
      t = Math.max(t, real.now());
      due();
      draw();
    }
    real.frame(live);
  };
  real.frame(live);

  // The mouse always belongs to the game.
  let locked = null;
  Object.defineProperty(document, 'pointerLockElement', { get: () => locked });
  const lock = (el) => {
    if (locked === el) return;
    locked = el;
    document.dispatchEvent(new Event('pointerlockchange'));
  };
  Element.prototype.requestPointerLock = function () {
    lock(this);
    return Promise.resolve();
  };
  document.exitPointerLock = () => lock(null);

  let socket = null;
  window.WebSocket = class extends EventTarget {
    readyState = 0;
    constructor() {
      super();
      socket = this;
      queueMicrotask(() => {
        this.readyState = 1;
        this.onopen?.(new Event('open'));
      });
    }
    send() {}
    close() {}
  };
  const say = (m) => socket.onmessage({ data: typeof m === 'string' ? m : JSON.stringify(m) });

  /** What is long over when the picture is taken. */
  const PASSES = new Set(['fx', 'sound', 'synth', 'shake', 'swing', 'move', 'act']);
  const angle = (d) => Math.atan2(Math.sin(d), Math.cos(d));
  let first = null;
  let yaw = null;

  window.look = {
    connected: () => socket?.readyState === 1 && !!window.forkade,
    say,
    /** tape: [tick, message, where the player looks or null]. The last seconds are drawn, all before only told. */
    async play(tape, lead, above) {
      const { view, input } = window.forkade;
      held = true;
      view.above = above;
      first ??= { k: tape[0][0], t };
      const last = tape.at(-1)[0];
      for (const [k, json, turn] of tape) {
        t = first.t + ((k - first.k) * 1000) / 30;
        const near = last - k < lead;
        const m = JSON.parse(json);
        if (!near && m.ev) m.ev = m.ev.filter((e) => !PASSES.has(e.e));
        // The bot has walked, and not who sits here. So nothing waits for an answer.
        if (m.me) m.me.ack = view.seq;
        say(m);
        if (turn !== null) {
          // A person doesn't turn the camera as suddenly as a bot turns.
          yaw = yaw === null ? turn : yaw + angle(turn - yaw) * 0.09;
          input.yaw = yaw;
        }
        due();
        // The page writes its texts in between.
        await null;
        if (!near) continue;
        // All of it moves, but only the last picture is drawn.
        view.paused = k !== last;
        draw();
        await null;
      }
      view.paused = false;
      const { calls, triangles } = view.renderer.info.render;
      return { calls, triangles };
    },
    /** Which texts of the page lie over each other right now. */
    clashes() {
      // A banner that is still popping up is larger than it will be.
      for (const x of document.getAnimations()) if (x.effect?.getComputedTiming().endTime !== Infinity) x.finish();
      const found = [];
      const BLOCKS = '.tl, .time, .count, .scores, .feed, .draw, .banner, .tip, .prompt, .bottom, .chat, .bar3 button, .touch button, .eyes';
      const blocks = [...document.querySelectorAll(BLOCKS)].map((el) => {
        const lines = [];
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          if (!n.data.trim() || getComputedStyle(n.parentElement).visibility === 'hidden') continue;
          const range = document.createRange();
          range.selectNodeContents(n);
          // The letters fill only the middle of a line.
          const edge = el.closest('.right')?.getBoundingClientRect().bottom ?? Infinity;
          for (const r of range.getClientRects()) {
            if (r.bottom > edge + 2) found.push(`"${n.data.trim()}" (${el.classList[0]}) and the end of its column`);
            else lines.push({ text: n.data.trim(), x: r.left, X: r.right, y: r.top + r.height * 0.2, Y: r.bottom - r.height * 0.2 });
          }
        }
        return { name: el.classList[0] ?? el.tagName.toLowerCase(), lines };
      });
      blocks.forEach((a, i) => {
        for (const b of blocks.slice(i + 1)) {
          const over = (p, q) => Math.min(p.X, q.X) - Math.max(p.x, q.x) > 2 && Math.min(p.Y, q.Y) - Math.max(p.y, q.y) > 1;
          const p = a.lines.find((l) => b.lines.some((m) => over(l, m)));
          if (p) found.push(`"${p.text}" (${a.name}) and "${b.lines.find((m) => over(p, m)).text}" (${b.name})`);
        }
      });
      return found;
    },
    /** Another world, for the next play. */
    anew() {
      first = yaw = null;
    },
  };
})();

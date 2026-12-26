// The games on the small machines of the lobby. Each is a picture of W by H that is drawn again every
// frame, and can be played with one thumb: the arrows or a finger move, a press does the rest.
import type { MiniId } from '../../../shared/minis.ts';

export const W = 480;
export const H = 360;

export interface Pad {
  /** -1 to 1, from keys or a stick. */
  x: number;
  /** Where the finger or the mouse is, or null when it is not used. */
  at: number | null;
  held: boolean;
  /** Pressed since the last step. */
  hit: boolean;
}
export interface Run {
  score: number;
  over: boolean;
  step(dt: number, pad: Pad): void;
  draw(g: CanvasRenderingContext2D): void;
}
export interface Mini {
  id: MiniId;
  name: string;
  how: string;
  color: string;
  begin(sound: (name: string) => void): Run;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const disc = (g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) => {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
  g.fill();
};
const box = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, color: string) => {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
};
const sky = (g: CanvasRenderingContext2D, top: string, low: string) => {
  const f = g.createLinearGradient(0, 0, 0, H);
  f.addColorStop(0, top);
  f.addColorStop(1, low);
  g.fillStyle = f;
  g.fillRect(0, 0, W, H);
};

/** Crumbs, sparks and stars that fly off and fade. */
class Bits {
  private list: { x: number; y: number; vx: number; vy: number; t: number; color: string }[] = [];
  burst(x: number, y: number, color: string, n = 12, force = 130) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, 7);
      const v = rand(0.3, 1) * force;
      this.list.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: rand(0.3, 0.7), color });
    }
  }
  step(dt: number) {
    for (const b of this.list) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += 260 * dt;
      b.t -= dt;
    }
    this.list = this.list.filter((b) => b.t > 0);
  }
  draw(g: CanvasRenderingContext2D) {
    for (const b of this.list) disc(g, b.x, b.y, 1 + b.t * 5, b.color);
  }
}

/** Pancakes swing over the plate. What hangs over the edge is cut off. */
function tallOrder(sound: (name: string) => void): Run {
  const HIGH = 20;
  const DOUGH = ['#e9b872', '#dd9f55', '#f0c98a'];
  const pile = [{ x: W / 2, w: 150, color: '#f7f3ea' }];
  const falls: { x: number; y: number; w: number; vy: number; color: string }[] = [];
  const bits = new Bits();
  let t = 0;
  let w = 130;
  let row = 0;
  let view = 0;
  let glow = 0;
  const y = (i: number) => H - 50 - i * HIGH + view;
  const at = () => W / 2 + Math.sin(t * (1.5 + Math.min(2.2, run.score * 0.035))) * 170;
  const run: Run = {
    score: 0,
    over: false,
    step(dt, pad) {
      t += dt;
      glow = Math.max(0, glow - dt * 2);
      view += (Math.max(0, pile.length - 7) * HIGH - view) * Math.min(1, dt * 6);
      bits.step(dt);
      for (const f of falls) f.y += (f.vy += 700 * dt) * dt;
      if (!pad.hit) return;
      const top = pile.at(-1)!;
      const x = at();
      const color = DOUGH[pile.length % 3]!;
      const left = Math.max(x - w / 2, top.x - top.w / 2);
      const right = Math.min(x + w / 2, top.x + top.w / 2);
      const level = y(pile.length);
      if (right - left < 6) {
        falls.push({ x, y: level, w, vy: 0, color });
        sound('lose');
        run.over = true;
        return;
      }
      if (pile.length === 1 || Math.abs(x - top.x) < 5) {
        // Right on top: nothing is lost, and three in a row make it wider again.
        row++;
        if (row % 3 === 0) w = Math.min(150, w + 14);
        pile.push({ x: pile.length === 1 ? x : top.x, w, color });
        glow = 1;
        run.score += 1 + Math.min(4, row);
        bits.burst(top.x, level, '#ffd23f', 14);
        sound('powerup');
      } else {
        row = 0;
        const cut = w - (right - left);
        falls.push({ x: x > top.x ? right + cut / 2 : left - cut / 2, y: level, w: cut, vy: 0, color });
        w = right - left;
        pile.push({ x: (left + right) / 2, w, color });
        run.score++;
        sound('pop');
      }
    },
    draw(g) {
      sky(g, '#3b2a5a', '#e2718c');
      for (let i = 0; i < 7; i++) box(g, i * 80 - 20, 40 + ((view * 0.4 + i * 97) % 400) - 40, 46, 8, 4, '#ffffff18');
      box(g, 0, y(0) + 18, W, 200, 0, '#5a3a2e');
      const cake = (x: number, top: number, wide: number, color: string) => {
        box(g, x - wide / 2, top, wide, HIGH - 2, 9, color);
        box(g, x - wide / 2 + 4, top + 1, Math.max(0, wide - 8), 6, 3, '#fff3d055');
      };
      pile.forEach((p, i) => {
        if (i) cake(p.x, y(i), p.w, p.color);
        else box(g, p.x - 90, y(0) + 6, 180, 12, 6, p.color);
      });
      if (glow) box(g, pile.at(-1)!.x - w / 2 - 5, y(pile.length - 1) - 5, w + 10, HIGH + 8, 12, 'rgba(255,210,63,' + glow * 0.6 + ')');
      for (const f of falls) cake(f.x, f.y, f.w, f.color);
      if (!run.over) {
        const x = at();
        g.strokeStyle = '#ffffff40';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(W / 2, -60);
        g.lineTo(x, y(pile.length) - 34);
        g.stroke();
        cake(x, y(pile.length) - 34, w, DOUGH[pile.length % 3]!);
      }
      bits.draw(g);
    },
  };
  return run;
}

/** A balloon that rises while one holds, between clouds with thunder, and stars to collect. */
function hotAir(sound: (name: string) => void): Run {
  const X = 110;
  let y = H / 2;
  let vy = 0;
  let far = 0;
  let next = 260;
  let middle = H / 2;
  let started = false;
  const gates: { x: number; y: number; gap: number; star: boolean; passed: boolean }[] = [];
  const bits = new Bits();
  const cloud = (g: CanvasRenderingContext2D, x: number, cy: number, up: boolean) => {
    const c = '#4a4470';
    box(g, x - 24, up ? cy : -20, 48, up ? H - cy + 20 : cy + 20, 20, c);
    for (const [dx, r] of [
      [-22, 18],
      [0, 24],
      [22, 18],
    ] as const)
      disc(g, x + dx, cy, r, c);
    for (const dx of [-14, 12]) disc(g, x + dx, cy + (up ? 8 : -8), 7, '#6a63a0');
  };
  const run: Run = {
    score: 0,
    over: false,
    step(dt, pad) {
      bits.step(dt);
      if (run.over) return;
      started ||= pad.held;
      if (!started) {
        y = H / 2 + Math.sin(performance.now() / 400) * 6;
        return;
      }
      vy = clamp(vy + (pad.held ? -520 : 430) * dt, -190, 230);
      y += vy * dt;
      const pace = 130 + Math.min(130, run.score * 3);
      far += pace * dt;
      if ((next -= pace * dt) < 0) {
        next = 175;
        middle = clamp(middle + rand(-95, 95), 95, H - 95);
        gates.push({ x: W + 50, y: middle, gap: Math.max(62, 96 - run.score * 0.8), star: Math.random() < 0.6, passed: false });
      }
      for (const o of gates) {
        o.x -= pace * dt;
        if (!o.passed && o.x < X) {
          o.passed = true;
          run.score++;
          sound('tick');
        }
        if (o.star && Math.hypot(o.x - X, o.y - y) < 30) {
          o.star = false;
          run.score += 2;
          bits.burst(o.x, o.y, '#ffd23f');
          sound('coin');
        }
        if (Math.abs(o.x - X) < 38 && Math.abs(o.y - y) > o.gap - 18) run.over = true;
      }
      while (gates[0] && gates[0].x < -60) gates.shift();
      if (y < 10 || y > H - 14) run.over = true;
      if (run.over) {
        bits.burst(X, y, '#ff5d5d', 26, 220);
        sound('explosion');
      }
    },
    draw(g) {
      sky(g, '#243b6b', '#f2a07b');
      for (let i = 0; i < 6; i++) {
        const x = ((((i * 130 - far * 0.25) % 780) + 780) % 780) - 120;
        g.fillStyle = '#3d4f8055';
        g.beginPath();
        g.moveTo(x, H);
        g.lineTo(x + 90, H - 110 - (i % 3) * 30);
        g.lineTo(x + 190, H);
        g.fill();
      }
      for (const o of gates) {
        cloud(g, o.x, o.y - o.gap - 12, false);
        cloud(g, o.x, o.y + o.gap + 12, true);
        if (!o.star) continue;
        g.save();
        g.translate(o.x, o.y);
        g.rotate(far / 60);
        g.fillStyle = '#ffd23f';
        g.beginPath();
        for (let i = 0; i < 10; i++) g.lineTo(Math.cos(i * 0.628) * (i % 2 ? 5 : 12), Math.sin(i * 0.628) * (i % 2 ? 5 : 12));
        g.fill();
        g.restore();
      }
      if (!run.over) {
        g.save();
        g.translate(X, y);
        g.rotate(vy / 1400);
        g.strokeStyle = '#fff3e0';
        g.lineWidth = 1.5;
        for (const s of [-1, 1]) {
          g.beginPath();
          g.moveTo(s * 13, -2);
          g.lineTo(s * 6, 16);
          g.stroke();
        }
        disc(g, 0, -12, 20, '#ff5d5d');
        g.fillStyle = '#ffd23f';
        g.beginPath();
        g.ellipse(0, -12, 8, 20, 0, 0, 7);
        g.fill();
        box(g, -8, 15, 16, 11, 3, '#a9764b');
        g.restore();
      }
      bits.draw(g);
    },
  };
  return run;
}

/** Dust comes down from space. The mop sprays by itself; big lumps fall into small ones. */
function spaceMop(sound: (name: string) => void): Run {
  const COLORS = ['#b9a7ff', '#7de0c0', '#ff9fb8'];
  let x = W / 2;
  let t = 0;
  let next = 0.6;
  let shot = 0;
  let safe = 0;
  let lives = 3;
  let drops: { x: number; y: number }[] = [];
  let lumps: { x: number; y: number; vx: number; vy: number; size: number; hp: number; turn: number }[] = [];
  const stars = Array.from({ length: 60 }, () => [rand(0, W), rand(0, H), rand(0.5, 1.8)] as const);
  const bits = new Bits();
  const radius = (size: number) => 8 + size * 8;
  const run: Run = {
    score: 0,
    over: false,
    step(dt, pad) {
      t += dt;
      safe -= dt;
      bits.step(dt);
      if (run.over) return;
      const to = pad.x ? x + pad.x * 330 * dt : pad.at === null ? x : x + clamp(pad.at - x, -420 * dt, 420 * dt);
      x = clamp(to, 18, W - 18);
      if ((shot -= dt) < 0) {
        shot = 0.17;
        drops.push({ x, y: H - 50 });
      }
      if ((next -= dt) < 0) {
        next = Math.max(0.42, 1.5 - t * 0.012) * rand(0.7, 1.3);
        const size = Math.random() < 0.35 + t * 0.003 ? 3 : Math.random() < 0.5 ? 2 : 1;
        lumps.push({ x: rand(40, W - 40), y: -30, vx: rand(-40, 40), vy: rand(38, 62) + Math.min(60, t * 0.6), size, hp: size, turn: rand(0, 7) });
      }
      for (const d of drops) d.y -= 460 * dt;
      const born: typeof lumps = [];
      for (const l of lumps) {
        l.x += l.vx * dt;
        l.y += l.vy * dt;
        l.turn += dt;
        const r = radius(l.size);
        if ((l.x < r && l.vx < 0) || (l.x > W - r && l.vx > 0)) l.vx *= -1;
        const d = drops.find((o) => Math.hypot(o.x - l.x, o.y - l.y) < r + 4);
        if (d) {
          d.y = -99;
          if (--l.hp <= 0) {
            run.score += l.size;
            bits.burst(l.x, l.y, COLORS[l.size - 1]!, 6 + l.size * 4);
            sound('pop');
            if (l.size > 1) for (const s of [-1, 1]) born.push({ ...l, vx: s * rand(40, 90), vy: l.vy * 0.9, size: l.size - 1, hp: l.size - 1 });
            l.size = 0;
          }
        }
        const hits = l.size && Math.hypot(l.x - x, l.y - (H - 34)) < r + 13;
        if (!l.size || (!hits && l.y < H + r)) continue;
        if (!hits) l.size = 0;
        else if (safe < 0) {
          l.size = 0;
          lives--;
          safe = 1.6;
          bits.burst(x, H - 34, '#ff5d5d', 24, 200);
          sound(lives ? 'hurt' : 'explosion');
          run.over = !lives;
        }
      }
      drops = drops.filter((d) => d.y > -10);
      lumps = [...lumps.filter((l) => l.size), ...born];
    },
    draw(g) {
      sky(g, '#0d0b24', '#33245c');
      for (const [sx, sy, r] of stars) disc(g, sx, (sy + t * 12 * r) % H, r, '#ffffff90');
      for (const d of drops) box(g, d.x - 2, d.y - 7, 4, 13, 2, '#5fe0ff');
      for (const l of lumps) {
        const r = radius(l.size);
        const c = COLORS[l.size - 1]!;
        for (let i = 0; i < 7; i++) disc(g, l.x + Math.cos(l.turn + i * 0.9) * r * 0.5, l.y + Math.sin(l.turn + i * 0.9) * r * 0.5, r * 0.55, c);
        for (const s of [-1, 1]) disc(g, l.x + s * r * 0.3, l.y - r * 0.1, r * 0.13, '#1b1531');
      }
      if (!run.over && (safe < 0 || Math.floor(t * 12) % 2)) {
        box(g, x - 3, H - 62, 6, 20, 3, '#f5ead8');
        box(g, x - 15, H - 44, 30, 16, 8, '#ff8c2e');
        for (let i = -2; i <= 2; i++) box(g, x + i * 6 - 2.5, H - 32, 5, 14 + Math.sin(t * 16 + i) * 3, 2.5, '#f5ead8');
      }
      for (let i = 0; i < lives; i++) disc(g, W - 18 - i * 18, 20, 6, '#ff8c2e');
      bits.draw(g);
    },
  };
  return run;
}

export const GAMES: Record<MiniId, Mini> = {
  'tall-order': { id: 'tall-order', name: 'Tall Order', how: 'Press to drop the pancake. Right on top is worth more.', color: '#e2718c', begin: tallOrder },
  'hot-air': { id: 'hot-air', name: 'Hot Air', how: 'Hold to rise, let go to sink. Stars are worth two.', color: '#ff8c2e', begin: hotAir },
  'space-mop': { id: 'space-mop', name: 'Space Mop', how: 'Move left and right. The mop sprays by itself.', color: '#7a5cff', begin: spaceMop },
};

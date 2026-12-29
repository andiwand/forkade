<script lang="ts">
  import { onMount } from 'svelte';
  import type { MiniId, MiniScores } from '../../../shared/minis.ts';
  import { GAMES, H, W, type Pad, type Run } from '../arcade/minis.ts';
  import { normal } from '../game/binds.ts';
  import { playing } from '../lib/device.svelte.ts';
  import { api, app, say } from '../lib/store.svelte.ts';
  import Panel from './Panel.svelte';
  let { id, sound }: { id: MiniId; sound: (name: string) => void } = $props();
  const mini = $derived(GAMES[id]);
  let canvas: HTMLCanvasElement;
  let phase = $state<'ready' | 'on' | 'over'>('ready');
  let score = $state(0);
  let list = $state.raw<MiniScores>({ best: [], mine: 0 });
  let run: Run;
  const pad: Pad = { x: 0, at: null, held: false, hit: false };
  const keys = new Set<string>();
  let since = 0;
  let touching = false;

  function begin() {
    run = mini.begin(sound);
    score = 0;
    since = 0;
    phase = 'on';
  }
  function press() {
    // Whoever still presses when it ends should see how it ended.
    if (phase === 'ready' || (phase === 'over' && since > 0.7)) begin();
    else if (phase === 'on') pad.hit = true;
  }
  const load = () => api<MiniScores>('mini/' + id).then((l) => (list = l), say);
  async function finish() {
    phase = 'over';
    since = 0;
    if (run.score <= 0) return;
    await api('mini/' + id, { score: run.score }).catch(say);
    await load();
  }
  const PRESS = ['Space', 'Enter', 'ArrowUp', 'KeyW'];
  const LEFT = ['ArrowLeft', 'KeyA'];
  const RIGHT = ['ArrowRight', 'KeyD'];
  function key(e: KeyboardEvent, down: boolean) {
    // Also with the keys that somebody chose. What a normal key is for now doesn't matter here.
    const code = normal(playing.binds, e.code).code || e.code;
    if (![...PRESS, ...LEFT, ...RIGHT].includes(code)) return;
    // A button that has the focus must not be pressed as well.
    e.preventDefault();
    e.stopPropagation();
    if (down && !e.repeat && PRESS.includes(code)) press();
    if (down) keys.add(code);
    else keys.delete(code);
  }
  const point = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    pad.at = ((e.clientX - r.left) / r.width) * W;
  };

  onMount(() => {
    run = mini.begin(() => {});
    void load();
    const g = canvas.getContext('2d')!;
    const down = (e: KeyboardEvent) => key(e, true);
    const up = (e: KeyboardEvent) => key(e, false);
    const lost = () => keys.clear();
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    window.addEventListener('blur', lost);
    let last = performance.now();
    let button = false;
    let frame = requestAnimationFrame(function loop(now) {
      frame = requestAnimationFrame(loop);
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      since += dt;
      const p = navigator.getGamepads?.().find((x) => x?.connected && x.mapping === 'standard');
      const a = !!p?.buttons[0]?.pressed;
      if (a && !button) press();
      button = a;
      const stick = Math.abs(p?.axes[0] ?? 0) > 0.25 ? p!.axes[0]! : 0;
      const dir = (l: string[]) => l.some((k) => keys.has(k));
      pad.x = (dir(RIGHT) ? 1 : 0) - (dir(LEFT) ? 1 : 0) || stick || (p?.buttons[15]?.pressed ? 1 : 0) - (p?.buttons[14]?.pressed ? 1 : 0);
      if (pad.x) pad.at = null;
      pad.held = touching || a || dir(PRESS);
      if (phase !== 'ready') run.step(dt, pad);
      pad.hit = false;
      score = run.score;
      if (phase === 'on' && run.over) void finish();
      const k = Math.min(2, devicePixelRatio);
      const wide = Math.round(canvas.clientWidth * k);
      if (canvas.width !== wide) [canvas.width, canvas.height] = [wide, Math.round((wide * H) / W)];
      g.setTransform(canvas.width / W, 0, 0, canvas.width / W, 0, 0);
      run.draw(g);
    });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
      window.removeEventListener('blur', lost);
    };
  });
</script>

<svelte:window onpointerup={() => (touching = false)} onpointercancel={() => (touching = false)} />
<Panel title={mini.name}>
  <div class="cabinet" style:--glow={mini.color}>
    <div class="screen">
      <canvas
        bind:this={canvas}
        onpointerdown={(e) => {
          point(e);
          touching = true;
          press();
        }}
        onpointermove={point}
      ></canvas>
      <b class="score">{score}</b>
      {#if phase !== 'on'}<div class="over">
          {#if phase === 'over'}<h2>{score > 0 && score >= list.mine ? 'Your best!' : 'Over'}</h2>
            <p class="big">{score}</p>{:else}<h2>{mini.name}</h2>
            <p>{mini.how}</p>{/if}
          <p class="small">Press or tap to {phase === 'over' ? 'play again' : 'start'}</p>
        </div>{/if}
    </div>
    <ol>
      {#each list.best as b, i (i)}<li class:me={b.name === app.me?.name}><span>{i + 1}. {b.name}</span><b>{b.score}</b></li>{:else}<li class="dim">
          Nobody is on the list yet
        </li>{/each}
    </ol>
  </div>
</Panel>

<style>
  .cabinet {
    display: grid;
    gap: 12px;
  }
  .screen {
    position: relative;
    border-radius: 16px;
    overflow: hidden;
    border: 5px solid #120e22;
    box-shadow:
      0 0 0 2px var(--glow),
      0 0 26px var(--glow);
    /* The whole machine fits, also on a phone that lies on its side. */
    width: min(100%, 62dvh * 4 / 3);
    margin: 4px auto 0;
  }
  canvas {
    display: block;
    width: 100%;
    aspect-ratio: 4 / 3;
    touch-action: none;
    cursor: pointer;
  }
  .score {
    position: absolute;
    left: 14px;
    top: 6px;
    font-size: 26px;
    pointer-events: none;
    text-shadow: 0 2px 6px #000a;
  }
  .over {
    position: absolute;
    inset: 0;
    display: grid;
    place-content: center;
    text-align: center;
    gap: 6px;
    padding: 20px;
    background: #120e22a8;
    pointer-events: none;
  }
  .big {
    font-size: 46px;
    font-weight: 900;
    line-height: 1;
    color: var(--sun);
  }
  ol {
    list-style: none;
    margin: 0;
    padding: 0 6px;
  }
  li {
    display: flex;
    justify-content: space-between;
    padding: 2px 0;
  }
  .me {
    color: var(--sun);
  }
</style>

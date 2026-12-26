<script lang="ts">
  import { onMount } from 'svelte';
  import type { CameraMode } from '../../shared/physics.ts';
  import { EMOTES } from '../../shared/models.ts';
  import { PHRASES } from '../../shared/protocol.ts';
  import { CHOICES, loadGraphics, type Graphics } from './game/graphics.ts';
  import { Input } from './game/input.ts';
  import { View } from './game/view.ts';
  import { fullscreen } from './lib/fullscreen.svelte.ts';
  import { api, app, say } from './lib/store.svelte.ts';
  import Admin from './panels/Admin.svelte';
  import Code from './panels/Code.svelte';
  import Computer from './panels/Computer.svelte';
  import GameCard from './panels/GameCard.svelte';
  import Panel from './panels/Panel.svelte';
  import Party from './panels/Party.svelte';
  import Password from './panels/Password.svelte';
  import Records from './panels/Records.svelte';
  import Story from './panels/Story.svelte';
  import Wardrobe from './panels/Wardrobe.svelte';

  let canvas: HTMLCanvasElement;
  let view: View | null = null;
  let input = $state.raw<Input | null>(null);
  let locked = $state(false);
  let pad = $state(false);
  let point = $state.raw<{ x: number; y: number } | null>(null);
  let prompt = $state.raw<{ text: string; using: number; at: { x: number; y: number } | null } | null>(null);
  let stats = $state.raw({ fps: 0, ping: 0, calls: 0 });
  let showStats = $state(localStorage.getItem('forkade.stats') === '1');
  let text = $state('');
  let chatBox = $state<HTMLInputElement>();
  let chatLog = $state<HTMLElement>();
  let atEnd = true;
  let clock = $state(Date.now());
  let failed = $state('');
  let volume = $state(0.7);
  let tunes = $state(0.5);
  let mouse = $state(1);
  let graphics = $state.raw<Graphics>(loadGraphics());
  function draw(key: keyof Graphics, value: string) {
    graphics = { ...graphics, [key]: value };
    view?.setGraphics(graphics);
  }

  const KEYS = [
    ['W A S D', 'Walk'],
    ['Shift', 'Run'],
    ['Space', 'Jump'],
    ['C', 'Crouch'],
    ['E', 'Use, pick up'],
    ['F G H J', 'Bow, wave, laugh, dance'],
    ['T', 'Chat'],
    ['B', 'All emotes'],
    ['O', 'The whole screen'],
  ];
  const PAD_KEYS = [
    ['Left', 'Walk'],
    ['Right', 'Look, aim'],
    ['A', 'Jump'],
    ['B', 'Crouch'],
    ['X', 'Use, pick up (E)'],
    ['Y', 'Special (Q)'],
    ['RT LT', 'Left and right click'],
    ['RB', 'Run'],
    ['LB', 'Reload (R)'],
    ['Cross', '1 2 3 4, clockwise from the top'],
    ['Back Start', 'Emotes, menu'],
  ];

  const inMatch = $derived(!!app.scene?.match);
  let mode = $state<CameraMode>('third');
  const needsLock = $derived(mode === 'third' || mode === 'first');
  const lines = $derived(app.typing ? app.chat : app.chat.filter((c) => c.seen > clock - 12_000).slice(-6));
  const scores = $derived([...(app.top.scores ?? [])].sort((a, b) => b.score - a.score));
  const teams = $derived(app.scene?.teams ?? []);
  const hasTeams = $derived(teams.length > 1 && scores.some((s) => s.team >= 0));
  const invited = $derived([...app.feed].reverse().find((f) => f.match && f.match !== app.mine));
  const time = (t: number) => Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');

  onMount(() => {
    const i = new Input(canvas);
    input = i;
    try {
      view = new View(canvas, i, (m) => app.send(m), {
        onEvent: (e) => app.event(e),
        onMode: (m) => (mode = m),
        onPrompt: (p) => (prompt = p),
        onStats: (s) => (stats = s),
      });
    } catch (e) {
      failed = 'This browser can’t draw in 3D: ' + (e as Error).message;
      return;
    }
    const v = view;
    if (new URL(location.href).searchParams.has('debug')) Object.assign(window, { forkade: { view: v, input: i, app } });
    volume = v.sound.volume;
    tunes = v.sound.music.volume;
    mouse = i.speed;
    app.onWorld = (m) => v.message(m);
    app.onChat = (from, t) => v.said(from, t);
    app.onPing = (ms) => (v.ping = Math.round(v.ping ? v.ping * 0.8 + ms * 0.2 : ms));
    i.onPad = (on) => (pad = on);
    i.onPoint = (at) => (at || point) && (point = at);
    i.onLock = (l) => (locked = l);
    i.onAct = (n) => app.send({ t: 'act', n });
    i.onEmote = (n) => app.send({ t: 'emote', n });
    i.onKey = key;
    const wake = () => v.sound.wake();
    addEventListener('pointerdown', wake);
    addEventListener('keydown', wake);
    const size = new ResizeObserver(() => v.resize(innerWidth, innerHeight));
    size.observe(document.body);
    v.resize(innerWidth, innerHeight);
    app.connect();
    const beat = setInterval(() => {
      clock = Date.now();
      app.send({ t: 'ping', n: performance.now() });
    }, 1000);
    return () => {
      clearInterval(beat);
      size.disconnect();
      removeEventListener('pointerdown', wake);
      removeEventListener('keydown', wake);
      i.dispose();
      v.dispose();
    };
  });

  // A panel or the chat takes the keys and gives the cursor back.
  $effect(() => {
    if (!input) return;
    input.blocked = !!app.panel || app.typing || !app.connected;
    if (app.panel || app.replaced) input.unlock();
    if (input.blocked) input.release();
    if (view) view.paused = app.panel?.kind === 'code';
  });
  $effect(() => {
    if (app.typing) chatBox?.focus();
  });
  $effect(() => {
    void lines;
    // Who reads further up stays there.
    if (chatLog && (atEnd || !app.typing)) chatLog.scrollTop = chatLog.scrollHeight;
  });

  function key(code: string, letter: string): boolean {
    if (!app.connected) return false;
    if (code === 'Escape') {
      app.panel = app.panel ? null : { kind: 'menu' };
      return true;
    }
    if (app.panel) return false;
    if (letter === 't' || code === 'Enter') {
      if (app.me?.kid) app.panel = { kind: 'phrases' };
      else app.typing = true;
    } else if (letter === 'b') app.panel = { kind: 'emotes' };
    else if (letter === 'o' && fullscreen.can) void fullscreen.toggle();
    else if (letter === 'm') app.panel = { kind: 'menu' };
    else if (letter === 'p' && app.match && app.match.state !== 'playing') app.panel = { kind: 'party' };
    else if (letter === 'y' && invited?.match) app.send({ t: 'match.join', id: invited.match });
    else return false;
    return true;
  }

  function talk(e: SubmitEvent) {
    e.preventDefault();
    if (text.trim()) app.send({ t: 'chat', text });
    text = '';
    app.typing = false;
  }
  const logout = () => api('logout', {}).then(() => location.reload(), say);
</script>

<canvas bind:this={canvas}></canvas>
{#if app.hud.dark}<div class="dark" style:opacity={app.hud.dark}></div>{/if}

<div class="hud">
  <div class="tl">
    {#if inMatch}
      <h3>{app.scene?.title}</h3>
      {#if app.hud.objective}<p class="objective">{app.hud.objective}</p>{/if}
      {#each app.hud.lines ?? [] as l, i (i)}<p class="small">{l}</p>{/each}
    {:else}
      <h3>Forkade</h3>
      <p class="small dim">{app.online.length} online{app.me ? ' · ★ ' + app.me.stars : ''}</p>
      {#if app.hud.objective}<p class="objective">{app.hud.objective}</p>{/if}
      {#each app.hud.lines ?? [] as l, i (i)}<p class="small">{l}</p>{/each}
      {#each app.online.filter((o) => o.id !== app.me?.id).slice(0, 8) as o (o.id)}<p class="small">{o.name} <span class="dim">{o.where}</span></p>{/each}
      {#if app.match && app.match.state !== 'playing'}<p class="party">
          <b>{app.match.title}</b><br />{app.match.members.map((m) => m.name).join(', ')}<br /><kbd>P</kbd>
          {app.match.host === app.me?.id ? 'Start' : 'Open'}
        </p>{/if}
    {/if}
  </div>

  {#if inMatch && app.top.phase !== 'countdown' && app.top.time !== null}<div class="time" class:hurry={app.top.time <= 10}>{time(app.top.time)}</div>{/if}
  {#if app.top.phase === 'countdown' && app.top.time}
    <div class="count">
      {#key app.top.time}<div class="big">{app.top.time}</div>{/key}
      <p>{app.scene?.about}</p>
      <p class="keys">
        {#each app.scene?.controls ?? [] as c, i (i)}<span><kbd>{c.key}</kbd> {c.label}</span>{/each}
      </p>
    </div>
  {/if}

  <div class="right">
    {#if scores.length}
      <div class="scores">
        {#if hasTeams}{#each teams as t, i (i)}<p style:color={t.color}>
              <b>{t.name}</b><b>{scores.filter((s) => s.team === i).reduce((a, s) => a + s.score, 0)}</b>
            </p>{/each}{/if}
        {#each scores.slice(0, 10) as s, i (i)}
          <p class:out={!s.alive} class:me={s.pid === app.me?.id} style:color={hasTeams ? teams[s.team]?.color : null}><span>{s.name}</span><b>{s.score}</b></p>
        {/each}
      </div>
    {/if}
    <div class="feed">
      {#each app.feed as f (f.id)}<p>
          {f.text}{#if f.match && f.match !== app.mine}
            <kbd>Y</kbd> join{/if}
        </p>{/each}
    </div>
  </div>

  {#each app.hud.draw ?? [] as d, i (i)}
    <div
      class="draw {d.kind}"
      style:left="calc(50vw + {d.x}vh)"
      style:top="{d.y}vh"
      style:width={d.w ? d.w + 'vh' : null}
      style:height={d.h ? d.h + 'vh' : null}
      style:font-size="{d.size ?? 3}vh"
      style:color={d.color}
      style:background={d.kind === 'text' ? null : (d.color ?? '#ffffff')}
      style:translate={d.align === 'left' ? '0 0' : d.align === 'right' ? '-100% 0' : '-50% 0'}
    >
      {d.kind === 'text' ? d.text : ''}
    </div>
  {/each}
  {#if app.banner}{#key app.banner.id}<div class="banner" style:color={app.banner.color}>
        <p>{app.banner.text}</p>
        {#if app.banner.sub}<span>{app.banner.sub}</span>{/if}
      </div>{/key}{/if}
  {#if app.tip}<div class="tip">{app.tip.text}</div>{/if}
  {#if inMatch ? needsLock : app.hud.crosshair}<div class="cross"></div>{/if}

  {#if prompt && !app.panel && (locked || pad || !needsLock)}
    <div class="prompt" class:free={!prompt.at} style:left={prompt.at ? prompt.at.x + 'px' : null} style:top={prompt.at ? prompt.at.y + 'px' : null}>
      <kbd>{pad ? 'X' : 'E'}</kbd>
      {prompt.text}{#if prompt.using > 0}<i style:width={prompt.using * 100 + '%'}></i>{/if}
    </div>
  {/if}

  <div class="bottom">
    {#each app.hud.bars ?? [] as b, i (i)}<div class="bar">
        <span>{b.label}</span>
        <div><i style:width={Math.max(0, Math.min(1, b.value / b.max)) * 100 + '%'} style:background={b.color}></i></div>
      </div>{/each}
    <div class="row slots">
      {#each app.hud.slots ?? [] as s, i (i)}<div class:active={s.active}>
          <i style:background={s.color ?? 'transparent'}></i><kbd>{s.key}</kbd><span>{s.label}{s.count !== undefined ? ' ' + s.count : ''}</span>
        </div>{/each}
      {#if app.ammo !== null && inMatch}<div class="ammo">{app.ammo}</div>{/if}
    </div>
    {#if app.hud.keys?.length}<p class="keys small">
        {#each app.hud.keys as k, i (i)}<span><kbd>{k.key}</kbd> {k.label}</span>{/each}
      </p>{/if}
  </div>

  <div class="chat" class:open={app.typing}>
    <div
      class="lines"
      bind:this={chatLog}
      aria-live="polite"
      onscroll={(e) => {
        const l = e.currentTarget;
        atEnd = l.scrollHeight - l.scrollTop - l.clientHeight < 30;
      }}
    >
      {#each lines as c, i (c.at + c.from + i)}<p><b>{c.from}</b> {c.text}</p>{/each}
    </div>
    {#if app.typing}
      <form onsubmit={talk}>
        <input
          data-bwignore
          data-1p-ignore
          data-lpignore="true"
          bind:this={chatBox}
          bind:value={text}
          maxlength="300"
          placeholder="Say something to everybody"
          autocomplete="off"
          onkeydown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              app.typing = false;
            }
          }}
          onblur={() => (app.typing = false)}
        />
      </form>
    {:else}<p class="small dim"><kbd>T</kbd> chat · <kbd>B</kbd> emotes · <kbd>Esc</kbd> menu</p>{/if}
  </div>
  {#if showStats}<div class="stats">{stats.fps} fps · {stats.ping} ms · {stats.calls} draws</div>{/if}
</div>

{#if point && !app.panel}<div class="point" style:left="{(point.x + 1) * 50}vw" style:top="{(1 - point.y) * 50}vh"></div>{/if}
{#if needsLock && !locked && !pad && !app.panel && !app.typing && app.connected}<div class="click"><p>Click to play</p></div>{/if}
{#if failed}<div class="lost"><p>{failed}</p></div>
{:else if app.replaced}<div class="lost">
    <p>You are playing in another window.</p>
    <button
      {@attach (b) => b.focus()}
      onclick={() => {
        app.replaced = false;
        app.connect();
      }}
    >
      Play here
    </button>
  </div>
{:else if !app.connected}<div class="lost"><p>Connecting …</p></div>{/if}

{#if app.panel}
  {@const p = app.panel}
  {#if p.kind === 'game'}{#key p.id}<GameCard id={p.id} />{/key}
  {:else if p.kind === 'party'}<Party />
  {:else if p.kind === 'computer'}{#key p}<Computer tab={p.tab ?? 'make'} job={p.job} />{/key}
  {:else if p.kind === 'story'}{#key p.id}<Story id={p.id} />{/key}
  {:else if p.kind === 'code'}{#key p.id}<Code id={p.id} />{/key}
  {:else if p.kind === 'wardrobe'}<Wardrobe />
  {:else if p.kind === 'admin'}<Admin />
  {:else if p.kind === 'records'}<Records />
  {:else if p.kind === 'phrases'}
    <Panel title="Say something">
      <div class="phrases">
        {#each PHRASES as t, n (t)}<button
            class="soft"
            onclick={() => {
              app.send({ t: 'phrase', n });
              app.panel = null;
            }}
          >
            {t}
          </button>{/each}
      </div>
    </Panel>
  {:else if p.kind === 'emotes'}
    <Panel title="Emotes">
      <div class="emotes">
        {#each EMOTES as e (e)}<button
            class="soft"
            onclick={() => {
              app.send({ t: 'emote', n: e });
              app.panel = null;
            }}
          >
            {e}
          </button>{/each}
      </div>
    </Panel>
  {:else if p.kind === 'options'}
    <Panel title="Settings">
      <div class="col">
        <div class="card options">
          <h3>Sound and mouse</h3>
          <label>
            <span>Sounds</span><input type="range" min="0" max="1" step="0.05" bind:value={volume} oninput={() => view?.sound.setVolume(volume)} />
          </label>
          <label>
            <span>Music</span><input type="range" min="0" max="1" step="0.05" bind:value={tunes} oninput={() => view?.sound.music.setVolume(tunes)} />
          </label>
          <label>
            <span>Mouse speed</span><input
              type="range"
              min="0.2"
              max="3"
              step="0.1"
              bind:value={mouse}
              oninput={() => {
                if (input) input.speed = mouse;
                localStorage.setItem('forkade.mouse', String(mouse));
              }}
            />
          </label>
        </div>
        <div class="card options">
          <h3>Graphics</h3>
          {#each CHOICES as c (c.key)}<div class="option" role="group" aria-label={c.label}>
              <span>{c.label}</span>
              <div class="picks">
                {#each c.options as [v, name] (v)}<button
                    class:soft={graphics[c.key] !== v}
                    aria-pressed={graphics[c.key] === v}
                    onclick={() => draw(c.key, v)}
                  >
                    {name}
                  </button>{/each}
              </div>
            </div>{/each}
          <label class="option">
            <span>Show frame rate</span><input
              type="checkbox"
              bind:checked={showStats}
              onchange={() => localStorage.setItem('forkade.stats', showStats ? '1' : '0')}
            />
          </label>
        </div>
        <Password />
        <button class="soft" onclick={() => (app.panel = { kind: 'menu' })}>Back</button>
      </div>
    </Panel>
  {:else}
    <Panel title={inMatch ? (app.scene?.title ?? '') : 'Forkade'}>
      <div class="col">
        <div class="menu">
          <button onclick={() => (app.panel = null)}>Keep playing</button>
          {#if inMatch}<button
              class="soft"
              onclick={() => {
                app.send({ t: 'match.leave' });
                app.panel = null;
              }}
            >
              Back to the lobby
            </button>{/if}
          <button class="soft" onclick={() => (app.panel = { kind: 'computer', tab: 'games' })}>Games</button>
          {#if !app.me?.kid}<button class="soft" onclick={() => (app.panel = { kind: 'computer', tab: 'make' })}>Make a game</button>{/if}
          <button class="soft" onclick={() => (app.panel = { kind: 'wardrobe' })}>Wardrobe</button>
          <button class="soft" onclick={() => (app.panel = { kind: 'records' })}>Records</button>
          <button class="soft" onclick={() => (app.panel = { kind: 'options' })}>Settings</button>
          {#if fullscreen.can}<button class="soft" onclick={() => void fullscreen.toggle()}>{fullscreen.on ? 'Leave fullscreen' : 'Fullscreen'}</button>{/if}
          {#if app.me?.role === 'admin'}<button class="soft" onclick={() => (app.panel = { kind: 'admin' })}>Admin</button>{/if}
        </div>
        {#if inMatch && app.scene?.controls.length}<div class="card">
            <h3>In this game</h3>
            <dl class="keylist">
              {#each app.scene.controls as c, i (i)}<dt><kbd>{c.key}</kbd></dt>
                <dd>{c.label}</dd>{/each}
            </dl>
          </div>{/if}
        <div class="card">
          <h3>{pad ? 'With the gamepad' : 'Everywhere'}</h3>
          <dl class="keylist">
            {#each pad ? PAD_KEYS : KEYS as [k, what] (k)}<dt><kbd>{k}</kbd></dt>
              <dd>{what}</dd>{/each}
          </dl>
        </div>
        <button class="plain" onclick={logout}>Sign out ({app.me?.name})</button>
      </div>
    </Panel>
  {/if}
{/if}

<style>
  canvas {
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
  }
  .dark {
    position: fixed;
    inset: 0;
    pointer-events: none;
    background: radial-gradient(circle, transparent 8%, #02040a 62%);
    transition: opacity 0.4s;
  }
  .point {
    position: fixed;
    width: 22px;
    height: 22px;
    margin: -11px 0 0 -11px;
    border: 3px solid #fff;
    border-radius: 50%;
    box-shadow: 0 0 0 2px #0007;
    pointer-events: none;
  }
  .hud {
    position: fixed;
    inset: 0;
    pointer-events: none;
    text-shadow:
      0 1px 3px #000b,
      0 0 1px #000;
  }
  .tl {
    position: absolute;
    left: 20px;
    top: 16px;
    max-width: min(320px, 27vw);
  }
  .right {
    position: absolute;
    right: 20px;
    top: 16px;
    max-width: min(320px, 27vw);
    max-height: calc(100vh - 60px);
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 14px;
  }
  .objective {
    font-size: 17px;
  }
  .party {
    margin-top: 10px;
    background: #241c3dd9;
    padding: 9px 13px;
    border-radius: 12px;
    line-height: 1.6;
  }
  .time {
    position: absolute;
    top: 12px;
    left: 50%;
    translate: -50%;
    font: 800 30px/1.2 inherit;
    font-size: 30px;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
  }
  .hurry {
    color: var(--bad);
  }
  .count {
    position: absolute;
    inset: 22% 0 auto;
    margin: auto;
    width: min(680px, 44vw);
    text-align: center;
    display: grid;
    gap: 14px;
    justify-items: center;
    font-size: 19px;
  }
  .count .big {
    font-size: 120px;
    line-height: 1;
    font-weight: 900;
    color: var(--sun);
    animation: pop 0.35s ease-out;
  }
  .keys {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 16px;
    justify-content: center;
  }
  .scores {
    min-width: 170px;
    max-width: 100%;
    background: #1b1531a6;
    border-radius: 12px;
    padding: 8px 12px;
  }
  .scores p {
    display: flex;
    justify-content: space-between;
    gap: 18px;
  }
  .scores span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .scores .out {
    opacity: 0.45;
    text-decoration: line-through;
  }
  .scores .me {
    color: var(--sun);
  }
  .draw {
    position: absolute;
    font-weight: 800;
    white-space: pre;
  }
  .draw.circle {
    border-radius: 50%;
  }
  .draw.box {
    border-radius: 0.6vh;
  }
  .feed {
    text-align: right;
    display: grid;
    gap: 4px;
    justify-items: end;
  }
  .feed p {
    background: #1b1531b3;
    padding: 4px 11px;
    border-radius: 9px;
    animation: slide 0.2s;
  }
  .banner {
    position: absolute;
    inset: 19% 0 auto;
    margin: auto;
    width: min(900px, 44vw);
    text-align: center;
    animation: pop 0.3s ease-out;
  }
  .banner p {
    font-size: min(46px, 4.4vw);
    font-weight: 900;
    line-height: 1.1;
  }
  .banner span {
    font-size: 19px;
    color: var(--ink);
  }
  .tip {
    position: absolute;
    left: 50%;
    bottom: 31%;
    translate: -50%;
    width: max-content;
    max-width: min(560px, 60vw);
    text-align: center;
    background: #241c3de6;
    padding: 9px 18px;
    border-radius: 13px;
    font-size: 16px;
  }
  .cross {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 7px;
    height: 7px;
    margin: -3.5px;
    border-radius: 50%;
    background: #fffc;
    box-shadow: 0 0 0 1.5px #0007;
  }
  .prompt {
    position: absolute;
    translate: -50% -50%;
    background: #1b1531e0;
    padding: 7px 14px;
    border-radius: 11px;
    white-space: nowrap;
    overflow: hidden;
  }
  .prompt.free {
    left: 50%;
    top: 66%;
  }
  .prompt i {
    position: absolute;
    left: 0;
    bottom: 0;
    height: 4px;
    background: var(--sun);
  }
  .bottom {
    position: absolute;
    bottom: 18px;
    left: 50%;
    translate: -50%;
    width: max-content;
    /* What the chat leaves free, on both sides. */
    max-width: calc(54vw - 80px);
    display: grid;
    gap: 9px;
    justify-items: center;
  }
  .bar {
    display: grid;
    grid-template-columns: 110px 210px 110px;
    gap: 10px;
    align-items: center;
  }
  .bar span {
    text-align: right;
  }
  .bar div {
    height: 13px;
    border-radius: 9px;
    background: #000a;
    overflow: hidden;
  }
  .bar i {
    display: block;
    height: 100%;
    transition: width 0.15s;
  }
  .slots div {
    position: relative;
    background: #1b1531c9;
    border-radius: 11px;
    padding: 7px 11px;
    border: 2px solid transparent;
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .slots i {
    width: 14px;
    height: 14px;
    border-radius: 4px;
  }
  .slots .active {
    border-color: var(--sun);
  }
  .slots .ammo {
    font-size: 24px;
    font-weight: 900;
    color: var(--sun);
    padding: 2px 15px;
  }
  .chat {
    position: absolute;
    left: 20px;
    bottom: 18px;
    width: min(350px, 23vw);
    min-width: 235px;
  }
  .chat .lines {
    max-height: 190px;
    overflow: hidden;
    margin-bottom: 6px;
  }
  .chat p {
    overflow-wrap: anywhere;
  }
  .chat.open {
    width: 350px;
    pointer-events: auto;
  }
  .chat.open .lines {
    max-height: 44vh;
    overflow: auto;
    background: #1b1531cc;
    border-radius: 12px;
    padding: 8px 12px;
  }
  .chat b {
    color: var(--sun);
  }
  .stats {
    position: absolute;
    right: 20px;
    bottom: 14px;
    font-size: 12px;
  }
  .click {
    position: fixed;
    inset: 0;
    display: grid;
    place-items: end center;
    padding-bottom: 21vh;
    pointer-events: none;
    background: #140a2822;
  }
  .click p {
    background: #241c3de6;
    padding: 13px 26px;
    border-radius: 16px;
    font-size: 20px;
    font-weight: 800;
  }
  .lost {
    position: fixed;
    inset: 0;
    display: grid;
    place-content: center;
    gap: 14px;
    justify-items: center;
    background: #1a1430cc;
    font-size: 20px;
    z-index: 30;
  }
  .menu {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  /* An odd number of buttons: the first one takes the whole row. */
  .menu button:first-child:nth-last-child(odd) {
    grid-column: 1 / -1;
  }
  .options {
    display: grid;
    gap: 12px;
  }
  .options label,
  .option {
    display: grid;
    grid-template-columns: 130px 1fr;
    align-items: center;
    gap: 14px;
  }
  .picks {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    gap: 8px;
  }
  .picks button {
    padding: 6px 4px;
    font-size: 14px;
  }
  .emotes {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
    gap: 10px;
  }
  .emotes button {
    text-transform: capitalize;
  }
  .phrases {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  @keyframes pop {
    from {
      transform: scale(1.4);
      opacity: 0;
    }
  }
  @keyframes slide {
    from {
      transform: translateX(20px);
      opacity: 0;
    }
  }
</style>

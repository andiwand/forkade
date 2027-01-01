<script lang="ts">
  import { saved } from './lib/saved.ts';
  import { onMount, untrack } from 'svelte';
  import { fade } from 'svelte/transition';
  import type { CameraMode } from '../../shared/physics.ts';
  import { EMOTES } from '../../shared/models.ts';
  import { PHRASES } from '../../shared/protocol.ts';
  import { acts } from '../../shared/devices.ts';
  import { Input } from './game/input.ts';
  import { View } from './game/view.ts';
  import type { Stick } from './game/touch.ts';
  import { keyName, playing } from './lib/device.svelte.ts';
  import { fullscreen } from './lib/fullscreen.svelte.ts';
  import { reveal } from './lib/splash.ts';
  import { NO_FILL, api, app, say } from './lib/store.svelte.ts';
  import Admin from './panels/Admin.svelte';
  import Answers from './panels/Answers.svelte';
  import Ask from './panels/Ask.svelte';
  import Build from './panels/Build.svelte';
  import Code from './panels/Code.svelte';
  import Computer from './panels/Computer.svelte';
  import GameCard from './panels/GameCard.svelte';
  import Panel from './panels/Panel.svelte';
  import Party from './panels/Party.svelte';
  import Menu from './panels/Menu.svelte';
  import Mini from './panels/Mini.svelte';
  import Night from './panels/Night.svelte';
  import Options from './panels/Options.svelte';
  import Players from './panels/Players.svelte';
  import Devices from './panels/Devices.svelte';
  import Records from './panels/Records.svelte';
  import Story from './panels/Story.svelte';
  import Spectators from './panels/Spectators.svelte';
  import Touch from './panels/Touch.svelte';
  import Wardrobe from './panels/Wardrobe.svelte';
  import Watching from './panels/Watching.svelte';
  import { scoreText, time } from './lib/score.ts';

  let canvas: HTMLCanvasElement;
  let stage: HTMLElement;
  /** How large the world is on the page: beside the code of the workshop it is smaller. */
  let room = $state.raw({ w: innerWidth, h: innerHeight });
  let view = $state.raw<View | null>(null);
  let input = $state.raw<Input | null>(null);
  let locked = $state(false);
  const pad = $derived(playing.how === 'pad');
  const touch = $derived(playing.how === 'touch');
  let stick = $state.raw<Stick | null>(null);
  let point = $state.raw<{ x: number; y: number } | null>(null);
  let prompt = $state.raw<{ text: string; using: number; at: { x: number; y: number } | null } | null>(null);
  let stats = $state.raw({ fps: 0, ping: 0, calls: 0 });
  let showKeys = $state(saved('keys') !== '0');
  let showStats = $state(saved('stats') === '1');
  let text = $state('');
  let chatBox = $state<HTMLInputElement>();
  let chatLog = $state<HTMLElement>();
  let atEnd = true;
  let clock = $state(Date.now());
  /** For a spectator: whom they watch, and whether from above. */
  let followed = $state<string | null>(null);
  let above = $state(false);
  const next = () => input?.watchNext();
  function rise() {
    above = !above;
    if (view) view.above = above;
  }
  let failed = $state('');
  /** The whole world is there, and not only a part of it. */
  let ready = $state(false);
  $effect(() => {
    if (ready || failed || app.ended || app.replaced) reveal();
  });

  const inMatch = $derived(!!app.scene?.match);
  let mode = $state<CameraMode>('third');
  let jumps = $state(true);
  /** One looks somewhere else than one aims: then there is nothing to aim with. */
  let aside = $state(false);
  const needsLock = $derived(mode === 'third' || mode === 'first');
  const lines = $derived(app.typing ? app.chat : app.chat.filter((c) => c.seen > clock - 12_000).slice(-6));
  const scores = $derived([...(app.top.scores ?? [])].sort((a, b) => b.score - a.score));
  const teams = $derived(app.scene?.teams ?? []);
  const points = (n: number) => scoreText(n, app.scene?.scores);
  const hasTeams = $derived(teams.length > 1 && scores.some((s) => s.team >= 0));
  /** On a touch screen the buttons say it already. */
  const hints = $derived(
    (app.watching ? [] : (app.hud.keys ?? [])).filter((k) => {
      const a = acts(k.key)[0];
      return !touch || !a || a === 'drag' || (a === 'primary' && mode === 'top');
    }),
  );
  /** What one chooses from with the wheel: slots with a number, of which one is chosen. */
  const choices = $derived((app.hud.slots ?? []).filter((s) => /^[1-9]$/.test(s.key)));
  const picks = $derived(!app.watching && choices.length > 1 && choices.some((s) => s.active));
  /** Where the wheel is. The answer of the server takes a moment, and the next notch may be faster. */
  let turned = { key: '', at: 0 };
  function pick(step: number) {
    const from = performance.now() - turned.at < 500 ? choices.findIndex((s) => s.key === turned.key) : -1;
    const i = from < 0 ? choices.findIndex((s) => s.active) : from;
    const next = choices[(i + step + choices.length) % choices.length];
    if (!next) return;
    turned = { key: next.key, at: performance.now() };
    app.send({ t: 'act', n: next.key });
  }
  $effect(() => {
    if (input) input.picks = picks;
  });
  /** The row is large for a moment when there are new choices, or another one is chosen. */
  let large = $state(false);
  const chosen = $derived(picks ? choices.map((s) => s.label + (s.active ? '*' : '')).join() : '');
  $effect(() => {
    if (!chosen) return void (large = false);
    large = true;
    const t = setTimeout(() => (large = false), 1500);
    return () => clearTimeout(t);
  });
  /** What the game is about: before it starts, or while its first round counts down. */
  const intro = $derived(inMatch && !app.top.paused && (app.top.phase === 'countdown' || app.top.phase === 'intro'));
  /** Who plays may stop the match for everybody, and let it go on. */
  const mayPause = $derived(inMatch && !app.watching && !app.guest && (app.top.phase === 'play' || app.top.phase === 'intro'));
  const pause = () =>
    app.trial ? app.order({ do: 'still', on: !app.labNow?.still }) : app.send({ t: 'pause', on: !app.top.paused || app.top.paused.left !== null });
  const asks = $derived(!app.panel && (locked || pad || touch || !needsLock) ? prompt : null);
  let tipHigh = $state(0);
  let bars = $state<HTMLElement>();
  let barsHigh = $state(0);
  /** A tip stands at the same height, but above the bars and what one can use when it would lie over them. */
  const tipUp = $derived.by(() => {
    const { w, h } = room;
    // The row of choices stands higher while it is large: see .slots.large.
    const over = bars && barsHigh ? h - bars.offsetTop + 10 + (large ? Math.max(0, 138 - barsHigh) : 0) : 0;
    const base = over > h * 0.31 ? over : null;
    if (!asks) return base;
    const { x, y } = asks.at ?? { x: w / 2, y: h * 0.66 };
    const low = h - (base ?? h * 0.31);
    return Math.abs(x - w / 2) < 400 && y + 24 > low - tipHigh && y - 24 < low ? h - y + 28 : base;
  });
  const toClick = $derived(
    !app.watching &&
      needsLock &&
      !locked &&
      playing.how === 'keys' &&
      !app.panel &&
      !app.typing &&
      !app.coding &&
      !app.building &&
      !app.labNow?.still &&
      app.connected,
  );
  /** Nobody has to click: the next key brings the mouse back, too. So it only says so when it takes long. */
  let held = $state(false);
  let long = $state(false);
  $effect(() => {
    if (input) input.seeks = toClick;
    if (!toClick) return;
    const t = setTimeout(() => (long = true), held ? 2500 : 0);
    return () => {
      clearTimeout(t);
      long = false;
    };
  });
  /** A phone that is held upright has no middle: there the objective and the scores are beside each other, and all else is below them. */
  const upright = $derived(touch && room.w <= 600 && room.h > room.w);
  let leftHigh = $state(0);
  let scoresHigh = $state(0);
  const columns = $derived(62 + Math.max(leftHigh, scores.length ? scoresHigh : 0) + 6);
  /** What a game writes at the top in the middle. On a touch screen all of it moves down together, below what is there already. */
  const isTop = (d: { x: number; y: number }) => Math.abs(d.x) < 30 && d.y < 25;
  const tops = $derived((app.hud.draw ?? []).filter(isTop));
  const keep = $derived(upright ? columns : inMatch && app.top.time !== null ? 90 : 60);
  const highest = $derived(Math.min(...tops.map((d) => d.y)));
  /** Such drawings are made for a wide screen, so upright they get smaller. */
  const unit = $derived(upright ? `${Math.min(room.h / 100, room.w / 66)}px` : '1dvh');
  const down = $derived(touch ? `max(0px, ${keep}px + env(safe-area-inset-top) - ${highest} * ${unit})` : '0px');
  /** Where that ends. A banner begins below it, so that the two never lie over each other. */
  const under = $derived.by(() => {
    if (!tops.length) return upright ? `calc(${columns}px + env(safe-area-inset-top))` : '0px';
    const low = Math.max(...tops.map((d) => d.y + (d.kind === 'text' ? (d.size ?? 3) * 1.5 : (d.h ?? 0))));
    return `calc(${low + 1} * ${unit} + ${down})`;
  });
  /** The keys of the game stay in the corner, but not twice. A touch screen has them on its buttons. */
  const corner = $derived(
    !app.watching && showKeys && inMatch && !intro && !touch && !app.typing
      ? (app.scene?.controls ?? []).filter((c) => !hints.some((h) => h.key === c.key))
      : [],
  );
  /** What others would like to play. */
  const proposals = $derived(
    app.matches.filter((m) => m.state === 'gathering' && m.id !== app.mine && !app.games.find((g) => g.id === m.game)?.manifest?.lobby),
  );
  /** Those that one has not answered yet. In a match nobody is asked. */
  const asked = $derived(inMatch || app.guest ? [] : proposals.filter((m) => !m.against.some((x) => x.id === app.me?.id)));
  function answer(what: 'yes' | 'no' | 'look') {
    const id = asked[0]?.id;
    if (!id) return;
    if (what === 'look') app.panel = { kind: 'party', id };
    else if (what === 'yes') app.send({ t: 'match.join', id });
    else app.send({ t: 'match.no', id, game: asked[0]!.game });
  }
  /** In the lobby the card in the middle says it already, unless a panel covers it. What has begun is no news. */
  const feed = $derived(
    app.feed.filter(
      (f) => !f.match || ((inMatch || (app.panel && !(app.panel.kind === 'party' && app.panel.id === f.match))) && proposals.some((m) => m.id === f.match)),
    ),
  );
  const invited = $derived([...app.feed].reverse().find((f) => f.match && f.match !== app.mine));

  onMount(() => {
    const i = new Input(canvas);
    input = i;
    try {
      view = new View(canvas, i, (m) => app.send(m), {
        onEvent: (e) => app.event(e),
        onMode: (m) => (mode = m),
        onReady: (r) => (ready = r),
        onJumps: (can) => (jumps = can),
        onAside: (a) => (aside = a),
        onPrompt: (p) => (prompt = p),
        onStats: (s) => (stats = s),
        onFollow: (name) => (followed = name),
      });
    } catch (e) {
      failed = 'This browser can’t draw in 3D: ' + (e as Error).message;
      return;
    }
    const v = view;
    if (new URL(location.href).searchParams.has('debug')) Object.assign(window, { forkade: { view: v, input: i, app } });
    app.onWorld = (m) => v.message(m);
    app.onChat = (from, t) => v.said(from, t);
    app.onPing = (ms) => (v.ping = Math.round(v.ping ? v.ping * 0.8 + ms * 0.2 : ms));
    playing.how = i.how;
    i.onHow = (how) => (playing.how = how);
    i.onStick = (s) => (stick = s);
    i.onPoint = (at) => (at || point) && (point = at);
    i.onLock = (l, taken) => {
      locked = l;
      if (l) held = true;
      // It was Esc, and that is the key for the menu. The page does not always get to know of it.
      if (taken && !app.panel && !app.typing && app.connected && !app.guest) out();
      // A panel was faster than the browser.
      if (l && (app.panel || app.replaced)) i.unlock();
    };
    i.onAct = (n) => {
      // The cross of a gamepad answers what somebody proposes.
      const say = playing.how === 'pad' && asked.length ? ({ 1: 'look', 2: 'yes', 4: 'no' } as const)[n as '1' | '2' | '4'] : undefined;
      if (say) answer(say);
      else app.send({ t: 'act', n });
    };
    i.onPick = pick;
    i.onEmote = (n) => app.send({ t: 'emote', n });
    i.onKey = key;
    const wake = () => v.sound.wake();
    for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, wake);
    const fit = () => {
      room = { w: stage.clientWidth, h: stage.clientHeight };
      v.resize(room.w, room.h);
    };
    const size = new ResizeObserver(fit);
    size.observe(stage);
    fit();
    app.connect();
    // Nothing is drawn in a hidden tab, so nothing would stop the engines.
    const quiet = () => {
      if (!document.hidden) return;
      v.sound.running([]);
    };
    document.addEventListener('visibilitychange', quiet);
    const beat = setInterval(() => {
      clock = Date.now();
      app.beat();
    }, 1000);
    return () => {
      clearInterval(beat);
      size.disconnect();
      document.removeEventListener('visibilitychange', quiet);
      for (const e of ['pointerdown', 'pointerup', 'keydown']) removeEventListener(e, wake);
      i.dispose();
      v.dispose();
    };
  });

  // A panel or the chat takes the keys and gives the cursor back.
  $effect(() => {
    if (!input) return;
    input.blocked = !!app.panel || app.typing || app.coding || app.building || !app.connected;
    if (app.panel || app.coding || app.building || app.replaced) input.unlock();
    if (input.blocked) input.release();
    // Nobody looks at the world behind these.
    if (view) view.paused = ['code', 'wardrobe', 'mini'].includes(app.panel?.kind ?? '');
  });
  $effect(() => {
    if (input) input.binds = playing.binds;
  });
  // Who closes a panel, or comes from a game seen from above, goes on without a click. A browser that wants one says no, and
  // then "Click to play" is there.
  $effect(() => {
    void app.panel;
    void app.coding;
    void needsLock;
    // Beside its code nobody knows yet whether the mouse is for the game or for the code.
    if (untrack(() => toClick && !app.lab)) input?.lock();
  });
  $effect(() => {
    if (!input || !view) return;
    input.guest = app.watching;
    if (app.watching) input.unlock();
    else view.above = above = false;
  });
  $effect(() => {
    if (app.typing) chatBox?.focus();
  });
  // The others see what one plays on. Not each time that somebody lays the pad down for a moment.
  $effect(() => {
    const { plays } = playing;
    if (!app.connected) return;
    const t = setTimeout(() => app.send({ t: 'plays', ...plays }), 600);
    return () => clearTimeout(t);
  });
  // The screen of a phone stays on during a match.
  $effect(() => {
    if (!inMatch || !touch) return;
    let off = false;
    let lock: WakeLockSentinel | undefined;
    // It ends each time that one looks at something else.
    const ask = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock?.request('screen').then(
        (l) => (off ? void l.release() : (lock = l)),
        () => undefined,
      );
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      off = true;
      document.removeEventListener('visibilitychange', ask);
      void lock?.release();
    };
  });
  $effect(() => {
    void lines;
    // Who reads further up stays there.
    if (chatLog && (atEnd || !app.typing)) chatLog.scrollTop = chatLog.scrollHeight;
  });

  /** Esc opens the menu. In the workshop it goes to the code. */
  function out() {
    // Not to a button: the first of them closes the workshop.
    const code = app.lab && document.querySelector<HTMLElement>('.dock .monaco-editor textarea, .dock .monaco-editor [role="textbox"]');
    if (code) code.focus();
    else app.panel = { kind: 'menu' };
  }

  function key(code: string, letter: string): boolean {
    if (!app.connected) return false;
    if (app.coding && !app.panel) return false;
    if (code === 'Escape') {
      if (app.guest) return true;
      if (app.typing) {
        app.typing = false;
        return true;
      }
      // Its own button knows whether there is a page before this one inside the panel.
      const back = document.querySelector<HTMLElement>('[role=dialog] .step');
      if (back) back.click();
      else if (app.panel) app.back();
      else out();
      return true;
    }
    if (app.panel) return false;
    if (app.watching) {
      if (letter === 'v') rise();
      else if (code === 'Space' || code === 'ArrowRight') next();
      else if (letter === 'o' && fullscreen.can) void fullscreen.toggle();
      else if (app.guest || letter === 'b') return true;
    }
    if (letter === 't' || code === 'Enter') {
      if (app.me?.kid) app.panel = { kind: 'phrases' };
      else app.typing = true;
    } else if (letter === 'b') app.panel = { kind: 'emotes' };
    else if (letter === 'o' && fullscreen.can) void fullscreen.toggle();
    else if (letter === 'l') app.panel = { kind: 'players' };
    else if (letter === 'm') app.panel = { kind: 'menu' };
    else if (letter === 'p' && app.match && app.match.state !== 'playing') app.panel = { kind: 'party' };
    else if (letter === 'p' && mayPause) pause();
    else if (asked.length && ['y', 'n', 'i'].includes(letter)) answer(letter === 'y' ? 'yes' : letter === 'n' ? 'no' : 'look');
    else if (letter === 'y' && (invited?.match || proposals[0])) app.panel = { kind: 'party', id: invited?.match ?? proposals[0]!.id };
    else return false;
    return true;
  }

  function talk(e: SubmitEvent) {
    e.preventDefault();
    // It stays in the field until it can be sent.
    if (!app.connected) return;
    if (text.trim()) app.send({ t: 'chat', text });
    text = '';
    app.typing = false;
  }
  const mayShow = $derived(!!app.me && !app.me.kid && (app.me.role !== 'user' || app.games.find((g) => g.id === app.match?.game)?.owner === app.me.id));
  /** Others see it when they look at the game. */
  function shoot() {
    if (!view || !app.match) return;
    api('games/' + app.match.game + '/picture', { image: view.picture() }).then(() => say('The card of the game has this picture now'), say);
    app.panel = null;
  }
</script>

<div class="stage" class:beside={!!app.lab} bind:this={stage}>
  <canvas bind:this={canvas} class:bare={toClick && held}></canvas>
  {#if !ready}<div class="veil" out:fade={{ duration: 250 }}></div>{/if}
  {#if app.hurt}{#key app.hurt}<div class="hurt"></div>{/key}{/if}
  {#if app.hud.dark}<div class="dark" class:black={app.hud.dark > 0.95} style:opacity={app.hud.dark > 0.95 ? 1 : app.hud.dark}></div>{/if}

  {#snippet news(over: boolean)}
    <div class="feed" class:over aria-live="polite">
      {#each over ? feed.slice(-3) : feed as f (f.id)}<p>
          {f.text}{#if !over && f.match && f.match !== app.mine}
            {#if touch}<button class="join" onclick={() => (app.panel = { kind: 'party', id: f.match! })}>Look</button>{:else if !pad}<kbd>Y</kbd> look{/if}{/if}
        </p>{/each}
    </div>
  {/snippet}
  {#if app.panel}{@render news(true)}{/if}

  <div class="hud" class:away={app.building} inert={!!app.panel || app.building} style:--under={under}>
    <div class="tl" bind:clientHeight={leftHigh}>
      {#if inMatch}
        <h3>{app.scene?.title}</h3>
        {#if app.match?.night}<p class="small dim">Game night: {app.match.night.played + 1} of {app.match.night.of}</p>{/if}
        {#if app.hud.objective}<p class="objective">{app.hud.objective}</p>{/if}
        {#each app.hud.lines ?? [] as l, i (i)}<p class="small">{l}</p>{/each}
      {:else}
        <h3>{app.here.name}</h3>
        {#if app.guest}<p class="small dim">You are watching</p>{:else}<button class="who small dim" onclick={() => (app.panel = { kind: 'players' })}>
            {app.online.length} online{app.me ? ' · ★ ' + app.me.stars : ''}{touch ? ' ›' : ''}
          </button>{/if}
        {#if app.hud.objective}<p class="objective">{app.hud.objective}</p>{/if}
        {#each app.hud.lines ?? [] as l, i (i)}<p class="small">{l}</p>{/each}
        {#each app.online.filter((o) => o.id !== app.me?.id && o.lobby === app.here.id).slice(0, 8) as o (o.id)}<p class="small who2">
            <Devices plays={o.plays} />
            {o.name} <span class="dim">{o.where}</span>
          </p>{/each}
        {#if app.match && app.match.state !== 'playing'}<button class="party" onclick={() => (app.panel = { kind: 'party' })}>
            <b>{app.match.night ? 'Game night' : app.match.title}</b><Answers m={app.match} />{#if !touch}<kbd>{pad ? 'Start' : 'P'}</kbd>{/if}
            {app.match.host === app.me?.id && !pad ? 'Start' : 'Open'}{touch ? ' ›' : ''}
          </button>{/if}
        {#each proposals.filter((m) => m !== asked[0]).slice(0, 3) as m, i (m.id)}<button
            class="party proposal"
            onclick={() => (app.panel = { kind: 'party', id: m.id })}
          >
            <b>{m.members.find((x) => x.id === m.host)?.name} {m.night ? 'starts a game night' : 'proposes ' + m.title}</b><br />{m.members.length} in{#if playing.how === 'keys' && i === 0 && !asked.length}
              · <kbd>Y</kbd> look{:else}
              · Look ›{/if}
          </button>{/each}
      {/if}
    </div>

    {#if asked[0] && !app.panel}{#key asked[0].id + asked[0].game}<Ask m={asked[0]} more={asked.length - 1} {answer} />{/key}{/if}

    {#if app.watched.count}<button class="eyes small" onclick={() => (app.panel = { kind: 'watch' })}>👁 {app.watched.count} watching</button>{/if}
    {#if inMatch && !intro && app.top.time !== null}<div class="time" class:hurry={app.top.time <= 10}>{time(app.top.time)}</div>{/if}
    {#if intro}
      <div class="count" class:low={app.top.phase === 'intro'} class:over={app.watching}>
        {#if app.top.phase === 'countdown'}{#key app.top.time}<div class="big">{app.top.time}</div>{/key}{/if}
        <div class="what">
          <p>{app.scene?.about}</p>
          <p class="keys">
            {#each (app.watching ? [] : (app.scene?.controls ?? [])).filter((c) => !touch || !acts(c.key).length) as c, i (i)}<span>
                <kbd>{keyName(c, playing.how, mode)}</kbd>
                {c.label}
              </span>{/each}
          </p>
          {#if toClick && long}<p class="go">Click to play</p>{/if}
        </div>
      </div>
    {/if}

    <div class="right" style:--gap={upright && tops.length ? `calc(${under} - ${62 + scoresHigh}px - env(safe-area-inset-top))` : null}>
      {#if scores.length}
        <div class="scores" bind:clientHeight={scoresHigh}>
          {#if hasTeams}{#each teams as t, i (i)}<p style:color={t.color}>
                <b>{t.name}</b><b>{points(scores.filter((s) => s.team === i).reduce((a, s) => a + s.score, 0))}</b>
              </p>{/each}{/if}
          {#each scores.slice(0, 10) as s, i (i)}
            <p class:out={!s.alive} class:me={!!s.pid && s.pid === app.me?.id} style:color={hasTeams ? teams[s.team]?.color : null}>
              <span>{s.name}</span><b>{points(s.score)}</b>
            </p>
          {/each}
        </div>
      {/if}
      {#if !app.panel}{@render news(false)}{/if}
    </div>

    {#each app.hud.draw ?? [] as d, i (i)}
      {@const top = isTop(d)}
      {@const u = top ? unit : '1dvh'}
      <div
        class="draw {d.kind}"
        style:left="calc(50% + {d.x} * {u})"
        style:top={top ? `calc(${d.y} * ${u} + ${down})` : d.y + 'dvh'}
        style:width={d.w ? `calc(${d.w} * ${u})` : null}
        style:height={d.h ? `calc(${d.h} * ${u})` : null}
        style:font-size="calc({d.size ?? 3} * {u})"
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
    {#if app.tip}<div class="tip" bind:clientHeight={tipHigh} style:bottom={tipUp === null ? null : tipUp + 'px'}>{app.tip.text}</div>{/if}
    {#if !aside && (inMatch ? needsLock && !app.watching && app.hud.crosshair !== false : app.hud.crosshair)}<div class="cross"></div>{/if}

    <!-- A touch screen has it on its button as well. -->
    {#if asks && !(touch && app.banner)}
      <div class="prompt" class:free={!asks.at} style:left={asks.at ? asks.at.x + 'px' : null} style:top={asks.at ? asks.at.y + 'px' : null}>
        {#if !touch}<kbd>{keyName({ key: 'E', label: '' }, playing.how, mode)}</kbd>{/if}
        {asks.text}{#if asks.using > 0}<i style:width={asks.using * 100 + '%'}></i>{/if}
      </div>
    {/if}

    {#if !intro}<div class="bottom" bind:this={bars} bind:clientHeight={barsHigh}>
        {#if app.hp && inMatch}<div class="bar health" class:low={app.hp[0] < app.hp[1] * 0.35}>
            <span>Health</span>
            <div><i style:width={Math.max(0, Math.min(1, app.hp[0] / app.hp[1])) * 100 + '%'}></i></div>
            <b>{app.hp[0]}</b>
          </div>{/if}
        {#each app.hud.bars ?? [] as b, i (i)}<div class="bar">
            <span>{b.label}</span>
            <div><i style:width={Math.max(0, Math.min(1, b.value / b.max)) * 100 + '%'} style:background={b.color}></i></div>
          </div>{/each}
        <div class="row slots" class:large>
          {#if picks && !touch && !large}<kbd class="wheel">{pad ? '← →' : 'Wheel'}</kbd>{/if}
          {#each app.hud.slots ?? [] as s, i (i)}<div
              class="slot"
              class:active={s.active}
              class:off={s.active === false && !/^[1-9]$/.test(s.key)}
              role="presentation"
              onpointerdown={() => touch && /^[1-9]$/.test(s.key) && input?.onAct(s.key)}
            >
              {#if s.color}<i style:background={s.color}></i>{/if}{#if !touch && !(picks && choices.includes(s))}<kbd>
                  {keyName({ key: s.key, label: s.label }, playing.how, mode)}
                </kbd>{/if}<span>
                {s.label}{s.count !== undefined ? ' ' + s.count : ''}
              </span>
            </div>{/each}
          {#if app.ammo !== null && inMatch}<div class="ammo">{app.ammo}</div>{/if}
        </div>
        {#if hints.length}<p class="keys small">
            {#each hints as k, i (i)}<span><kbd>{keyName(k, playing.how, mode)}</kbd> {k.label}</span>{/each}
          </p>{/if}
      </div>{/if}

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
            {...NO_FILL}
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
      {:else}
        {#if corner.length}<ul class="corner small">
            {#each corner as c, i (i)}<li><kbd>{keyName(c, playing.how, mode)}</kbd> {c.label}</li>{/each}
          </ul>{/if}
        {#if touch || app.guest}{:else if pad}<p class="small dim"><kbd>Back</kbd> emotes · <kbd>Start</kbd> menu</p>
        {:else}<p class="small dim">
            <kbd>T</kbd> chat · {#if !app.watching}<kbd>B</kbd> emotes ·
            {/if}<kbd>Esc</kbd>
            {app.lab ? 'code' : 'menu'}
          </p>{/if}
      {/if}
    </div>
    {#if showStats}<div class="stats">{stats.fps} fps · {stats.ping} ms · {stats.calls} draws</div>{/if}
  </div>

  {#if app.top.paused && !app.panel && !app.trial}<div class="pause" role="status">
      {#if app.top.paused.left === null}
        <h2>Pause</h2>
        <p>{app.top.paused.by} has stopped the game</p>
        {#if mayPause}<button onclick={pause}>
            Go on{#if playing.how === 'keys'}&nbsp;<kbd>P</kbd>{/if}
          </button>{/if}
      {:else}{#key app.top.paused.left}<div class="big">{app.top.paused.left}</div>{/key}{/if}
    </div>{/if}
  {#if point && !app.panel}<div class="point" style:left="{(point.x + 1) * 50}%" style:top="{(1 - point.y) * 50}%"></div>{/if}
  {#if app.building && view}<Build {view} />{/if}
  {#if app.watching && app.connected && !app.panel && !app.building}<Watching name={followed} {above} {next} onabove={rise} />{/if}
  {#if touch && !app.guest && input && !app.panel && app.connected && !app.typing && !app.building}
    {#if !app.watching}<Touch {input} {mode} {stick} {jumps} use={prompt?.text ?? null} />{/if}
    <div class="bar3">
      <button aria-label="Menu" onclick={() => (app.panel = { kind: 'menu' })}>☰</button>
      <button aria-label={app.me?.kid ? 'Say something' : 'Chat'} onclick={() => key('', 't')}>💬</button>
      {#if !app.watching}<button aria-label="Emotes" onclick={() => key('', 'b')}>☺</button>{/if}
      {#if fullscreen.can && !fullscreen.on}<button aria-label="Fullscreen" onclick={() => void fullscreen.toggle()}>⛶</button>{/if}
    </div>
  {/if}
  {#if toClick && long && !intro}<div class="click"><p>Click to play</p></div>{/if}
  {#if failed}<div class="lost"><p>{failed}</p></div>
  {:else if app.ended}<div class="lost"><p>{app.ended}</p></div>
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
</div>

{#if app.lab}{#key app.lab}<Code id={app.lab.id} version={app.lab.version} docked />{/key}{/if}
{#if app.panel}
  {@const p = app.panel}
  {#if p.kind === 'game'}{#key p.id}<GameCard id={p.id} />{/key}
  {:else if p.kind === 'party'}{#key p.id}<Party id={p.id} />{/key}
  {:else if p.kind === 'night'}<Night />
  {:else if p.kind === 'watch'}<Spectators />
  {:else if p.kind === 'computer'}{#key [p.job, p.tag].join()}<Computer tab={p.tab ?? 'make'} job={p.job} about={p.wish} tag={p.tag} />{/key}
  {:else if p.kind === 'story'}{#key p.id}<Story id={p.id} />{/key}
  {:else if p.kind === 'code'}{#key p.id + '/' + p.version}<Code id={p.id} version={p.version} since={p.since} />{/key}
  {:else if p.kind === 'wardrobe'}<Wardrobe tab={p.tab ?? 'you'} />
  {:else if p.kind === 'admin'}<Admin />
  {:else if p.kind === 'mini'}{#key p.id}<Mini id={p.id} sound={(s) => view?.sound.play(s)} />{/key}
  {:else if p.kind === 'records'}<Records />
  {:else if p.kind === 'players'}<Players />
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
    <Options {view} {input} bind:showKeys bind:showStats />
  {:else}
    <Menu {mode} shoot={inMatch && mayShow ? shoot : null} />
  {/if}
{/if}

<style>
  .stage {
    position: fixed;
    inset: 0;
    overflow: hidden;
  }
  /* What is fixed inside belongs to the world, and not to the whole page. */
  .beside {
    right: var(--dock);
    transform: translate(0);
  }
  :global(:root) {
    --dock: clamp(460px, 48vw, 1100px);
    --dock-low: 58dvh;
  }
  :global(:root.nocode) {
    --dock: 0px;
    --dock-low: 0px;
  }
  :global(:root.nocode .dock) {
    visibility: hidden;
  }
  @media (max-width: 900px) {
    .beside {
      right: 0;
      bottom: var(--dock-low);
    }
  }
  canvas {
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
  }
  .bare {
    cursor: none;
  }
  .veil {
    position: fixed;
    inset: 0;
    background: #1a1430;
    pointer-events: none;
  }
  .hurt {
    position: fixed;
    inset: 0;
    pointer-events: none;
    background: radial-gradient(circle, transparent 55%, #ff2a3cb0 115%);
    animation: hurt 0.5s ease-out forwards;
  }
  @keyframes hurt {
    to {
      opacity: 0;
    }
  }
  .dark {
    position: fixed;
    inset: 0;
    pointer-events: none;
    background: radial-gradient(circle, transparent 8%, #02040a 62%);
    transition: opacity 0.4s;
  }
  /* Nobody peeks through the middle. */
  .dark.black {
    background: #02040a;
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
  .away {
    display: none;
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
    max-height: calc(100dvh - 60px);
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 14px;
  }
  .objective {
    font-size: 17px;
  }
  .party {
    display: block;
    pointer-events: auto;
    text-align: left;
    font-weight: 600;
    color: inherit;
    text-shadow: inherit;
    box-shadow: none;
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
    font-size: 30px;
    line-height: 1.2;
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
  /** The match runs already, so it leaves the middle free, where one sees oneself. */
  .count.low {
    inset: auto 0 22px;
    width: min(620px, 40vw);
    font-size: 16px;
  }
  /** And above the buttons of who watches. */
  .count.low.over {
    bottom: 76px;
  }
  .what {
    display: grid;
    gap: 12px;
    padding: 14px 20px;
    border-radius: 16px;
    background: #1b1531c9;
  }
  .go {
    font-weight: 800;
    color: var(--sun);
  }
  @media (max-width: 900px), (max-height: 640px) {
    .count {
      font-size: 15px;
      width: min(680px, 50vw);
    }
    .count.low {
      inset: auto 0 10px;
      width: min(560px, 42vw);
      font-size: 13px;
    }
  }
  .pause {
    position: absolute;
    inset: 0;
    margin: auto;
    width: fit-content;
    height: fit-content;
    padding: 24px 36px;
    display: grid;
    gap: 14px;
    justify-items: center;
    border-radius: 20px;
    background: #1b1531e0;
    text-align: center;
  }
  .pause:has(.big) {
    background: none;
    pointer-events: none;
  }
  .pause .big,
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
    border-radius: 0.6dvh;
  }
  .feed {
    text-align: right;
    display: grid;
    gap: 4px;
    justify-items: end;
  }
  /* Panels cover the rest of the screen, but not what somebody has to know. */
  .feed.over {
    position: fixed;
    z-index: 25;
    top: calc(8px + env(safe-area-inset-top));
    left: 50%;
    translate: -50%;
    width: max-content;
    max-width: 92vw;
    justify-items: center;
    text-align: center;
    pointer-events: none;
  }
  .feed.over p {
    background: #1b1531f2;
  }
  .feed p {
    background: #1b1531b3;
    padding: 4px 11px;
    border-radius: 9px;
    animation: slide 0.2s;
  }
  .banner {
    position: absolute;
    --at: 19%;
    inset: max(var(--at), var(--under)) 0 auto;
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
    white-space: nowrap;
    justify-self: end;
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
  .health i {
    background: #63c74d;
  }
  .health.low i {
    background: #ff4d5e;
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
  .slots .off {
    opacity: 0.6;
  }
  .slots {
    align-items: center;
    transform-origin: 50% 100%;
    transition: transform 0.16s;
  }
  .slots.large {
    transform: translateY(-78px) scale(1.5);
  }
  .slots.large .active {
    background: var(--sun);
    color: #2a1a16;
    text-shadow: none;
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
  .corner {
    list-style: none;
    margin: 0 0 8px;
    padding: 8px 12px;
    width: fit-content;
    background: #1b1531a6;
    border-radius: 12px;
    display: grid;
    gap: 5px;
    line-height: 1.35;
  }
  @media (max-height: 560px), (max-width: 900px) {
    .corner {
      display: none;
    }
  }
  .chat.open {
    width: 350px;
    pointer-events: auto;
  }
  .chat.open .lines {
    max-height: 44dvh;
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
    padding-bottom: 21dvh;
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
  .who {
    display: block;
    pointer-events: auto;
    padding: 0;
    font-weight: 600;
    text-shadow: inherit;
    color: var(--dim);
    background: none;
    box-shadow: none;
  }
  .eyes {
    position: absolute;
    right: 20px;
    bottom: 34px;
    pointer-events: auto;
    padding: 4px 11px;
    color: var(--ink);
    background: #241c3db8;
    box-shadow: none;
  }
  .proposal {
    border-left: 3px solid var(--sun);
  }
  .bar3 {
    position: fixed;
    top: calc(10px + env(safe-area-inset-top));
    left: 50%;
    translate: -50%;
    display: flex;
    gap: 8px;
  }
  .bar3 button {
    width: 42px;
    height: 42px;
    padding: 0;
    font-size: 19px;
    line-height: 1;
    color: #fff;
    background: #241c3db8;
    box-shadow: none;
  }
  .join {
    pointer-events: auto;
    padding: 5px 13px;
  }
  /* Thumbs need the lower corners, so the rest moves up and gets smaller. */
  :global(.touch) {
    .hud {
      font-size: 13px;
    }
    .tl {
      left: calc(14px + env(safe-area-inset-left));
      top: calc(10px + env(safe-area-inset-top));
      max-width: min(300px, 34vw - env(safe-area-inset-left));
    }
    .right {
      right: calc(14px + env(safe-area-inset-right));
      top: calc(10px + env(safe-area-inset-top));
      max-width: min(300px, 32vw - env(safe-area-inset-right));
      max-height: calc(100% - 215px - env(safe-area-inset-bottom));
      overflow: hidden;
    }
    .objective {
      font-size: 14px;
      line-height: 1.3;
    }
    .time {
      top: calc(58px + env(safe-area-inset-top));
      font-size: 24px;
    }
    .scores {
      min-width: 128px;
      padding: 5px 10px;
      line-height: 1.35;
    }
    .slot {
      pointer-events: auto;
      min-height: 40px;
    }
    .bottom {
      bottom: calc(14px + env(safe-area-inset-bottom));
      max-width: calc(100vw - 460px - 2 * max(env(safe-area-inset-left), env(safe-area-inset-right)));
      min-width: 220px;
    }
    .bar {
      grid-template-columns: auto minmax(70px, 150px) auto;
    }
    .chat {
      left: calc(14px + env(safe-area-inset-left));
      bottom: calc(150px + env(safe-area-inset-bottom));
    }
    .chat.open {
      top: 10px;
      bottom: auto;
      width: min(420px, 100vw - 28px);
      z-index: 2;
    }
    .chat.open .lines {
      max-height: 24dvh;
    }
    .stats {
      bottom: 2px;
    }
    .eyes {
      right: auto;
      left: calc(150px + env(safe-area-inset-left));
      bottom: calc(6px + env(safe-area-inset-bottom));
      padding: 2px 8px;
      font-size: 12px;
    }
  }
  @media (max-height: 520px) {
    .count {
      inset: 17% 0 auto;
      gap: 6px;
      font-size: 14px;
      width: min(560px, 52vw);
    }
    .count .big {
      font-size: 64px;
    }
    .banner {
      --at: 24%;
    }
    .banner p {
      font-size: 29px;
    }
    /* A banner needs the room of the smaller lines beside it for a moment. */
    .hud:has(.banner) .tl p.small {
      visibility: hidden;
    }
    .banner span {
      font-size: 14px;
    }
    .scores p:nth-child(n + 7) {
      display: none;
    }
    .feed p:nth-last-child(n + 4) {
      display: none;
    }
    /* Between the scores and the buttons there is room for one: the newest. */
    :global(.touch) .right {
      gap: 6px;
    }
    :global(.touch) .right .feed p:nth-last-child(n + 2) {
      display: none;
    }
  }
  @media (max-width: 600px) {
    /* Above the keys of the menu, over the whole width. */
    .bottom {
      bottom: 64px;
      max-width: 92vw;
    }

    .count,
    .banner {
      --at: 27%;
      inset: max(var(--at), var(--under)) 0 auto;
      width: 92vw;
    }
    /* The card at the start stands above the thumbs. */
    :global(.touch) .count.low {
      inset: auto 0 calc(268px + env(safe-area-inset-bottom));
      width: 92vw;
      max-width: none;
    }
    /* The newest is enough, and a banner takes its place for a moment. */
    :global(.touch) .right .feed {
      margin-top: var(--gap, 0);
    }
    :global(.touch) .right .feed p:nth-last-child(n + 2) {
      display: none;
    }
    :global(.touch) .hud:has(.banner) .right .feed {
      visibility: hidden;
    }
    .banner p {
      font-size: 30px;
    }
    :global(.touch) .tl,
    :global(.touch) .right {
      top: calc(62px + env(safe-area-inset-top));
      max-width: 44vw;
    }
    /* The clock is between them. */
    :global(.touch) .hud:has(.time) .tl,
    :global(.touch) .hud:has(.time) .right {
      max-width: calc(50vw - 56px);
    }
    /* Upright there is no room between the thumbs. */
    :global(.touch) .bottom {
      bottom: calc(268px + env(safe-area-inset-bottom));
      max-width: 94vw;
    }
    :global(.touch) .chat {
      bottom: calc(300px + env(safe-area-inset-bottom));
    }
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

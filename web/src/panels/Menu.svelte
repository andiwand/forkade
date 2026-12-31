<script lang="ts">
  import type { CameraMode } from '../../../shared/physics.ts';
  import { keyName, playing } from '../lib/device.svelte.ts';
  import { fullscreen } from '../lib/fullscreen.svelte.ts';
  import { install } from '../lib/install.svelte.ts';
  import { api, app, say, type Panel as Kind } from '../lib/store.svelte.ts';
  import Panel from './Panel.svelte';
  /** shoot: takes a picture of the match for the card of the game, for who may do that. */
  let { mode, shoot }: { mode: CameraMode; shoot: (() => void) | null } = $props();
  const inMatch = $derived(!!app.scene?.match);
  const pad = $derived(playing.how === 'pad');
  const touch = $derived(playing.how === 'touch');
  const ours = $derived(inMatch && !app.watching && !!app.scene?.controls.length);
  /** Stopped, and nobody has said yet that it goes on. */
  const stopped = $derived(!!app.top.paused && app.top.paused.left === null);
  let byHand = $state(false);
  const PATH = {
    settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5',
    games: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
    make: 'M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19zM13.500 7l3.500 3.500M5.500 4v4M3.500 6h4M19 16v4M17 18h4',
    wardrobe: 'M8 4l-5 3.500 2 4 2-1V20h10v-9.500l2 1 2-4L16 4c-1 2-2.300 2.700-4 2.700S9 6 8 4z',
    records:
      'M7 4h10v5a5 5 0 0 1-10 0zM7 5.500H3.500c0 3 1.200 5 4 5M17 5.500h3.500c0 3-1.200 5-4 5M12 14v3.500M8 20.500h8M9.500 20.500c0-2 1-3 2.500-3s2.500 1 2.500 3',
    people:
      'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20c0-4 2.500-6.500 6.500-6.500s6.500 2.500 6.500 6.500M16 4.500a3.200 3.200 0 0 1 0 6.200M18 14c2.300.8 3.500 3 3.500 6',
  };
  const places = $derived<[keyof typeof PATH, string, string, Kind][]>([
    ['games', 'Games', 'var(--sun)', { kind: 'computer', tab: 'games' }],
    ...(app.me?.kid ? [] : [['make', 'Make a game', 'var(--sky)', { kind: 'computer', tab: 'make' }] as [keyof typeof PATH, string, string, Kind]]),
    ['wardrobe', 'Wardrobe', 'var(--hot)', { kind: 'wardrobe' }],
    ['records', 'Records', 'var(--good)', { kind: 'records' }],
    ['people', app.lobbies.length > 1 ? 'Lobbies' : 'People', '#ff8ad1', { kind: 'players' }],
  ]);
  const KEYS = [
    ['W A S D', 'Walk'],
    ['Shift', 'Run'],
    ['Space', 'Jump'],
    ['C', 'Crouch'],
    ['E', 'Use, pick up'],
    ['V', 'Hold to look around'],
    ['F G H J', 'Four emotes'],
    ['T', 'Chat'],
    ['B', 'All emotes'],
    ['P', 'Pause the game, go on'],
    ['L', 'Who is here'],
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
    ['Cross', 'Left and right: choose. In some games 1 2 3 4, clockwise from the top'],
    ['R3', 'Bow (F)'],
    ['Back Start', 'Emotes, menu'],
  ];
  const TOUCH_KEYS = [
    ['Left thumb', 'Walk. Pull it far out to run'],
    ['Right side', 'Drag to look around and aim'],
    ['Tap, drag', 'In games seen from above: on the place itself'],
    ['Buttons', 'What the game needs, and what is near you'],
  ];
  const logout = () => api('logout', {}).then(() => location.reload(), say);
</script>

{#snippet keys()}
  <dl class="keylist" class:pairs={!pad && !touch}>
    {#each pad ? PAD_KEYS : touch ? TOUCH_KEYS : KEYS as [k, what] (k)}<dt><kbd>{pad || touch ? k : keyName({ key: k!, label: '' }, 'keys', mode)}</kbd></dt>
      <dd>{what}</dd>{/each}
  </dl>
{/snippet}

<Panel title={inMatch ? (app.scene?.title ?? '') : app.here.name}>
  <div class="col">
    {#if inMatch && !app.watching}<div class="row wrap">
        {#if app.top.phase === 'play' || app.top.phase === 'intro'}<button
            class="grow"
            onclick={() => {
              app.send({ t: 'pause', on: !stopped });
              app.panel = null;
            }}
          >
            {stopped ? 'Go on' : 'Pause for all'}
          </button>{/if}
        <button
          class="grow"
          onclick={() => {
            app.send({ t: 'match.leave' });
            app.panel = null;
          }}
        >
          Back to the lobby
        </button>
      </div>{/if}
    {#if ours}<details class="card" open>
        <summary>How to play this game</summary>
        <dl class="keylist">
          {#each app.scene?.controls ?? [] as c, i (i)}<dt><kbd>{keyName(c, playing.how, mode)}</kbd></dt>
            <dd>{c.label}</dd>{/each}
        </dl>
      </details>{/if}
    {#if app.match && app.match.state !== 'playing'}<button onclick={() => (app.panel = { kind: 'party' })}>
        {app.match.night ? 'Your game night' : 'Your party for ' + app.match.title}
      </button>{/if}
    <nav>
      {#each places as [icon, name, color, to] (icon)}<button class="place" onclick={() => (app.panel = to)}>
          <svg viewBox="0 0 24 24" aria-hidden="true" style:stroke={color}><path d={PATH[icon]} /></svg>{name}
        </button>{/each}
      <button class="place" onclick={() => (app.panel = { kind: 'options' })}>
        <svg viewBox="0 0 24 24" aria-hidden="true" style:stroke="var(--dim)"><path d={PATH.settings} /></svg>Settings
      </button>
    </nav>
    {#if app.watching}{#each app.seen.games.filter((g) => g.id !== app.seen.now).slice(0, 3) as g (g.id)}<button
          class="soft"
          onclick={() => {
            app.send({ t: 'see', id: g.id });
            app.panel = null;
          }}
        >
          Watch {g.title}
        </button>{/each}{/if}
    {#if app.me?.kid}<button class="soft" onclick={() => (app.panel = { kind: 'phrases' })}>Say something</button>{/if}
    <div class="row wrap">
      <button
        class="soft grow"
        onclick={() => {
          app.send(app.watching ? { t: 'play' } : { t: 'see', id: app.mine && inMatch ? app.mine : null });
          app.panel = null;
        }}
      >
        {app.watching ? 'Play again' : 'Only watch'}
      </button>
      {#if inMatch && app.match}<button class="soft grow" onclick={() => (app.panel = { kind: 'game', id: app.match!.game })}>About this game</button>
        {#if shoot}<button class="soft grow" onclick={shoot}>Take card picture</button>{/if}{/if}
    </div>
    <details class="card" open>
      <summary>{pad ? 'With the gamepad' : touch ? 'On the touch screen' : 'Keys that work everywhere'}</summary>
      {@render keys()}
    </details>
  </div>
  {#if byHand}<p class="card small hand" role="status">
      Tap Share in the browser, and then “Add to Home Screen”. Open Forkade from there and sign in once more.
    </p>{/if}
  <footer class="row wrap">
    {#if fullscreen.can}<button class="plain" onclick={() => void fullscreen.toggle()}>{fullscreen.on ? 'Leave fullscreen' : 'Fullscreen'}</button>{/if}
    {#if install.how}<button class="plain" onclick={() => (install.how === 'ask' ? void install.ask() : (byHand = !byHand))}>Install</button>{/if}
    {#if app.me?.role === 'admin'}<button class="plain" onclick={() => (app.panel = { kind: 'admin' })}>Admin</button>{/if}
    <span class="grow"></span>
    <button class="plain" onclick={logout}>Sign out ({app.me?.name})</button>
  </footer>
</Panel>

<style>
  summary {
    cursor: pointer;
    font-weight: 800;
  }
  nav {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
  }
  .place {
    display: grid;
    justify-items: center;
    gap: 7px;
    padding: 13px 4px 10px;
    font-size: 13px;
    line-height: 1.2;
    color: var(--ink);
    background: var(--bg2);
    box-shadow: none;
  }
  .place:hover {
    background: var(--line);
  }
  svg {
    width: 30px;
    height: 30px;
    fill: none;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  /* Short words: two of them beside each other, so that the menu fits without scrolling. */
  .pairs {
    grid-template-columns: auto 1fr auto 1fr;
  }
  @media (max-width: 520px) {
    .pairs {
      grid-template-columns: auto 1fr;
    }
  }
  .hand {
    margin: 12px 0 0;
  }
  footer {
    gap: 2px 8px;
    margin: 10px -8px -6px;
  }
</style>

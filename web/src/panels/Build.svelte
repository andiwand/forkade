<script lang="ts">
  import { onMount } from 'svelte';
  import { MODELS } from '../../../shared/models.ts';
  import type { BuildChange, EntView } from '../../../shared/protocol.ts';
  import { kindOf, type Build, type Pose } from '../game/build.ts';
  import { thumb } from '../game/thumbs.ts';
  import type { View } from '../game/view.ts';
  import { NO_FILL, app, rank } from '../lib/store.svelte.ts';
  import { playing } from '../lib/device.svelte.ts';

  /** Building by hand in the workshop: the world is under the fingers, and the script says what they did. */
  let { view }: { view: View } = $props();
  let b = $state.raw() as Build;
  let pad: HTMLElement;
  let picked = $state.raw<number[]>([]);
  let holds = $state(false);
  let snaps = $state(true);
  /** The next move takes along what hangs on the same numbers. */
  let together = $state(false);
  let cursor = $state('default');
  let group = $state('outdoor');
  let search = $state('');
  let open = $state(true);
  let code = $state(true);
  let wish = $state('');
  let now = $state.raw<EntView | null>(null);
  /** The pictures come one after the other, so that nothing stops for them. */
  let pictures = $state<Record<string, string>>({});
  const touch = $derived(playing.how === 'touch');
  const main = $derived(picked[0]);
  const about = $derived(app.thing && app.thing.id === main ? app.thing : null);
  const others = $derived((about?.all.length ?? 0) > 1 && picked.length === 1 ? about!.all : []);
  const name = $derived(now?.model ?? { box: 'Box', cyl: 'Cylinder', sphere: 'Ball', cone: 'Cone', ring: 'Ring', none: 'Nothing' }[now?.shape ?? 'box']);
  const mayAsk = $derived(app.ai && !!app.me && rank(app.me.role) >= rank(app.aiRole));

  const GROUPS: [string, string][] = [
    ['shapes', 'Shapes'],
    ['outdoor', 'Outside'],
    ['indoor', 'Inside'],
    ['sea', 'Sea'],
    ['factory', 'Factory'],
    ['ride', 'Rides'],
    ['item', 'Small things'],
    ['weapon', 'Weapons'],
  ];
  const SHAPES = [
    { shape: 'box', name: 'Box', size: [2, 2, 2] },
    { shape: 'box', name: 'Wall', size: [6, 3, 0.4] },
    { shape: 'box', name: 'Floor', size: [8, 0.2, 8] },
    { shape: 'cyl', name: 'Column', size: [1, 3, 1] },
    { shape: 'sphere', name: 'Ball', size: [2, 2, 2] },
    { shape: 'cone', name: 'Cone', size: [2, 2, 2] },
    { shape: 'ring', name: 'Ring', size: [3, 0.4, 3] },
  ] as const;
  const COLORS = [
    '#ffffff',
    '#c9bcd6',
    '#4a4458',
    '#e4572e',
    '#ff8c2e',
    '#ffd23f',
    '#7ddc6b',
    '#3f8f4f',
    '#5fc8ff',
    '#3f6fd6',
    '#9b7bff',
    '#ff8fab',
    '#a9673c',
    '#f3e2c0',
  ];
  // What the game puts into its world comes before the parts of it.
  const own = $derived(Object.keys(view.models()).sort((a, b) => view.count(b) - view.count(a)));
  const groups = $derived<[string, string][]>(own.length ? [['own', 'This game'], ...GROUPS] : GROUPS);
  const words = $derived(search.trim().toLowerCase());
  const names = $derived(
    words
      ? [...new Set([...own, ...Object.keys(MODELS)])].filter((n) => n.toLowerCase().includes(words))
      : group === 'own'
        ? own
        : Object.keys(MODELS).filter((n) => MODELS[n]!.group === group),
  );
  $effect(() => {
    const list = names.filter((n) => pictures[n] === undefined);
    let id = 0;
    const next = () => {
      const n = list.shift();
      if (n === undefined) return;
      pictures[n] = thumb(n);
      id = requestAnimationFrame(next);
    };
    id = requestAnimationFrame(next);
    return () => cancelAnimationFrame(id);
  });

  const send = (change: BuildChange[]) => app.order({ do: 'build', change });
  const round = (v: number) => Math.round(v * 100) / 100;
  /** What nobody sees but everybody runs into, like the walls of a house, goes along with the house. */
  const along = (was: Pose, p: Pose) =>
    view.inside(was).map(({ id, pos, turn, size }) => {
      const by = ((p.turn - was.turn) * Math.PI) / 180;
      const k = p.size[0] / was.size[0];
      const [x, y, z] = pos.map((v, i) => (v - was.pos[i]!) * k) as [number, number, number];
      return {
        id,
        pos: [p.pos[0] + x * Math.cos(by) + z * Math.sin(by), p.pos[1] + y, p.pos[2] + z * Math.cos(by) - x * Math.sin(by)].map(round) as [
          number,
          number,
          number,
        ],
        turn: (((turn + p.turn - was.turn) % 360) + 360) % 360,
        ...(k === 1 ? {} : { size: size.map((v) => round(v * k)) as [number, number, number] }),
      };
    });
  function moved(list: Pose[]) {
    send(
      list.flatMap((p) => {
        const was = view.stands(p.id);
        if (!was) return [];
        const mine = {
          id: p.id,
          ...(Math.hypot(...p.pos.map((v, i) => v - was.pos[i]!)) < 0.006 ? {} : { pos: p.pos }),
          ...(Math.abs(p.turn - was.turn) < 0.1 ? {} : { turn: p.turn }),
          ...(Math.abs(p.size[1] - was.size[1]) < 0.006 ? {} : { size: p.size }),
        };
        return together ? [{ ...mine, all: true }] : [...along(was, p), mine];
      }),
    );
  }
  /** Another one like it, there. */
  const like = (id: number, p: Pose): BuildChange[] => {
    const add = ({ pos, turn, size }: Pick<Pose, 'pos' | 'turn'> & { size?: Pose['size'] }) => ({ pos, ...(turn ? { turn } : {}), ...(size ? { size } : {}) });
    const was = view.stands(id);
    return was ? [...along(was, p).map((x) => ({ add: add(x), like: x.id })), { add: { pos: p.pos, turn: p.turn }, like: id }] : [];
  };
  function pick(ids: number[]) {
    picked = ids;
    now = ids[0] === undefined ? null : view.thing(ids[0]);
    together = false;
    wish = '';
    app.thing = null;
    if (ids[0] !== undefined) app.order({ do: 'about', id: ids[0] });
  }
  $effect(() => {
    if (b) b.also = together ? others : [];
  });
  $effect(() => {
    if (b) b.stuck = !!about?.chance;
  });
  $effect(() => {
    if (b) b.snaps = snaps;
  });
  // Whoever lets the match run, or closes it, does not build any more.
  let stood = false;
  $effect(() => {
    if (app.labNow?.still) stood = true;
    else if (stood) app.building = false;
  });
  $effect(() => {
    if (!app.lab || !app.connected) app.building = false;
  });
  let later: ReturnType<typeof setTimeout> | undefined;
  let seen = app.refused;
  $effect(() => {
    if (app.refused === seen) return;
    seen = app.refused;
    b?.undone();
  });
  $effect(() => {
    document.documentElement.classList.toggle('nocode', !code);
    return () => document.documentElement.classList.remove('nocode');
  });

  onMount(() => {
    b = view.building({
      onPick: pick,
      onMove: moved,
      onAdd: (v, pos, turn) => {
        const { copy, ...look } = v as EntView & { copy?: number };
        if (copy !== undefined) return send(like(copy, { ...view.stands(copy)!, pos, turn }));
        // A model has its size by itself.
        if (look.model) delete look.size;
        send([{ add: { ...look, pos, ...(turn ? { turn } : {}) } }]);
      },
      onHold: (on) => (holds = on),
      // Its colour, its line and what goes along may be different now.
      onSettled: () => {
        now = main === undefined ? null : view.thing(main);
        clearTimeout(later);
        later = setTimeout(() => main !== undefined && app.order({ do: 'about', id: main }), 350);
      },
    })!;
    // On a phone the world needs all the room.
    code = innerWidth > 900;
    app.order({ do: 'build' });
    let id = requestAnimationFrame(function loop() {
      id = requestAnimationFrame(loop);
      cursor = b.cursor;
    });
    return () => {
      cancelAnimationFrame(id);
      clearTimeout(later);
      view.building(null);
    };
  });

  const spot = (e: { clientX: number; clientY: number }) => {
    const r = pad.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };
  /** Takes something from the list. With a mouse it hangs on it, and with a finger it lies in the middle of the picture. */
  function take(v: EntView) {
    if (holds) b.hold(null);
    b.hold(v);
    if (!touch) return;
    b.middle();
    b.place();
  }
  const shape = (s: (typeof SHAPES)[number]): EntView => ({ shape: s.shape, size: [...s.size], color: '#c9bcd6', solid: true });
  function copy() {
    if (picked.length === 1) {
      const p = b.poseOf(main!)!;
      const v = { ...view.thing(main!)!, copy: main! };
      delete v.p;
      b.hold(v, p.turn);
      if (touch) {
        b.middle();
        b.place();
      }
    } else {
      const next = picked.flatMap((id) => {
        const p = view.stands(id);
        return p ? [{ id, p: { ...p, pos: [round(p.pos[0] + 1), p.pos[1], round(p.pos[2] + 1)] as Pose['pos'] } }] : [];
      });
      b.awaits = next.map(({ id, p }) => ({ kind: kindOf(view.thing(id)!), pos: p.pos }));
      send(next.flatMap(({ id, p }) => like(id, p)));
    }
  }
  function remove() {
    const all = picked.flatMap((id) => [...view.inside(view.stands(id)!).map((p) => p.id), id]);
    send([...new Set(all)].map((id) => ({ id, gone: true })));
    b.pick([]);
    b.waits = true;
  }
  const color = (c: string) => send(picked.map((id) => ({ id, color: c })));
  function ask(text = wish) {
    if (text.trim().length < 3) return;
    const p = b.poseOf(main!);
    app.wish = `${text.trim()}\n(This is about the ${name} at [${p?.pos.map(round).join(', ')}]${about?.line ? ', which line ' + about.line + ' makes' : ''}${picked.length > 1 ? ', and ' + (picked.length - 1) + ' more things' : ''}.)`;
    wish = '';
    code = true;
  }
  function done() {
    app.building = false;
    app.order({ do: 'still', on: false, mine: true });
  }

  function key(e: KeyboardEvent, down: boolean) {
    const t = e.target as HTMLElement;
    if (app.panel || app.typing || t.closest?.('.monaco-editor, input, textarea, select')) {
      if (!down) b.key(e.code, false, false);
      return;
    }
    const ctrl = e.ctrlKey || e.metaKey;
    const act = (f: () => void) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      f();
    };
    if (down && ctrl && e.code === 'KeyZ') return act(() => app.onUndo(e.shiftKey));
    if (down && ctrl && e.code === 'KeyY') return act(() => app.onUndo(true));
    if (down && ctrl && (e.code === 'KeyD' || (e.code === 'KeyC' && !getSelection()?.toString()))) return picked.length ? act(copy) : undefined;
    b.key(e.code, down && !ctrl, e.altKey);
    if (ctrl || !down) return;
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code];
    if (step) act(() => b.nudge(step[0]!, step[1]!));
    else if (e.code === 'PageUp' || e.code === 'PageDown') act(() => b.nudge(0, 0, e.code === 'PageUp' ? 1 : -1));
    else if (e.code === 'KeyR') act(() => b.turn(e.shiftKey ? -45 : 45));
    else if (e.code === 'KeyF') act(() => b.focus());
    else if (e.code === 'KeyG') act(() => (snaps = !snaps));
    else if ((e.code === 'Delete' || e.code === 'Backspace') && picked.length) act(remove);
    else if (e.code === 'Escape') act(() => (b.drags ? b.stop() : holds ? b.hold(null) : picked.length ? b.pick([]) : done()));
    // The game hears nothing of all this.
    else if (!['Tab', 'Enter', 'Space'].includes(e.code)) e.stopImmediatePropagation();
  }
</script>

<svelte:window onkeydowncapture={(e) => key(e, true)} onkeyupcapture={(e) => key(e, false)} onblur={() => b?.release()} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="pad"
  style:cursor
  bind:this={pad}
  oncontextmenu={(e) => e.preventDefault()}
  onpointerdown={(e) => {
    (document.activeElement as HTMLElement | null)?.blur();
    e.currentTarget.setPointerCapture(e.pointerId);
    b.down(e.pointerId, ...spot(e), { button: e.button, shift: e.shiftKey, touch: e.pointerType === 'touch' });
  }}
  onpointermove={(e) => b.move(e.pointerId, ...spot(e))}
  onpointerup={(e) => b.up(e.pointerId, ...spot(e), { shift: e.shiftKey, touch: e.pointerType === 'touch' })}
  onpointercancel={() => b.release()}
  onpointerleave={() => b.leave()}
  ondblclick={(e) => b.twice(...spot(e))}
  onwheel={(e) => {
    e.preventDefault();
    b.wheel(...spot(e), e.deltaY);
  }}
></div>

<div class="top">
  <b>Building</b>
  <button class="soft" onclick={() => app.onUndo(false)} aria-label="Undo" title="Undo (Ctrl+Z)">↶</button>
  <button class="soft" onclick={() => app.onUndo(true)} aria-label="Redo" title="Redo (Ctrl+Shift+Z)">↷</button>
  <button class="soft" class:on={snaps} aria-pressed={snaps} onclick={() => (snaps = !snaps)} title="Moves in steps, and in one line with the neighbours (G)">
    Grid
  </button>
  <button class="soft" class:on={code} aria-pressed={code} onclick={() => (code = !code)}>Code</button>
  <button onclick={done}>▶ Play</button>
</div>

{#if picked.length && !holds}
  <div class="about">
    <div class="row">
      <h3 class="grow" title={name}>{picked.length > 1 ? picked.length + ' things' : name}</h3>
      {#if picked.length === 1 && about?.line}<button
          class="plain small"
          onclick={() => {
            code = true;
            app.onLine(about.line);
          }}
        >
          line {about.line}
        </button>{/if}
    </div>
    {#if about?.chance && picked.length === 1}
      <p class="small">It stands somewhere else in each match, because the game places it by chance. So it can’t be moved by hand.</p>
      {#if mayAsk}<button
          class="soft"
          onclick={() => ask('Give this and what is placed together with it fixed places, about as they are now, so that I can move them by hand')}
        >
          Let Claude give it a fixed place
        </button>{/if}
    {:else}
      {#if others.length}<div class="both" role="group" aria-label="What moves">
          <button class="soft" class:on={!together} onclick={() => (together = false)}>Move only this</button>
          <button class="soft" class:on={together} onclick={() => (together = true)}>Move all {others.length}</button>
        </div>{/if}
      <div class="colors">
        {#each COLORS as c (c)}<button class="dot" style:background={c} class:chosen={now?.color === c} onclick={() => color(c)} aria-label={'Colour ' + c}
          ></button>{/each}
        <label class="dot any" title="Another colour">
          <input type="color" value={now?.color ?? '#cccccc'} onchange={(e) => color(e.currentTarget.value)} aria-label="Another colour" />
        </label>
      </div>
      <div class="row acts">
        <button class="soft" onclick={() => b.turn(45)} title="R">Turn</button>
        <button class="soft" onclick={copy} title="Ctrl+D">Copy</button>
        <button class="soft" onclick={remove} title="Delete">Remove</button>
      </div>
    {/if}
    {#if mayAsk}<form
        class="row"
        onsubmit={(e) => {
          e.preventDefault();
          ask();
        }}
      >
        <input {...NO_FILL} bind:value={wish} maxlength="1000" placeholder="Claude: a village around this" />
        <button disabled={wish.trim().length < 3}>Say</button>
      </form>{/if}
  </div>
{/if}

<div class="low" class:shut={!open}>
  {#if holds}
    <p class="hint">{touch ? 'Tap where it goes' : 'Click where it goes. Shift for several, R turns it, Esc puts it away'}</p>
  {:else if !picked.length && !touch}
    <p class="hint">Drag a thing to move it. Drag the ground to go there, and with the right button look around</p>
  {/if}
  <div class="shelf">
    <div class="row tabs">
      <button class="plain" onclick={() => (open = !open)} aria-expanded={open}>{open ? '▾' : '▴'} Things</button>
      {#if open}
        <input {...NO_FILL} type="search" bind:value={search} placeholder="Search" aria-label="Search things" />
        <div class="groups">
          {#each groups as [id, label] (id)}<button
              class="plain"
              class:on={!words && group === id}
              onclick={() => {
                group = id;
                search = '';
              }}
            >
              {label}
            </button>{/each}
        </div>
      {/if}
    </div>
    {#if open}
      <div class="things">
        {#if group === 'shapes' && !words}
          {#each SHAPES as s (s.name)}<button class="thing" onclick={() => take(shape(s))}>
              <i class={s.shape} class:flat={s.name === 'Floor'} class:wide={s.name === 'Wall'}></i>{s.name}
            </button>{/each}
        {:else}
          {#each names as n (n)}<button class="thing" onclick={() => take({ model: n, size: [...((view.models()[n] ?? MODELS[n])?.size ?? [1, 1, 1])] })}>
              {#if pictures[n]}<img src={pictures[n]} alt="" draggable="false" />{:else}<i class="none"></i>{/if}{n}
            </button>{:else}<p class="small dim">Nothing is called like that</p>{/each}
        {/if}
      </div>
    {/if}
  </div>
</div>

<style>
  .pad {
    position: absolute;
    inset: 0;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
  }
  .top {
    position: absolute;
    top: 14px;
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 7px 8px 9px 16px;
    border-radius: 18px;
    background: #241c3dee;
    box-shadow: 0 8px 26px #0006;
    white-space: nowrap;
  }
  .top b {
    margin-right: 8px;
  }
  .top button {
    padding: 6px 12px;
  }
  .on {
    background: var(--sky);
    color: #10222b;
    box-shadow: 0 3px 0 #2a8fa5;
  }
  .about {
    position: absolute;
    top: 78px;
    right: 14px;
    width: 274px;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 11px;
    padding: 14px;
    border-radius: 18px;
    background: #241c3dee;
    box-shadow: 0 8px 26px #0006;
  }
  .about h3 {
    font-size: 18px;
    text-transform: capitalize;
  }
  .grow {
    flex: 1;
  }
  .both {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
  }
  .both button,
  .acts button {
    flex: 1;
    padding: 7px 6px;
    font-size: 14px;
  }
  .colors {
    display: grid;
    grid-template-columns: repeat(8, 1fr);
    gap: 6px;
    justify-items: center;
  }
  .dot {
    width: 25px;
    height: 25px;
    padding: 0;
    border-radius: 50%;
    box-shadow: inset 0 0 0 2px #0003;
  }
  .dot.chosen {
    outline: 3px solid var(--sun);
    outline-offset: 2px;
  }
  .any {
    background: conic-gradient(#ff5d5d, #ffd23f, #7ddc6b, #5fc8ff, #9b7bff, #ff5d5d);
    cursor: pointer;
    overflow: hidden;
  }
  .any input {
    opacity: 0;
    width: 100%;
    height: 100%;
    padding: 0;
    cursor: pointer;
  }
  form input {
    flex: 1;
    min-width: 0;
  }
  form button {
    padding: 8px 12px;
  }
  .low {
    position: absolute;
    left: 14px;
    right: 14px;
    bottom: 14px;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 9px;
    justify-items: center;
    pointer-events: none;
  }
  .low > * {
    pointer-events: auto;
  }
  .hint {
    padding: 5px 14px;
    border-radius: 99px;
    font-size: 13.5px;
    text-align: center;
    background: #1a1430c4;
    pointer-events: none;
  }
  .shelf {
    width: min(100%, 980px);
    padding: 8px 10px 10px;
    border-radius: 18px;
    background: #241c3dee;
    box-shadow: 0 8px 26px #0006;
  }
  .shut .shelf {
    width: auto;
    padding: 4px 8px;
  }
  .tabs {
    gap: 6px;
  }
  .tabs button {
    flex: none;
    white-space: nowrap;
  }
  .tabs input {
    width: 130px;
    flex: none;
    padding: 5px 10px;
  }
  .groups {
    min-width: 0;
    display: flex;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .groups button {
    white-space: nowrap;
  }
  .groups .on {
    color: var(--ink);
    background: var(--line);
    box-shadow: none;
  }
  .things {
    display: flex;
    gap: 7px;
    margin-top: 6px;
    overflow-x: auto;
    overscroll-behavior: contain;
    padding-bottom: 5px;
  }
  .thing {
    flex: none;
    width: 82px;
    display: grid;
    justify-items: center;
    gap: 1px;
    padding: 5px 4px 6px;
    font-size: 12px;
    font-weight: 700;
    color: var(--ink);
    background: var(--bg2);
    box-shadow: none;
    border-radius: 13px;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .thing:hover {
    background: var(--line);
  }
  .thing img,
  .thing .none {
    width: 58px;
    height: 58px;
  }
  .thing i:not(.none) {
    width: 36px;
    height: 36px;
    margin: 11px;
    background: linear-gradient(135deg, #e6dcf0, #9a8cab);
    border-radius: 5px;
  }
  .thing i.sphere {
    border-radius: 50%;
  }
  .thing i.cyl {
    border-radius: 14px / 6px;
  }
  .thing i.cone {
    clip-path: polygon(50% 0, 100% 100%, 0 100%);
  }
  .thing i.ring {
    background: none;
    border: 8px solid #c9bcd6;
    border-radius: 50%;
  }
  .thing i.flat {
    height: 10px;
    margin: 24px 11px;
  }
  .thing i.wide {
    width: 50px;
    height: 24px;
    margin: 17px 4px;
  }
  @media (max-width: 900px) {
    /* Where the thumb is, instead of the things to take. */
    .about {
      top: auto;
      bottom: 8px;
      left: 8px;
      right: 8px;
      width: auto;
    }
    .about ~ .low {
      display: none;
    }
    .dot {
      width: 32px;
      height: 32px;
    }
    .top {
      top: 8px;
      padding: 5px 6px 7px 10px;
    }
    .top b {
      display: none;
    }
    .top button {
      padding: 6px 10px;
    }
    .low {
      left: 8px;
      right: 8px;
      bottom: 8px;
    }
    .thing {
      width: 70px;
    }
  }
</style>

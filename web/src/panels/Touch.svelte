<script lang="ts">
  import { untrack } from 'svelte';
  import { idle, touchButtons, type Act } from '../../../shared/devices.ts';
  import type { CameraMode } from '../../../shared/physics.ts';
  import { BTN } from '../../../shared/protocol.ts';
  import type { Input } from '../game/input.ts';
  import type { Stick } from '../game/touch.ts';
  import { app } from '../lib/store.svelte.ts';
  let { input, mode, use, stick, jumps }: { input: Input; mode: CameraMode; use: string | null; stick: Stick | null; jumps: boolean } = $props();
  const BITS: Partial<Record<Act, number>> = { primary: BTN.primary, secondary: BTN.secondary, jump: BTN.jump, crouch: BTN.crouch, use: BTN.use };
  const controls = $derived([...(app.hud.keys ?? []), ...(app.scene?.controls ?? [])]);
  /** What does nothing right now, and why. */
  const off = $derived(idle(controls, app.hud, { near: !!use, ammo: app.scene?.match ? app.ammo : null }));
  const buttons = $derived([
    ...touchButtons(mode, controls, {
      gun: app.ammo !== null && !!app.scene?.match,
      slots: !!app.hud.slots?.length,
      jump: jumps,
    }),
    ...(use || off.use ? [{ act: 'use' as Act, text: use ?? 'Use' }] : []),
  ]);
  let down = $state.raw<Record<string, boolean>>({});
  let second = $state(false);
  $effect(() => {
    // Another game or another view begins with the usual tap.
    void app.scene;
    void mode;
    second = input.second = false;
  });
  $effect(() => {
    // A button that goes away under the finger never hears that it was let go.
    const there = new Set<string>(buttons.map((b) => b.act));
    untrack(() => (Object.keys(down) as Act[]).forEach((a) => there.has(a) || release(a)));
    if (!there.has('secondary')) second = input.second = false;
  });
  /** From above, this one only changes what a tap does. */
  const turns = (a: Act) => a === 'secondary' && mode === 'top';
  function press(e: PointerEvent, a: Act) {
    e.preventDefault();
    // It is sent all the same: the game knows better, and may have changed its mind.
    if (off[a]) app.hint(off[a]);
    if (turns(a)) return void (second = input.second = !input.second);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    down = { ...down, [a]: true };
    const bit = BITS[a];
    if (bit) input.press(bit, true);
    else if (a === 'emote') input.onEmote('bow');
    else input.onAct(a);
  }
  function release(a: Act) {
    if (!down[a]) return;
    down = { ...down, [a]: false };
    const bit = BITS[a];
    if (bit) input.press(bit, false);
  }
  let at = { x: 0, y: 0 };
</script>

{#if stick}<div class="base" class:run={stick.run} style:left="{stick.x}px" style:top="{stick.y}px">
    <i style:translate="{stick.dx}px {stick.dy}px"></i>
  </div>
{:else}<div class="base rest"><i></i></div>{/if}
<div class="buttons">
  {#each buttons as b, i (b.act)}
    <button
      class:big={i === 0 && mode !== 'top'}
      class:use={b.act === 'use'}
      class:off={off[b.act]}
      aria-disabled={!!off[b.act]}
      class:on={down[b.act] || (turns(b.act) && second)}
      aria-pressed={turns(b.act) ? second : undefined}
      onpointerdown={(e) => {
        if (b.act === 'primary') at = { x: e.clientX, y: e.clientY };
        press(e, b.act);
      }}
      onpointermove={(e) => {
        if (b.act !== 'primary' || !down.primary) return;
        input.drag(e.clientX - at.x, e.clientY - at.y);
        at = { x: e.clientX, y: e.clientY };
      }}
      onpointerup={() => release(b.act)}
      onpointercancel={() => release(b.act)}
      oncontextmenu={(e) => e.preventDefault()}
    >
      {b.text}
    </button>
  {/each}
</div>

<style>
  .base {
    position: fixed;
    width: 108px;
    height: 108px;
    margin: -54px 0 0 -54px;
    border-radius: 50%;
    background: #fff2;
    border: 2px solid #fff6;
    display: grid;
    place-items: center;
    pointer-events: none;
  }
  .rest {
    left: calc(88px + env(safe-area-inset-left));
    top: auto;
    bottom: calc(26px + env(safe-area-inset-bottom));
    opacity: 0.55;
  }
  .run {
    border-color: var(--sun);
  }
  .base i {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    background: #fffb;
    box-shadow: 0 2px 8px #0006;
  }
  .buttons {
    position: fixed;
    right: calc(14px + env(safe-area-inset-right));
    bottom: calc(18px + env(safe-area-inset-bottom));
    width: 232px;
    display: flex;
    flex-flow: row-reverse wrap-reverse;
    align-items: center;
    gap: 10px;
    pointer-events: none;
  }
  button {
    pointer-events: auto;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    width: 66px;
    height: 66px;
    padding: 2px;
    border-radius: 50%;
    font-size: 12.5px;
    line-height: 1.1;
    overflow-wrap: anywhere;
    color: #fff;
    background: #241c3db8;
    border: 2px solid #fff7;
    box-shadow: none;
  }
  .big {
    width: 88px;
    height: 88px;
    font-size: 15px;
    border-color: var(--hot);
  }
  .use {
    width: auto;
    min-width: 66px;
    max-width: 150px;
    padding: 2px 14px;
    border-radius: 33px;
    border-color: var(--sun);
  }
  button.on {
    background: var(--sun);
    color: #2a1a16;
  }
  .off,
  .off.on {
    color: #fff9;
    background: #3a3748b0;
    border-color: #fff3;
  }
</style>

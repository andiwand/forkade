<script lang="ts">
  import type { ComponentProps } from 'svelte';
  import { DEFAULT_ANIMALS, FURS, PETS, PET_NAMES, type Animal } from '../../../shared/animals.ts';
  import { COLORS } from '../../../shared/look.ts';
  import { Beast } from '../game/beast.ts';
  import { api, app, say } from '../lib/store.svelte.ts';
  import Chips from './Chips.svelte';
  import Colors from './Colors.svelte';
  import Stage from './Stage.svelte';
  import type { Kept } from './Wardrobe.svelte';

  let { kind, kept }: { kind: 'pet' | 'horse'; kept: Kept } = $props();
  // svelte-ignore state_referenced_locally
  const mine = app.me?.animals[kind] ?? null;
  // svelte-ignore state_referenced_locally
  let animal = $state.raw<Animal>(kept[kind] ?? mine ?? DEFAULT_ANIMALS[kind]);
  $effect(() => {
    kept[kind] = animal;
  });
  const set = (o: Partial<Animal['look']>) => (animal = { ...animal, look: { ...animal.look, ...o } });
  const colors = $derived([
    ['color', 'Fur', FURS],
    ['color2', kind === 'horse' ? 'Mane' : 'Second colour', FURS],
    ['color3', kind === 'horse' ? 'Blanket' : animal.look.model === 'husky' ? 'Harness' : 'Collar', COLORS],
  ] as const);
  const pick = <T,>(l: readonly T[]): T => l[Math.floor(Math.random() * l.length)]!;
  const surprise = () =>
    (animal = {
      name: pick(PET_NAMES),
      look: { model: kind === 'horse' ? 'horse' : pick(PETS), color: pick(FURS), color2: pick(FURS), color3: pick(COLORS) },
    });
  const save = (a: Animal | null) => api('animals', { animals: { ...app.me?.animals, [kind]: a } }).then(() => (app.panel = null), say);

  let beast: Beast | null = null;
  let shown = '';
  const frame: ComponentProps<typeof Stage>['frame'] = ({ scene, dt, now, turn }) => {
    const { model, color, color2, color3 } = animal.look;
    const coat = model + color + color2 + color3;
    if (!beast || coat !== shown) {
      const next = new Beast(model, color, color2, color3);
      // The same step goes on in the new colours.
      if (beast) next.phase = beast.phase;
      beast?.root.removeFromParent();
      scene.add(next.root);
      beast = next;
      shown = coat;
    }
    // It walks for a while, and then it rests: a dog sits down.
    beast.move(dt, now % 12_000 < 5000 ? 2.2 : 0, 0);
    beast.root.rotation.y = turn;
  };
</script>

<Stage height={300} eye={kind === 'horse' ? [1.9, 8.2, 1.2, 28] : [0.85, 3.7, 0.44, 28]} spin={0.7} {frame}>
  <div class="row both">
    <button onclick={() => save(animal)}>{mine ? 'Save' : kind === 'pet' ? 'Take it home' : 'This is my horse'}</button>
    <button class="soft" onclick={surprise}>Surprise me</button>
  </div>
  {#if mine}<button class="soft" onclick={() => save(null)}>{kind === 'pet' ? 'No pet' : 'No horse of my own'}</button>{/if}
</Stage>
<div class="col">
  <p class="dim">
    {kind === 'pet'
      ? 'Your pet follows you through the lobby, and is the first dog at your sled in Snow Paws.'
      : 'You ride this horse in the lobby and in Giddy Up, and in every other game that has room for it.'}
  </p>
  {#if kind === 'pet'}<Chips label="Animal" list={PETS} now={animal.look.model} set={(m) => set({ model: m as Animal['look']['model'] })} />{/if}
  <Colors rows={colors} now={animal.look} set={(k, c) => set({ [k]: c })} />
  <Chips label="Name" list={PET_NAMES} now={animal.name} set={(name) => (animal = { ...animal, name })} />
</div>

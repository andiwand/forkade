<script lang="ts">
  import type { ComponentProps } from 'svelte';
  import { DEFAULT_ANIMALS, FURS, NAME_LENGTH, PETS, PET_NAMES, STYLE, lettersOf, type Animal, type Pet, type Style } from '../../../shared/animals.ts';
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
  let animal = $state.raw<Animal & Partial<Pet>>(kept[kind] ?? mine ?? DEFAULT_ANIMALS[kind]);
  $effect(() => {
    if (kind === 'pet') kept.pet = animal as Pet;
    else kept.horse = animal;
  });
  const set = (o: Partial<Animal['look']>) => (animal = { ...animal, look: { ...animal.look, ...o } });
  const style = $derived(animal.look.style);
  const STYLES = $derived(
    kind === 'horse'
      ? ([
          ['horn', 'Unicorn horn'],
          ['mane', 'Mane and tail'],
        ] as const)
      : ([
          ...(animal.look.model === 'dog'
            ? ([
                ['ears', 'Ears'],
                ['tail', 'Tail'],
              ] as const)
            : []),
          ['wears', 'Wears'],
        ] as const),
  );
  const colors = $derived([
    ['color', 'Fur', FURS],
    ...(kind === 'horse' && style.mane === 'rainbow' ? [] : [['color2', kind === 'horse' ? 'Mane' : 'Second colour', FURS] as const]),
    ...(kind === 'horse' || style.wears !== 'nothing'
      ? [['color3', kind === 'horse' ? 'Blanket' : style.wears === 'harness' ? 'Harness' : 'Collar', COLORS] as const]
      : []),
  ] as const);
  const pick = <T,>(l: readonly T[]): T => l[Math.floor(Math.random() * l.length)]!;
  const surprise = () =>
    (animal = {
      ...animal,
      name: pick(PET_NAMES),
      look: {
        model: kind === 'horse' ? 'horse' : pick(PETS),
        color: pick(FURS),
        color2: pick(FURS),
        color3: pick(COLORS),
        style: Object.fromEntries(Object.entries(STYLE).map(([k, words]) => [k, pick<string>(words)])) as Style,
      },
    });
  const save = (a: Animal | null) => api('animals', { animals: { ...app.me?.animals, [kind]: a } }).then(() => (app.panel = null), say);

  let beast: Beast | null = null;
  let shown = '';
  const frame: ComponentProps<typeof Stage>['frame'] = ({ scene, dt, now, turn }) => {
    const { model, color, color2, color3 } = animal.look;
    const coat = JSON.stringify(animal.look);
    if (!beast || coat !== shown) {
      const next = new Beast(model, color, color2, color3, animal.look.style);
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
      ? 'Your pet lives in the lobby, and is the first dog at your sled in Snow Paws.'
      : 'You ride this horse in the lobby and in Giddy Up, and in every other game that has room for it.'}
  </p>
  {#if kind === 'pet'}
    <label class="row">
      <input type="checkbox" checked={animal.follows} onchange={(e) => (animal = { ...animal, follows: e.currentTarget.checked })} />Runs behind me in the lobby
    </label>
    <Chips label="Animal" list={PETS} now={animal.look.model} set={(m) => set({ model: m as Animal['look']['model'] })} />
  {/if}
  {#each STYLES as [k, label] (k)}
    <Chips {label} list={STYLE[k]} now={style[k]} set={(v) => set({ style: { ...style, [k]: v } as Style })} />
  {/each}
  <Colors rows={colors} now={animal.look} set={(k, c) => set({ [k]: c })} />
  {#if !app.me?.kid}
    <label>
      <h3>Name</h3>
      <input
        value={animal.name}
        maxlength={NAME_LENGTH}
        placeholder={DEFAULT_ANIMALS[kind].name}
        oninput={(e) => {
          const name = lettersOf(e.currentTarget.value);
          if (name !== e.currentTarget.value) e.currentTarget.value = name;
          animal = { ...animal, name };
        }}
      />
    </label>
  {/if}
  <Chips label={app.me?.kid ? 'Name' : 'Or one of these'} list={PET_NAMES} now={animal.name} set={(name) => (animal = { ...animal, name })} />
</div>

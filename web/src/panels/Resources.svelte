<script lang="ts">
  /** What the computer has, what each game uses, and how much the games may use. For admins. */
  import { api, say } from '../lib/store.svelte.ts';

  interface Data {
    computer: {
      cores: number;
      cpu: number;
      load: number[];
      memory: { used: number; all: number; ours: number };
      disk: { free: number; all: number } | null;
      server: { cpu: number; mb: number };
    };
    running: { lobby: boolean; title: string; people: number; usage: { cpu: number; mb: number; step: number; worst: number } | null }[];
    tests: { running: number; waiting: number };
    limits: { games: number; mb: number; cpu: number };
    advised: number;
  }
  let d = $state.raw<Data | null>(null);
  let limits = $state<Data['limits'] | null>(null);
  const load = () =>
    api<Data>('admin/resources').then((x) => {
      d = x;
      limits ??= { ...x.limits };
    });
  $effect(() => {
    load().catch(say);
    // Quiet when it fails later: the server may start again just now.
    const timer = setInterval(() => void (document.hidden || load().catch(() => undefined)), 3000);
    return () => clearInterval(timer);
  });
  const save = () => api('admin/limits', limits).then(() => (say('Saved'), load()), say);

  const size = (mb: number) => (mb < 1000 ? mb + ' MB' : (mb / 1024).toFixed(mb < 10240 ? 1 : 0) + ' GB');
  const matches = $derived(d?.running.filter((r) => !r.lobby).length ?? 0);
  const ours = $derived(d ? d.computer.server.mb + d.running.reduce((a, r) => a + (r.usage?.mb ?? 0), 0) : 0);
  const meters = $derived.by(() => {
    if (!d) return [];
    const { cpu, cores, load, memory, disk } = d.computer;
    return [
      { name: 'Processor', part: cpu / 100, text: cpu + ' % of ' + cores + ' cores' },
      { name: 'Load', part: load[0]! / cores, text: load.map((l) => l.toFixed(1)).join(' · ') + ' (1, 5 and 15 minutes)' },
      { name: 'Memory', part: memory.used / memory.all, text: size(memory.used) + ' of ' + size(memory.all) },
      { name: 'Forkade', part: ours / memory.ours, text: size(ours) + ' of the ' + size(memory.ours) + ' it may use' },
      ...(disk ? [{ name: 'Disk', part: 1 - disk.free / disk.all, text: size(disk.free) + ' free of ' + size(disk.all) }] : []),
    ];
  });
  const LIMITS = [
    ['games', 'Games at the same time', 1, 200],
    ['mb', 'Megabytes for each game', 200, 4000],
    ['cpu', 'Percent of a core for each game', 10, 400],
  ] as const;
</script>

<section class="card col">
  <h3>How busy the server is</h3>
  {#if d && limits}
    <div class="meters small">
      {#each meters as m (m.name)}<span>{m.name}</span>
        <div class="meter" class:full={m.part > 0.85}><i style:width={Math.max(0, Math.min(1, m.part)) * 100 + '%'}></i></div>
        <span class="dim">{m.text}</span>{/each}
    </div>
    <div class="scroll">
      <table class="small">
        <thead><tr><th>Running now</th><th>People</th><th>Processor</th><th>Memory</th><th>Step</th><th>Worst</th></tr></thead>
        <tbody>
          {#each d.running as r, i (i)}<tr>
              <td>
                {r.title}{#if r.lobby}<span class="dim">&nbsp;· lobby</span>{/if}
              </td><td>{r.people}</td>
              {#if r.usage}<td>{r.usage.cpu} %</td><td>{r.usage.mb} MB</td><td>{r.usage.step} ms</td><td class:error={r.usage.worst > 33}>
                  {r.usage.worst} ms
                </td>{:else}<td colspan="4" class="dim">just begun</td>{/if}
            </tr>{/each}
          <tr>
            <td class="dim">The server itself</td><td></td><td>{d.computer.server.cpu} %</td><td>{d.computer.server.mb} MB</td><td></td><td></td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="small dim">
      The processor counts in percent of one core. A game has 33 ms for each step, and gets jerky when it needs longer.
      {#if d.tests.running}Playtests: {d.tests.running} running, {d.tests.waiting} waiting.{/if}
    </p>
    {#each LIMITS as [k, label, min, max] (k)}<label class="row">
        <span class="grow">
          {label}{#if k === 'games'}<span class="dim small">&nbsp;· {matches} now, and this server is good for about {d.advised}</span>{/if}
        </span><input style="width: 110px" type="number" {min} {max} bind:value={limits[k]} />
      </label>{/each}
    <p class="small dim">
      When all are taken, a new game has to wait until another one is over. A game that needs more than its share is stopped. Lobbies are not limited.
    </p>
    <div><button class="soft" onclick={() => void save()}>Save</button></div>
  {:else}<p class="small dim">One moment …</p>{/if}
</section>

<style>
  .meters {
    display: grid;
    grid-template-columns: auto minmax(60px, 1fr) auto;
    gap: 7px 12px;
    align-items: center;
  }
  .meter {
    height: 10px;
    border-radius: 99px;
    background: var(--bg);
    overflow: hidden;
  }
  .meter i {
    display: block;
    height: 100%;
    border-radius: 99px;
    background: var(--good);
    transition: width 0.6s;
  }
  .meter.full i {
    background: var(--bad);
  }
  .scroll {
    overflow-x: auto;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  th {
    color: var(--dim);
    font-weight: 600;
  }
  th,
  td {
    padding: 4px 0 4px 14px;
    text-align: right;
  }
  th:first-child,
  td:first-child {
    padding-left: 0;
    text-align: left;
    width: 100%;
  }
  @media (max-width: 560px) {
    th,
    td {
      padding-left: 6px;
    }
    th:nth-child(2),
    td:nth-child(2) {
      display: none;
    }
    .meters {
      grid-template-columns: auto 1fr;
    }
    .meters .dim {
      grid-column: 2;
      margin-top: -5px;
    }
  }
</style>

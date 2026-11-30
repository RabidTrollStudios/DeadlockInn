// Plays scenarios headlessly over many seeds and reports what went wrong and when.
// npm run shift -- --seeds=20 --scenario=standoff

import { SCENARIOS } from '../src/sim/scenarios';
import { createWorld, runTo, summary } from '../src/sim/world';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? 'true']));
const seeds = Number(args.seeds ?? 20);
const first = Number(args.seed ?? 1);
const list = args.scenario ? SCENARIOS.filter((s) => s.id === args.scenario) : SCENARIOS;

for (const sc of list) {
  const rows: (ReturnType<typeof summary> & { seed: number })[] = [];
  for (let seed = first; seed < first + seeds; seed++) {
    const w = createWorld(sc.id, seed);
    runTo(w, sc.ticks);
    rows.push({ seed, ...summary(w) });
  }
  const hit = (k: 'deadlocks' | 'livelocks' | 'starvations' | 'doubles') => rows.filter((r) => r[k] > 0).length;
  const avg = (k: 'jobsDone' | 'stars') => (rows.reduce((a, r) => a + r[k], 0) / rows.length).toFixed(1);
  console.log(`\n${sc.name} (${sc.hazard}), ${seeds} seeds from ${first}`);
  console.log(`  seeds with deadlock ${hit('deadlocks')}, livelock ${hit('livelocks')}, starvation ${hit('starvations')}, double delivery ${hit('doubles')}`);
  console.log(`  jobs done ${avg('jobsDone')} on average, guest stars ${avg('stars')}`);
  if (args.verbose) for (const r of rows) console.log('  ', JSON.stringify(r));
}

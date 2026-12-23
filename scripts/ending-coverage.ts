/**
 * 结局覆盖率体检（只读，不改任何数据）
 *
 * 随机撒点出状态空间，看每个元结局能否被触发，找出永远打不到的结局。
 * 跑法：npx vite-node scripts/ending-coverage.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import type { EndingDef, GameState, RouteCategory } from '../src/types/game';
import { resolveRetirementEnding } from '../src/engine/endingEngine';

const dataDir = path.resolve(process.cwd(), 'public/data');
const read = <T>(f: string): T =>
  JSON.parse(fs.readFileSync(path.join(dataDir, f), 'utf8')) as T;

const endings = read<EndingDef[]>('endings.json');

interface FlagChoice {
  outcome?: { setFlags?: string[] };
  probability?: { success?: { setFlags?: string[] }; failure?: { setFlags?: string[] } };
}
const events = read<Array<{ choices: FlagChoice[] }>>('events.json');
const eventFlags: string[] = [];
for (const e of events) {
  for (const c of e.choices) {
    eventFlags.push(...(c.outcome?.setFlags ?? []));
    eventFlags.push(...(c.probability?.success?.setFlags ?? []));
    eventFlags.push(...(c.probability?.failure?.setFlags ?? []));
  }
}
const CODE_FLAGS = ['has_washed_money', 'has_scapegoat', 'has_umbrella'];
const flagsPool = Array.from(new Set([...eventFlags, ...CODE_FLAGS]));
const routeIds = read<Array<{ id: string; category: RouteCategory }>>('routes.json');

const config = { endings } as unknown as Parameters<typeof resolveRetirementEnding>[1];
const tally = new Map<string, number>();

let seed = 12345;
const rand = () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
};

const SAMPLES = 40000;
for (let i = 0; i < SAMPLES; i++) {
  const netWorth = Math.round(Math.exp(rand() * Math.log(30_000_000)));
  const reputation = Math.round((rand() - 0.5) * 200);
  const heat = Math.round(rand() * 100);
  const flags = flagsPool.filter(() => rand() < 0.06);
  const businesses = routeIds
    .filter(() => rand() < 0.04)
    .map((r) => ({ category: r.category, routeId: r.id, valuation: 1 }));

  const state = {
    endingId: null,
    cash: netWorth,
    debt: 0,
    flags,
    businesses,
    stats: { reputation, heat },
  } as unknown as GameState;

  const ending = resolveRetirementEnding(state, config);
  tally.set(ending.id, (tally.get(ending.id) ?? 0) + 1);
}

const retirement = endings.filter((e) => e.triggerType === 'retirement');
console.log(`=== 元结局覆盖率（${SAMPLES} 个随机状态）===`);
const rows = retirement
  .map((e) => ({ id: e.id, title: e.title, n: tally.get(e.id) ?? 0 }))
  .sort((a, b) => b.n - a.n);
for (const r of rows) {
  const pct = ((r.n / SAMPLES) * 100).toFixed(2);
  const flag = r.n === 0 ? '  ← 从未触发' : '';
  console.log(`  ${String(r.n).padStart(6)}  ${pct.padStart(6)}%  ${r.id}  ${r.title}${flag}`);
}

const dead = rows.filter((r) => r.n === 0);
console.log(`\n覆盖率：${rows.length - dead.length}/${rows.length} 个结局可达${dead.length ? `，${dead.length} 个从未触发` : ''}`);
for (const d of dead) console.log(`  ✗ ${d.id} (${d.title})`);

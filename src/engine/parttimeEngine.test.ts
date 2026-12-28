import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type {
  GameConfigBundle,
  GameState,
  LocationDef,
  PartTimeDef,
  SkillDef,
  SkillKey,
  StatKey,
  StressConfig,
} from '../types/game';
import {
  calculatePartTimePay,
  checkPartTimeRequirements,
  performPartTimeJob,
} from './parttimeEngine';
import type { Rng } from './rng';

function loadJson<T>(name: string): T {
  return JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'public/data', name), 'utf8'),
  ) as T;
}

const parttime = loadJson<PartTimeDef[]>('parttime.json');
const locations = loadJson<LocationDef[]>('locations.json');
const skills = loadJson<SkillDef[]>('skills.json');
const stress = loadJson<StressConfig>('stress.json');

const config = {
  parttime,
  locations,
  skills,
  stress,
  items: [],
  talents: [],
} as unknown as GameConfigBundle;

const VALID_STATS = new Set<StatKey>([
  'stamina',
  'intelligence',
  'charm',
  'luck',
  'physique',
]);

function makeState(opts?: {
  phase?: GameState['phase'];
  energy?: number;
  stamina?: number;
  staminaMax?: number;
  intelligence?: number;
  charm?: number;
  luck?: number;
  physique?: number;
  stress?: number;
  reputation?: number;
  heat?: number;
  cash?: number;
  partTimeCountThisTurn?: number;
  partTimeIncomeThisTurn?: number;
  skills?: Partial<Record<SkillKey, number>>;
  flags?: string[];
}): GameState {
  const baseSkills: Record<SkillKey, number> = {
    eloquence: 0,
    coding: 0,
    driving: 0,
    combat: 0,
    disguise: 0,
    finance: 0,
    cooking: 0,
    marketing: 0,
    negotiation: 0,
    management: 0,
    craft: 0,
    ...(opts?.skills ?? {}),
  };

  return {
    turn: 1,
    maxTurns: 40,
    phase: opts?.phase ?? 'business',
    cash: opts?.cash ?? 10_000,
    debt: 0,
    partTimeCountThisTurn: opts?.partTimeCountThisTurn ?? 0,
    partTimeIncomeThisTurn: opts?.partTimeIncomeThisTurn ?? 0,
    stats: {
      energy: opts?.energy ?? 3,
      energyMax: 3,
      stamina: opts?.stamina ?? 80,
      staminaMax: opts?.staminaMax ?? 100,
      intelligence: opts?.intelligence ?? 50,
      charm: opts?.charm ?? 50,
      luck: opts?.luck ?? 50,
      physique: opts?.physique ?? 10,
      stress: opts?.stress ?? 20,
      reputation: opts?.reputation ?? 0,
      heat: opts?.heat ?? 0,
    },
    skills: baseSkills,
    talentIds: [],
    flags: opts?.flags ?? [],
    logs: [],
    statsSummary: {
      actionsTaken: 0,
      totalEarned: 0,
    },
  } as unknown as GameState;
}

function fixedRng(values: number[]): Rng {
  let idx = 0;
  const next = () => values[Math.min(idx++, values.length - 1)] ?? 0.99;
  return {
    next,
    int: (min: number, max: number) => Math.floor(next() * (max - min + 1)) + min,
    range: (min: number, max: number) => min + next() * (max - min),
    pick: <T>(arr: T[]) => arr[0],
    chance: (p: number) => next() < p,
  };
}

describe('兼职配置完整性与覆盖度', () => {
  it('岗位数量达到扩充目标且 id 唯一', () => {
    expect(parttime.length).toBeGreaterThanOrEqual(16);
    const ids = parttime.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('所有 locationIds 合法，且覆盖全部重点地点', () => {
    const locIdSet = new Set(locations.map((l) => l.id));
    const coveredLocations = new Set<string>();

    for (const job of parttime) {
      expect(job.locationIds.length).toBeGreaterThan(0);
      for (const locId of job.locationIds) {
        expect(locIdSet.has(locId)).toBe(true);
        coveredLocations.add(locId);
      }
    }

    const requiredLocations = [
      'bar',
      'club',
      'night_market',
      'university_town',
      'cbd_office',
      'commercial_street',
      'industrial_park',
      'hospital',
      'stadium',
      'dock_suburb',
      'training_center',
    ];
    for (const locId of requiredLocations) {
      expect(coveredLocations.has(locId)).toBe(true);
    }
  });

  it('所有技能/属性引用合法，且 11 项技能全部被门槛与收益加成覆盖', () => {
    const skillIdSet = new Set<string>(skills.map((s) => s.id));
    const gatedSkills = new Set<string>();
    const scaledSkills = new Set<string>();

    for (const job of parttime) {
      expect(job.name.length).toBeGreaterThan(0);
      expect(job.description.length).toBeGreaterThan(0);
      expect(job.basePay).toBeGreaterThan(0);
      expect(job.energyCost).toBeGreaterThan(0);
      expect(job.staminaCost).toBeGreaterThan(0);

      for (const [k, v] of Object.entries(job.requirements?.minSkills ?? {})) {
        expect(skillIdSet.has(k)).toBe(true);
        expect(v).toBeGreaterThan(0);
        gatedSkills.add(k);
      }
      for (const [k, v] of Object.entries(job.requirements?.minStats ?? {})) {
        expect(VALID_STATS.has(k as StatKey)).toBe(true);
        expect(v).toBeGreaterThan(0);
      }
      if (job.scaling) {
        if (job.scaling.type === 'skill') {
          expect(skillIdSet.has(job.scaling.key)).toBe(true);
          scaledSkills.add(job.scaling.key);
        } else {
          expect(VALID_STATS.has(job.scaling.key as StatKey)).toBe(true);
        }
        expect(job.scaling.perPointMultiplier).toBeGreaterThan(0);
      }

      const eventIds = new Set<string>();
      for (const evt of job.events) {
        expect(evt.id.length).toBeGreaterThan(0);
        expect(eventIds.has(evt.id)).toBe(false);
        eventIds.add(evt.id);
        expect(evt.probability).toBeGreaterThan(0);
        expect(evt.probability).toBeLessThanOrEqual(1);
        expect(evt.summary.length).toBeGreaterThan(0);
        for (const sk of Object.keys(evt.skillsDelta ?? {})) {
          expect(skillIdSet.has(sk)).toBe(true);
        }
        for (const st of Object.keys(evt.statsDelta ?? {})) {
          expect(VALID_STATS.has(st as StatKey)).toBe(true);
        }
      }
    }

    for (const s of skills) {
      expect(gatedSkills.has(s.id)).toBe(true);
      expect(scaledSkills.has(s.id)).toBe(true);
    }
  });
});

describe('checkPartTimeRequirements 门槛校验', () => {
  it('技能门槛不足时拦截并返回中文技能名，达标后放行', () => {
    const cases: Array<{ jobId: string; skill: SkillKey; label: string }> = [
      { jobId: 'cbd_bookkeeper', skill: 'finance', label: '财务' },
      { jobId: 'cbd_code_freelance', skill: 'coding', label: '编程' },
      { jobId: 'commercial_chef_sub', skill: 'cooking', label: '厨艺' },
      { jobId: 'industrial_repair_tech', skill: 'craft', label: '手艺' },
      { jobId: 'mystery_shopper', skill: 'disguise', label: '伪装' },
    ];

    for (const { jobId, skill, label } of cases) {
      const job = parttime.find((p) => p.id === jobId)!;
      const fail = checkPartTimeRequirements(makeState(), config, job);
      expect(fail.ok).toBe(false);
      expect(fail.reason).toContain(label);

      const pass = checkPartTimeRequirements(
        makeState({ skills: { [skill]: 1 } }),
        config,
        job,
      );
      expect(pass.ok).toBe(true);
    }
  });

  it('本季次数达上限 (2/2) 或精力不足时拒绝接单', () => {
    const job = parttime.find((p) => p.id === 'night_helper')!;

    const capped = checkPartTimeRequirements(
      makeState({ partTimeCountThisTurn: 2 }),
      config,
      job,
    );
    expect(capped.ok).toBe(false);
    expect(capped.reason).toContain('2/2');

    const tired = checkPartTimeRequirements(makeState({ energy: 0 }), config, job);
    expect(tired.ok).toBe(false);
    expect(tired.reason).toContain('精力不足');
  });
});

describe('calculatePartTimePay 技能与属性收益加成', () => {
  it('技能等级提升严格按 perPointMultiplier 放大收益', () => {
    const devJob = parttime.find((p) => p.id === 'cbd_code_freelance')!;
    const payLv1 = calculatePartTimePay(makeState({ skills: { coding: 1 } }), devJob, config);
    const payLv4 = calculatePartTimePay(makeState({ skills: { coding: 4 } }), devJob, config);
    expect(payLv1).toBe(Math.round(5200 * (1 + 1 * 0.3)));
    expect(payLv4).toBe(Math.round(5200 * (1 + 4 * 0.3)));
    expect(payLv4).toBeGreaterThan(payLv1);

    const repairJob = parttime.find((p) => p.id === 'industrial_repair_tech')!;
    expect(
      calculatePartTimePay(makeState({ skills: { craft: 3 } }), repairJob, config),
    ).toBe(Math.round(4600 * (1 + 3 * 0.32)));
  });

  it('无 scaling 的零门槛兼职固定返回 basePay', () => {
    const helper = parttime.find((p) => p.id === 'night_helper')!;
    expect(calculatePartTimePay(makeState(), helper, config)).toBe(helper.basePay);
  });
});

describe('performPartTimeJob 执行与事件结算', () => {
  it('正常结算现金、精力、体力、压力、次数，并在命中事件时写入奖励与 flag', () => {
    const initial = makeState({
      cash: 5000,
      energy: 3,
      stamina: 80,
      stress: 20,
      skills: { coding: 2 },
    });

    // rng 0.01 命中第一条正面事件 code_clean_delivery (+2800, coding+1, flag freelance_dev_rep)
    const res = performPartTimeJob(initial, config, 'cbd_code_freelance', fixedRng([0.01]));
    expect(res.ok).toBe(true);

    const expectedPay = Math.round(5200 * (1 + 2 * 0.3));
    expect(res.state.partTimeCountThisTurn).toBe(1);
    expect(res.state.partTimeIncomeThisTurn).toBe(expectedPay + 2800);
    expect(res.state.cash).toBe(5000 + expectedPay + 2800);
    expect(res.state.stats.energy).toBe(2);
    expect(res.state.skills.coding).toBe(3);
    expect(res.state.flags).toContain('freelance_dev_rep');
    expect(res.state.logs[0].text).toContain('外包写代码接单');
  });

  it('风险事件命中时正确累计 heatDelta 与 stressDelta', () => {
    const initial = makeState({
      heat: 10,
      stress: 20,
      skills: { negotiation: 1 },
    });

    // 第一个事件概率 0.24 不中 (0.5)，第二个事件概率 0.16 命中 (0.05) -> dock_gray_crate (+3 heat, +3 stress)
    const res = performPartTimeJob(
      initial,
      config,
      'dock_cargo_broker',
      fixedRng([0.5, 0.05]),
    );
    expect(res.ok).toBe(true);
    expect(res.state.stats.heat).toBe(13);
    expect(res.state.stats.stress).toBe(20 + 4 + 3);
  });

  it('减压类新兼职（体育场陪练助教）正确降低压力并限制单季最多 2 次', () => {
    const s0 = makeState({
      energy: 3,
      stress: 30,
      skills: { combat: 1 },
    });

    const r1 = performPartTimeJob(s0, config, 'stadium_sparring_coach', fixedRng([0.99, 0.99]));
    expect(r1.ok).toBe(true);
    expect(r1.state.stats.stress).toBe(26);

    const r2 = performPartTimeJob(r1.state, config, 'stadium_sparring_coach', fixedRng([0.99, 0.99]));
    expect(r2.ok).toBe(true);
    expect(r2.state.partTimeCountThisTurn).toBe(2);

    const r3 = performPartTimeJob(r2.state, config, 'stadium_sparring_coach', fixedRng([0.99, 0.99]));
    expect(r3.ok).toBe(false);
    expect(r3.message).toContain('2/2');
  });

  it('非经营/行动阶段或不存在的岗位返回失败且不篡改状态', () => {
    const summaryState = makeState({ phase: 'summary', skills: { finance: 1 } });
    const badPhase = performPartTimeJob(summaryState, config, 'cbd_bookkeeper', fixedRng([0.99]));
    expect(badPhase.ok).toBe(false);
    expect(badPhase.state).toBe(summaryState);

    const okState = makeState();
    const missing = performPartTimeJob(okState, config, 'nonexistent_job', fixedRng([0.99]));
    expect(missing.ok).toBe(false);
    expect(missing.state).toBe(okState);
  });
});

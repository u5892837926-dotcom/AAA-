import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { GameConfigBundle, InteriorDef, RoadNetworkDef } from '../types/game';
import {
  ABSURD_CONFRONTATION_OPTIONS,
  ABSURD_CONFRONTATION_SPECS,
  ABSURD_SUCCESS_RATE_MAX,
  ABSURD_SUCCESS_RATE_MIN,
  applyConfrontationChoice,
  buildRoundChoices,
  createConfrontationSession,
  getConfrontationAbsurdSuccessRate,
  LEAKY_MOUTH_ABSURD_PENALTY,
  PLAY_DUMB_ABSURD_BONUS,
} from './confrontationEngine';
import { createNewGame } from './gameLoop';
import { createRng } from './rng';

function loadFullDiskConfig(): GameConfigBundle {
  const dataDir = path.resolve(process.cwd(), 'public/data');
  const read = <T>(file: string): T =>
    JSON.parse(fs.readFileSync(path.join(dataDir, file), 'utf8')) as T;

  return {
    origins: read('origins.json'),
    talents: read('talents.json'),
    skills: read('skills.json'),
    routes: read('routes.json'),
    trends: read('trends.json'),
    npcs: read('npcs.json'),
    events: read('events.json'),
    endings: read('endings.json'),
    locations: read('locations.json'),
    parttime: read('parttime.json'),
    stress: read('stress.json'),
    items: read('items.json'),
    careers: read('careers.json'),
    interiors: read<InteriorDef[]>('interiors.json'),
    roads: {
      business: read<RoadNetworkDef>('roads_business.json'),
      living: read<RoadNetworkDef>('roads_living.json'),
    },
  };
}

describe('Confrontation absurd choice pool & 「卡了。」 regression assertions', () => {
  const config = loadFullDiskConfig();

  it('抽象选项池首条必须严格为原样「卡了。」且保留旧抽象项并包含全部 6 条新增抽象文案', () => {
    expect(ABSURD_CONFRONTATION_OPTIONS.length).toBe(7);

    // 首条必须严格原样「卡了。」（两字+句号，不扩写）
    expect(ABSURD_CONFRONTATION_OPTIONS[0].tacticId).toBe('kale');
    expect(ABSURD_CONFRONTATION_OPTIONS[0].tag).toBe('[抽象]');
    expect(ABSURD_CONFRONTATION_OPTIONS[0].label).toBe('卡了。');

    const labels = ABSURD_CONFRONTATION_OPTIONS.map((o) => o.label);
    expect(labels).toContain('卡了。');
    expect(labels).toContain('加载中，请稍候……');
    expect(labels).toContain('我在直播整活，家人们给警官点点关注。');
    expect(labels).toContain('这是行为艺术，作品名叫《可疑的人》。');
    expect(labels).toContain('你先别急，我切换一下输入法。');
    expect(labels).toContain('你是不是也卡了？要不咱俩一起重启。');
    // 保留旧的元宇宙盲测抽象选项
    expect(labels.some((l) => l.includes('元宇宙线下防扒盲测'))).toBe(true);
  });

  it('对峙首轮必出「卡了。」，每轮均保留抽象槽，连续 7 轮覆盖全部 7 条且第 8/15 轮周期回归「卡了。」', () => {
    const state = createNewGame(config, 'urban_village_youth', ['number_sense'], 'normal', 2026);
    const stressed = { ...state, stats: { ...state.stats, stress: 60 } };

    const session = createConfrontationSession(
      stressed,
      config,
      { contextKind: 'patrol_stop', locationId: 'commercial_street', baseSuspicion: 50 },
      createRng(42),
    );

    // 第 1 轮必须包含 tacticId==='kale' && label==='卡了。' 且不被高压力抑郁症诊断书挤掉
    expect(session.choices.some((c) => c.tacticId === 'kale' && c.label === '卡了。')).toBe(true);
    expect(session.choices.some((c) => c.tacticId === 'depression_cert')).toBe(true);
    expect(session.choices.length).toBe(4);

    // 连续 15 轮：每轮都有且仅有 1 个抽象槽；第 1~7 轮覆盖全部 7 条；第 8 轮、第 15 轮回归 kale
    const firstCycleLabels = new Set<string>();
    const secondCycleLabels = new Set<string>();
    for (let r = 1; r <= 15; r += 1) {
      const roundChoices = buildRoundChoices({ ...session, round: r }, stressed, config);
      const absurdChoices = roundChoices.filter((c) => c.tag === '[抽象]');
      expect(absurdChoices.length).toBe(1);

      const picked = absurdChoices[0];
      if (r <= 7) firstCycleLabels.add(picked.label);
      if (r >= 8 && r <= 14) secondCycleLabels.add(picked.label);
      if (r === 1 || r === 8 || r === 15) {
        expect(picked.tacticId).toBe('kale');
        expect(picked.label).toBe('卡了。');
      }
    }
    expect(firstCycleLabels.size).toBe(ABSURD_CONFRONTATION_OPTIONS.length);
    expect(secondCycleLabels.size).toBe(ABSURD_CONFRONTATION_OPTIONS.length);
  });

  it('「卡了。」定稿数值：base 0.26，成功怀疑 -32 / 脱身 +62，失败怀疑 +24 / 脱身 +4', () => {
    const state = createNewGame(config, 'urban_village_youth', ['number_sense'], 'normal', 777);
    const session = createConfrontationSession(
      state,
      config,
      { contextKind: 'thief_caught', locationId: 'commercial_street', baseSuspicion: 50 },
      createRng(7),
    );

    const kaleSpec = ABSURD_CONFRONTATION_SPECS.find((s) => s.tacticId === 'kale')!;
    const classicSpec = ABSURD_CONFRONTATION_SPECS.find((s) => s.tacticId === 'absurd')!;
    expect(kaleSpec.baseRate).toBe(0.26);
    expect(kaleSpec.baseRate).toBeLessThan(classicSpec.baseRate);

    // 强制成功
    const winRes = applyConfrontationChoice(session, 'kale', state, config, {
      next: () => 0.01,
      range: (a) => a,
      int: (a) => a,
      pickWeighted: (x) => x[0] ?? null,
    });
    expect(winRes.session.suspicion).toBe(session.suspicion - 32);
    expect(winRes.session.escapeProgress).toBe(session.escapeProgress + 62);
    expect(winRes.session.speakerLine).toContain('卡了？卡什么了？');

    // 强制失败
    const loseRes = applyConfrontationChoice(session, 'kale', state, config, {
      next: () => 0.99,
      range: (a) => a,
      int: (a) => a,
      pickWeighted: (x) => x[0] ?? null,
    });
    expect(loseRes.session.suspicion).toBe(session.suspicion + 24);
    expect(loseRes.session.escapeProgress).toBe(session.escapeProgress + 4);
    expect(loseRes.session.speakerLine).toContain('卡进派出所');
  });

  it('天赋修正与钳制生效：play_dumb +0.12、leaky_mouth -0.12，最终成功率钳制在 [0.10, 0.65] 且仅作用于抽象选项', () => {
    expect(PLAY_DUMB_ABSURD_BONUS).toBe(0.12);
    expect(LEAKY_MOUTH_ABSURD_PENALTY).toBe(-0.12);
    expect(ABSURD_SUCCESS_RATE_MIN).toBe(0.1);
    expect(ABSURD_SUCCESS_RATE_MAX).toBe(0.65);

    const raw = createNewGame(config, 'urban_village_youth', [], 'normal', 100);
    const neutralState = {
      ...raw,
      stats: { ...raw.stats, luck: 45, intelligence: 45, charm: 45 },
    };
    const playDumbState = { ...neutralState, talentIds: ['play_dumb'] };
    const leakyMouthState = { ...neutralState, talentIds: ['leaky_mouth'] };

    // 基准属性 45 下 kale 精确命中 base 0.26 及 ±0.12 修正
    const baseRate = getConfrontationAbsurdSuccessRate('kale', neutralState, config);
    const boostedRate = getConfrontationAbsurdSuccessRate('kale', playDumbState, config);
    const penalizedRate = getConfrontationAbsurdSuccessRate('kale', leakyMouthState, config);

    expect(baseRate).toBeCloseTo(0.26, 5);
    expect(boostedRate).toBeCloseTo(0.38, 5);
    expect(penalizedRate).toBeCloseTo(0.14, 5);
    expect(boostedRate - baseRate).toBeCloseTo(PLAY_DUMB_ABSURD_BONUS, 5);
    expect(penalizedRate - baseRate).toBeCloseTo(LEAKY_MOUTH_ABSURD_PENALTY, 5);

    // 极端属性下所有 7 条抽象项严格钳制在 [0.10, 0.65]
    const lowExtreme = {
      ...leakyMouthState,
      stats: { ...raw.stats, luck: 0, intelligence: 0, charm: 0 },
    };
    const highExtreme = {
      ...playDumbState,
      stats: { ...raw.stats, luck: 100, intelligence: 100, charm: 100 },
    };
    for (const spec of ABSURD_CONFRONTATION_SPECS) {
      expect(getConfrontationAbsurdSuccessRate(spec.tacticId, lowExtreme, config)).toBe(0.1);
      expect(getConfrontationAbsurdSuccessRate(spec.tacticId, highExtreme, config)).toBe(0.65);
    }

    // 非抽象战术（如 play_dumb 装傻选项）不受抽象天赋修正影响
    const session = createConfrontationSession(
      neutralState,
      config,
      { contextKind: 'patrol_stop', locationId: 'commercial_street', baseSuspicion: 50 },
      createRng(9),
    );
    const borderRng = {
      next: () => 0.44, // play_dumb 非抽象基准在 charm=45/disg=0 时恰好 0.45，0.44 应恒成功
      range: (a: number) => a,
      int: (a: number) => a,
      pickWeighted: <T>(x: T[]) => x[0] ?? null,
    };
    const resNormal = applyConfrontationChoice(session, 'play_dumb', neutralState, config, borderRng);
    const resLeaky = applyConfrontationChoice(session, 'play_dumb', leakyMouthState, config, borderRng);
    expect(resNormal.session.suspicion).toBe(session.suspicion - 10);
    expect(resLeaky.session.suspicion).toBe(session.suspicion - 10);
  });
});

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { GameConfigBundle, InteriorDef, RoadNetworkDef } from '../types/game';
import {
  ABSURD_CONFRONTATION_OPTIONS,
  ABSURD_CONFRONTATION_SPECS,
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

  it('对峙首回合稳定出现「卡了。」，跨回合轮换可覆盖全部 7 条抽象选项且不被抑郁症诊断书挤掉', () => {
    const state = createNewGame(config, 'urban_village_youth', ['number_sense'], 'normal', 2026);
    const stressed = { ...state, stats: { ...state.stats, stress: 60 } };

    const session = createConfrontationSession(
      stressed,
      config,
      { contextKind: 'patrol_stop', locationId: 'commercial_street', baseSuspicion: 50 },
      createRng(42),
    );

    // 首回合同时包含「卡了。」与高压力专属「抑郁症诊断书」
    expect(session.choices.some((c) => c.label === '卡了。')).toBe(true);
    expect(session.choices.some((c) => c.tacticId === 'depression_cert')).toBe(true);
    expect(session.choices.length).toBe(4);

    // 跨回合轮换能覆盖池内所有 7 个抽象选项
    const seenAbsurd = new Set<string>();
    for (let r = 1; r <= 7; r += 1) {
      const roundChoices = buildRoundChoices({ ...session, round: r }, state, config);
      for (const c of roundChoices) {
        if (c.tag === '[抽象]') {
          seenAbsurd.add(c.label);
        }
      }
    }
    expect(seenAbsurd.size).toBe(ABSURD_CONFRONTATION_OPTIONS.length);
  });

  it('「卡了。」低胜率高节目效果：成功嫌疑大降且脱身大幅提升，失败嫌疑显著上升', () => {
    const state = createNewGame(config, 'urban_village_youth', ['number_sense'], 'normal', 777);
    const session = createConfrontationSession(
      state,
      config,
      { contextKind: 'thief_caught', locationId: 'commercial_street', baseSuspicion: 50 },
      createRng(7),
    );

    const kaleSpec = ABSURD_CONFRONTATION_SPECS.find((s) => s.tacticId === 'kale')!;
    const classicSpec = ABSURD_CONFRONTATION_SPECS.find((s) => s.tacticId === 'absurd')!;
    expect(kaleSpec.baseRate).toBeLessThan(classicSpec.baseRate);

    // 强制成功
    const winRes = applyConfrontationChoice(session, 'kale', state, config, {
      next: () => 0.01,
      range: (a) => a,
      int: (a) => a,
      pickWeighted: (x) => x[0] ?? null,
    });
    expect(winRes.session.suspicion).toBe(session.suspicion - 24);
    expect(winRes.session.escapeProgress).toBe(session.escapeProgress + 52);
    expect(winRes.session.speakerLine).toContain('卡了？卡什么了？');

    // 强制失败
    const loseRes = applyConfrontationChoice(session, 'kale', state, config, {
      next: () => 0.99,
      range: (a) => a,
      int: (a) => a,
      pickWeighted: (x) => x[0] ?? null,
    });
    expect(loseRes.session.suspicion).toBe(session.suspicion + 22);
    expect(loseRes.session.escapeProgress).toBe(session.escapeProgress + 8);
    expect(loseRes.session.speakerLine).toContain('卡进派出所');
  });

  it('天赋修正生效：「装傻充愣 (play_dumb)」加成、「漏风大嘴巴 (leaky_mouth)」减成', () => {
    const baseState = createNewGame(config, 'urban_village_youth', [], 'normal', 100);
    const playDumbState = { ...baseState, talentIds: ['play_dumb'] };
    const leakyMouthState = { ...baseState, talentIds: ['leaky_mouth'] };

    const baseRate = getConfrontationAbsurdSuccessRate('kale', baseState, config);
    const boostedRate = getConfrontationAbsurdSuccessRate('kale', playDumbState, config);
    const penalizedRate = getConfrontationAbsurdSuccessRate('kale', leakyMouthState, config);

    expect(boostedRate - baseRate).toBeCloseTo(PLAY_DUMB_ABSURD_BONUS, 5);
    expect(penalizedRate - baseRate).toBeCloseTo(LEAKY_MOUTH_ABSURD_PENALTY, 5);
    expect(boostedRate).toBeGreaterThan(baseRate);
    expect(penalizedRate).toBeLessThan(baseRate);
  });
});

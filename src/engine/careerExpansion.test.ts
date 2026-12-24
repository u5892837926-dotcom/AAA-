import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { CareerId, CareerState, GameConfigBundle } from '../types/game';
import { validateConfigIntegrity } from './dataLoader';
import { createNewGame } from './gameLoop';
import { migrateCareerState, unlockCareer } from './careerEngine';
import { settleMinigameOutcome, validateMinigameLaunch } from './minigameEngine';
import { createRng } from './rng';

function loadDiskConfig(): GameConfigBundle {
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
  };
}

function freshState(config: GameConfigBundle) {
  const state = createNewGame(
    config,
    'urban_village_youth',
    ['number_sense', 'night_owl', 'impulse_spending'],
    'normal',
    4242,
  );
  state.cash = 20000;
  state.stats.energy = 6;
  return state;
}

describe('职业扩充（tutor / driver / mixologist / bouncer / night_cook）', () => {
  const config = loadDiskConfig();

  it('9 个职业的配置交叉引用无错误，5 个新职业都挂到了对应地点', () => {
    expect(validateConfigIntegrity(config)).toEqual([]);
    expect(config.careers.length).toBe(9);
    const ids = config.careers.map((c) => c.id);
    for (const id of ['tutor', 'driver', 'mixologist', 'bouncer', 'night_cook']) {
      expect(ids).toContain(id);
    }
  });

  it('家教老师：智力 < 55 应聘失败，达标后解锁并自动激活，可开启 home_tutor 小游戏', () => {
    let state = freshState(config);
    state.stats.intelligence = 40;
    const fail = unlockCareer(state, config, 'tutor', 'university_town');
    expect(fail.ok).toBe(false);

    state.stats.intelligence = 70;
    const ok = unlockCareer(state, config, 'tutor', 'university_town');
    expect(ok.ok).toBe(true);
    state = ok.state;
    expect(state.careerState?.activeCareer).toBe('tutor');

    const v = validateMinigameLaunch(state, config, {
      minigameId: 'home_tutor',
      locationId: 'university_town',
      careerId: 'tutor',
    });
    expect(v.ok).toBe(true);
  });

  it('代驾 / 调酒师 / 会所安保 / 夜市帮厨 的解锁门槛生效', () => {
    let state = freshState(config);

    // 代驾需驾驶 Lv.1
    expect(unlockCareer(state, config, 'driver', 'bar').ok).toBe(false);
    state.skills.driving = 1;
    const driverOk = unlockCareer(state, config, 'driver', 'bar');
    expect(driverOk.ok).toBe(true);
    state = driverOk.state;

    // 调酒师需手艺 Lv.1
    expect(unlockCareer(state, config, 'mixologist', 'bar').ok).toBe(false);
    state.skills.craft = 1;
    expect(unlockCareer(state, config, 'mixologist', 'bar').ok).toBe(true);

    // 夜市帮厨零门槛
    expect(unlockCareer(state, config, 'night_cook', 'night_market').ok).toBe(true);

    // 会所安保需体魄 ≥ 12
    state.stats.physique = 8;
    expect(unlockCareer(state, config, 'bouncer', 'club').ok).toBe(false);
    state.stats.physique = 20;
    expect(unlockCareer(state, config, 'bouncer', 'club').ok).toBe(true);
  });

  it('新职业小游戏结算：进账、职业经验与口碑都按既有口径落账', () => {
    let state = freshState(config);
    state.stats.intelligence = 70;
    state = unlockCareer(state, config, 'tutor', 'university_town').state;

    const cashBefore = state.cash;
    const res = settleMinigameOutcome(
      state,
      config,
      { minigameId: 'home_tutor', locationId: 'university_town', careerId: 'tutor' },
      { score: 90 },
      createRng(7),
    );
    expect(res.ok).toBe(true);
    expect(res.state.cash).toBeGreaterThan(cashBefore);
    expect(res.report.cashDelta).toBeGreaterThan(0);
    expect(res.report.xpGained).toBeGreaterThan(0);
    expect(res.state.careerState?.careers.tutor.xp).toBeGreaterThan(0);
  });

  it('旧存档缺少新职业槽位时，migrateCareerState 会补齐且不丢原进度', () => {
    const legacy = {
      activeCareer: 'thief' as CareerId | null,
      careers: {
        thief: { unlocked: true, level: 2, xp: 10 },
        security: { unlocked: false, level: 1, xp: 0 },
        delivery: { unlocked: false, level: 1, xp: 0 },
        cleaner: { unlocked: false, level: 1, xp: 0 },
      },
      theftAlertByZone: {},
      detainedThisTurn: false,
    } as unknown as CareerState;

    const migrated = migrateCareerState(legacy);
    expect(migrated.careers.thief).toEqual({ unlocked: true, level: 2, xp: 10 });
    expect(migrated.careers.tutor).toEqual({ unlocked: false, level: 1, xp: 0 });
    expect(migrated.careers.night_cook).toEqual({ unlocked: false, level: 1, xp: 0 });
  });
});

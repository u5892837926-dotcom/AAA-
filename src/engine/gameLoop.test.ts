import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { GameConfigBundle } from '../types/game';
import { validateConfigIntegrity } from './dataLoader';
import {
  advanceToEventPhase,
  createNewGame,
  getRngFromState,
  moveToLocation,
  proceedToActionPhase,
  startNextQuarter,
  switchActiveMap,
} from './gameLoop';
import {
  hireBusinessStaff,
  openBusinessBranch,
  startBusinessRoute,
} from './businessEngine';
import { performQuarterlyAction } from './actionEngine';
import { checkChoiceRequirement, resolveEventChoice } from './eventEngine';
import { getAgeAndQuarter, getHeatTier, getReputationTier } from './formatters';
import { executeNpcInteraction, getNpcDialogueState } from './npcEngine';
import { checkPartTimeRequirements, performPartTimeJob } from './parttimeEngine';
import {
  collectStreetTrash,
  executeDeliveryWork,
  executeSecurityPatrol,
  executeThiefAction,
  switchActiveCareer,
  unlockCareer,
} from './careerEngine';
import {
  bankDeposit,
  buyShopItem,
  getInventoryCapacity,
  getUsedInventorySlots,
  hasInventoryItem,
  sellInventoryCategories,
  settleInventoryForQuarter,
  useInventoryItem,
} from './inventoryEngine';
import { launderFundsToLegalBusiness } from './specialEngine';
import { migrateSaveState } from './storage';
import {
  applyStressDelta,
  getEffectiveEnergyMax,
  getEffectiveStressModifiers,
  getSpecialServiceRiskPreview,
} from './stressEngine';
import { isHealthyRetirement } from './endingEngine';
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

const deterministicWinRng = {
  next: () => 0.01,
  range: (min: number) => min,
  int: (min: number) => min,
  pickWeighted: <T,>(items: T[]) => items[0] ?? null,
};

describe('搞钱人生 v4 核心引擎与全系统验证', () => {
  const config = loadDiskConfig();

  it('所有外部 JSON 配置（双地图 20 地点、4 职业、18 道具、6 兼职、11 技能）交叉引用无错误', () => {
    const errs = validateConfigIntegrity(config);
    expect(errs).toEqual([]);
    expect(config.origins.length).toBe(16);
    expect(config.skills.length).toBe(11);
    expect(config.locations.length).toBe(20);
    expect(config.locations.filter((l) => l.mapId === 'business').length).toBe(12);
    expect(config.locations.filter((l) => l.mapId === 'living').length).toBe(8);
    expect(config.careers.length).toBe(4);
    expect(config.items.length).toBe(43);
  });

  it('混合式声望与热度档位映射正确', () => {
    expect(getHeatTier(5).label).toBe('风平浪静');
    expect(getHeatTier(45).label).toBe('风声渐紧');
    expect(getHeatTier(70).label).toBe('警方盯梢');
    expect(getHeatTier(100).label).toBe('全城通缉');

    expect(getReputationTier(-70).label).toBe('过街老鼠');
    expect(getReputationTier(0).label).toBe('籍籍无名');
    expect(getReputationTier(65).label).toBe('商界新锐');
  });

  it('季度时间轴准确覆盖 18岁Q1 到 59岁Q4 共 168 季度', () => {
    expect(getAgeAndQuarter(1).label).toBe('18岁 Q1');
    expect(getAgeAndQuarter(4).label).toBe('18岁 Q4');
    expect(getAgeAndQuarter(168).label).toBe('59岁 Q4');
    expect(getAgeAndQuarter(169).label).toBe('60岁 · 退休结算');
  });

  it('双地图出身点对应正确，且各自记住小人坐标', () => {
    const heir = createNewGame(config, 'demolition_heir', ['number_sense', 'born_gambler', 'impulse_spending'], 'normal', 101);
    expect(heir.activeMapId).toBe('living');
    expect(heir.currentLocationId).toBe('upscale_residence');

    const worker = createNewGame(config, 'migrant_worker', ['night_owl', 'thick_skin', 'bad_sense_of_direction'], 'normal', 102);
    expect(worker.activeMapId).toBe('living');
    expect(worker.currentLocationId).toBe('low_residence');

    let switched = moveToLocation(worker, 'delivery_hub', 'living');
    switched = switchActiveMap(switched, 'business');
    expect(switched.activeMapId).toBe('business');
    expect(switched.currentLocationId).toBe('urban_village');
    switched = moveToLocation(switched, 'cbd_office', 'business');
    switched = switchActiveMap(switched, 'living');
    expect(switched.currentLocationId).toBe('delivery_hub');
  });

  it('可完整推演 168 季度至 60 岁退休结算且永不死锁', () => {
    let state = createNewGame(
      config,
      'urban_village_youth',
      ['number_sense', 'night_owl', 'impulse_spending'],
      'normal',
      123456,
    );

    const startRes = startBusinessRoute(state, config, 'stall_snack');
    expect(startRes.ok).toBe(true);
    state = startRes.state;

    state = proceedToActionPhase(state, config, getRngFromState(state));
    const actRes = performQuarterlyAction(
      state,
      config,
      'study_skill',
      getRngFromState(state),
      'cooking',
    );
    expect(actRes.ok).toBe(true);
    state = actRes.state;

    state = advanceToEventPhase(state, config, getRngFromState(state), {
      autoAdvance: false,
    });
    expect(state.phase).toBe('event');

    let safetyCounter = 0;
    while (state.phase !== 'ended' && safetyCounter < 200) {
      safetyCounter += 1;

      if (state.phase === 'business') {
        if (state.cash > 60000 && state.businesses.length === 1) {
          const branchRes = openBusinessBranch(
            state,
            config,
            state.businesses[0].instanceId,
          );
          if (branchRes.ok) state = branchRes.state;
        }
        state = advanceToEventPhase(state, config, getRngFromState(state), {
          autoAdvance: true,
        });
      }

      if (state.phase === 'event' && state.currentEventId) {
        const evt = config.events.find((e) => e.id === state.currentEventId)!;
        const legalChoice =
          evt.choices.find((c) => checkChoiceRequirement(state, c).ok) ??
          evt.choices[evt.choices.length - 1];
        const res = resolveEventChoice(
          state,
          config,
          legalChoice.id,
          getRngFromState(state),
        );
        expect(res.ok).toBe(true);
        state = res.state;
      }

      if (state.phase === 'summary') {
        state = startNextQuarter(state, config, getRngFromState(state), true);
      }
    }

    expect(state.phase).toBe('ended');
    expect(state.endingId).toBeTruthy();
    expect(state.statsSummary.eventsResolved).toBeGreaterThan(0);
  });

  it('四大职业循环（老贼头拜师偷窃→销赃、保安站岗、外卖接单、保洁捡垃圾→垃圾场结算）正常运转', () => {
    let state = createNewGame(
      config,
      'urban_village_youth',
      ['number_sense', 'night_owl', 'impulse_spending'],
      'normal',
      777,
    );
    state.cash = 20000;
    state.stats.energy = 10;

    // 1. 拜师老贼头解锁小偷 -> 偷窃得手 -> 当铺销赃
    const thiefNpc = executeNpcInteraction(state, config, 'old_thief', 'apprentice_thief', createRng(1));
    expect(thiefNpc.ok).toBe(true);
    state = thiefNpc.state;
    expect(state.careerState?.activeCareer).toBe('thief');

    const heist = executeThiefAction(state, config, 'upscale_residence', deterministicWinRng);
    expect(heist.ok).toBe(true);
    state = heist.state;
    expect(hasInventoryItem(state, 'stolen_watch')).toBe(true);

    const cashBeforeFence = state.cash;
    const fence = sellInventoryCategories(state, config, ['loot', 'valuable'], 'fence');
    expect(fence.ok).toBe(true);
    state = fence.state;
    expect(state.cash).toBeGreaterThan(cashBeforeFence);
    expect(hasInventoryItem(state, 'stolen_watch')).toBe(false);

    // 2. 保安解锁与切换（与小偷互斥激活）
    const secUnlock = unlockCareer(state, config, 'security', 'low_residence');
    expect(secUnlock.ok).toBe(true);
    state = secUnlock.state;
    expect(state.careerState?.activeCareer).toBe('thief'); // 互斥未自动覆盖
    const secSwitch = switchActiveCareer(state, config, 'security');
    expect(secSwitch.ok).toBe(true);
    state = secSwitch.state;
    expect(state.careerState?.activeCareer).toBe('security');

    const patrol = executeSecurityPatrol(state, config, 'upscale_residence', createRng(2));
    expect(patrol.ok).toBe(true);
    state = patrol.state;

    // 3. 外卖员注册 + 买电动车 + 高档/低档派送
    const delUnlock = unlockCareer(state, config, 'delivery', 'delivery_hub');
    expect(delUnlock.ok).toBe(true);
    state = switchActiveCareer(delUnlock.state, config, 'delivery').state;
    state = buyShopItem(state, config, 'ebike_key').state;
    expect(state.inventoryState?.ebikeLevel).toBe(1);
    const delRun = executeDeliveryWork(state, config, 'upscale_residence', createRng(3));
    expect(delRun.ok).toBe(true);
    state = delRun.state;

    // 4. 保洁员激活前后收集垃圾校验 + 垃圾场回收结算
    expect(collectStreetTrash(state, config, state.streetTrashNodes![0].id).ok).toBe(false);
    const cleanUnlock = unlockCareer(state, config, 'cleaner', 'waste_yard');
    expect(cleanUnlock.ok).toBe(true);
    state = switchActiveCareer(cleanUnlock.state, config, 'cleaner').state;
    const nodeId = state.streetTrashNodes![0].id;
    const picked = collectStreetTrash(state, config, nodeId);
    expect(picked.ok).toBe(true);
    state = picked.state;
    const cashBeforeWaste = state.cash;
    const recycled = sellInventoryCategories(state, config, ['trash', 'valuable'], 'waste');
    expect(recycled.ok).toBe(true);
    expect(recycled.state.cash).toBeGreaterThan(cashBeforeWaste);
  });

  it('背包格子容量、银行存贷生息与冻结、香烟连续使用成瘾及戒烟生效', () => {
    let state = createNewGame(
      config,
      'urban_village_youth',
      ['photographic_memory', 'social_butterfly', 'impulse_spending'],
      'normal',
      2026,
    );
    state.cash = 30000;

    expect(getInventoryCapacity(state, config)).toBe(12);
    expect(getUsedInventorySlots(state, config)).toBe(3); // 钱包、手机、银行卡

    // 买扩容背包（+4格且不占格）
    state = buyShopItem(state, config, 'backpack_expand').state;
    expect(getInventoryCapacity(state, config)).toBe(16);

    // 买香烟连抽 3 次触发烟瘾 -> 不抽烟季结压力 +3 -> 医院戒烟治愈
    for (let i = 0; i < 3; i++) {
      state = buyShopItem(state, config, 'cigarette').state;
      state = useInventoryItem(state, config, 'cigarette').state;
    }
    expect(state.inventoryState?.nicotineAddicted).toBe(true);
    state.inventoryState!.smokedThisTurn = false;
    const stressBefore = state.stats.stress;
    state = settleInventoryForQuarter(state, config);
    expect(state.stats.stress).toBe(stressBefore + 3);

    state.phase = 'action';
    const quitRes = performQuarterlyAction(state, config, 'hospital_quit_smoke', createRng(5));
    expect(quitRes.ok).toBe(true);
    expect(quitRes.state.inventoryState?.nicotineAddicted).toBe(false);

    // 银行存款季度结息 + 高热度冻结
    let bankState = bankDeposit(quitRes.state, 10000).state;
    expect(bankState.inventoryState?.bankSavings).toBe(10000);
    bankState = settleInventoryForQuarter(bankState, config);
    expect(bankState.inventoryState?.bankSavings).toBe(10250);
    bankState.stats.heat = 85;
    bankState = settleInventoryForQuarter(bankState, config);
    expect(bankState.inventoryState?.bankFrozen).toBe(true);
  });

  it('压力系统分档 debuff、崩溃干预链可挽救、连续 2 季不治触发自杀结局', () => {
    let state = createNewGame(
      config,
      'urban_village_youth',
      ['photographic_memory', 'social_butterfly', 'impulse_spending'],
      'normal',
      2026,
    );

    state.stats.stress = 70;
    const anxiousMod = getEffectiveStressModifiers(state, config);
    expect(anxiousMod.id).toBe('anxious');
    expect(anxiousMod.staminaCostMultiplier).toBe(1.5);
    expect(getEffectiveEnergyMax(state, config)).toBe(2);

    state.cash = 20000;
    state.phase = 'action';
    const t1 = performQuarterlyAction(state, config, 'hospital_therapy', createRng(1));
    expect(t1.ok).toBe(true);
    t1.state.stats.stress = 75;
    t1.state.stats.energy = 3;
    const t2 = performQuarterlyAction(t1.state, config, 'hospital_therapy', createRng(2));
    expect(t2.ok).toBe(true);
    t2.state.stats.stress = 75;
    expect(getEffectiveStressModifiers(t2.state, config).debuffSuppressed).toBe(true);
    expect(getEffectiveEnergyMax(t2.state, config)).toBe(3);

    let crisisState = createNewGame(
      config,
      'small_town_grind',
      ['photographic_memory', 'number_sense', 'social_anxiety'],
      'normal',
      555,
    );
    crisisState.stats.stress = 99;
    crisisState.phase = 'action';
    crisisState = advanceToEventPhase(crisisState, config, createRng(10));
    expect(crisisState.currentEventId).toBe('evt_chain_breakdown_warning');

    const resStubborn1 = resolveEventChoice(crisisState, config, 'refuse_stubborn', createRng(11));
    expect(resStubborn1.ok).toBe(true);
    crisisState = startNextQuarter(resStubborn1.state, config, createRng(12), false);
    crisisState.stats.stress = 99;

    crisisState = advanceToEventPhase(crisisState, config, createRng(13), { autoAdvance: true });
    expect(crisisState.phase).toBe('ended');
    expect(crisisState.endingId).toBe('ending_suicide');
  });

  it('特殊项目感染率、旧存档迁移、洗白注资与兼职系统正常运作', () => {
    let state = createNewGame(
      config,
      'rich_second_gen',
      ['social_butterfly', 'born_gambler', 'impulse_spending'],
      'normal',
      888,
    );
    state.phase = 'action';
    state.cash = 100000;

    const p0 = getSpecialServiceRiskPreview(state, config, false);
    const p0Prot = getSpecialServiceRiskPreview(state, config, true);
    expect(p0Prot.stdChance).toBeCloseTo(p0.stdChance * 0.5, 5);

    state = performQuarterlyAction(state, config, 'club_special', createRng(42), { withProtection: false }).state;
    expect(getSpecialServiceRiskPreview(state, config, false).count).toBe(1);

    const zeroRng = { ...deterministicWinRng, next: () => 0 };
    const hivRes = performQuarterlyAction(state, config, 'club_special', zeroRng, { withProtection: false });
    expect(hivRes.state.endingId).toBe('ending_illness');

    // 洗白 + 兼职门槛 + 旧存档迁移
    let bizState = createNewGame(config, 'demolition_heir', ['number_sense', 'thick_skin', 'bad_sense_of_direction'], 'normal', 999);
    bizState.skills.cooking = 3;
    bizState.stats.heat = 60;
    bizState = startBusinessRoute(bizState, config, 'snack_shop').state;
    bizState = hireBusinessStaff(bizState, config, bizState.businesses[0].instanceId, 'normal', createRng(4)).state;
    const washRes = launderFundsToLegalBusiness(bizState, config, bizState.businesses[0].instanceId, 20000);
    expect(washRes.ok).toBe(true);

    const bartender = config.parttime.find((p) => p.id === 'bartender')!;
    expect(checkPartTimeRequirements(bizState, config, bartender).ok).toBe(false);
    bizState.skills.craft = 1;
    expect(performPartTimeJob(bizState, config, 'bartender', createRng(5)).ok).toBe(true);

    const legacy = createNewGame(config, 'migrant_worker', ['night_owl', 'thick_skin', 'impulse_spending'], 1);
    delete legacy.careerState;
    delete legacy.inventoryState;
    const migrated = migrateSaveState(legacy, config);
    expect(migrated.careerState?.activeCareer).toBeNull();
    expect(migrated.inventoryState?.items.length).toBe(3);
    expect(isHealthyRetirement(migrated)).toBe(true);

    // NPC 警察排查
    const copDlg = getNpcDialogueState(bizState, config, 'district_cop');
    expect(copDlg?.options.length).toBeGreaterThan(0);
    expect(applyStressDelta(bizState, config, -5).stats.stress).toBe(25);
  });
});

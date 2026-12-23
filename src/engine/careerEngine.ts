import type {
  CareerId,
  CareerProgress,
  CareerState,
  GameConfigBundle,
  GameState,
  TrashNode,
} from '../types/game';
import { clamp, formatMoney, getAgeAndQuarter } from './formatters';
import { addItemToInventory, hasInventoryItem } from './inventoryEngine';
import {
  getEffectiveSkillLevel,
  getEffectiveStat,
  getInventoryPassiveModifiers,
} from './itemModifiers';
import type { Rng } from './rng';
import { applyStressDelta, getEffectiveStressModifiers } from './stressEngine';
import { isRainyQuarter } from './visualMeta';

export const CAREER_IDS: CareerId[] = [
  'thief',
  'security',
  'delivery',
  'cleaner',
  'tutor',
  'driver',
  'mixologist',
  'bouncer',
  'night_cook',
];

function freshCareerSlots(): Record<CareerId, CareerProgress> {
  const out = {} as Record<CareerId, CareerProgress>;
  for (const id of CAREER_IDS) out[id] = { unlocked: false, level: 1, xp: 0 };
  return out;
}

export const DEFAULT_CAREER_STATE: CareerState = {
  activeCareer: null,
  careers: freshCareerSlots(),
  theftAlertByZone: {},
  detainedThisTurn: false,
};

/** 每个新档/旧档迁移都拿一份独立的职业状态，避免共享嵌套对象 */
export function freshCareerState(): CareerState {
  return {
    activeCareer: null,
    careers: freshCareerSlots(),
    theftAlertByZone: {},
    detainedThisTurn: false,
  };
}

function appendLog(
  state: GameState,
  kind: 'info' | 'income' | 'risk' | 'event' | 'ending',
  text: string,
): GameState {
  const { label } = getAgeAndQuarter(state.turn, state.maxTurns);
  return {
    ...state,
    logs: [
      {
        id: `log_${state.turn}_${state.logs.length}_${Math.random().toString(36).slice(2, 6)}`,
        turn: state.turn,
        ageLabel: label,
        phase: state.phase,
        kind,
        text,
      },
      ...state.logs,
    ].slice(0, 140),
  };
}

/** 兼容旧存档：补齐后加的职业槽位，避免 cs.careers[新职业] 取到 undefined */
export function migrateCareerState(base: CareerState): CareerState {
  let changed = false;
  const careers = { ...base.careers };
  for (const id of CAREER_IDS) {
    if (!careers[id]) {
      careers[id] = { unlocked: false, level: 1, xp: 0 };
      changed = true;
    }
  }
  return changed ? { ...base, careers } : base;
}

export function getCareerState(state: GameState): CareerState {
  const base = state.careerState;
  return base ? migrateCareerState(base) : freshCareerState();
}

export function addCareerXp(cs: CareerState, careerId: CareerId, xpGain: number): CareerState {
  const cur = cs.careers[careerId];
  let xp = cur.xp + xpGain;
  let level = cur.level;
  while (xp >= 100 && level < 10) {
    xp -= 100;
    level += 1;
  }
  return {
    ...cs,
    careers: {
      ...cs.careers,
      [careerId]: { ...cur, xp, level },
    },
  };
}

export function unlockCareer(
  state: GameState,
  config: GameConfigBundle,
  careerId: CareerId,
  locationId: string,
): { ok: boolean; message: string; state: GameState } {
  const def = config.careers.find((c) => c.id === careerId);
  if (!def) return { ok: false, message: '职业不存在', state };
  if (!def.unlockLocations.includes(locationId)) {
    return { ok: false, message: `需前往 ${def.unlockLocations.join('/')} 解锁`, state };
  }

  const cs = getCareerState(state);
  if (cs.careers[careerId].unlocked) {
    return { ok: false, message: `已掌握「${def.name}」职业资格`, state };
  }
  if (careerId === 'security' && locationId === 'upscale_residence' && getEffectiveStat(state, config, 'physique') < 12) {
    return { ok: false, message: '高档居民区物业要求体魄 ≥ 12，可先去低档居民区应聘或健身/配装备', state };
  }
  if (careerId === 'bouncer' && getEffectiveStat(state, config, 'physique') < 12) {
    return { ok: false, message: '会所安保要求体魄 ≥ 12，可先去健身或配装备', state };
  }
  if (careerId === 'tutor' && getEffectiveStat(state, config, 'intelligence') < 55) {
    return { ok: false, message: '家教老师要求智力 ≥ 55，可去培训中心进修', state };
  }
  if (careerId === 'driver' && getEffectiveSkillLevel(state, config, 'driving') < 1) {
    return { ok: false, message: '代驾司机需要驾驶 Lv.1 以上', state };
  }
  if (careerId === 'mixologist' && getEffectiveSkillLevel(state, config, 'craft') < 1) {
    return { ok: false, message: '夜场调酒师需要手艺 Lv.1 以上', state };
  }
  if (state.cash < def.unlockCost) {
    return { ok: false, message: `费用不足（需 ${formatMoney(def.unlockCost)}）`, state };
  }

  const shouldAutoActivate =
    !cs.activeCareer || !(def.exclusiveWith ?? []).includes(cs.activeCareer);

  let next: GameState = {
    ...state,
    cash: state.cash - def.unlockCost,
    careerState: {
      ...cs,
      activeCareer: shouldAutoActivate ? careerId : cs.activeCareer,
      careers: {
        ...cs.careers,
        [careerId]: { ...cs.careers[careerId], unlocked: true },
      },
    },
  };

  if (careerId === 'thief' && !next.flags.includes('thief_apprentice')) {
    next = { ...next, flags: [...next.flags, 'thief_apprentice'] };
  }
  next = appendLog(
    next,
    careerId === 'thief' ? 'risk' : 'info',
    `解锁新职业「${def.name}」${def.unlockCost > 0 ? `（花费 ${formatMoney(def.unlockCost)}）` : ''}！${shouldAutoActivate ? '已设为当前激活职业。' : ''}`,
  );
  return { ok: true, message: `成功解锁职业「${def.name}」`, state: next };
}

export function switchActiveCareer(
  state: GameState,
  config: GameConfigBundle,
  careerId: CareerId,
): { ok: boolean; message: string; state: GameState } {
  const cs = getCareerState(state);
  const def = config.careers.find((c) => c.id === careerId);
  if (!def || !cs.careers[careerId].unlocked) {
    return { ok: false, message: '尚未解锁该职业资格', state };
  }
  if (cs.activeCareer === careerId) {
    return { ok: false, message: `当前已处于「${def.name}」状态`, state };
  }
  if (state.stats.energy < 1) {
    return { ok: false, message: '切换职业需要消耗 1 点精力 AP', state };
  }

  let next: GameState = {
    ...state,
    phase: state.phase === 'business' ? 'action' : state.phase,
    stats: { ...state.stats, energy: state.stats.energy - 1 },
    careerState: { ...cs, activeCareer: careerId },
  };
  next = appendLog(next, 'info', `切换当前激活职业为「${def.name}」（消耗 1 AP）。`);
  return { ok: true, message: `已激活职业：${def.name}`, state: next };
}

export function executeThiefAction(
  state: GameState,
  config: GameConfigBundle,
  targetLocationId: string,
  rng: Rng,
): { ok: boolean; message: string; state: GameState } {
  const cs = getCareerState(state);
  if (cs.activeCareer !== 'thief') {
    return { ok: false, message: '需先激活「神偷门徒」职业（城中村拜师老贼头解锁）', state };
  }
  if (state.stats.energy < 1) return { ok: false, message: '精力不足（需 1 AP）', state };

  const stage = getEffectiveStressModifiers(state, config);
  const stamCost = Math.ceil(10 * stage.staminaCostMultiplier);
  const isHighZone = targetLocationId === 'upscale_residence' || targetLocationId === 'commercial_street';
  const baseSuccess = isHighZone ? 0.44 : 0.64;
  const alertPenalty = (cs.theftAlertByZone[targetLocationId] ?? 0) * 0.004;
  const securityFamiliarity = cs.careers.security.unlocked ? 0.1 : 0; // 当过保安加成
  const lockpickBonus = hasInventoryItem(state, 'lockpick_set') ? 0.12 : 0;

  const rate = clamp(
    baseSuccess +
      getEffectiveSkillLevel(state, config, 'disguise') * 0.04 +
      getEffectiveSkillLevel(state, config, 'craft') * 0.03 +
      (getEffectiveStat(state, config, 'luck') - 50) * 0.003 +
      securityFamiliarity +
      lockpickBonus -
      alertPenalty,
    0.1,
    0.92,
  );

  let next: GameState = {
    ...state,
    phase: state.phase === 'business' ? 'action' : state.phase,
    stats: {
      ...state.stats,
      energy: state.stats.energy - 1,
      stamina: clamp(state.stats.stamina - stamCost, 0, state.stats.staminaMax),
    },
  };
  next = applyStressDelta(next, config, 4);

  const curAlert = cs.theftAlertByZone[targetLocationId] ?? 0;

  const invMods = getInventoryPassiveModifiers(state, config);
  const effectiveHeatDelta = Math.max(1, Math.round(4 * invMods.heatGainMultiplier));
  if (rng.next() < rate) {
    const lootId =
      targetLocationId === 'upscale_residence'
        ? 'stolen_watch'
        : targetLocationId === 'commercial_street'
          ? 'stolen_electronics'
          : 'stolen_cash_pouch';
    const addRes = addItemToInventory(next, config, lootId, 1);
    let updatedCs = addCareerXp(cs, 'thief', 28);
    updatedCs = {
      ...updatedCs,
      theftAlertByZone: {
        ...updatedCs.theftAlertByZone,
        [targetLocationId]: clamp(curAlert + 12, 0, 100),
      },
    };
    next = {
      ...addRes.state,
      careerState: updatedCs,
      stats: {
        ...addRes.state.stats,
        heat: clamp(addRes.state.stats.heat + effectiveHeatDelta, 0, 100),
      },
    };
    const lootNote = addRes.ok ? addRes.message : '背包已满，只仓促收了点散碎线索';
    next = appendLog(next, 'risk', `【潜行得手】在目标片区顺利摸走物件（${lootNote}），片区警戒上升，去当铺/黑市销赃！`);
    return { ok: true, message: `潜行得手：${lootNote}`, state: next };
  }

  // Failed heist
  const caught = rng.next() < (isHighZone ? 0.55 : 0.35);
  let nextCs = {
    ...cs,
    theftAlertByZone: {
      ...cs.theftAlertByZone,
      [targetLocationId]: clamp(curAlert + 18, 0, 100),
    },
  };
  next = applyStressDelta(next, config, 6);

  if (caught) {
    const fine = isHighZone ? 2500 : 1200;
    nextCs = { ...nextCs, detainedThisTurn: true };
    next = {
      ...next,
      cash: next.cash - fine,
      careerState: nextCs,
      stats: {
        ...next.stats,
        energy: 0,
        heat: clamp(next.stats.heat + 12, 0, 100),
        reputation: clamp(next.stats.reputation - 6, -100, 100),
      },
    };
    next = appendLog(next, 'risk', `【当场被擒】被巡逻保安按在墙角！罚款 ${formatMoney(fine)} 且扣留至季末（剩余 AP 清零）。`);
    return { ok: true, message: `失手被抓现行！罚款 ${formatMoney(fine)} 并被拘留`, state: next };
  }

  next = {
    ...next,
    careerState: nextCs,
    stats: {
      ...next.stats,
      heat: clamp(next.stats.heat + 7, 0, 100),
    },
  };
  next = appendLog(next, 'risk', '【潜行失手】差点触发警报，空手溜走，片区警戒度明显提高！');
  return { ok: true, message: '潜行未果空手撤离（热度 +7）', state: next };
}

export function executeSecurityPatrol(
  state: GameState,
  config: GameConfigBundle,
  locationId: string,
  rng: Rng,
): { ok: boolean; message: string; state: GameState } {
  const cs = getCareerState(state);
  if (cs.activeCareer !== 'security') {
    return { ok: false, message: '需先激活「物业保安」职业', state };
  }
  if (locationId === 'upscale_residence' && getEffectiveStat(state, config, 'physique') < 12) {
    return { ok: false, message: '高档小区站岗要求体魄 ≥ 12', state };
  }
  if (state.stats.energy < 1) return { ok: false, message: '精力不足（需 1 AP）', state };

  const stage = getEffectiveStressModifiers(state, config);
  const invMods = getInventoryPassiveModifiers(state, config);
  const stamCost = Math.ceil(10 * stage.staminaCostMultiplier);
  const isUpscale = locationId === 'upscale_residence';
  const basePay = isUpscale ? 6800 : 3600;
  const uniformBonus = hasInventoryItem(state, 'security_uniform') ? 1.15 : 1;
  const lvlMult = 1 + (cs.careers.security.level - 1) * 0.12;
  const pay = Math.round(basePay * uniformBonus * lvlMult * invMods.incomeMultiplier);

  let next: GameState = {
    ...state,
    phase: state.phase === 'business' ? 'action' : state.phase,
    cash: state.cash + pay,
    careerState: addCareerXp(cs, 'security', 25),
    stats: {
      ...state.stats,
      energy: state.stats.energy - 1,
      stamina: clamp(state.stats.stamina - stamCost, 0, state.stats.staminaMax),
      reputation: clamp(state.stats.reputation + 1, -100, 100),
    },
    statsSummary: {
      ...state.statsSummary,
      totalEarned: state.statsSummary.totalEarned + pay,
    },
  };
  next = applyStressDelta(next, config, 3);

  const thiefBonusCatch = cs.careers.thief.unlocked ? 0.2 : 0;
  const roll = rng.next();
  let note = '';
  if (roll < 0.25 + thiefBonusCatch) {
    next.cash += 1500;
    next.stats.reputation = clamp(next.stats.reputation + 4, -100, 100);
    note = '｜巡逻时顺手抓获一名可疑窃贼，物业发放见义勇为奖金 ¥1,500！';
  } else if (roll < 0.45 && !hasInventoryItem(state, 'security_uniform')) {
    next = applyStressDelta(next, config, 4);
    note = '｜遇上挑剔业主投诉门禁核验太慢，心里窝了点火。';
  } else if (roll < 0.58) {
    next.cash -= 500;
    note = '｜夜班站岗不小心打了个盹被巡查队长抓拍扣了 ¥500 绩效。';
  }

  next = appendLog(next, 'income', `在${isUpscale ? '高档' : '低档'}居民区保安巡逻领薪 ${formatMoney(pay)}${note}`);
  return { ok: true, message: `保安执勤进账 ${formatMoney(pay)}`, state: next };
}

export function executeDeliveryWork(
  state: GameState,
  config: GameConfigBundle,
  targetZone: 'low_residence' | 'upscale_residence',
  rng: Rng,
): { ok: boolean; message: string; state: GameState } {
  const cs = getCareerState(state);
  if (cs.activeCareer !== 'delivery') {
    return { ok: false, message: '需先在外卖站点激活「城市外卖员」职业', state };
  }
  if (state.stats.energy < 1) return { ok: false, message: '精力不足（需 1 AP）', state };

  const stage = getEffectiveStressModifiers(state, config);
  const invMods = getInventoryPassiveModifiers(state, config);
  const stamCost = Math.ceil(12 * stage.staminaCostMultiplier);
  const ebikeLvl = state.inventoryState?.ebikeLevel ?? (hasInventoryItem(state, 'ebike_key') ? 1 : 0);
  const ebikeMult = ebikeLvl >= 2 ? 1.65 : ebikeLvl === 1 ? 1.35 : 1;
  const driveMult = 1 + getEffectiveSkillLevel(state, config, 'driving') * 0.08;
  const lvlMult = 1 + (cs.careers.delivery.level - 1) * 0.1;

  const isUpscale = targetZone === 'upscale_residence';
  const basePay = isUpscale ? 4600 : 3200;
  const rainy = isRainyQuarter(state.seed, state.turn);
  const rainMult = rainy ? 1.18 : 1;
  const pay = Math.round(
    basePay * ebikeMult * driveMult * lvlMult * rainMult * invMods.incomeMultiplier,
  );

  let next: GameState = {
    ...state,
    phase: state.phase === 'business' ? 'action' : state.phase,
    cash: state.cash + pay,
    careerState: addCareerXp(cs, 'delivery', 25),
    stats: {
      ...state.stats,
      energy: state.stats.energy - 1,
      stamina: clamp(state.stats.stamina - stamCost, 0, state.stats.staminaMax),
    },
    statsSummary: {
      ...state.statsSummary,
      totalEarned: state.statsSummary.totalEarned + pay,
    },
  };
  next = applyStressDelta(next, config, isUpscale ? 5 : 3);

  const roll = rng.next();
  let note = '';
  if (isUpscale && roll < 0.24) {
    next.cash -= 900;
    next = applyStressDelta(next, config, 4);
    note = '｜高档区刷卡进楼耽误时间吃了个超时差评，扣款 ¥900。';
  } else if (roll < 0.28) {
    next.cash += 1800;
    note = '｜赶上下雨天爆单加高档住户打赏，多挣 ¥1,800！';
  } else if (roll > 0.92) {
    next.stats.stamina = clamp(next.stats.stamina - 14, 0, next.stats.staminaMax);
    note = '｜路口转弯滑倒刮伤了膝盖（体力 -14）。';
  }

  next = appendLog(next, 'income', `骑手派送【${isUpscale ? '高档区高价单' : '低档区走量单'}】进账 ${formatMoney(pay)}${note}`);
  return { ok: true, message: `外卖跑单进账 ${formatMoney(pay)}`, state: next };
}

export function generateStreetTrashNodes(rng: Rng): TrashNode[] {
  const candidates: Array<{ mapId: 'business' | 'living'; x: number; y: number }> = [
    { mapId: 'business', x: 35, y: 45 },
    { mapId: 'business', x: 68, y: 71 },
    { mapId: 'business', x: 36, y: 74 },
    { mapId: 'living', x: 36, y: 38 },
    { mapId: 'living', x: 64, y: 46 },
    { mapId: 'living', x: 48, y: 78 },
  ];

  return candidates.map((pos, idx) => {
    const r = rng.next();
    const itemId =
      r < 0.14
        ? 'found_old_phone'
        : r < 0.22
          ? 'found_jewelry'
          : r < 0.62
            ? 'trash_plastic'
            : 'trash_scrap';
    const label =
      itemId === 'found_old_phone'
        ? '旧手机'
        : itemId === 'found_jewelry'
          ? '亮闪物'
          : itemId === 'trash_plastic'
            ? '废瓶堆'
            : '废纸箱';
    return {
      id: `trash_${idx}_${rng.int(100, 999)}`,
      mapId: pos.mapId,
      x: pos.x,
      y: pos.y,
      itemId,
      label,
    };
  });
}

export function collectStreetTrash(
  state: GameState,
  config: GameConfigBundle,
  nodeId: string,
): { ok: boolean; message: string; state: GameState } {
  const cs = getCareerState(state);
  if (cs.activeCareer !== 'cleaner') {
    return { ok: false, message: '需激活「街区保洁员」职业才能收集街道垃圾', state };
  }
  const nodes = state.streetTrashNodes ?? [];
  const node = nodes.find((n) => n.id === nodeId);
  if (!node) return { ok: false, message: '这堆垃圾已经被清理过了', state };
  if (state.stats.stamina < 5) {
    return { ok: false, message: '体力过低，先休息再清理吧', state };
  }

  const addRes = addItemToInventory(state, config, node.itemId, 1);
  if (!addRes.ok) return addRes;

  let next: GameState = {
    ...addRes.state,
    streetTrashNodes: nodes.filter((n) => n.id !== nodeId),
    careerState: addCareerXp(cs, 'cleaner', 18),
    stats: {
      ...addRes.state.stats,
      stamina: clamp(addRes.state.stats.stamina - 4, 0, addRes.state.stats.staminaMax),
    },
  };
  next = appendLog(next, 'info', `清理街道收集到 ${addRes.message}（可带到生活区「垃圾场」统一结算）。`);
  return { ok: true, message: `已收集：${addRes.message}`, state: next };
}

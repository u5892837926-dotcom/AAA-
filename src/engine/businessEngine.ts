import type {
  BusinessInstance,
  GameConfigBundle,
  GameState,
  RouteDef,
  SkillKey,
} from '../types/game';
import { clamp, formatMoney, getAgeAndQuarter } from './formatters';
import {
  getEffectiveSkills,
  getEffectiveStat,
  getInventoryPassiveModifiers,
} from './itemModifiers';
import type { Rng } from './rng';
import { getDifficultyModifiers } from './settings';
import { getEffectiveStressModifiers } from './stressEngine';
import { getTalentModifiers } from './talentHelpers';
import { isRainyQuarter } from './visualMeta';
import { recordRouteIncome, recordRouteQuarter } from './routeLedger';
import { BLACK_TECH_FLAGS } from './blackTechEngine';

export interface ActionResult {
  ok: boolean;
  message: string;
  state: GameState;
}

function appendLog(
  state: GameState,
  kind: 'info' | 'income' | 'risk' | 'event' | 'ending',
  text: string,
): GameState {
  const { label } = getAgeAndQuarter(state.turn, state.maxTurns);
  const entry = {
    id: `log_${state.turn}_${state.logs.length}_${Math.random().toString(36).slice(2, 6)}`,
    turn: state.turn,
    ageLabel: label,
    phase: state.phase,
    kind,
    text,
  };
  return {
    ...state,
    logs: [entry, ...state.logs].slice(0, 120),
  };
}

export function canStartRoute(
  state: GameState,
  route: RouteDef,
  config?: GameConfigBundle,
): { ok: boolean; reason?: string } {
  if (state.cash < route.entryCost) {
    return { ok: false, reason: `启动资金不足（需 ${formatMoney(route.entryCost)}）` };
  }
  if (route.minReputation !== undefined && state.stats.reputation < route.minReputation) {
    return { ok: false, reason: '当前社会声望过低，无法切入该路线' };
  }
  if (route.maxHeat !== undefined && state.stats.heat > route.maxHeat) {
    return { ok: false, reason: '当前风声太紧，无法通过合规审核' };
  }
  const effectiveSkills = getEffectiveSkills(state, config);
  for (const [skillKey, minLvl] of Object.entries(route.skillRequirements)) {
    const current = effectiveSkills[skillKey as SkillKey] ?? 0;
    if (current < (minLvl ?? 0)) {
      return { ok: false, reason: `需要技能 ${skillKey} Lv.${minLvl}` };
    }
  }
  return { ok: true };
}

export function startBusinessRoute(
  state: GameState,
  config: GameConfigBundle,
  routeId: string,
): ActionResult {
  if (state.phase !== 'business') {
    return { ok: false, message: '仅可在经营阶段开拓新产业', state };
  }
  const route = config.routes.find((r) => r.id === routeId);
  if (!route) {
    return { ok: false, message: '未找到该赚钱路线配置', state };
  }
  const check = canStartRoute(state, route, config);
  if (!check.ok) {
    return { ok: false, message: check.reason ?? '条件不足', state };
  }

  const instance: BusinessInstance = {
    instanceId: `biz_${route.id}_${state.turn}_${state.businesses.length + 1}`,
    routeId: route.id,
    name: route.name,
    category: route.category,
    level: 1,
    branches: 1,
    staffCount: 0,
    eliteStaffCount: 0,
    loyalty: 75,
    moleRisk: route.category === 'illegal' ? 18 : route.category === 'gray' ? 10 : 4,
    wordOfMouth: 55,
    valuation: Math.max(route.valuationBase, Math.round(route.entryCost * 0.7)),
    launderedAmount: 0,
    lastQuarterRevenue: 0,
    lastQuarterCost: 0,
    lastQuarterNet: 0,
    suspendedQuarters: 0,
  };

  let next: GameState = {
    ...state,
    cash: state.cash - route.entryCost,
    businesses: [...state.businesses, instance],
  };
  next = appendLog(
    next,
    route.category === 'illegal' ? 'risk' : 'info',
    `新开产业「${route.name}」，投入本金 ${formatMoney(route.entryCost)}。`,
  );
  return { ok: true, message: `已开启「${route.name}」`, state: next };
}

// Preview and settlement both use base skill levels, unlike new business entry.
export function upgradeQuote(state: GameState, biz: BusinessInstance, target: RouteDef) {
  const cost = Math.max(2000, Math.round(target.entryCost - biz.valuation * 0.35));
  const missing = Object.entries(target.skillRequirements).flatMap(([key, level]) => {
    const current = state.skills[key as SkillKey] ?? 0;
    return current < (level ?? 0) ? [{ key, current, level }] : [];
  });
  return { cost, missing, shortfall: Math.max(0, cost - state.cash) };
}

export function upgradeBusinessRoute(
  state: GameState,
  config: GameConfigBundle,
  instanceId: string,
  targetRouteId: string,
): ActionResult {
  if (state.phase !== 'business') {
    return { ok: false, message: '仅可在经营阶段转型升级', state };
  }
  const idx = state.businesses.findIndex((b) => b.instanceId === instanceId);
  if (idx === -1) return { ok: false, message: '产业不存在', state };
  const currentBiz = state.businesses[idx];
  const currentRoute = config.routes.find((r) => r.id === currentBiz.routeId);
  const targetRoute = config.routes.find((r) => r.id === targetRouteId);
  if (!currentRoute || !targetRoute) {
    return { ok: false, message: '升级路线配置缺失', state };
  }
  if (!(currentRoute.upgradeToIds ?? []).includes(targetRouteId)) {
    return { ok: false, message: '该产业不支持直达此升级分支', state };
  }

  const { cost: upgradeCost, missing, shortfall } = upgradeQuote(state, currentBiz, targetRoute);
  if (missing.length) {
    const { key, level } = missing[0];
    return { ok: false, message: `技能不足：需 ${key} Lv.${level}`, state };
  }
  if (shortfall > 0) {
    return { ok: false, message: `升级资金不足（需 ${formatMoney(upgradeCost)}）`, state };
  }

  const upgraded: BusinessInstance = {
    ...currentBiz,
    routeId: targetRoute.id,
    name: targetRoute.name,
    category: targetRoute.category,
    level: Math.max(1, currentBiz.level),
    valuation: Math.max(targetRoute.valuationBase, currentBiz.valuation + Math.round(upgradeCost * 0.85)),
    wordOfMouth: clamp(currentBiz.wordOfMouth + 8, 0, 100),
  };

  const businesses = [...state.businesses];
  businesses[idx] = upgraded;
  let next: GameState = {
    ...state,
    cash: state.cash - upgradeCost,
    businesses,
  };
  next = appendLog(
    next,
    'info',
    `产业升级：「${currentBiz.name}」正式进阶为「${targetRoute.name}」（补差投入 ${formatMoney(upgradeCost)}）。`,
  );
  return { ok: true, message: `已升级至「${targetRoute.name}」`, state: next };
}

export function openBusinessBranch(
  state: GameState,
  config: GameConfigBundle,
  instanceId: string,
): ActionResult {
  if (state.phase !== 'business') {
    return { ok: false, message: '仅可在经营阶段开分店', state };
  }
  const idx = state.businesses.findIndex((b) => b.instanceId === instanceId);
  if (idx === -1) return { ok: false, message: '产业不存在', state };
  const biz = state.businesses[idx];
  const route = config.routes.find((r) => r.id === biz.routeId);
  if (!route) return { ok: false, message: '路线不存在', state };
  if (biz.branches >= 8) {
    return { ok: false, message: '单品牌分店已达上限（8 家）', state };
  }

  const cost = Math.max(8000, Math.round((route.valuationBase || route.entryCost || 10000) * 0.75));
  if (state.cash < cost) {
    return { ok: false, message: `开分店资金不足（需 ${formatMoney(cost)}）`, state };
  }

  const businesses = [...state.businesses];
  businesses[idx] = {
    ...biz,
    branches: biz.branches + 1,
    valuation: biz.valuation + Math.round(cost * 0.9),
    moleRisk: clamp(biz.moleRisk + 3, 0, 100),
  };

  let next: GameState = { ...state, cash: state.cash - cost, businesses };
  next = appendLog(
    next,
    'info',
    `「${biz.name}」扩开第 ${businesses[idx].branches} 家分店，花费 ${formatMoney(cost)}。`,
  );
  return { ok: true, message: `成功开设第 ${businesses[idx].branches} 家分店`, state: next };
}

export function acquireCompetitor(
  state: GameState,
  config: GameConfigBundle,
  instanceId: string,
): ActionResult {
  if (state.phase !== 'business') {
    return { ok: false, message: '仅可在经营阶段收购竞品', state };
  }
  const idx = state.businesses.findIndex((b) => b.instanceId === instanceId);
  if (idx === -1) return { ok: false, message: '产业不存在', state };
  const biz = state.businesses[idx];
  const route = config.routes.find((r) => r.id === biz.routeId);
  if (!route) return { ok: false, message: '路线不存在', state };

  const cost = Math.max(25000, Math.round(biz.valuation * 0.85));
  if (state.cash < cost) {
    return { ok: false, message: `收购竞品资金不足（需 ${formatMoney(cost)}）`, state };
  }

  const businesses = [...state.businesses];
  businesses[idx] = {
    ...biz,
    level: clamp(biz.level + 1, 1, 5),
    branches: Math.min(8, biz.branches + 1),
    wordOfMouth: clamp(biz.wordOfMouth + 10, 0, 100),
    valuation: biz.valuation + Math.round(cost * 1.15),
    loyalty: clamp(biz.loyalty - 5, 0, 100),
  };

  let next: GameState = {
    ...state,
    cash: state.cash - cost,
    businesses,
    stats: {
      ...state.stats,
      reputation: clamp(state.stats.reputation + (biz.category === 'legal' ? 4 : -2), -100, 100),
    },
  };
  next = appendLog(
    next,
    'info',
    `资本并购：「${biz.name}」吞并同区竞品，规模等级提升至 Lv.${businesses[idx].level}！`,
  );
  return { ok: true, message: '成功收购竞品', state: next };
}

export function hireBusinessStaff(
  state: GameState,
  config: GameConfigBundle,
  instanceId: string,
  kind: 'normal' | 'elite',
  rng: Rng,
): ActionResult {
  if (state.phase !== 'business') {
    return { ok: false, message: '仅可在经营阶段招聘员工', state };
  }
  const idx = state.businesses.findIndex((b) => b.instanceId === instanceId);
  if (idx === -1) return { ok: false, message: '产业不存在', state };
  const biz = state.businesses[idx];
  const route = config.routes.find((r) => r.id === biz.routeId);
  if (!route || route.staffSlotsBase <= 0) {
    return { ok: false, message: '该路线无需雇佣员工', state };
  }

  const maxSlots = route.staffSlotsBase * biz.branches;
  if (biz.staffCount >= maxSlots) {
    return { ok: false, message: `员工席位已满（${biz.staffCount}/${maxSlots}），可先开分店扩编`, state };
  }

  const hireFee = kind === 'elite' ? Math.max(4000, Math.round(route.staffWagePerHead * 0.9)) : 800;
  if (state.cash < hireFee) {
    return { ok: false, message: `招聘费不足（需 ${formatMoney(hireFee)}）`, state };
  }

  const managementMitigation = state.skills.management * 1.5;
  const baseMoleRoll = kind === 'elite' ? 3 : 8;
  const moleHit = rng.next() < (biz.category === 'illegal' ? 0.35 : 0.16);
  const addedMole = Math.max(1, Math.round(baseMoleRoll + (moleHit ? 10 : 0) - managementMitigation * 0.4));

  const businesses = [...state.businesses];
  businesses[idx] = {
    ...biz,
    staffCount: biz.staffCount + 1,
    eliteStaffCount: biz.eliteStaffCount + (kind === 'elite' ? 1 : 0),
    loyalty: clamp(biz.loyalty + (kind === 'elite' ? 5 : 1), 0, 100),
    moleRisk: clamp(biz.moleRisk + addedMole, 0, 100),
  };

  let next: GameState = { ...state, cash: state.cash - hireFee, businesses };
  next = appendLog(
    next,
    'info',
    `为「${biz.name}」招募了 1 名${kind === 'elite' ? '精英骨干' : '普通员工'}（入职费 ${formatMoney(hireFee)}）。`,
  );
  return { ok: true, message: '招聘成功', state: next };
}

export function dismissBusinessStaff(
  state: GameState,
  instanceId: string,
): ActionResult {
  if (state.phase !== 'business') {
    return { ok: false, message: '仅可在经营阶段裁撤员工', state };
  }
  const idx = state.businesses.findIndex((b) => b.instanceId === instanceId);
  if (idx === -1) return { ok: false, message: '产业不存在', state };
  const biz = state.businesses[idx];
  if (biz.staffCount <= 0) {
    return { ok: false, message: '当前没有可裁撤的员工', state };
  }

  const dropElite = biz.eliteStaffCount > 0 && biz.eliteStaffCount >= biz.staffCount;
  const businesses = [...state.businesses];
  businesses[idx] = {
    ...biz,
    staffCount: biz.staffCount - 1,
    eliteStaffCount: dropElite ? biz.eliteStaffCount - 1 : biz.eliteStaffCount,
    loyalty: clamp(biz.loyalty - 4, 0, 100),
    moleRisk: clamp(biz.moleRisk - 8, 0, 100),
  };

  let next = { ...state, businesses };
  next = appendLog(next, 'info', `「${biz.name}」精简了 1 名员工编制。`);
  return { ok: true, message: '已精简人员', state: next };
}

export function liquidateBusiness(
  state: GameState,
  instanceId: string,
): ActionResult {
  if (state.phase !== 'business') {
    return { ok: false, message: '仅可在经营阶段盘出产业', state };
  }
  const biz = state.businesses.find((b) => b.instanceId === instanceId);
  if (!biz) return { ok: false, message: '产业不存在', state };

  const payout = Math.round(biz.valuation * 0.65);
  let next: GameState = {
    ...state,
    cash: state.cash + payout,
    businesses: state.businesses.filter((b) => b.instanceId !== instanceId),
  };
  next = appendLog(
    next,
    'info',
    `止损/退出：盘出「${biz.name}」，收回现金 ${formatMoney(payout)}。`,
  );
  return { ok: true, message: `已转让产业并收回 ${formatMoney(payout)}`, state: next };
}

export function quarterlyLivingCost(state: GameState, config: GameConfigBundle): number {
  return 2400 + state.businesses.length * 600 + getTalentModifiers(state, config).quarterlyLivingCostDelta;
}

export function settleBusinessesForQuarter(
  state: GameState,
  config: GameConfigBundle,
  rng: Rng,
): GameState {
  const mods = getTalentModifiers(state, config);
  const invMods = getInventoryPassiveModifiers(state, config);
  const effectiveSkills = getEffectiveSkills(state, config);
  const effectiveLuck = getEffectiveStat(state, config, 'luck');
  const diffMods = getDifficultyModifiers(state.difficulty ?? 'normal');
  const stressStage = getEffectiveStressModifiers(state, config);
  const rainyWeather = isRainyQuarter(state.seed, state.turn);
  const routeMap = new Map(config.routes.map((r) => [r.id, r]));
  const trendMap = new Map(config.trends.map((t) => [t.id, t]));

  const activeTrendDefs = state.activeTrends
    .map((at) => trendMap.get(at.trendId))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  let totalRevenue = 0;
  let totalCost = 0;
  let repDelta = 0;
  let heatDelta = 0;
  let craftAutoSkillGain = false;
  const logsToAdd: Array<{ kind: 'income' | 'risk' | 'info'; text: string }> = [];

  const updatedBusinesses: BusinessInstance[] = state.businesses.map((biz) => {
    const route = routeMap.get(biz.routeId);
    if (!route) return biz;

    if (biz.suspendedQuarters > 0) {
      const reducedCost = Math.round(route.quarterlyCostBase * 0.5);
      totalCost += reducedCost;
      return {
        ...biz,
        suspendedQuarters: biz.suspendedQuarters - 1,
        lastQuarterRevenue: 0,
        lastQuarterCost: reducedCost,
        lastQuarterNet: -reducedCost,
      };
    }

    const [minRev, maxRev] = route.quarterlyRevenueRange;
    const luckNormalized = clamp(effectiveLuck, 0, 100) / 100;
    const volatility = state.flags.includes('high_luck_variance') ? 0.28 : 0.12 + mods.luckVolatility;
    const rawRoll = clamp(
      rng.next() * (1 - volatility) + luckNormalized * 0.45 + (rng.next() - 0.5) * volatility,
      0,
      1.18,
    );
    const baseRev = minRev + (maxRev - minRev) * rawRoll;

    // Multipliers: branches, level, staff, wordOfMouth, skills, craft linkage, trends, talents, stress, held gear
    const branchMult = 1 + (biz.branches - 1) * 0.72;
    const levelMult = 1 + (biz.level - 1) * 0.28;
    const normalStaff = Math.max(0, biz.staffCount - biz.eliteStaffCount);
    const staffMult = 1 + normalStaff * 0.16 + biz.eliteStaffCount * 0.32;
    const womMult = 0.8 + (biz.wordOfMouth / 100) * 0.45;

    let skillBonus = 0;
    for (const sk of Object.keys(route.skillRequirements)) {
      skillBonus += (effectiveSkills[sk as SkillKey] ?? 0) * 0.05;
    }

    // Craft skill linkage: food stalls/shops, phone refurbish, counterfeit factory
    const craftLvl = effectiveSkills.craft ?? 0;
    let craftWomBonus = 0;
    if (
      route.id === 'stall_snack' ||
      route.id === 'snack_shop' ||
      route.id === 'phone_refurbish'
    ) {
      skillBonus += craftLvl * 0.06;
      if (craftLvl > 0) craftWomBonus = 1;
      if (!craftAutoSkillGain && craftLvl < 10 && rng.next() < 0.12) {
        craftAutoSkillGain = true;
      }
    } else if (route.id === 'counterfeit_factory') {
      skillBonus += craftLvl * 0.09;
      heatDelta += Math.round(craftLvl * 0.5);
      if (!craftAutoSkillGain && craftLvl < 10 && rng.next() < 0.15) {
        craftAutoSkillGain = true;
      }
    }

    const skillMult = 1 + skillBonus;

    let trendMult = 1;
    for (const tr of activeTrendDefs) {
      if (tr.tags.some((tag) => route.trendTags.includes(tag))) {
        trendMult *= tr.revenueMultiplier;
        if (tr.riskHeatDelta) heatDelta += tr.riskHeatDelta;
      }
    }

    const weatherMult =
      rainyWeather && route.id === 'stall_snack' ? 0.88 : 1;

    let rev = Math.round(
      baseRev *
        branchMult *
        levelMult *
        staffMult *
        womMult *
        skillMult *
        trendMult *
        weatherMult *
        mods.incomeMultiplier *
        invMods.incomeMultiplier *
        stressStage.businessIncomeMultiplier,
    );
    // 预警事件的路线营收倍率：停工（0）/ 减半（0.5）/ 停三成（0.7）
    const routeMod = state.routeModifiers?.find((m) => m.routeId === biz.routeId && m.quarters > 0);
    if (routeMod && routeMod.multiplier !== 1) rev = Math.round(rev * routeMod.multiplier);

    const staffWages =
      normalStaff * route.staffWagePerHead + biz.eliteStaffCount * route.staffWagePerHead * 1.65;
    const baseOpCost = route.quarterlyCostBase * (1 + (biz.branches - 1) * 0.65);
    const cost = Math.round((baseOpCost + staffWages) * mods.costMultiplier);

    // Mole check if high mole risk and low loyalty (money_detector dampens cash-skimming losses)
    let moleLoss = 0;
    if (biz.staffCount > 0 && biz.moleRisk > 45 && biz.loyalty < 50 && rng.next() < 0.25) {
      const lossRate = invMods.hasMoneyDetector ? 0.09 : 0.18;
      moleLoss = Math.round(Math.max(0, rev) * lossRate);
      rev -= moleLoss;
      heatDelta += biz.category === 'legal' ? 1 : 4;
      logsToAdd.push({
        kind: 'risk',
        text: `「${biz.name}」疑似出现内鬼私吞账款，本季损失约 ${formatMoney(moleLoss)}！`,
      });
    }

    const net = rev - cost;
    totalRevenue += rev;
    totalCost += cost;

    const bizRepGain =
      route.reputationPerQuarter * (biz.branches > 1 ? 1.2 : 1) +
      (biz.category === 'legal' && invMods.hasBusinessLicense ? 1 : 0);
    repDelta += bizRepGain >= 0 ? bizRepGain * mods.reputationGainMultiplier : bizRepGain;

    const bizHeatGain = route.heatPerQuarter * (1 + (biz.branches - 1) * 0.25);
    heatDelta +=
      bizHeatGain *
      mods.heatGainMultiplier *
      diffMods.heatGainMultiplier *
      invMods.heatGainMultiplier;

    const valuationShift = net > 0 ? Math.round(net * 0.12) : Math.round(net * 0.08);
    return {
      ...biz,
      valuation: Math.max(0, biz.valuation + valuationShift),
      wordOfMouth: clamp(
        biz.wordOfMouth + (biz.category === 'legal' ? 1 : -1) + craftWomBonus,
        10,
        100,
      ),
      lastQuarterRevenue: rev,
      lastQuarterCost: cost,
      lastQuarterNet: net,
    };
  });

  // 收手转正规外包：解锁的「正规外包工作室」每季净收入 ¥12,000–¥25,000
  const studioIncome = state.flags.includes(BLACK_TECH_FLAGS.studio) ? rng.int(12000, 25000) : 0;
  if (studioIncome > 0) totalRevenue += studioIncome;

  // Living cost & debt interest
  const livingCost = quarterlyLivingCost(state, config);
  const debtInterest = state.debt > 0 ? Math.round(state.debt * 0.04) : 0;

  // Natural heat decay if running strictly legal or no illegal businesses
  const hasIllegal = updatedBusinesses.some((b) => b.category === 'illegal');
  const hasGray = updatedBusinesses.some((b) => b.category === 'gray');
  if (!hasIllegal && !hasGray) {
    heatDelta -= 4;
  } else if (!hasIllegal) {
    heatDelta -= 1;
  }

  // Umbrella dampens heat surge slightly
  if (heatDelta > 0 && state.umbrellaLevel > 0) {
    heatDelta = Math.max(1, Math.round(heatDelta * (1 - state.umbrellaLevel * 0.15)));
  }

  const netCashFlow = totalRevenue - totalCost - livingCost;
  const nextCash = state.cash + netCashFlow;
  const partTimeIncome = state.partTimeIncomeThisTurn ?? 0;

  let next: GameState = {
    ...state,
    cash: nextCash,
    debt: state.debt + debtInterest,
    businesses: updatedBusinesses,
    skills: craftAutoSkillGain
      ? { ...state.skills, craft: clamp((state.skills.craft ?? 0) + 1, 0, 10) }
      : state.skills,
    stats: {
      ...state.stats,
      reputation: clamp(Math.round(state.stats.reputation + repDelta), -100, 100),
      heat: clamp(Math.round(state.stats.heat + heatDelta), 0, 100),
    },
    lastQuarterSummary: {
      revenue: totalRevenue,
      partTimeIncome,
      cost: totalCost,
      livingCost,
      netCashFlow: netCashFlow + partTimeIncome,
      reputationDelta: Math.round(repDelta),
      heatDelta: Math.round(heatDelta),
    },
    statsSummary: {
      ...state.statsSummary,
      totalEarned: state.statsSummary.totalEarned + Math.max(0, totalRevenue),
    },
  };

  if (craftAutoSkillGain) {
    logsToAdd.push({
      kind: 'info',
      text: '在实操产业的反复打磨中，你的「手艺」技能自然提升 +1！',
    });
  }

  for (const item of logsToAdd) {
    next = appendLog(next, item.kind, item.text);
  }
  const partTimeSnippet =
    partTimeIncome > 0 ? `，兼职收入 ${formatMoney(partTimeIncome)}` : '';
  next = appendLog(
    next,
    netCashFlow + partTimeIncome >= 0 ? 'income' : 'risk',
    `季度清算：产业营收 ${formatMoney(totalRevenue)}${partTimeSnippet}，运营支出 ${formatMoney(totalCost)}，生活开销 ${formatMoney(livingCost)}，净流 ${netCashFlow + partTimeIncome >= 0 ? '+' : ''}${formatMoney(netCashFlow + partTimeIncome)}。`,
  );

  // 路线账本：记录本季各路线实际到账的营收与经营季度数（停工 / 暂停的产业不计）
  const earningRoutes = new Set<string>();
  for (const biz of updatedBusinesses) {
    if (biz.lastQuarterRevenue > 0) {
      next = recordRouteIncome(next, biz.routeId, biz.lastQuarterRevenue, state.turn);
      if (!earningRoutes.has(biz.routeId)) {
        earningRoutes.add(biz.routeId);
        next = recordRouteQuarter(next, biz.routeId, state.turn);
      }
    }
  }
  // 营收倍率（停工 / 减量）消耗一个季度
  if (state.routeModifiers?.length) {
    const remaining = state.routeModifiers
      .map((m) => ({ ...m, quarters: m.quarters - 1 }))
      .filter((m) => m.quarters > 0);
    next = { ...next, routeModifiers: remaining };
  }

  return next;
}

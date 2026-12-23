import type {
  ChoiceRequirement,
  EventChoice,
  EventDef,
  EventOutcome,
  GameConfigBundle,
  GameState,
  SkillKey,
  StatKey,
} from '../types/game';
import { clamp, formatMoney, getAgeAndQuarter, getNetWorth } from './formatters';
import type { Rng } from './rng';
import {
  applyStressDelta,
  computeStaminaMax,
  getEffectiveStressModifiers,
  getStressHealthState,
} from './stressEngine';
import { getInventoryState } from './inventoryEngine';
import {
  getEffectiveSkillLevel,
  getEffectiveStat,
  getInventoryPassiveModifiers,
} from './itemModifiers';
import { getTalentModifiers } from './talentHelpers';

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
    ].slice(0, 120),
  };
}

export function isEventEligible(state: GameState, event: EventDef): boolean {
  if (event.isChainOnly) return false;
  const lastTurn = state.eventHistory[event.id];
  if (lastTurn !== undefined) {
    if (!event.repeatable) return false;
    const cooldown = event.cooldownQuarters ?? 4;
    if (state.turn - lastTurn < cooldown) return false;
  }

  const c = event.conditions;
  if (!c) return true;

  const { age } = getAgeAndQuarter(state.turn, state.maxTurns);
  const netWorth = getNetWorth(state);

  if (c.minTurn !== undefined && state.turn < c.minTurn) return false;
  if (c.maxTurn !== undefined && state.turn > c.maxTurn) return false;
  if (c.minAge !== undefined && age < c.minAge) return false;
  if (c.maxAge !== undefined && age > c.maxAge) return false;
  if (c.minCash !== undefined && state.cash < c.minCash) return false;
  if (c.maxCash !== undefined && state.cash > c.maxCash) return false;
  if (c.minNetWorth !== undefined && netWorth < c.minNetWorth) return false;
  if (c.minReputation !== undefined && state.stats.reputation < c.minReputation) return false;
  if (c.maxReputation !== undefined && state.stats.reputation > c.maxReputation) return false;
  if (c.minHeat !== undefined && state.stats.heat < c.minHeat) return false;
  if (c.maxHeat !== undefined && state.stats.heat > c.maxHeat) return false;
  if (c.minStress !== undefined && state.stats.stress < c.minStress) return false;
  if (c.maxStress !== undefined && state.stats.stress > c.maxStress) return false;

  if (c.requiredOrigins && !c.requiredOrigins.includes(state.originId)) return false;
  if (c.requiredTalents && !c.requiredTalents.some((t) => state.talentIds.includes(t))) {
    return false;
  }
  if (
    c.requiredRoutes &&
    !c.requiredRoutes.some((rId) => state.businesses.some((b) => b.routeId === rId))
  ) {
    return false;
  }
  if (
    c.requiredRouteCategories &&
    !c.requiredRouteCategories.some((cat) => state.businesses.some((b) => b.category === cat))
  ) {
    return false;
  }
  if (c.requiredSkills) {
    for (const [k, v] of Object.entries(c.requiredSkills)) {
      if ((state.skills[k as SkillKey] ?? 0) < (v ?? 0)) return false;
    }
  }
  if (c.requiredFlags && !c.requiredFlags.every((f) => state.flags.includes(f))) {
    return false;
  }
  if (c.excludedFlags && c.excludedFlags.some((f) => state.flags.includes(f))) {
    return false;
  }
  if (
    c.activeTrends &&
    !c.activeTrends.some((tId) => state.activeTrends.some((at) => at.trendId === tId))
  ) {
    return false;
  }
  if (
    c.requiredLocations &&
    !c.requiredLocations.includes(state.currentLocationId ?? '')
  ) {
    return false;
  }

  return true;
}

export function drawQuarterEvent(
  state: GameState,
  config: GameConfigBundle,
  rng: Rng,
): { event: EventDef; nextChainQueue: GameState['chainQueue'] } {
  // 0. 崩溃干预事件链优先触发（只要压力>=96且本季尚未治疗）
  if (
    state.stats.stress >= config.stress.breakdownThreshold &&
    !state.flags.includes('breakdown_treated_this_turn')
  ) {
    const breakdownEvt = config.events.find(
      (e) => e.id === 'evt_chain_breakdown_warning',
    );
    if (breakdownEvt) {
      return { event: breakdownEvt, nextChainQueue: state.chainQueue };
    }
  }

  // 1. Check scheduled chain events first
  const dueIdx = state.chainQueue.findIndex((item) => item.triggerTurn <= state.turn);
  if (dueIdx !== -1) {
    const dueItem = state.chainQueue[dueIdx];
    const chainEvt = config.events.find((e) => e.id === dueItem.eventId);
    if (chainEvt) {
      const nextChainQueue = state.chainQueue.filter((_, i) => i !== dueIdx);
      return { event: chainEvt, nextChainQueue };
    }
  }

  // 2. High heat (>80) can force-escalate police chain if not recently triggered
  if (state.stats.heat >= 85) {
    const taskforce = config.events.find((e) => e.id === 'evt_chain_special_taskforce');
    const lastTaskforce = state.eventHistory['evt_chain_special_taskforce'] ?? -99;
    if (taskforce && state.turn - lastTaskforce >= 6) {
      return { event: taskforce, nextChainQueue: state.chainQueue };
    }
  }

  // 3. Weighted pick among eligible events
  const stressStage = getEffectiveStressModifiers(state, config);
  const eligible = config.events.filter((e) => isEventEligible(state, e));
  const picked = rng.pickWeighted(eligible, (e) => {
    let w = e.weight;
    if (e.category === 'police' && state.stats.heat >= 55) w *= 2;
    if (e.tags.some((t) => t === 'risk' || t === 'crisis' || t === 'health')) {
      w *= stressStage.negativeEventWeightMultiplier;
    }
    return w;
  });

  if (picked) {
    return { event: picked, nextChainQueue: state.chainQueue };
  }

  // Fallback: pick any repeatable non-chain event so turn never deadlocks
  const fallbackPool = config.events.filter((e) => !e.isChainOnly);
  const fallback =
    fallbackPool[rng.int(0, Math.max(0, fallbackPool.length - 1))] ?? config.events[0];
  return { event: fallback, nextChainQueue: state.chainQueue };
}

const SKILL_LABELS: Record<SkillKey, string> = {
  eloquence: '口才',
  coding: '编程',
  driving: '驾驶',
  combat: '格斗',
  disguise: '伪装',
  finance: '财务',
  cooking: '厨艺',
  marketing: '营销',
  negotiation: '谈判',
  management: '管理',
  craft: '手艺',
};

const STAT_LABELS: Record<StatKey, string> = {
  stamina: '体力',
  intelligence: '智力',
  charm: '魅力',
  luck: '运气',
  physique: '体魄',
};

export function checkChoiceRequirement(
  state: GameState,
  choice: EventChoice,
  config?: GameConfigBundle,
): { ok: boolean; reason?: string } {
  const req: ChoiceRequirement | undefined = choice.require;
  const minCash = req?.minCash ?? choice.costCash;
  if (minCash !== undefined && state.cash < minCash) {
    return { ok: false, reason: `需现金 ${formatMoney(minCash)}` };
  }
  if (req?.minReputation !== undefined && state.stats.reputation < req.minReputation) {
    return { ok: false, reason: '声望不足' };
  }
  if (req?.maxHeat !== undefined && state.stats.heat > req.maxHeat) {
    return { ok: false, reason: '当前热度过高' };
  }
  if (req?.minSkills) {
    for (const [k, v] of Object.entries(req.minSkills)) {
      const sk = k as SkillKey;
      const lvl = config
        ? getEffectiveSkillLevel(state, config, sk)
        : (state.skills[sk] ?? 0);
      if (lvl < (v ?? 0)) {
        const label = config?.skills.find((s) => s.id === sk)?.name ?? SKILL_LABELS[sk] ?? k;
        return { ok: false, reason: `需技能 ${label} Lv.${v}` };
      }
    }
  }
  if (req?.minStats) {
    for (const [k, v] of Object.entries(req.minStats)) {
      const st = k as StatKey;
      const statVal = config
        ? getEffectiveStat(state, config, st)
        : (state.stats[st] ?? 0);
      if (statVal < (v ?? 0)) {
        const label = STAT_LABELS[st] ?? k;
        return { ok: false, reason: `需属性 ${label} ≥ ${v}` };
      }
    }
  }
  if (req?.requiredRoutes && !req.requiredRoutes.some((r) => state.businesses.some((b) => b.routeId === r))) {
    const routeNames = config
      ? req.requiredRoutes
          .map((id) => config.routes.find((r) => r.id === id)?.name)
          .filter((n): n is string => Boolean(n))
      : [];
    return {
      ok: false,
      reason: routeNames.length > 0 ? `需产业：${routeNames.slice(0, 2).join(' / ')}` : '需要特定产业',
    };
  }
  if (req?.requiredFlags && !req.requiredFlags.every((f) => state.flags.includes(f))) {
    return { ok: false, reason: '尚未解锁前置条件' };
  }
  return { ok: true };
}

export function getChoiceSuccessRate(
  state: GameState,
  choice: EventChoice,
  config?: GameConfigBundle,
): number | null {
  if (!choice.probability) return null;
  const invMods = getInventoryPassiveModifiers(state, config);
  let rate = choice.probability.base;
  if (choice.probability.statBonus) {
    const val = config
      ? getEffectiveStat(state, config, choice.probability.statBonus.stat)
      : (state.stats[choice.probability.statBonus.stat] ?? 50);
    rate += (val - 50) * choice.probability.statBonus.factor;
  }
  if (choice.probability.skillBonus) {
    const lvl = config
      ? getEffectiveSkillLevel(state, config, choice.probability.skillBonus.skill)
      : (state.skills[choice.probability.skillBonus.skill] ?? 0);
    rate += lvl * choice.probability.skillBonus.factor;
  }
  if (
    invMods.giftValue > 0 &&
    (choice.probability.statBonus?.stat === 'charm' ||
      choice.probability.skillBonus?.skill === 'negotiation' ||
      choice.probability.skillBonus?.skill === 'eloquence')
  ) {
    rate += Math.min(0.18, invMods.giftValue * 0.015);
  }
  if (config) {
    const stage = getEffectiveStressModifiers(state, config);
    rate += stage.eventPositiveBonus;
  }
  return clamp(rate, 0.05, 0.95);
}

function applyOutcome(
  state: GameState,
  config: GameConfigBundle,
  outcome: EventOutcome,
): GameState {
  const mods = getTalentModifiers(state, config);
  const invMods = getInventoryPassiveModifiers(state, config);
  let nextCash = state.cash + (outcome.cashDelta ?? 0);
  let nextDebt = Math.max(0, state.debt + (outcome.debtDelta ?? 0));

  const nextStats = { ...state.stats };
  if (outcome.staminaDelta) {
    const effStaminaDelta =
      outcome.staminaDelta < 0 && invMods.hasStabVest
        ? Math.min(-1, Math.round(outcome.staminaDelta * 0.6))
        : outcome.staminaDelta;
    nextStats.stamina = clamp(nextStats.stamina + effStaminaDelta, 0, nextStats.staminaMax);
  }
  if (outcome.energyDelta) {
    nextStats.energy = Math.max(0, nextStats.energy + outcome.energyDelta);
  }
  if (outcome.statsDelta) {
    for (const [k, v] of Object.entries(outcome.statsDelta)) {
      const sk = k as StatKey;
      nextStats[sk] = clamp((nextStats[sk] ?? 50) + (v ?? 0), 0, 100);
    }
  }
  if (outcome.reputationDelta) {
    const scaled =
      outcome.reputationDelta > 0
        ? Math.round(outcome.reputationDelta * mods.reputationGainMultiplier)
        : outcome.reputationDelta;
    nextStats.reputation = clamp(nextStats.reputation + scaled, -100, 100);
  }
  if (outcome.heatDelta) {
    const scaled =
      outcome.heatDelta > 0
        ? Math.round(outcome.heatDelta * mods.heatGainMultiplier * invMods.heatGainMultiplier)
        : outcome.heatDelta;
    nextStats.heat = clamp(nextStats.heat + scaled, 0, 100);
  }

  const nextSkills = { ...state.skills };
  if (outcome.skillsDelta) {
    for (const [k, v] of Object.entries(outcome.skillsDelta)) {
      const sk = k as SkillKey;
      nextSkills[sk] = clamp((nextSkills[sk] ?? 0) + (v ?? 0), 0, 10);
    }
  }

  let nextBusinesses = state.businesses;
  if (outcome.businessEffect) {
    const eff = outcome.businessEffect;
    nextBusinesses = state.businesses.map((b) => {
      const matched =
        eff.target === 'all' ||
        (eff.target === 'route_category' && b.category === eff.category) ||
        (eff.target === 'specific_route' && b.routeId === eff.routeId);
      if (!matched) return b;
      return {
        ...b,
        valuation: eff.valuationPctDelta
          ? Math.max(0, Math.round(b.valuation * (1 + eff.valuationPctDelta)))
          : b.valuation,
        loyalty: eff.loyaltyDelta ? clamp(b.loyalty + eff.loyaltyDelta, 0, 100) : b.loyalty,
        wordOfMouth: eff.reputationDelta
          ? clamp(b.wordOfMouth + eff.reputationDelta, 0, 100)
          : b.wordOfMouth,
        staffCount: eff.loseStaff ? Math.max(0, b.staffCount - eff.loseStaff) : b.staffCount + (eff.addStaff ?? 0),
        suspendedQuarters: eff.suspendQuarters
          ? b.suspendedQuarters + eff.suspendQuarters
          : b.suspendedQuarters,
      };
    });
  }

  const nextScapegoats = Math.max(0, state.scapegoats + (outcome.grantScapegoatDelta ?? 0));
  const nextUmbrella = clamp(state.umbrellaLevel + (outcome.grantUmbrellaDelta ?? 0), 0, 3);

  let flags = [...state.flags];
  for (const f of outcome.setFlags ?? []) {
    if (!flags.includes(f)) flags.push(f);
  }
  if (outcome.clearFlags?.length) {
    flags = flags.filter((f) => !outcome.clearFlags!.includes(f));
  }

  // Sync special flags
  if (nextScapegoats > 0 && !flags.includes('has_scapegoat')) flags.push('has_scapegoat');
  if (nextScapegoats === 0) flags = flags.filter((f) => f !== 'has_scapegoat');
  if (nextUmbrella > 0 && !flags.includes('has_umbrella')) flags.push('has_umbrella');

  const nextChainQueue = [...state.chainQueue];
  if (outcome.triggerChainEvent) {
    nextChainQueue.push({
      eventId: outcome.triggerChainEvent.eventId,
      triggerTurn: state.turn + Math.max(1, outcome.triggerChainEvent.delayQuarters),
      sourceEventId: state.currentEventId ?? undefined,
    });
  }

  let updated: GameState = {
    ...state,
    cash: nextCash,
    debt: nextDebt,
    stats: nextStats,
    skills: nextSkills,
    businesses: nextBusinesses,
    scapegoats: nextScapegoats,
    umbrellaLevel: nextUmbrella,
    flags,
    chainQueue: nextChainQueue,
    endingId: outcome.triggerEndingId ?? state.endingId,
  };

  if (outcome.stressDelta) {
    updated = applyStressDelta(updated, config, outcome.stressDelta);
  }

  // Handle event-based STD cure
  if (outcome.setFlags?.includes('std_cured_by_event')) {
    const sh = getStressHealthState(updated);
    updated = {
      ...updated,
      flags: updated.flags.filter((f) => f !== 'std_cured_by_event' && f !== 'std_latent_unchecked'),
      stressState: {
        ...sh,
        stdStatus: 'none',
        stdLatentTurns: 0,
        stdDiagnosed: false,
        specialServiceCount: Math.floor(sh.specialServiceCount / 2),
      },
    };
    updated.stats.staminaMax = computeStaminaMax(updated, config);
  }

  // Handle breakdown intervention treatment
  if (outcome.setFlags?.includes('breakdown_treated_this_turn')) {
    const sh = getStressHealthState(updated);
    updated = {
      ...updated,
      stressState: {
        ...sh,
        breakdownStreak: 0,
      },
    };
  }

  return updated;
}

export function resolveEventChoice(
  state: GameState,
  config: GameConfigBundle,
  choiceId: string,
  rng: Rng,
): { ok: boolean; message: string; state: GameState } {
  if (state.phase !== 'event' || !state.currentEventId) {
    return { ok: false, message: '当前没有待处理的事件', state };
  }
  const event = config.events.find((e) => e.id === state.currentEventId);
  if (!event) {
    return { ok: false, message: '事件定义缺失', state };
  }
  const choice = event.choices.find((c) => c.id === choiceId);
  if (!choice) {
    return { ok: false, message: '选项不存在', state };
  }

  const check = checkChoiceRequirement(state, choice, config);
  if (!check.ok) {
    return { ok: false, message: check.reason ?? '条件不足', state };
  }

  let succeeded: boolean | undefined;
  let selectedOutcome: EventOutcome;

  if (choice.probability) {
    const rate = getChoiceSuccessRate(state, choice, config) ?? 0.5;
    succeeded = rng.next() < rate;
    selectedOutcome = succeeded ? choice.probability.success : choice.probability.failure;
  } else if (choice.outcome) {
    selectedOutcome = choice.outcome;
  } else {
    return { ok: false, message: '事件配置缺少结果', state };
  }

  let next = applyOutcome(state, config, selectedOutcome);

  // Police check penalty if carrying stolen loot or fake_id in backpack
  if (event.id === 'evt_police_warning_visit' || event.category === 'police') {
    const inv = getInventoryState(next);
    const lootIds = new Set(
      config.items.filter((i) => i.category === 'loot').map((i) => i.id),
    );
    const hasLoot =
      event.id === 'evt_police_warning_visit' &&
      inv.items.some((s) => lootIds.has(s.itemId) && s.quantity > 0);
    const hasFakeId = inv.items.some((s) => s.itemId === 'fake_id' && s.quantity > 0);
    if (hasLoot) {
      next = {
        ...next,
        inventoryState: {
          ...inv,
          items: inv.items.filter((s) => !lootIds.has(s.itemId)),
        },
        stats: {
          ...next.stats,
          heat: clamp(next.stats.heat + 12, 0, 100),
          reputation: clamp(next.stats.reputation - 5, -100, 100),
        },
      };
      next = appendLog(
        next,
        'risk',
        '【盘查搜身】警方顺带检查了你的随身背包，当场查获未销赃物品并没收，热度暴涨 +12！',
      );
    }
    if (hasFakeId && (!choice.probability || succeeded === false)) {
      const fakeIdDef = config.items.find((i) => i.id === 'fake_id');
      const penalty = fakeIdDef?.effects?.heatDelta ?? 5;
      next = {
        ...next,
        stats: {
          ...next.stats,
          heat: clamp(next.stats.heat + penalty, 0, 100),
        },
      };
      next = appendLog(
        next,
        'risk',
        `【身份异常】警方核验发现可疑「假身份证」，警觉度飙升（热度 +${penalty}）！`,
      );
    }
  }
  next = {
    ...next,
    currentEventId: null,
    phase: next.endingId ? 'ended' : 'summary',
    eventHistory: {
      ...next.eventHistory,
      [event.id]: state.turn,
    },
    lastResolvedEvent: {
      eventId: event.id,
      title: event.title,
      choiceLabel: choice.label,
      succeeded,
      summary: selectedOutcome.summary,
    },
    statsSummary: {
      ...next.statsSummary,
      eventsResolved: next.statsSummary.eventsResolved + 1,
    },
  };

  next = appendLog(
    next,
    next.endingId ? 'ending' : 'event',
    `【${event.title}】选择「${choice.label}」→ ${selectedOutcome.summary}`,
  );

  return { ok: true, message: selectedOutcome.summary, state: next };
}

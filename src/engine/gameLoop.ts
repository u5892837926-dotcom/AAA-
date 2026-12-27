import type {
  ActiveTrend,
  GameConfigBundle,
  GameState,
  MapId,
  SkillKey,
} from '../types/game';
import { settleBusinessesForQuarter } from './businessEngine';
import {
  freshCareerState,
  generateStreetTrashNodes,
  getCareerState,
} from './careerEngine';
import { checkMidgameEnding, resolveRetirementEnding } from './endingEngine';
import { applyBlackTechZhouIntervention, blackTechEndingNote } from './blackTechEngine';
import { drawQuarterEvent } from './eventEngine';
import { clamp, getAgeAndQuarter, getNetWorth } from './formatters';
import {
  DEFAULT_INVENTORY_STATE,
  settleInventoryForQuarter,
} from './inventoryEngine';
import {
  advancePhoneDayAndDeliver,
  createInitialPhoneState,
  getTgEvidenceCount,
} from './phoneEngine';
import { createRng, type Rng } from './rng';
import { type DifficultyLevel, getDifficultyModifiers } from './settings';
import {
  computeStaminaMax,
  DEFAULT_STRESS_HEALTH_STATE,
  getEffectiveEnergyMax,
  getEffectiveStressModifiers,
  settleStressAndDiseaseForQuarter,
} from './stressEngine';
import { getTalentModifiers } from './talentHelpers';

const EMPTY_SKILLS: Record<SkillKey, number> = {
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
};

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

export function createNewGame(
  config: GameConfigBundle,
  originId: string,
  talentIds: string[],
  seedOrDifficulty?: number | DifficultyLevel,
  explicitSeed?: number,
): GameState {
  const difficulty: DifficultyLevel =
    typeof seedOrDifficulty === 'string' ? seedOrDifficulty : 'normal';
  const seed =
    typeof seedOrDifficulty === 'number'
      ? seedOrDifficulty
      : (explicitSeed ?? Date.now());

  const origin = config.origins.find((o) => o.id === originId) ?? config.origins[0];
  const diffMods = getDifficultyModifiers(difficulty);
  const rng = createRng(seed);

  let stamina = 80 + (origin.statsDelta.stamina ?? 0);
  let intelligence = 50 + (origin.statsDelta.intelligence ?? 0);
  let charm = 50 + (origin.statsDelta.charm ?? 0);
  let luck = 50 + (origin.statsDelta.luck ?? 0);
  let physique = 10 + (origin.statsDelta.physique ?? 0);
  let energyMax = 3 + origin.energyMaxBonus;
  let cash = Math.round(origin.startingCash * diffMods.startingCashMultiplier);

  const talentMap = new Map(config.talents.map((t) => [t.id, t]));
  for (const tid of talentIds) {
    const t = talentMap.get(tid);
    if (!t) continue;
    const e = t.effects;
    if (e.statsDelta?.stamina) stamina += e.statsDelta.stamina;
    if (e.statsDelta?.intelligence) intelligence += e.statsDelta.intelligence;
    if (e.statsDelta?.charm) charm += e.statsDelta.charm;
    if (e.statsDelta?.luck) luck += e.statsDelta.luck;
    if (e.statsDelta?.physique) physique += e.statsDelta.physique;
    if (e.energyMaxDelta) energyMax += e.energyMaxDelta;
    if (e.startingCashDelta) cash += e.startingCashDelta;
  }

  const skills: Record<SkillKey, number> = { ...EMPTY_SKILLS };
  for (const [k, v] of Object.entries(origin.startingSkills)) {
    skills[k as SkillKey] = v ?? 0;
  }

  const initialTrend = config.trends[rng.int(0, config.trends.length - 1)];
  const activeTrends: ActiveTrend[] = initialTrend
    ? [
        {
          trendId: initialTrend.id,
          remainingQuarters: rng.int(
            initialTrend.durationQuarters[0],
            initialTrend.durationQuarters[1],
          ),
        },
      ]
    : [];

  const startMapId: MapId = origin.startMapId ?? 'business';
  const startLocationId = origin.startLocationId ?? 'urban_village';

  let state: GameState = {
    version: 4,
    seed,
    difficulty,
    turn: 1,
    maxTurns: 168,
    phase: 'business',
    clockMinutes: 510, // 08:30 清晨开局
    originId: origin.id,
    activeMapId: startMapId,
    currentLocationId: startLocationId,
    mapLocations: {
      business: startMapId === 'business' ? startLocationId : 'urban_village',
      living: startMapId === 'living' ? startLocationId : 'low_residence',
    },
    npcVisitedTurns: {},
    npcFavorability: {},
    partTimeCountThisTurn: 0,
    partTimeIncomeThisTurn: 0,
    talentIds,
    stats: {
      stamina: clamp(stamina, 20, 100),
      staminaMax: 100,
      energy: clamp(energyMax, 2, 5),
      energyMax: clamp(energyMax, 2, 5),
      intelligence: clamp(intelligence, 10, 100),
      charm: clamp(charm, 10, 100),
      luck: clamp(luck, 10, 100),
      physique: clamp(physique, 1, 100),
      stress: 30,
      reputation: origin.reputationStart,
      heat: 0,
    },
    legalReputation: 15,
    stressState: { ...DEFAULT_STRESS_HEALTH_STATE },
    careerState: freshCareerState(),
    inventoryState: {
      ...DEFAULT_INVENTORY_STATE,
      items: DEFAULT_INVENTORY_STATE.items.map((x) => ({ ...x })),
    },
    streetTrashNodes: generateStreetTrashNodes(rng),
    cash,
    debt: origin.startingDebt ?? 0,
    skills,
    businesses: [],
    activeTrends,
    flags: [...origin.startingFlags],
    scapegoats: 0,
    umbrellaLevel: 0,
    currentEventId: null,
    lastResolvedEvent: null,
    eventHistory: {},
    chainQueue: [],
    logs: [],
    endingId: null,
    hospitalizedThisTurn: false,
    lastQuarterSummary: {
      revenue: 0,
      partTimeIncome: 0,
      cost: 0,
      livingCost: 0,
      netCashFlow: 0,
      reputationDelta: 0,
      heatDelta: 0,
      stressDelta: 0,
    },
    statsSummary: {
      peakNetWorth: cash - (origin.startingDebt ?? 0),
      totalEarned: 0,
      eventsResolved: 0,
      actionsTaken: 0,
      autoAdvancesUsed: 0,
    },
  };

  state.stats.staminaMax = computeStaminaMax(state, config);
  state.stats.stamina = clamp(state.stats.stamina, 20, state.stats.staminaMax);
  state.stats.energy = getEffectiveEnergyMax(state, config);
  state.phoneState = createInitialPhoneState(state, config, rng);

  state = appendLog(
    state,
    'info',
    `18岁 Q1 开局（难度：${diffMods.label}）！出身「${origin.name}」，怀揣 ${cash.toLocaleString('zh-CN')} 元踏入都市夜色。${initialTrend ? `当前风口：【${initialTrend.name}】。` : ''}`,
  );
  return state;
}

export function proceedToActionPhase(
  state: GameState,
  config?: GameConfigBundle,
  rng?: Rng,
): GameState {
  if (state.phase !== 'business') return state;
  if (config && rng) {
    const stage = getEffectiveStressModifiers(state, config);
    if (stage.bedriddenChance > 0 && rng.next() < stage.bedriddenChance) {
      let next: GameState = {
        ...state,
        phase: 'action',
        stats: { ...state.stats, energy: 0 },
      };
      next = appendLog(
        next,
        'risk',
        `由于处于「${stage.label}」状态，你整整几周浑身乏力卧床不起，本季行动精力归零（可直接抽事件或去医院心理科治疗）。`,
      );
      return next;
    }
  }
  return {
    ...state,
    phase: 'action',
    clockMinutes: Math.max(state.clockMinutes ?? 510, 1020), // 进入行动推进至黄昏/晚间 17:00
  };
}

function rotateMarketTrends(
  state: GameState,
  config: GameConfigBundle,
  rng: Rng,
): { activeTrends: ActiveTrend[]; trendNews: string | null } {
  const nextTrends: ActiveTrend[] = [];
  let trendNews: string | null = null;

  for (const tr of state.activeTrends) {
    if (tr.remainingQuarters > 1) {
      nextTrends.push({ ...tr, remainingQuarters: tr.remainingQuarters - 1 });
    } else {
      const def = config.trends.find((t) => t.id === tr.trendId);
      if (def) trendNews = `风口退潮：【${def.name}】热潮散去。`;
    }
  }

  if (nextTrends.length === 0 && config.trends.length > 0) {
    const picked = config.trends[rng.int(0, config.trends.length - 1)];
    nextTrends.push({
      trendId: picked.id,
      remainingQuarters: rng.int(picked.durationQuarters[0], picked.durationQuarters[1]),
    });
    trendNews = `新风口升起：【${picked.name}】开始席卷全城！`;
  }

  return { activeTrends: nextTrends, trendNews };
}

export function advanceToEventPhase(
  state: GameState,
  config: GameConfigBundle,
  rng: Rng,
  options: { autoAdvance?: boolean } = {},
): GameState {
  if (state.phase !== 'business' && state.phase !== 'action') {
    return state;
  }

  let next = { ...state };
  if (options.autoAdvance) {
    const autoRestBonus = next.stats.stamina < 75 ? 14 : 5;
    next = {
      ...next,
      stats: {
        ...next.stats,
        stamina: clamp(next.stats.stamina + autoRestBonus, 0, next.stats.staminaMax),
      },
      statsSummary: {
        ...next.statsSummary,
        autoAdvancesUsed: next.statsSummary.autoAdvancesUsed + 1,
      },
    };
    next = appendLog(next, 'info', '【自动推进】维持既有产业稳健运转，自动跳过繁琐操作直达本季事件。');
  }

  let hospitalized = false;
  if (next.stats.stamina <= 0) {
    hospitalized = true;
    const medFee = 5500;
    next = {
      ...next,
      cash: next.cash - medFee,
      hospitalizedThisTurn: true,
      stats: {
        ...next.stats,
        stamina: Math.min(55, next.stats.staminaMax),
      },
    };
    next = appendLog(next, 'risk', `体力耗尽晕倒住院！扣除医疗休养费 ¥${medFee.toLocaleString('zh-CN')}。`);
  } else {
    next.hospitalizedThisTurn = false;
  }

  next = settleBusinessesForQuarter(next, config, rng);
  // black_tech_ops × 老周线交汇：热度达到 85 时先走巷口约谈（若满足条件），再判结局
  next = applyBlackTechZhouIntervention(next).state;
  next = settleInventoryForQuarter(next, config);
  next = settleStressAndDiseaseForQuarter(next, config, rng);

  if (next.phase === 'ended' && next.endingId) {
    return next;
  }

  const midEnding = checkMidgameEnding(next, config);
  if (midEnding) {
    next = {
      ...next,
      phase: 'ended',
      endingId: midEnding.id,
    };
    next = appendLog(next, 'ending', `触发结局【${midEnding.title}】：${midEnding.subtitle}`);
    const note = blackTechEndingNote(next, midEnding.id);
    if (note) next = appendLog(next, 'ending', note);
    return next;
  }

  const { event, nextChainQueue } = drawQuarterEvent(next, config, rng);
  next = {
    ...next,
    phase: 'event',
    clockMinutes: 1320, // 22:00 深夜事件结算
    currentEventId: event.id,
    chainQueue: nextChainQueue,
  };

  if (hospitalized) {
    next.stats.energy = Math.max(1, getEffectiveEnergyMax(next, config) - 1);
  }

  return next;
}

export function startNextQuarter(
  state: GameState,
  config: GameConfigBundle,
  rng: Rng,
  autoAdvanceNext = false,
): GameState {
  if (state.phase !== 'summary') return state;
  // 事件结果可能把热度顶到 85：跨季前同样先走老周交汇规则，再判结局
  state = applyBlackTechZhouIntervention(state).state;

  const midEnding = checkMidgameEnding(state, config);
  if (midEnding) {
    let ended: GameState = { ...state, phase: 'ended', endingId: midEnding.id };
    ended = appendLog(ended, 'ending', `触发结局【${midEnding.title}】`);
    const note = blackTechEndingNote(ended, midEnding.id);
    if (note) ended = appendLog(ended, 'ending', note);
    return ended;
  }

  const nextTurn = state.turn + 1;
  const currentNetWorth = getNetWorth(state);
  const peakNetWorth = Math.max(state.statsSummary.peakNetWorth, currentNetWorth);

  if (nextTurn > state.maxTurns) {
    const retirement = resolveRetirementEnding(state, config);
    let retired: GameState = {
      ...state,
      turn: nextTurn,
      phase: 'ended',
      endingId: retirement.id,
      statsSummary: { ...state.statsSummary, peakNetWorth },
    };
    retired = appendLog(
      retired,
      'ending',
      `年满 60 岁正式退休结算！【${retirement.title}】——${retirement.subtitle}`,
    );
    return retired;
  }

  const origin = config.origins.find((o) => o.id === state.originId);
  const mods = getTalentModifiers(state, config);
  const baseStaminaRecovery = 6 + (origin?.staminaRecoveryBonus ?? 0) + mods.staminaRecoveryDelta;

  const { activeTrends, trendNews } = rotateMarketTrends(state, config, rng);

  // Decay zone theft alerts slowly each quarter
  const cs = getCareerState(state);
  const decayedAlerts: Record<string, number> = {};
  for (const [zone, val] of Object.entries(cs.theftAlertByZone)) {
    const nextVal = Math.max(0, val - 8);
    if (nextVal > 0) decayedAlerts[zone] = nextVal;
  }

  let next: GameState = {
    ...state,
    turn: nextTurn,
    phase: 'business',
    clockMinutes: 510, // 新季度 08:30 清晨
    activeTrends,
    partTimeCountThisTurn: 0,
    partTimeIncomeThisTurn: 0,
    lastResolvedEvent: null,
    hospitalizedThisTurn: false,
    flags: state.flags.filter((f) => f !== 'breakdown_treated_this_turn'),
    careerState: {
      ...cs,
      detainedThisTurn: false,
      theftAlertByZone: decayedAlerts,
    },
    streetTrashNodes: generateStreetTrashNodes(rng),
    stats: {
      ...state.stats,
      staminaMax: computeStaminaMax(state, config),
      energy: getEffectiveEnergyMax(state, config),
      stamina: clamp(state.stats.stamina + baseStaminaRecovery, 0, computeStaminaMax(state, config)),
    },
    statsSummary: {
      ...state.statsSummary,
      peakNetWorth,
    },
  };

  if (trendNews) {
    next = appendLog(next, 'info', trendNews);
  }

  // 手机系统跨日/跨季结算：派送次日到货包裹 + 刷新拼夕夕货架 + 同步小城头条与委托
  const phoneSettled = advancePhoneDayAndDeliver(next, config, rng);
  next = phoneSettled.state;

  // 高热度下未销毁的 TG 涉敏记录会成为网安排查证据，推高热度风险
  if (next.phoneState && next.stats.heat >= 55) {
    const evidenceCount = getTgEvidenceCount(next.phoneState);
    if (evidenceCount > 0) {
      const penaltyHeat = Math.min(8, 2 + evidenceCount);
      next = {
        ...next,
        stats: {
          ...next.stats,
          heat: clamp(next.stats.heat + penaltyHeat, 0, 100),
        },
      };
      next = appendLog(
        next,
        'risk',
        `【TG取证风险】高热度排查捕获到 ${evidenceCount} 条未销毁暗网聊天记录，热度 +${penaltyHeat}！建议尽快焚毁记录。`,
      );
    }
  }

  if (autoAdvanceNext) {
    next = advanceToEventPhase(next, config, rng, { autoAdvance: true });
  }

  return next;
}

export function getRngFromState(state: GameState): Rng {
  return createRng(state.seed + state.turn * 7919 + state.logs.length * 101);
}

export function moveToLocation(
  state: GameState,
  locationId: string,
  mapId?: MapId,
): GameState {
  const targetMap = mapId ?? state.activeMapId ?? 'business';
  return {
    ...state,
    activeMapId: targetMap,
    currentLocationId: locationId,
    mapLocations: {
      business: state.mapLocations?.business ?? 'urban_village',
      living: state.mapLocations?.living ?? 'low_residence',
      [targetMap]: locationId,
    },
  };
}

export function switchActiveMap(state: GameState, mapId: MapId): GameState {
  const savedLoc =
    state.mapLocations?.[mapId] ??
    (mapId === 'business' ? 'urban_village' : 'low_residence');
  return {
    ...state,
    activeMapId: mapId,
    currentLocationId: savedLoc,
    mapLocations: {
      business: state.mapLocations?.business ?? 'urban_village',
      living: state.mapLocations?.living ?? 'low_residence',
    },
  };
}

import { normalizeClockMinutes } from './worldClock';
import type {
  FurnitureTier,
  GameConfigBundle,
  GameState,
  HomeFurnitureCategory,
  HomeState,
} from '../types/game';
import { getSkillTrainingCost } from './actionEngine';
import { ensureChenArc } from './chenArcEngine';
import { advanceClockForSleep, advanceGameMinutes, formatClock } from './cityClock';
import { completeDayOneGoal } from './dayOneGoals';
import { clamp, formatMoney, getAgeAndQuarter } from './formatters';
import { getRngFromState } from './gameLoop';
import { addItemToInventory, hasInventoryItem, removeItemFromInventory } from './inventoryEngine';
import type { Rng } from './rng';
import { applyStressDelta, computeStaminaMax, getEffectiveEnergyMax } from './stressEngine';

export interface HomeActionResult {
  ok: boolean;
  message: string;
  state: GameState;
}

export interface FurnitureTierSpec {
  tier: FurnitureTier;
  name: string;
  cost: number;
  appearance: string;
  bonusText: string;
}

export const FURNITURE_CATALOG: Record<HomeFurnitureCategory, readonly FurnitureTierSpec[]> = {
  bed: [
    {
      tier: 1,
      name: '折叠钢丝床',
      cost: 0,
      appearance: '灰蓝薄被与旧钢架',
      bonusText: '睡觉回精力 +1 · 体力 +26 · 压力 -6',
    },
    {
      tier: 2,
      name: '实木单人床',
      cost: 600,
      appearance: '原木床架、拼布被与床头柜地毯',
      bonusText: '睡觉回精力 +2 · 体力 +38 · 压力 -10 · 体力上限 +5',
    },
    {
      tier: 3,
      name: '乳胶大床带暖灯',
      cost: 1800,
      appearance: '软包床头、暖光台灯与厚绒地毯',
      bonusText: '睡觉回精力 +3（满）· 体力 +55 · 压力 -16 · 体力上限 +12',
    },
  ],
  desk: [
    {
      tier: 1,
      name: '旧折叠塑料桌',
      cost: 0,
      appearance: '白塑料方桌配蓝圆凳',
      bonusText: '居家学习 9 折 · 远程接单 ¥120–160',
    },
    {
      tier: 2,
      name: '实木书桌带台灯',
      cost: 580,
      appearance: '橡木书桌、护眼台灯与叠放书本',
      bonusText: '居家学习 85 折且压力 -2 · 远程接单 ¥190–250',
    },
    {
      tier: 3,
      name: '双屏工作台+人体工学椅',
      cost: 2200,
      appearance: '胡桃木长桌、双显示器与墙面书架',
      bonusText: '居家学习 75 折且压力 -4 · 远程接单 ¥290–380',
    },
  ],
  appliance: [
    {
      tier: 1,
      name: '单灶电磁炉+冷水花洒',
      cost: 0,
      appearance: '简易灶架、水壶与冷水花洒',
      bonusText: '做饭体力 +18/压力 -6 · 洗澡压力 -10/体力 +4',
    },
    {
      tier: 2,
      name: '双灶+电热水器+小冰箱',
      cost: 1180,
      appearance: '瓷砖橱柜、小冰箱与电热水器',
      bonusText: '做饭体力 +26/压力 -10（附家常热饭×1）· 洗澡压力 -16/体力 +8',
    },
    {
      tier: 3,
      name: '整体小厨+恒温花洒+变频空调',
      cost: 2680,
      appearance: '油烟机、高冰箱、空调与玻璃淋浴间',
      bonusText: '做饭体力 +34/压力 -14（附家常热饭×1）· 洗澡压力 -24/体力 +12',
    },
  ],
};

export const FURNITURE_LABELS: Record<HomeFurnitureCategory, string> = {
  bed: '床铺',
  desk: '书桌',
  appliance: '家电',
};

export const HOME_COOK_FALLBACK_COST = 22;
export const HOME_MAX_ENERGY_SLEEPS = 2;
export const HOME_MAX_COOKS = 3;
export const HOME_MAX_SHOWERS = 2;
export const HOME_MAX_DESK_WORK = 2;

export function ensureHomeState(state: GameState): HomeState {
  const existing = state.homeState;
  const reset = !existing || existing.lastResetTurn !== state.turn;
  return {
    deliveries: existing?.deliveries ?? [],
    bedLevel: existing?.bedLevel ?? 1,
    deskLevel: existing?.deskLevel ?? 1,
    applianceLevel: existing?.applianceLevel ?? 1,
    sleepsThisTurn: reset ? 0 : (existing?.sleepsThisTurn ?? 0),
    cookedThisTurn: reset ? 0 : (existing?.cookedThisTurn ?? 0),
    showeredThisTurn: reset ? 0 : (existing?.showeredThisTurn ?? 0),
    deskWorkThisTurn: reset ? 0 : (existing?.deskWorkThisTurn ?? 0),
    lastResetTurn: state.turn,
  };
}

function appendHomeLog(
  state: GameState,
  kind: 'info' | 'income' | 'risk',
  text: string,
): GameState {
  const { label } = getAgeAndQuarter(state.turn, state.maxTurns);
  return {
    ...state,
    logs: [
      {
        id: `home_${state.turn}_${state.logs.length}_${Math.random().toString(36).slice(2, 6)}`,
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

export interface HomeAccessStatus {
  allowed: boolean;
  status: 'renting' | 'arrears_warning' | 'arrears_locked' | 'unrented' | 'evicted';
  notice: string;
}

export function getHomeAccessStatus(state: GameState): HomeAccessStatus {
  const arc = ensureChenArc(state);
  if (arc.renting) {
    if (arc.arrearsCount >= 2) {
      return {
        allowed: false,
        status: 'arrears_locked',
        notice: '门上贴着陈姐的催租条：连欠两期房租，先去二号楼找陈姐结清再进门。',
      };
    }
    if (
      arc.arrearsCount >= 1 ||
      state.flags.includes('chen_arrears') ||
      state.flags.includes('chen_rent_hide') ||
      arc.rentGrace
    ) {
      return {
        allowed: true,
        status: 'arrears_warning',
        notice: '门上贴着陈姐的提醒纸条：手头宽裕了记得把房租补齐。',
      };
    }
    return { allowed: true, status: 'renting', notice: '回到出租屋（顶楼单间）' };
  }
  if (arc.stage === 'unmet') {
    return {
      allowed: false,
      status: 'unrented',
      notice: '顶楼单间还未租下 · 去二号楼门口找陈姐看房（押一付一 ¥900）',
    };
  }
  return {
    allowed: false,
    status: 'evicted',
    notice: '已退租或租约失效 · 去二号楼找陈姐重新续租后方可进门',
  };
}

export function sleepAtHome(state: GameState, config: GameConfigBundle): HomeActionResult {
  const home = ensureHomeState(state);
  const bed = home.bedLevel;
  const energyGain = (home.sleepsThisTurn ?? 0) < HOME_MAX_ENERGY_SLEEPS ? bed : 0;
  const stamGain = bed === 3 ? 55 : bed === 2 ? 38 : 26;
  const stressDelta = bed === 3 ? -16 : bed === 2 ? -10 : -6;

  let next = advanceClockForSleep(state, config.clock);
  const energyMax = getEffectiveEnergyMax(next, config);
  next = {
    ...next,
    stats: {
      ...next.stats,
      energy: clamp(next.stats.energy + energyGain, 0, Math.max(next.stats.energy, energyMax)),
      stamina: clamp(next.stats.stamina + stamGain, 0, next.stats.staminaMax),
    },
    homeState: { ...home, sleepsThisTurn: (home.sleepsThisTurn ?? 0) + 1 },
  };
  next = applyStressDelta(next, config, stressDelta);
  // Report actual changes after caps and stress modifiers, including a midnight wrap.
  const start = normalizeClockMinutes(state.clockMinutes);
  const end = normalizeClockMinutes(next.clockMinutes);
  const delta = (key: 'energy' | 'stamina' | 'stress') => {
    const change = next.stats[key] - state.stats[key];
    return (change > 0 ? '+' : '') + change;
  };
  const msg = `${formatClock(start)}→${end < start ? '次日' : ''}${formatClock(end)} 醒来 · ` +
    `精力${delta('energy')} 体力${delta('stamina')} 压力${delta('stress')}` +
    (energyGain === 0 ? ' · 本季回精次数已满' : '');
  next = appendHomeLog(next, 'info', `【出租屋】${msg}`);
  return { ok: true, message: msg, state: next };
}

export function cookAtHome(state: GameState, config: GameConfigBundle): HomeActionResult {
  const home = ensureHomeState(state);
  if ((home.cookedThisTurn ?? 0) >= HOME_MAX_COOKS) {
    return { ok: false, message: '本季已经自己做过三顿饭了，换个口味吧。', state };
  }
  const hasPack = hasInventoryItem(state, 'grocery_pack');
  if (!hasPack && state.cash < HOME_COOK_FALLBACK_COST) {
    return { ok: false, message: `缺少食材包，临时买菜需 ${formatMoney(HOME_COOK_FALLBACK_COST)}`, state };
  }
  const app = home.applianceLevel;
  const stamGain = app === 3 ? 34 : app === 2 ? 26 : 18;
  const stressDelta = app === 3 ? -14 : app === 2 ? -10 : -6;

  let next = hasPack
    ? removeItemFromInventory(state, 'grocery_pack', 1)
    : { ...state, cash: state.cash - HOME_COOK_FALLBACK_COST };
  next = {
    ...next,
    clockMinutes: advanceGameMinutes(next.clockMinutes, 45),
    stats: {
      ...next.stats,
      stamina: clamp(next.stats.stamina + stamGain, 0, next.stats.staminaMax),
    },
    homeState: { ...home, cookedThisTurn: (home.cookedThisTurn ?? 0) + 1 },
  };
  next = applyStressDelta(next, config, stressDelta);

  let extraMeal = '';
  if (app >= 2) {
    const packed = addItemToInventory(next, config, 'home_meal', 1);
    if (packed.ok) {
      next = packed.state;
      extraMeal = ' · 打包「家常热饭」×1';
    }
  }
  const costNote = hasPack ? '消耗食材包×1' : `菜钱 -${formatMoney(HOME_COOK_FALLBACK_COST)}`;
  const msg = `自己做饭（${costNote}）· 体力 +${stamGain} · 压力 ${stressDelta}${extraMeal}`;
  next = appendHomeLog(next, 'info', `【小厨房】${msg}`);
  return { ok: true, message: msg, state: next };
}

export function showerAtHome(state: GameState, config: GameConfigBundle): HomeActionResult {
  const home = ensureHomeState(state);
  if ((home.showeredThisTurn ?? 0) >= HOME_MAX_SHOWERS) {
    return { ok: false, message: '本季热水澡次数已用完，歇会儿再来。', state };
  }
  const app = home.applianceLevel;
  const stressDelta = app === 3 ? -24 : app === 2 ? -16 : -10;
  const stamGain = app === 3 ? 12 : app === 2 ? 8 : 4;

  let next: GameState = {
    ...state,
    clockMinutes: advanceGameMinutes(state.clockMinutes, 25),
    stats: {
      ...state.stats,
      stamina: clamp(state.stats.stamina + stamGain, 0, nextStaminaMax(state, config)),
    },
    homeState: { ...home, showeredThisTurn: (home.showeredThisTurn ?? 0) + 1 },
  };
  next = applyStressDelta(next, config, stressDelta);
  const label = app === 3 ? '恒温热水澡' : app === 2 ? '热水澡' : '冷水冲澡';
  const msg = `${label} · 压力 ${stressDelta} · 体力 +${stamGain}`;
  next = appendHomeLog(next, 'info', `【卫生间】${msg}`);
  return { ok: true, message: msg, state: next };
}

function nextStaminaMax(state: GameState, config: GameConfigBundle): number {
  return Math.max(state.stats.staminaMax, computeStaminaMax(state, config));
}

export function getDeskStudyDiscount(deskLevel: FurnitureTier): number {
  return deskLevel === 3 ? 0.75 : deskLevel === 2 ? 0.85 : 0.9;
}

export function studyAtHomeDesk(
  state: GameState,
  config: GameConfigBundle,
  skillId: 'eloquence' | 'finance',
): HomeActionResult {
  const home = ensureHomeState(state);
  const def = config.skills.find((s) => s.id === skillId);
  const curr = state.skills[skillId] ?? 0;
  const maxLvl = def?.maxLevel ?? 10;
  if (curr >= maxLvl) return { ok: false, message: '该技能已满级', state };
  if (state.stats.energy < 1) return { ok: false, message: '精力不足', state };

  const discount = getDeskStudyDiscount(home.deskLevel);
  const cost = Math.round(getSkillTrainingCost(curr) * discount);
  if (state.cash < cost) return { ok: false, message: `学习资料需 ${formatMoney(cost)}`, state };

  const stressDelta = home.deskLevel === 3 ? -4 : home.deskLevel === 2 ? -2 : 0;
  let next: GameState = {
    ...state,
    cash: state.cash - cost,
    clockMinutes: advanceGameMinutes(state.clockMinutes, 120),
    stats: { ...state.stats, energy: state.stats.energy - 1 },
    skills: { ...state.skills, [skillId]: curr + 1 },
    homeState: home,
  };
  if (stressDelta !== 0) next = applyStressDelta(next, config, stressDelta);
  const msg = `书桌自学「${def?.name ?? skillId}」+1（-${formatMoney(cost)} · 享 ${Math.round(discount * 100)}折）${stressDelta ? ` · 压力 ${stressDelta}` : ''}`;
  next = appendHomeLog(next, 'info', `【书桌】${msg}`);
  return { ok: true, message: msg, state: next };
}

export function workAtHomeDesk(
  state: GameState,
  _config: GameConfigBundle,
  rng?: Rng,
): HomeActionResult {
  const home = ensureHomeState(state);
  if ((home.deskWorkThisTurn ?? 0) >= HOME_MAX_DESK_WORK) {
    return { ok: false, message: '本季远程零单已接满（2/2）', state };
  }
  if (state.stats.energy < 1) return { ok: false, message: '精力不足', state };
  if (state.stats.stamina < 10) return { ok: false, message: '体力不足（需 10）', state };

  const r = rng ?? getRngFromState(state);
  const [lo, hi] =
    home.deskLevel === 3 ? [290, 380] : home.deskLevel === 2 ? [190, 250] : [120, 160];
  const skillBonus = (state.skills.finance + state.skills.eloquence) * 8;
  const pay = r.int(lo, hi) + skillBonus;

  let next: GameState = {
    ...state,
    cash: state.cash + pay,
    clockMinutes: advanceGameMinutes(state.clockMinutes, 150),
    stats: {
      ...state.stats,
      energy: state.stats.energy - 1,
      stamina: clamp(state.stats.stamina - 10, 0, state.stats.staminaMax),
    },
    homeState: { ...home, deskWorkThisTurn: (home.deskWorkThisTurn ?? 0) + 1 },
    statsSummary: {
      ...state.statsSummary,
      totalEarned: state.statsSummary.totalEarned + pay,
    },
  };
  const dayOne = completeDayOneGoal(next, 'job');
  next = dayOne.state;
  const msg = `书桌远程接单完成 +${formatMoney(pay)}（含技能加成 +¥${skillBonus}）`;
  next = appendHomeLog(next, 'income', `【书桌接单】${msg}`);
  return { ok: true, message: msg, state: next };
}

export function orderHomeFurniture(
  state: GameState,
  category: HomeFurnitureCategory,
): HomeActionResult {
  const home = ensureHomeState(state);
  if (home.deliveries?.includes(category)) return { ok: false, message: '已送达，请先摆放。', state };
  const field =
    category === 'bed' ? 'bedLevel' : category === 'desk' ? 'deskLevel' : 'applianceLevel';
  const current = home[field];
  if (current >= 3) {
    return { ok: false, message: `${FURNITURE_LABELS[category]}已升至最高 Lv.3`, state };
  }
  const nextSpec = FURNITURE_CATALOG[category][current];
  if (state.cash < nextSpec.cost) {
    return { ok: false, message: `升级「${nextSpec.name}」需 ${formatMoney(nextSpec.cost)}`, state };
  }
  const message = `网购「${nextSpec.name}」-${formatMoney(nextSpec.cost)}，已送到门口，摆放后生效。`;
  const next = { ...state, cash: state.cash - nextSpec.cost,
    homeState: { ...home, deliveries: [...(home.deliveries ?? []), category] } };
  return { ok: true, message, state: appendHomeLog(next, 'info', message) };
}

export function upgradeHomeFurniture(
  state: GameState,
  config: GameConfigBundle,
  category: HomeFurnitureCategory,
): HomeActionResult {
  const home = ensureHomeState(state);
  const field =
    category === 'bed' ? 'bedLevel' : category === 'desk' ? 'deskLevel' : 'applianceLevel';
  const current = home[field];
  if (current >= 3) {
    return { ok: false, message: `${FURNITURE_LABELS[category]}已升至最高 Lv.3`, state };
  }
  const nextSpec = FURNITURE_CATALOG[category][current];
  if (!home.deliveries?.includes(category)) return { ok: false, message: '请先网购家具。', state };
  const nextHome: HomeState = { ...home, [field]: (current + 1) as FurnitureTier,
    deliveries: home.deliveries.filter(item => item !== category) };
  let next: GameState = { ...state, homeState: nextHome };
  const staminaMax = computeStaminaMax(next, config);
  next = {
    ...next,
    stats: {
      ...next.stats,
      staminaMax,
      stamina: Math.min(staminaMax, next.stats.stamina + (category === 'bed' ? 5 : 0)),
    },
  };
  const msg = `${FURNITURE_LABELS[category]}升至 Lv.${current + 1}「${nextSpec.name}」（已摆放）`;
  next = appendHomeLog(next, 'info', `【家居升级】${msg} · ${nextSpec.bonusText}`);
  return { ok: true, message: msg, state: next };
}

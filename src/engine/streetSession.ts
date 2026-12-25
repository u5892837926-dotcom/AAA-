import type {
  GameConfigBundle,
  GameState,
  SkillKey,
} from '../types/game';
import type { StreetShopId } from '../street/streetBridge';
import { getSkillTrainingCost, performQuarterlyAction } from './actionEngine';
import {
  executeDeliveryWork,
  getCareerState,
  switchActiveCareer,
  unlockCareer,
} from './careerEngine';
import { checkChoiceRequirement, resolveEventChoice } from './eventEngine';
import { formatMoney, getAgeAndQuarter } from './formatters';
import {
  advanceToEventPhase,
  createNewGame,
  getRngFromState,
  proceedToActionPhase,
  startNextQuarter,
} from './gameLoop';
import { buyShopItem, hasInventoryItem } from './inventoryEngine';
import { getNpcFavorability, getNpcFavorabilityTier } from './npcEngine';
import {
  calculatePartTimePay,
  checkPartTimeRequirements,
  performPartTimeJob,
} from './parttimeEngine';
import { loadGameAsync, saveGameAsync, type SaveSlot } from './storage';

export const STREET_SAVE_SLOT: SaveSlot = 'auto';
export const PERIOD_CLOCK_MINUTES = [375, 720, 1100, 1290] as const;
export const PERIOD_LABELS = ['清晨 06:15', '正午 12:00', '黄昏 18:20', '夜晚 21:30'] as const;

export function periodFromClockMinutes(clockMinutes?: number): number {
  const mins = ((clockMinutes ?? 720) % 1440 + 1440) % 1440;
  if (mins < 570) return 0; // 00:00 - 09:29 清晨
  if (mins < 990) return 1; // 09:30 - 16:29 正午
  if (mins < 1200) return 2; // 16:30 - 19:59 黄昏
  return 3; // 20:00 - 23:59 夜晚
}

export function clockMinutesFromPeriod(period: number): number {
  const idx = Math.max(0, Math.min(3, Math.round(period)));
  return PERIOD_CLOCK_MINUTES[idx];
}

export async function persistStreetState(
  state: GameState,
  slot: SaveSlot = STREET_SAVE_SLOT,
): Promise<boolean> {
  const { label } = getAgeAndQuarter(state.turn, state.maxTurns);
  return saveGameAsync(state, slot, label);
}

export async function loadOrCreateStreetSession(
  config: GameConfigBundle,
  slot: SaveSlot = STREET_SAVE_SLOT,
): Promise<{ state: GameState; loadedFromSave: boolean }> {
  const loaded = await loadGameAsync(slot, config);
  if (loaded) {
    return { state: loaded, loadedFromSave: true };
  }
  const fresh = createNewGame(config, 'urban_village_youth', [], 'normal');
  await persistStreetState(fresh, slot);
  return { state: fresh, loadedFromSave: false };
}

export async function resetStreetSession(
  config: GameConfigBundle,
  slot: SaveSlot = STREET_SAVE_SLOT,
): Promise<GameState> {
  const fresh = createNewGame(config, 'urban_village_youth', [], 'normal');
  await persistStreetState(fresh, slot);
  return fresh;
}

export interface StreetShopActionView {
  id: string;
  label: string;
  detail: string;
  costTag?: string;
  rewardTag?: string;
  kind: 'work' | 'shop' | 'study' | 'rest' | 'career';
  disabled: boolean;
  disabledReason?: string;
}

export interface StreetShopProfile {
  id: StreetShopId;
  name: string;
  address: string;
  subtitle: string;
  keeperNote: string;
  actionIds: readonly string[];
}

export const DONGQIAO_SHOP_PROFILES: Record<StreetShopId, StreetShopProfile> = {
  nanfeng_florist: {
    id: 'nanfeng_florist',
    name: '南风花房',
    address: '东桥街 1 号',
    subtitle: '鲜花速递与邻里门面',
    keeperNote: '「花束急送缺靠谱骑手，跑熟了这片街区熟客单少不了。」',
    actionIds: ['florist_unlock_delivery', 'florist_delivery_run', 'florist_buy_tea'],
  },
  dongqiao_books: {
    id: 'dongqiao_books',
    name: '东桥书局',
    address: '东桥街 2 号',
    subtitle: '旧书、教辅与静读角',
    keeperNote: '「嘴皮子利索、账算得明白，在这条街上就不愁饿肚子。」',
    actionIds: ['books_study_eloquence', 'books_study_finance'],
  },
  camellia_cafe: {
    id: 'camellia_cafe',
    name: '山茶咖啡',
    address: '东桥街 3 号',
    subtitle: '手冲咖啡与慢时光',
    keeperNote: '「赶工累了坐靠窗吧台歇歇，早晚班缺人也可以顺手帮个忙。」',
    actionIds: ['cafe_parttime', 'cafe_coffee', 'cafe_rest'],
  },
  rihe_bakery: {
    id: 'rihe_bakery',
    name: '日和面包',
    address: '东桥街 4 号',
    subtitle: '刚出炉的烟火甜香',
    keeperNote: '「后厨揉面打包每天忙不过来，想学手艺随时系上围裙。」',
    actionIds: ['bakery_helper', 'bakery_unlock_cook'],
  },
  qinghe_store: {
    id: 'qinghe_store',
    name: '青禾商店',
    address: '东桥街 5 号',
    subtitle: '街坊便利与日用杂货',
    keeperNote: '「饮料、药包、送人茶礼都有，货车刚到店，搭把手搬一趟也结钱。」',
    actionIds: ['store_porter', 'store_buy_energy', 'store_buy_med', 'store_buy_tea'],
  },
};

function ensureActionPhase(state: GameState): GameState {
  return state.phase === 'business' ? proceedToActionPhase(state) : state;
}

function getPartTimeView(
  state: GameState,
  config: GameConfigBundle,
  jobId: string,
  actionId: string,
  label: string,
  detail: string,
): StreetShopActionView {
  const job = config.parttime.find((p) => p.id === jobId);
  if (!job) {
    return {
      id: actionId,
      label,
      detail,
      kind: 'work',
      disabled: true,
      disabledReason: '岗位配置缺失',
    };
  }
  const chk = checkPartTimeRequirements(state, config, job);
  const pay = calculatePartTimePay(state, job, config);
  return {
    id: actionId,
    label,
    detail,
    costTag: `-${job.energyCost} 精力 · -${job.staminaCost} 体力`,
    rewardTag: `预计 +${formatMoney(pay)}`,
    kind: 'work',
    disabled: !chk.ok,
    disabledReason: chk.reason,
  };
}

function getItemBuyView(
  state: GameState,
  config: GameConfigBundle,
  itemId: string,
  actionId: string,
  label: string,
  detail: string,
): StreetShopActionView {
  const item = config.items.find((i) => i.id === itemId);
  if (!item) {
    return {
      id: actionId,
      label,
      detail,
      kind: 'shop',
      disabled: true,
      disabledReason: '商品不存在',
    };
  }
  const alreadyOwned = !item.stackable && hasInventoryItem(state, itemId);
  const notEnough = state.cash < item.price;
  return {
    id: actionId,
    label,
    detail,
    costTag: `-${formatMoney(item.price)}`,
    rewardTag: `收入背包`,
    kind: 'shop',
    disabled: alreadyOwned || notEnough,
    disabledReason: alreadyOwned ? '已持有' : notEnough ? `需 ${formatMoney(item.price)}` : undefined,
  };
}

function getStudyView(
  state: GameState,
  config: GameConfigBundle,
  skillId: SkillKey,
  actionId: string,
  label: string,
  detail: string,
): StreetShopActionView {
  const def = config.skills.find((s) => s.id === skillId);
  const curr = state.skills[skillId] ?? 0;
  const maxLvl = def?.maxLevel ?? 10;
  const cost = getSkillTrainingCost(curr);
  const isMax = curr >= maxLvl;
  const noEnergy = state.stats.energy < 1;
  const noCash = state.cash < cost;
  return {
    id: actionId,
    label,
    detail: `${detail}（当前 Lv.${curr}/${maxLvl}）`,
    costTag: `-${formatMoney(cost)} · -1 精力`,
    rewardTag: `${def?.name ?? skillId} +1`,
    kind: 'study',
    disabled: isMax || noEnergy || noCash,
    disabledReason: isMax
      ? '已达满级'
      : noEnergy
        ? '精力不足'
        : noCash
          ? `需 ${formatMoney(cost)}`
          : undefined,
  };
}

export function getStreetShopActions(
  state: GameState,
  config: GameConfigBundle,
  shopId: StreetShopId,
): StreetShopActionView[] {
  const cs = getCareerState(state);

  switch (shopId) {
    case 'camellia_cafe':
      return [
        getPartTimeView(
          state,
          config,
          'night_helper',
          'cafe_parttime',
          '吧台打零工',
          '协助山茶咖啡备杯打包与收拾桌台，零门槛现结工钱。',
        ),
        getItemBuyView(
          state,
          config,
          'coffee',
          'cafe_coffee',
          '买杯冰美式',
          '山茶咖啡现萃冰美式，放入随身包随时恢复精力 +1、降压 -4。',
        ),
        {
          id: 'cafe_rest',
          label: '靠窗歇口气',
          detail: '坐在窗边晒会儿太阳、放空发呆，恢复体力并舒缓压力。',
          costTag: '-1 精力',
          rewardTag: '体力 +22 · 压力 -4',
          kind: 'rest',
          disabled: state.stats.energy < 1,
          disabledReason: state.stats.energy < 1 ? '精力不足' : undefined,
        },
      ];

    case 'qinghe_store':
      return [
        getPartTimeView(
          state,
          config,
          'village_porter',
          'store_porter',
          '帮店里卸货理货',
          '零门槛日结散工，帮青禾商店搬货上柜。',
        ),
        getItemBuyView(
          state,
          config,
          'energy_drink',
          'store_buy_energy',
          '买魔爪功能饮料',
          '赶单必备提神水（随身包饮用 +1 精力）。',
        ),
        getItemBuyView(
          state,
          config,
          'medicine_kit',
          'store_buy_med',
          '买外伤急救药包',
          '备着防擦伤磕碰（使用恢复体力 +18）。',
        ),
        getItemBuyView(
          state,
          config,
          'tea_gift_box',
          'store_buy_tea',
          '买茶叶礼盒',
          '体面街坊伴手礼，走亲访友或联系老同学大宇都能用得上。',
        ),
      ];

    case 'rihe_bakery': {
      const cookUnlocked = cs.careers.night_cook.unlocked;
      const cookActive = cs.activeCareer === 'night_cook';
      return [
        getPartTimeView(
          state,
          config,
          'night_helper',
          'bakery_helper',
          '后厨帮工打包',
          '帮忙打包刚出炉的吐司点心，零门槛现结并概率涨手艺。',
        ),
        {
          id: 'bakery_unlock_cook',
          label: cookUnlocked
            ? cookActive
              ? '已激活「夜市帮厨」'
              : '切换为「夜市帮厨」'
            : '拜师解锁「夜市帮厨」',
          detail: cookUnlocked
            ? '切换当前主职业为夜市帮厨（需 1 精力）。'
            : '向日和面包后厨师傅免费拜师，解锁餐饮帮厨职业线。',
          costTag: cookUnlocked ? (cookActive ? undefined : '-1 精力') : '免费',
          rewardTag: cookUnlocked ? (cookActive ? '当前生效' : '激活职业') : '新职业资格',
          kind: 'career',
          disabled: cookActive || (cookUnlocked && state.stats.energy < 1),
          disabledReason: cookActive
            ? '当前已激活'
            : cookUnlocked && state.stats.energy < 1
              ? '精力不足'
              : undefined,
        },
      ];
    }

    case 'dongqiao_books':
      return [
        getStudyView(
          state,
          config,
          'eloquence',
          'books_study_eloquence',
          '研读口才与交际',
          '在静读角精读说话之道，提升谈单与谈判底气。',
        ),
        getStudyView(
          state,
          config,
          'finance',
          'books_study_finance',
          '翻阅理财与账务',
          '学习账目与成本控制，为开店做生意打底子。',
        ),
      ];

    case 'nanfeng_florist': {
      const delivProg = cs.careers.delivery;
      const delivUnlocked = delivProg.unlocked;
      const delivActive = cs.activeCareer === 'delivery';
      return [
        {
          id: 'florist_unlock_delivery',
          label: delivUnlocked
            ? delivActive
              ? '「城市外卖员」已激活'
              : '切换为「城市外卖员」'
            : '注册「城市外卖员」跑腿资格',
          detail: delivUnlocked
            ? `当前 Lv.${delivProg.level}（经验 ${delivProg.xp}/100），切换后可在本店接鲜花急送单。`
            : '交 ¥300 装备押金注册同城配送资格，解锁东桥街鲜花跑腿单。',
          costTag: delivUnlocked ? (delivActive ? undefined : '-1 精力') : '-¥300',
          rewardTag: delivUnlocked ? (delivActive ? '当前生效' : '激活职业') : '解锁职业',
          kind: 'career',
          disabled:
            delivActive ||
            (!delivUnlocked && state.cash < 300) ||
            (delivUnlocked && state.stats.energy < 1),
          disabledReason: delivActive
            ? '当前已激活'
            : !delivUnlocked && state.cash < 300
              ? '需 ¥300'
              : delivUnlocked && state.stats.energy < 1
                ? '精力不足'
                : undefined,
        },
        {
          id: 'florist_delivery_run',
          label: '接一趟东桥街跑腿派送',
          detail: delivActive
            ? `调用「城市外卖员」职业系统派送鲜花/低档区急单（Lv.${delivProg.level} · 经验 ${delivProg.xp}/100）。`
            : '需先注册并激活「城市外卖员」职业资格。',
          costTag: '-1 精力 · -12 体力',
          rewardTag: `实发薪资 · +25 职业XP`,
          kind: 'work',
          disabled: !delivActive || state.stats.energy < 1,
          disabledReason: !delivActive
            ? '需先激活城市外卖员'
            : state.stats.energy < 1
              ? '精力不足'
              : undefined,
        },
        getItemBuyView(
          state,
          config,
          'tea_gift_box',
          'florist_buy_tea',
          '置办体面伴手礼',
          '挑一盒茶叶礼盒放随身包，联系熟人拉关系很管用。',
        ),
      ];
    }
  }
}

export interface StreetActionResult {
  ok: boolean;
  message: string;
  cashDelta: number;
  state: GameState;
}

export function executeStreetShopAction(
  state: GameState,
  config: GameConfigBundle,
  shopId: StreetShopId,
  actionId: string,
): StreetActionResult {
  const rng = getRngFromState(state);
  const prevCash = state.cash;
  const finish = (res: { ok: boolean; message: string; state: GameState }): StreetActionResult => ({
    ok: res.ok,
    message: res.message,
    cashDelta: res.state.cash - prevCash,
    state: res.state,
  });

  if (shopId === 'camellia_cafe') {
    if (actionId === 'cafe_parttime') {
      return finish(performPartTimeJob(state, config, 'night_helper', rng));
    }
    if (actionId === 'cafe_coffee') {
      return finish(buyShopItem(state, config, 'coffee'));
    }
    if (actionId === 'cafe_rest') {
      return finish(
        performQuarterlyAction(ensureActionPhase(state), config, 'rest_recover', rng),
      );
    }
  }

  if (shopId === 'qinghe_store') {
    if (actionId === 'store_porter') {
      return finish(performPartTimeJob(state, config, 'village_porter', rng));
    }
    if (actionId === 'store_buy_energy') {
      return finish(buyShopItem(state, config, 'energy_drink'));
    }
    if (actionId === 'store_buy_med') {
      return finish(buyShopItem(state, config, 'medicine_kit'));
    }
    if (actionId === 'store_buy_tea') {
      return finish(buyShopItem(state, config, 'tea_gift_box'));
    }
  }

  if (shopId === 'rihe_bakery') {
    if (actionId === 'bakery_helper') {
      return finish(performPartTimeJob(state, config, 'night_helper', rng));
    }
    if (actionId === 'bakery_unlock_cook') {
      const cs = getCareerState(state);
      if (cs.careers.night_cook.unlocked) {
        return finish(switchActiveCareer(state, config, 'night_cook'));
      }
      return finish(unlockCareer(state, config, 'night_cook', 'night_market'));
    }
  }

  if (shopId === 'dongqiao_books') {
    if (actionId === 'books_study_eloquence') {
      return finish(
        performQuarterlyAction(ensureActionPhase(state), config, 'study_skill', rng, {
          skillId: 'eloquence',
        }),
      );
    }
    if (actionId === 'books_study_finance') {
      return finish(
        performQuarterlyAction(ensureActionPhase(state), config, 'study_skill', rng, {
          skillId: 'finance',
        }),
      );
    }
  }

  if (shopId === 'nanfeng_florist') {
    if (actionId === 'florist_unlock_delivery') {
      const cs = getCareerState(state);
      if (cs.careers.delivery.unlocked) {
        return finish(switchActiveCareer(state, config, 'delivery'));
      }
      return finish(unlockCareer(state, config, 'delivery', 'delivery_hub'));
    }
    if (actionId === 'florist_delivery_run') {
      return finish(executeDeliveryWork(state, config, 'low_residence', rng));
    }
    if (actionId === 'florist_buy_tea') {
      return finish(buyShopItem(state, config, 'tea_gift_box'));
    }
  }

  return { ok: false, message: '未知的店铺互动项', cashDelta: 0, state };
}

export interface StreetQuarterAdvanceResult {
  state: GameState;
  summary: string;
  eventNote: string | null;
  cashDelta: number;
}

export function advanceStreetQuarter(
  state: GameState,
  config: GameConfigBundle,
): StreetQuarterAdvanceResult {
  const prevCash = state.cash;
  const rng = getRngFromState(state);
  let settled = advanceToEventPhase(state, config, rng, { autoAdvance: false });
  let eventNote: string | null = null;

  if (settled.phase === 'event' && settled.currentEventId) {
    const evt = config.events.find((e) => e.id === settled.currentEventId);
    if (evt) {
      const eligibleChoice =
        evt.choices.find((ch) => checkChoiceRequirement(settled, ch, config).ok) ??
        evt.choices[0];
      if (eligibleChoice) {
        const resolved = resolveEventChoice(
          settled,
          config,
          eligibleChoice.id,
          getRngFromState(settled),
        );
        if (resolved.ok) {
          settled = resolved.state;
          eventNote = `【${evt.title}】${resolved.message}`;
        }
      }
    }
  }

  if (settled.phase === 'ended') {
    return {
      state: settled,
      summary: '本轮人生已迎来结局，可在存档菜单中重开。',
      eventNote,
      cashDelta: settled.cash - prevCash,
    };
  }

  const next = startNextQuarter(settled, config, getRngFromState(settled), false);
  const { label } = getAgeAndQuarter(next.turn, next.maxTurns);
  return {
    state: next,
    summary: `已进入 ${label}，精力已回满。`,
    eventNote,
    cashDelta: next.cash - prevCash,
  };
}

export interface StreetHudSummary {
  cash: number;
  cashText: string;
  ageLabel: string;
  turn: number;
  energy: number;
  energyMax: number;
  stamina: number;
  staminaMax: number;
  stress: number;
  careerLabel: string;
  careerLevel: number;
  careerXp: number;
  partTimeUsed: number;
  dayuFavor: number;
  dayuFavorLabel: string;
  dayuFavorColor: string;
  activeTrendText: string;
  recentLogs: Array<{ id: string; ageLabel: string; kind: string; text: string }>;
}

export function getStreetHudSummary(
  state: GameState,
  config: GameConfigBundle,
): StreetHudSummary {
  const { label } = getAgeAndQuarter(state.turn, state.maxTurns);
  const cs = getCareerState(state);
  const activeCareerDef = cs.activeCareer
    ? config.careers.find((c) => c.id === cs.activeCareer)
    : undefined;
  const activeProg = cs.activeCareer ? cs.careers[cs.activeCareer] : undefined;
  const dayuFav = getNpcFavorability(state, 'old_classmate');
  const dayuTier = getNpcFavorabilityTier(dayuFav);
  const activeTrend = state.activeTrends[0]
    ? config.trends.find((t) => t.id === state.activeTrends[0].trendId)
    : undefined;

  return {
    cash: state.cash,
    cashText: formatMoney(state.cash),
    ageLabel: label,
    turn: state.turn,
    energy: state.stats.energy,
    energyMax: state.stats.energyMax,
    stamina: Math.round(state.stats.stamina),
    staminaMax: Math.round(state.stats.staminaMax),
    stress: Math.round(state.stats.stress),
    careerLabel: activeCareerDef ? activeCareerDef.name : '自由谋生',
    careerLevel: activeProg ? activeProg.level : 1,
    careerXp: activeProg ? activeProg.xp : 0,
    partTimeUsed: state.partTimeCountThisTurn ?? 0,
    dayuFavor: dayuFav,
    dayuFavorLabel: dayuTier.label,
    dayuFavorColor: dayuTier.color,
    activeTrendText: activeTrend ? activeTrend.name : '街市平稳',
    recentLogs: state.logs.slice(0, 6).map((l) => ({
      id: l.id,
      ageLabel: l.ageLabel,
      kind: l.kind,
      text: l.text,
    })),
  };
}

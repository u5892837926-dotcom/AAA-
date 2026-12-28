import { settleMinigameOutcome, validateMinigameLaunch, type MinigamePlayOutcome } from './minigameEngine';
import type {
  GameConfigBundle,
  GameState,
  SkillKey,
} from '../types/game';
import type { StreetShopId } from '../street/streetBridge';
import { getSkillTrainingCost, performQuarterlyAction } from './actionEngine';
import { actionClockMinutes, advanceClockForAction, formatClock } from './cityClock';
import {
  executeDeliveryWork,
  getCareerState,
  switchActiveCareer,
  unlockCareer,
} from './careerEngine';
import { adjustArcNpcFavor } from './npcArcCore';
import { applyStressDelta, getEffectiveEnergyMax, getEffectiveStressModifiers } from './stressEngine';
import { recordChange, finishReport } from './streetJournal';
import { checkChoiceRequirement, resolveEventChoice } from './eventEngine';
import { formatMoney, getAgeAndQuarter } from './formatters';
import {
  advanceToEventPhase,
  createNewGame,
  getRngFromState,
  proceedToActionPhase,
  startNextQuarter,
} from './gameLoop';
import { addItemToInventory, getInventoryState, DEFAULT_INVENTORY_STATE, buyShopItem, hasInventoryItem } from './inventoryEngine';
import { getNpcFavorability, getNpcFavorabilityTier } from './npcEngine';
import {
  calculatePartTimePay,
  checkPartTimeRequirements,
  performPartTimeJob,
} from './parttimeEngine';
import { loadGameAsync, saveGameAsync, type SaveSlot } from './storage';
import {
  WANG_PARTNER_COST,
  WANG_POACH_COST,
  chooseWangOpportunityBranch,
  clearWangUnreadNotice,
  ensureWangArc,
  evaluateWangArcOnQuarterAdvance,
  getWangArcOverview,
  getWangShopModifiers,
  interactWithWang,
  recordStreetWorkForWangArc,
  sendGiftToWangViaPhone,
} from './wangArcEngine';
import {
  LIU_DEPUTY_COST,
  LIU_POACH_COST,
  chooseLiuOpportunityBranch,
  clearLiuUnreadNotice,
  ensureLiuArc,
  evaluateLiuArcOnQuarterAdvance,
  getLiuArcOverview,
  getLiuShopModifiers,
  interactWithLiu,
  recordStreetWorkForLiuArc,
  sendGiftToLiuViaPhone,
} from './liuArcEngine';
import {
  chooseChenOpportunityBranch,
  clearChenUnreadNotice,
  ensureChenArc,
  evaluateChenArcOnQuarterAdvance,
  getChenArcOverview,
  getChenDialogue,
  interactWithChen,
  isChenArrearsAvailable,
  isChenOpportunityReady,
  isChenRentDayDue,
  isChenRepairAvailable,
  isChenSubletAvailable,
  sendGiftToChenViaPhone,
  type ChenInteractionId,
} from './chenArcEngine';
import {
  ZHOU_NPC_ID,
  chooseZhouOpportunityBranch,
  clearZhouUnreadNotice,
  ensureZhouArc,
  evaluateZhouArcOnQuarterAdvance,
  getZhouArcOverview,
  getZhouDialogue,
  getZhouGrayIncome,
  getZhouGrayThreshold,
  interactWithZhou,
  isZhouFavorAvailable,
  isZhouHandoverAvailable,
  isZhouMeetAvailable,
  isZhouOpportunityReady,
  isZhouPatrolAvailable,
  isZhouReminderAvailable,
  sendGiftToZhouViaPhone,
  type ZhouInteractionId,
} from './zhouArcEngine';
import {
  chooseDayuOpportunityBranch,
  clearDayuUnreadNotice,
  ensureDayuArc,
  evaluateDayuArcOnQuarterAdvance,
  getDayuArcOverview,
  getDayuLunchPay,
  getDayuMorningPay,
  getDayuPartnerCost,
  getDayuFranchiseCost,
  getDayuTeachPay,
  hasDayuZhouBacking,
  interactWithDayu,
  isDayuCoverAvailable,
  isDayuCraftTeachingUnlocked,
  isDayuFinaleAvailable,
  isDayuNode2Available,
  isDayuNode4Available,
  isDayuOpportunityReady,
  sendGiftToDayuViaPhone,
  type DayuInteractionId,
} from './dayuArcEngine';
import {
  chooseFloristOpportunityBranch,
  clearFloristUnreadNotice,
  ensureFloristArc,
  evaluateFloristArcOnQuarterAdvance,
  getFloristArcOverview,
  getFloristHolidayPay,
  getFloristMorningPay,
  getFloristPartnerCost,
  getFloristTeachPay,
  getFloristWholesaleCost,
  hasFloristLiuBacking,
  interactWithFlorist,
  isFloristCoverAvailable,
  isFloristCraftTeachingUnlocked,
  isFloristFinaleAvailable,
  isFloristNode2Available,
  isFloristNode4Available,
  isFloristOpportunityReady,
  sendGiftToFloristViaPhone,
  type FloristInteractionId,
} from './floristArcEngine';
import {
  chooseBooksOpportunityBranch,
  clearBooksUnreadNotice,
  ensureBooksArc,
  evaluateBooksArcOnQuarterAdvance,
  getBooksArcOverview,
  getBooksExamPay,
  getBooksPartnerCost,
  getBooksPirateCost,
  getBooksQuietPay,
  getBooksTeachPay,
  hasBooksZhouBacking,
  interactWithBooks,
  isBooksCoverAvailable,
  isBooksCraftTeachingUnlocked,
  isBooksFinaleAvailable,
  isBooksNode2Available,
  isBooksNode4Available,
  isBooksOpportunityReady,
  sendGiftToBooksViaPhone,
  type BooksInteractionId,
} from './booksArcEngine';
import {
  chooseBakeryOpportunityBranch,
  clearBakeryUnreadNotice,
  ensureBakeryArc,
  evaluateBakeryArcOnQuarterAdvance,
  getBakeryArcOverview,
  getBakeryEarlyPay,
  getBakeryOemCost,
  getBakeryPartnerCost,
  getBakeryRushPay,
  getBakeryTeachPay,
  hasBakeryDayuBacking,
  interactWithBakery,
  isBakeryCoverAvailable,
  isBakeryCraftTeachingUnlocked,
  isBakeryFinaleAvailable,
  isBakeryNode2Available,
  isBakeryNode4Available,
  isBakeryOpportunityReady,
  sendGiftToBakeryViaPhone,
  type BakeryInteractionId,
} from './bakeryArcEngine';
import {
  chooseStoreOpportunityBranch,
  clearStoreUnreadNotice,
  ensureStoreArc,
  evaluateStoreArcOnQuarterAdvance,
  getStoreArcOverview,
  getStoreDayPay,
  getStoreGrayCost,
  getStoreNightPay,
  getStorePartnerCost,
  getStoreTeachPay,
  hasStoreZhouBacking,
  interactWithStore,
  isStoreCoverAvailable,
  isStoreCraftTeachingUnlocked,
  isStoreFinaleAvailable,
  isStoreNode2Available,
  isStoreNode4Available,
  isStoreOpportunityReady,
  sendGiftToStoreViaPhone,
  type StoreInteractionId,
} from './storeArcEngine';
import {
  chooseFruitOpportunityBranch,
  clearFruitUnreadNotice,
  ensureFruitArc,
  evaluateFruitArcOnQuarterAdvance,
  getFruitArcOverview,
  getFruitDawnPay,
  getFruitMarketPay,
  getFruitPartnerCost,
  getFruitSmuggleCost,
  getFruitTeachPay,
  hasFruitZhouBacking,
  interactWithFruit,
  isFruitCoverAvailable,
  isFruitCraftTeachingUnlocked,
  isFruitFinaleAvailable,
  isFruitNode2Available,
  isFruitNode4Available,
  isFruitOpportunityReady,
  sendGiftToFruitViaPhone,
  type FruitInteractionId,
} from './fruitArcEngine';
import type {
  BakeryArcBranch,
  BooksArcBranch,
  ChenArcBranch,
  DayuArcBranch,
  FloristArcBranch,
  FruitArcBranch,
  LiuArcBranch,
  StoreArcBranch,
  WangArcBranch,
  ZhouArcBranch,
} from '../types/game';
import type { DifficultyLevel } from './settings';
import { completeDayOneGoal, dayOneStatus, startDayOne } from './dayOneGoals';
import { normalizePlayerName } from '../street/introStory';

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

/** 新游戏流程（开场 → 取名 → 出身 → 天赋 → 确认）带进来的开局设置。 */
export interface StreetNewGameSetup {
  playerName?: string;
  originId?: string;
  talentIds?: string[];
  difficulty?: DifficultyLevel;
}

export async function resetStreetSession(
  config: GameConfigBundle,
  slot: SaveSlot = STREET_SAVE_SLOT,
  setup?: StreetNewGameSetup,
): Promise<GameState> {
  const originId =
    setup?.originId && config.origins.some((o) => o.id === setup.originId)
      ? setup.originId
      : 'urban_village_youth';
  const talentIds = (setup?.talentIds ?? []).filter((id) => config.talents.some((t) => t.id === id));
  let fresh = createNewGame(config, originId, talentIds, setup?.difficulty ?? 'normal');
  if (setup) {
    const playerName = normalizePlayerName(setup.playerName);
    fresh = startDayOne(playerName ? { ...fresh, playerName } : fresh);
  }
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
  dongqiao_fruit: {
    id: 'dongqiao_fruit', name: '东桥果行', address: '东桥街 6 号',
    subtitle: '码头直送 · 鲜果批零',
    keeperNote: '「这批橘子天亮前才到的，搭把手把果箱搬进来吧。」',
    actionIds: ['fruit_porter', 'fruit_tea'],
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
  extraMultiplier = 1,
  bonusTag?: string,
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
  const pay = Math.round(calculatePartTimePay(state, job, config) * extraMultiplier);
  return {
    id: actionId,
    label,
    detail: bonusTag ? `${detail}（${bonusTag}）` : detail,
    costTag: `-${job.energyCost} 精力 · -${Math.ceil(job.staminaCost * getEffectiveStressModifiers(state, config).staminaCostMultiplier)} 体力`,
    rewardTag: `预计 +${formatMoney(pay)}`,
    kind: 'work',
    disabled: !chk.ok,
    disabledReason: chk.reason,
  };
}

export function streetPackOffer(state: GameState, config: GameConfigBundle) {
  const pack = config.items.find(i => i.id === 'backpack_expand');
  if (!pack) return null;
  const size = pack.effects?.capacityBonus ?? 4;
  const extra = getInventoryState(state).baseCapacity - DEFAULT_INVENTORY_STATE.baseCapacity;
  const tier = Math.max(0, Math.floor(extra / size));
  return tier < 3 ? { size, price: Math.round(pack.price * 2 ** (tier - 1)) } : null;
}

/** Only suggest counter jobs that pay on completion and require no deposit. */
export function cashRecoveryHint(state: GameState, actions: StreetShopActionView[] = []): string {
  if (state.cash >= 0 || state.phase === 'ended') return '';
  const gap = formatMoney(-state.cash);
  const balance = `现金回零还差 ${gap} · 另计负债 ${formatMoney(state.debt)}。工资先补现金缺口，不会自动还债。`;
  const job = actions.find(a => !a.disabled && [
    'dayu_repeat', 'dayu_order', 'cafe_parttime', 'fruit_porter', 'store_porter',
    'bakery_helper', 'bakery_partner_shift',
  ].includes(a.id));
  return job ? balance + ` 本店可接「${job.label}」，无需垫付，占一次兼职。` : balance;
}

function getItemBuyView(
  state: GameState,
  config: GameConfigBundle,
  itemId: string,
  actionId: string,
  label: string,
  detail: string,
  priceMultiplier = 1,
  priceTag?: string,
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
  const effectivePrice = Math.round(item.price * priceMultiplier);
  const alreadyOwned = !item.stackable && hasInventoryItem(state, itemId);
  const notEnough = state.cash < effectivePrice;
  return {
    id: actionId,
    label,
    detail: priceTag ? `${detail}（${priceTag}）` : detail,
    costTag: `-${formatMoney(effectivePrice)}`,
    rewardTag: `收入背包`,
    kind: 'shop',
    disabled: alreadyOwned || notEnough,
    disabledReason: alreadyOwned
      ? '已持有'
      : notEnough
        ? state.cash < 0 ? `还差 ${formatMoney(effectivePrice - state.cash)}` : `需 ${formatMoney(effectivePrice)}`
        : undefined,
  };
}

function getStudyView(
  state: GameState,
  config: GameConfigBundle,
  skillId: SkillKey,
  actionId: string,
  label: string,
  detail: string,
  costDiscount = 1,
): StreetShopActionView {
  const def = config.skills.find((s) => s.id === skillId);
  const curr = state.skills[skillId] ?? 0;
  const maxLvl = def?.maxLevel ?? 10;
  const cost = Math.round(getSkillTrainingCost(curr) * costDiscount);
  const isMax = curr >= maxLvl;
  const noEnergy = state.stats.energy < 1;
  const noCash = state.cash < cost;
  return {
    id: actionId,
    label,
    detail: `${detail}（当前 Lv.${curr}/${maxLvl}${costDiscount < 1 ? ' · 王婶引荐 8折' : ''}）`,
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

export function getChenStreetActions(
  state: GameState,
  _config?: GameConfigBundle,
): StreetShopActionView[] {
  const chenArc = ensureChenArc(state);
  const chenDone = (k: string) => chenArc.nodesDone.includes(k);
  const chenVisited = state.npcVisitedTurns ?? {};
  const chenActions: StreetShopActionView[] = [];
  if (chenArc.stage === 'unmet') {
    chenActions.push({
      id: 'chen_view_room',
      kind: 'shop',
      label: '去陈姐家看房 · 定下顶楼单间',
      detail: '3号楼顶楼。陈姐：「月租 ¥450，今天押一付一 ¥900，季末按三个月收 ¥1,350。墙你别乱钉。」',
      costTag: '-¥900',
      rewardTag: '租房 · 好感+4',
      disabled: state.cash < 900,
      disabledReason: state.cash < 900 ? '押一付一需 ¥900' : undefined,
    });
    if (!chenDone('shop_info'))
      chenActions.push({
        id: 'chen_ask_shop',
        kind: 'shop',
        label: '问问临街铺面',
        detail: '陈姐：「临街铺面 ¥1,200/月。这一季租不起也可以问，问又不收钱。」',
        rewardTag: '好感+2',
        disabled: false,
      });
    if (!chenDone('leak_asked'))
      chenActions.push({
        id: 'chen_ask_leak',
        kind: 'shop',
        label: '只问一句“顶楼漏不漏雨”',
        detail: '看房先看顶。陈姐：「顶楼那间雨大了是漏过。你问得倒是细。」',
        rewardTag: '好感+2',
        disabled: false,
      });
  }
  if (isChenRentDayDue(state)) {
    chenActions.push(
      {
        id: 'chen_rent_day_pay',
        kind: 'shop',
        label: '【收租日】按时交租',
        detail: '陈姐：「不是催你，是提醒你。」',
        costTag: `-${formatMoney(chenArc.rentMonthly * 3)}`,
        rewardTag: '好感+6',
        disabled: state.cash < chenArc.rentMonthly * 3,
        disabledReason:
          state.cash < chenArc.rentMonthly * 3
            ? `需 ${formatMoney(chenArc.rentMonthly * 3)}`
            : undefined,
      },
      {
        id: 'chen_rent_day_grace',
        kind: 'shop',
        label: '【收租日】说明难处，申请缓一周',
        detail: '陈姐：「手头紧就开口，别躲着不见人。」',
        rewardTag: '好感+3 · 欠租7天标记',
        disabled: false,
      },
      {
        id: 'chen_rent_day_hide',
        kind: 'shop',
        label: '【收租日】躲着不见',
        detail: '躲得过初一，躲不过十五。次日陈姐一早上门。',
        rewardTag: '好感-8 · 欠租风波',
        disabled: false,
      },
    );
  }
  if (isChenRepairAvailable(state)) {
    chenActions.push(
      {
        id: 'chen_repair_help',
        kind: 'shop',
        label: '【雨夜漏水】上去帮着补漏、搬沙袋',
        detail: '陈姐：「顶楼那间又漏了。梯子我爬不动，你搭把手，这月房租减你两百。」',
        costTag: '-12 体力',
        rewardTag: '房租-¥200 · 好感+12',
        disabled: state.stats.stamina < 12,
        disabledReason: state.stats.stamina < 12 ? '体力不足' : undefined,
      },
      {
        id: 'chen_repair_call',
        kind: 'shop',
        label: '【雨夜漏水】帮她叫认识的水电工',
        detail: '自付介绍费 ¥80，师傅连夜上房。',
        costTag: '-¥80',
        rewardTag: '好感+5',
        disabled: state.cash < 80,
        disabledReason: state.cash < 80 ? '需 ¥80' : undefined,
      },
      {
        id: 'chen_repair_decline',
        kind: 'shop',
        label: '【雨夜漏水】婉拒',
        detail: '陈姐：「行，我再想办法。」',
        rewardTag: '好感-2',
        disabled: false,
      },
    );
  }
  if (isChenArrearsAvailable(state)) {
    chenActions.push(
      {
        id: 'chen_arrears_iou',
        kind: 'shop',
        label: '【欠租风波】打欠条，分 3 期还',
        detail: '陈姐：「我也不是开善堂的。可你人没跑，我就再等等。」',
        rewardTag: '+¥450~900 · 免滞纳金 · 好感+8',
        disabled: false,
      },
      {
        id: 'chen_arrears_work',
        kind: 'shop',
        label: '【欠租风波】干活抵租',
        detail: '每周帮楼里清扫、换灯泡、搬东西（折 ¥80–¥120/次，抵完为止）。',
        costTag: '-8 体力',
        rewardTag: '+¥80~120 · 好感+10',
        disabled: state.stats.stamina < 8,
        disabledReason: state.stats.stamina < 8 ? '体力不足' : undefined,
      },
    );
  }
  if (isChenArrearsAvailable(state) || (chenArc.renting && chenArc.arrearsCount > 0)) {
    chenActions.push(
      {
        id: 'chen_arrears_clear',
        kind: 'shop',
        label: '【欠租风波】当天凑钱结清',
        detail: '不欠人情，陈姐嘴上不说，心里记一笔。',
        costTag: `-${formatMoney(chenArc.rentMonthly)}`,
        rewardTag: '好感+5',
        disabled: state.cash < chenArc.rentMonthly,
        disabledReason: state.cash < chenArc.rentMonthly ? `需 ${formatMoney(chenArc.rentMonthly)}` : undefined,
      },
    );
  }
  if (isChenSubletAvailable(state)) {
    chenActions.push(
      {
        id: 'chen_sublet_take',
        kind: 'shop',
        label: '【转租的念头】接下转租',
        detail: '陈姐：「你要有本事租出去，差价归你。丑话说前头：人是你领进来的，出了事你担着。」',
        costTag: '-¥900 押金',
        rewardTag: '每月差价 ¥150~250 · 好感+8',
        disabled: state.cash < 900,
        disabledReason: state.cash < 900 ? '押金需 ¥900' : undefined,
      },
      {
        id: 'chen_sublet_intro',
        kind: 'shop',
        label: '【转租的念头】只帮忙介绍租客',
        detail: '牵个线，不接房，一次性辛苦费。',
        rewardTag: '+¥150 · 好感+5',
        disabled: false,
      },
      {
        id: 'chen_sublet_decline',
        kind: 'shop',
        label: '【转租的念头】不接',
        detail: '陈姐：「不接就不接，房子我先空着。」',
        rewardTag: '好感不变',
        disabled: false,
      },
    );
  }
  if (chenArc.stage === 'opportunity_ready' || isChenOpportunityReady(state)) {
    chenActions.push(
      {
        id: 'chen_branch_contract',
        kind: 'career',
        label: '【三栋楼去留】整栋承包（签三年）',
        detail: '先付押金 ¥6,000；每月交陈姐保底 ¥4,300，超出归你；自己住的那间免租；解锁「二房东」。',
        costTag: '-¥6,000',
        rewardTag: '每季净收入 +¥2,400~5,400',
        disabled: chenArc.stage !== 'opportunity_ready' || state.cash < 6000,
        disabledReason:
          chenArc.stage !== 'opportunity_ready'
            ? '推至下季由陈姐正式开口'
            : state.cash < 6000
              ? '押金需 ¥6,000'
              : undefined,
      },
      {
        id: 'chen_branch_sublet_fitout',
        kind: 'career',
        label: '【三栋楼去留】合伙翻新做日租',
        detail: '出 ¥8,000 翻新两间临街铺面，占四成；解锁「短租」；沿街房租普涨 10%。',
        costTag: '-¥8,000',
        rewardTag: '每季 +¥900~1,800',
        disabled: chenArc.stage !== 'opportunity_ready' || state.cash < 8000,
        disabledReason:
          chenArc.stage !== 'opportunity_ready'
            ? '推至下季由陈姐正式开口'
            : state.cash < 8000
              ? '翻新需 ¥8,000'
              : undefined,
      },
      {
        id: 'chen_branch_keep_agent',
        kind: 'career',
        label: '【三栋楼去留】劝她留着，替她找靠谱代管',
        detail: '不花钱；每季抽成 ¥300–¥600；房租永久降到 ¥300/月；解锁「低价好房」。',
        costTag: '免费',
        rewardTag: '房租 ¥300/月 · 每季 +¥300~600',
        disabled: chenArc.stage !== 'opportunity_ready',
        disabledReason: chenArc.stage !== 'opportunity_ready' ? '推至下季由陈姐正式开口' : undefined,
      },
      {
        id: 'chen_branch_broker',
        kind: 'career',
        label: '【三栋楼去留】介绍给收房的人（灰色）',
        detail: '一次性介绍费 ¥5,000–¥8,000；解锁「群租中介」；陈姐好感 -30、老周好感 -10；沿街房租涨 15%。',
        rewardTag: '+¥5,000~8,000 · 灰色',
        disabled: chenArc.stage !== 'opportunity_ready',
        disabledReason: chenArc.stage !== 'opportunity_ready' ? '推至下季由陈姐正式开口' : undefined,
      },
    );
  }
  if (chenArc.stage === 'resolved_broker') {
    const introDone = (chenVisited.chen_broker_intro ?? -1) === state.turn;
    chenActions.push({
      id: 'chen_broker_intro',
      kind: 'shop',
      label: '群租中介 · 再介绍一单',
      detail: '把新隔出的小间介绍给租客：¥2,000–¥3,000，热度 +2。',
      rewardTag: '+¥2,000~3,000 · 热度+2',
      disabled: introDone,
      disabledReason: introDone ? '本季已介绍过' : undefined,
    });
  }
  if (chenArc.renting) {
    chenActions.push({
      id: 'chen_move_out',
      kind: 'rest',
      label: '办理退租（交还钥匙）',
      detail: '退还 3 号楼顶楼单间钥匙，不再按季扣租，随时可回 2 号楼续租。',
      rewardTag: '停止扣租',
      disabled: false,
    });
  } else if (chenArc.stage !== 'unmet') {
    chenActions.push({
      id: 'chen_re_rent',
      kind: 'shop',
      label: '重新续租顶楼单间',
      detail: '付本月房租重新拿回 3 号楼顶楼单间钥匙，清零欠租记录。',
      costTag: `-${formatMoney(chenArc.rentMonthly)}`,
      rewardTag: '解锁出租屋',
      disabled: state.cash < chenArc.rentMonthly,
      disabledReason: state.cash < chenArc.rentMonthly ? `需 ${formatMoney(chenArc.rentMonthly)}` : undefined,
    });
  }
  if (chenArc.stage !== 'unmet' && (chenVisited.chen_chat ?? -1) !== state.turn) {
    chenActions.push({
      id: 'chen_chat',
      kind: 'rest',
      label: '跟陈姐唠两句',
      detail: `陈姐：「${getChenDialogue(state)}」`,
      rewardTag: '日常对话',
      disabled: false,
    });
  }
  return chenActions;
}

/** 老海（东桥果行店主）跨季度长线：节点 1–6、4 分支抉择、分支 b 每季挑果议价课/码头分拣班 */
export function getFruitStreetActions(
  state: GameState,
  _config?: GameConfigBundle,
): StreetShopActionView[] {
  const arc = ensureFruitArc(state);
  const visited = state.npcVisitedTurns ?? {};
  const actions: StreetShopActionView[] = [];

  if (arc.stage === 'unmet') {
    actions.push(
      {
        id: 'hai_meet_crate',
        kind: 'shop',
        label: '【天亮卸橘箱】帮搬一车鲜橘进库',
        detail: '老海：「码得齐整，像在码头干过的。」',
        costTag: '30 分钟 · 体力 -6',
        rewardTag: '+¥60 · 老海好感 +5',
        disabled: state.stats.stamina < 6,
        disabledReason: state.stats.stamina < 6 ? '体力不足' : undefined,
      },
      {
        id: 'hai_meet_sort',
        kind: 'shop',
        label: '【天亮卸橘箱】帮挑烂果分等级装箱',
        detail: '挑出磕碰果子，按个头重新码箱。',
        costTag: '45 分钟 · 体力 -3',
        rewardTag: '压力 -2 · 老海好感 +6',
        disabled: state.stats.stamina < 3,
        disabledReason: state.stats.stamina < 3 ? '体力不足' : undefined,
      },
      {
        id: 'hai_meet_buy',
        kind: 'shop',
        label: '【天亮卸橘箱】称两斤蜜橘边剥边聊',
        detail: '顺势认识这位码头退下来的老海。',
        costTag: '10 分钟 · -¥25',
        rewardTag: '体力 +5 · 压力 -2 · 老海好感 +4',
        disabled: state.cash < 25,
        disabledReason: state.cash < 25 ? '需 ¥25' : undefined,
      },
    );
  }

  if (isFruitNode2Available(state)) {
    actions.push(
      {
        id: 'hai_node2_check',
        kind: 'shop',
        label: '【港口拼柜】陪核对提单与检疫章',
        detail: '旧码头熟人拉老海拼一柜进口果，少了页检疫证明。',
        costTag: '60 分钟 · 体力 -4 · 压力 +2',
        rewardTag: '老海好感 +4',
        disabled: state.stats.stamina < 4,
        disabledReason: state.stats.stamina < 4 ? '体力不足' : undefined,
      },
      {
        id: 'hai_node2_warn',
        kind: 'shop',
        label: '【港口拼柜】直说“没检疫章的拼柜扣一车全白干”',
        detail: '老海抽了口烟，没接话。',
        costTag: '10 分钟 · 压力 -1',
        rewardTag: '老海好感 -3',
        disabled: false,
      },
      {
        id: 'hai_node2_bet',
        kind: 'shop',
        label: '【港口拼柜】借 ¥200 帮试拼两箱进口果',
        detail: '先看看走货和成色。',
        costTag: '10 分钟 · -¥200',
        rewardTag: '老海好感 +6',
        disabled: state.cash < 200,
        disabledReason: state.cash < 200 ? '需 ¥200' : undefined,
      },
    );
  }

  if (isFruitCoverAvailable(state)) {
    actions.push(
      {
        id: 'hai_cover_dawn',
        kind: 'shop',
        label: '【果行顶班】清晨卸果称重班',
        detail: '冷链到货过秤入库。',
        costTag: '180 分钟 · -1 精力 · -8 体力 · 压力 +2',
        rewardTag: `班次费 +${formatMoney(getFruitDawnPay(state))} · 老海好感 +4`,
        disabled: state.stats.energy < 1,
        disabledReason: state.stats.energy < 1 ? '精力不足' : undefined,
      },
      {
        id: 'hai_cover_market',
        kind: 'shop',
        label: '【果行顶班】傍晚批零高峰班',
        detail: '下班买果子的街坊排满秤前。',
        costTag: '180 分钟 · -1 精力 · -10 体力 · 压力 +3',
        rewardTag: `班次费 +${formatMoney(getFruitMarketPay(state))} · 老海好感 +6`,
        disabled: state.stats.energy < 1,
        disabledReason: state.stats.energy < 1 ? '精力不足' : undefined,
      },
      {
        id: 'hai_cover_neighbor',
        kind: 'shop',
        label: '【果行顶班】喊秦伯/马叔搭手看果摊',
        detail: '下一季老海会塞给你一袋鲜果。',
        costTag: '20 分钟',
        rewardTag: '老海好感 +2 · 街坊好感 +1',
        disabled: false,
      },
    );
  }

  if (isFruitNode4Available(state)) {
    actions.push(
      {
        id: 'hai_node4_contract',
        kind: 'shop',
        label: '【旧码头来电】逐条核对冷链清关与货损条款',
        detail: '非正规拼柜出事一分不赔，还得吃罚单。',
        costTag: '90 分钟 · 体力 -6 · 压力 +1',
        rewardTag: '老海好感 +8 · 节点 5 合资成本 -¥1,000',
        disabled: state.stats.stamina < 6,
        disabledReason: state.stats.stamina < 6 ? '体力不足' : undefined,
      },
      {
        id: 'hai_node4_loan',
        kind: 'shop',
        label: '【旧码头来电】借 ¥500 付冷库电费劝走正经货',
        detail: '「守着正经冷链，睡得踏实。」',
        costTag: '10 分钟 · -¥500',
        rewardTag: '老海好感 +5 · 压力 -2',
        disabled: state.cash < 500,
        disabledReason: state.cash < 500 ? '需 ¥500' : undefined,
      },
      {
        id: 'hai_node4_rumor',
        kind: 'shop',
        label: '【旧码头来电】把码头查缉风声告诉他',
        detail: hasFruitZhouBacking(state)
          ? '老周递来实锤：这批水货拼柜已在临检名单里。'
          : '提醒老海码头查得紧。',
        costTag: '30 分钟',
        rewardTag: hasFruitZhouBacking(state)
          ? '老海好感 +3 · 老周实锤（判定提前 1 季）'
          : '老海好感 +3',
        disabled: false,
      },
      {
        id: 'hai_node4_follow',
        kind: 'shop',
        label: '【旧码头来电】跟投 ¥1,000 拼一票急柜',
        detail: '一起押这一趟急柜。',
        costTag: '10 分钟 · -¥1,000',
        rewardTag: '老海好感 +10 · 压力 +5',
        disabled: state.cash < 1000,
        disabledReason: state.cash < 1000 ? '需 ¥1,000' : undefined,
      },
    );
  }

  if (arc.stage === 'opportunity_ready' || isFruitOpportunityReady(state)) {
    const notReady = arc.stage !== 'opportunity_ready';
    const partnerCost = getFruitPartnerCost(state);
    const smuggleCost = getFruitSmuggleCost(state);
    actions.push(
      {
        id: 'hai_branch_partner',
        kind: 'career',
        label: '【冷链与拼柜】合资建正经冷链直采',
        detail: `出 ${formatMoney(partnerCost)} 和老海做正经冷链：每季分红 ¥300（满 2 季且好感 ≥70 后 ¥500）。`,
        costTag: `-${formatMoney(partnerCost)}`,
        rewardTag: '每季分红 ¥300–500 · 老海好感 +12',
        disabled: notReady || state.cash < partnerCost,
        disabledReason: notReady
          ? '推至下季由老海给准话'
          : state.cash < partnerCost
            ? `需 ${formatMoney(partnerCost)}`
            : undefined,
      },
      {
        id: 'hai_branch_craft_only',
        kind: 'career',
        label: '【冷链与拼柜】不投钱，只学选果议价眼力',
        detail: '每季 1 次挑果议价课 + 码头分拣班 ¥60–160。',
        costTag: '免费',
        rewardTag: '老海好感 +6 · 谈判 ≥3 再 +1',
        disabled: notReady,
        disabledReason: notReady ? '推至下季由老海给准话' : undefined,
      },
      {
        id: 'hai_branch_smuggle',
        kind: 'career',
        label: '【冷链与拼柜】跟旧码头熟人走灰色拼柜',
        detail: '第 1 季有纸面账款，满 1 季判定扣柜：热度 ≥3 或随机 <0.35 → 损失 ¥2,000–5,000、热度 +2。',
        costTag: `-${formatMoney(smuggleCost)}`,
        rewardTag: '老海好感 +8 · 压力 +4 · 高风险',
        disabled: notReady || state.cash < smuggleCost,
        disabledReason: notReady
          ? '推至下季由老海给准话'
          : state.cash < smuggleCost
            ? `需 ${formatMoney(smuggleCost)}`
            : undefined,
      },
      {
        id: 'hai_branch_split',
        kind: 'career',
        label: '【冷链与拼柜】切割各走各道',
        detail: '「码头的浑水我不趟。」',
        costTag: '免费',
        rewardTag: '老海好感 -10 · 压力 -2',
        disabled: notReady,
        disabledReason: notReady ? '推至下季由老海给准话' : undefined,
      },
    );
  }

  if (isFruitFinaleAvailable(state)) {
    if (arc.branch === 'partner') {
      actions.push(
        {
          id: 'hai_finale_a_expand',
          kind: 'shop',
          label: '【果行收束】追加 ¥1,000 添双温冷链柜',
          detail: '每季分红 ¥300 → 满 2 季后 ¥500。',
          costTag: '-¥1,000',
          rewardTag: '每季分红 ¥500 · 结局「鲜果满筐」',
          disabled: state.cash < 1000,
          disabledReason: state.cash < 1000 ? '需 ¥1,000' : undefined,
        },
        {
          id: 'hai_finale_a_hold',
          kind: 'shop',
          label: '【果行收束】守住冷链筐，不扩',
          detail: '鲜果满筐。',
          costTag: '免费',
          rewardTag: '每季分红 ¥300 · 结局「鲜果满筐」',
          disabled: false,
        },
      );
    } else if (arc.branch === 'craft_only') {
      actions.push(
        {
          id: 'hai_finale_b_accept',
          kind: 'shop',
          label: '【果行收束】收下准星铜秤，每季回来学艺',
          detail: '解锁每季 1 次挑果议价课 + 1 班码头分拣班。',
          costTag: '免费',
          rewardTag: '结局「准星杆秤」',
          disabled: false,
        },
        {
          id: 'hai_finale_b_decline',
          kind: 'shop',
          label: '【果行收束】婉拒，只当熟客',
          detail: '常来称蜜橘就行。',
          costTag: '免费',
          rewardTag: '老海好感 +2',
          disabled: false,
        },
      );
    } else if (arc.branch === 'smuggle') {
      actions.push(
        {
          id: 'hai_finale_c_help',
          kind: 'shop',
          label: '【果行收束】陪他跑扣柜核验与申诉',
          detail: '追回一部分货损。',
          costTag: '体力 -6',
          rewardTag: `老海好感 +6 · 追回 ¥1,000–2,000${hasFruitZhouBacking(state) ? '（老周实锤再 +¥500）' : ''}`,
          disabled: state.stats.stamina < 6,
          disabledReason: state.stats.stamina < 6 ? '体力不足' : undefined,
        },
        {
          id: 'hai_finale_c_ignore',
          kind: 'shop',
          label: '【果行收束】不掺和',
          detail: '冷库门口贴着封条空箱。',
          costTag: '免费',
          rewardTag: '老海好感 -2 · 结局「封条空箱」',
          disabled: false,
        },
      );
    } else if (arc.branch === 'split') {
      actions.push(
        {
          id: 'hai_finale_d_orange',
          kind: 'shop',
          label: '【果行收束】称走最后一袋蜜橘说声保重',
          detail: '老海照旧给你多添了一个。',
          costTag: '免费',
          rewardTag: '老海好感 +4 · 结局「封条空箱」',
          disabled: false,
        },
        {
          id: 'hai_finale_d_cold',
          kind: 'shop',
          label: '【果行收束】绕开果行门口',
          detail: '第二天东桥果行挂出歇业牌。',
          costTag: '免费',
          rewardTag: '老海好感 -2 · 结局「封条空箱」',
          disabled: false,
        },
      );
    }
  }

  if (isFruitCraftTeachingUnlocked(state)) {
    if ((visited.hai_teach_grade ?? -1) !== state.turn) {
      actions.push({
        id: 'hai_teach_grade',
        kind: 'study',
        label: '【挑果议价课】在果行上一堂挑果议价课',
        detail: '每季一次：摸果蒂、核提单、练议价。',
        costTag: '45 分钟',
        rewardTag: '谈判 +1 · 压力 -5 · 老海好感 +4',
        disabled: false,
      });
    }
    if ((visited.hai_teach_class ?? -1) !== state.turn) {
      actions.push({
        id: 'hai_teach_class',
        kind: 'shop',
        label: '【码头分拣班】带一班码头分拣班',
        detail: '每季一班：教新人分级装箱。',
        costTag: '180 分钟 · -1 精力 · -8 体力 · 压力 +2',
        rewardTag: `班次费 +${formatMoney(getFruitTeachPay(state))}`,
        disabled: state.stats.energy < 1,
        disabledReason: state.stats.energy < 1 ? '精力不足' : undefined,
      });
    }
  }

  return actions;
}

/** 阿凯（青禾商店店主）跨季度长线：节点 1–6、4 分支抉择、分支 b 每季对账课/盘点班 */
export function getStoreStreetActions(
  state: GameState,
  _config?: GameConfigBundle,
): StreetShopActionView[] {
  const arc = ensureStoreArc(state);
  const visited = state.npcVisitedTurns ?? {};
  const actions: StreetShopActionView[] = [];

  if (arc.stage === 'unmet') {
    actions.push(
      {
        id: 'kai_meet_stock',
        kind: 'shop',
        label: '【盘点货架】帮理整排饮料货架',
        detail: '阿凯：「够麻利，下回到货还喊你。」',
        costTag: '30 分钟 · 体力 -6',
        rewardTag: '+¥60 · 阿凯好感 +5',
        disabled: state.stats.stamina < 6,
        disabledReason: state.stats.stamina < 6 ? '体力不足' : undefined,
      },
      {
        id: 'kai_meet_audit',
        kind: 'shop',
        label: '【盘点货架】帮他把乱账对清一页',
        detail: '阿凯的进销本子记得乱，顺手帮他捋顺。',
        costTag: '45 分钟 · 体力 -3',
        rewardTag: '压力 -2 · 阿凯好感 +6',
        disabled: state.stats.stamina < 3,
        disabledReason: state.stats.stamina < 3 ? '体力不足' : undefined,
      },
      {
        id: 'kai_meet_drink',
        kind: 'shop',
        label: '【盘点货架】买两瓶冰水坐门口聊行情',
        detail: '顺势和阿凯混个脸熟。',
        costTag: '10 分钟 · -¥20',
        rewardTag: '压力 -3 · 阿凯好感 +4',
        disabled: state.cash < 20,
        disabledReason: state.cash < 20 ? '需 ¥20' : undefined,
      },
    );
  }

  if (isStoreNode2Available(state)) {
    actions.push(
      {
        id: 'kai_node2_check',
        kind: 'shop',
        label: '【临期尾货群】陪查供货商质检与退货单',
        detail: '批发群推了批低价饮料，标都快蹭掉了。',
        costTag: '60 分钟 · 体力 -4 · 压力 +2',
        rewardTag: '阿凯好感 +4',
        disabled: state.stats.stamina < 4,
        disabledReason: state.stats.stamina < 4 ? '体力不足' : undefined,
      },
      {
        id: 'kai_node2_warn',
        kind: 'shop',
        label: '【临期尾货群】直说“临期改码出事要封店，别碰”',
        detail: '阿凯把手机扣在柜台上，没接话。',
        costTag: '10 分钟 · 压力 -1',
        rewardTag: '阿凯好感 -3',
        disabled: false,
      },
      {
        id: 'kai_node2_bet',
        kind: 'shop',
        label: '【临期尾货群】借 ¥200 试拿一箱样品测销路',
        detail: '先拿一箱看看回头客反应。',
        costTag: '10 分钟 · -¥200',
        rewardTag: '阿凯好感 +6',
        disabled: state.cash < 200,
        disabledReason: state.cash < 200 ? '需 ¥200' : undefined,
      },
    );
  }

  if (isStoreCoverAvailable(state)) {
    actions.push(
      {
        id: 'kai_cover_day',
        kind: 'shop',
        label: '【商店顶班】白班收银理货',
        detail: '扫码收银、代收快递。',
        costTag: '180 分钟 · -1 精力 · -8 体力 · 压力 +2',
        rewardTag: `班次费 +${formatMoney(getStoreDayPay(state))} · 阿凯好感 +4`,
        disabled: state.stats.energy < 1,
        disabledReason: state.stats.energy < 1 ? '精力不足' : undefined,
      },
      {
        id: 'kai_cover_night',
        kind: 'shop',
        label: '【商店顶班】夜班补货快递高峰',
        detail: '晚上下班人流扎堆，补货拆箱忙到打烊。',
        costTag: '180 分钟 · -1 精力 · -10 体力 · 压力 +3',
        rewardTag: `班次费 +${formatMoney(getStoreNightPay(state))} · 阿凯好感 +6`,
        disabled: state.stats.energy < 1,
        disabledReason: state.stats.energy < 1 ? '精力不足' : undefined,
      },
      {
        id: 'kai_cover_neighbor',
        kind: 'shop',
        label: '【商店顶班】找马叔/周姨替看收银台',
        detail: '下一季阿凯会给你留一袋宵夜零食。',
        costTag: '20 分钟',
        rewardTag: '阿凯好感 +2 · 街坊好感 +1',
        disabled: false,
      },
    );
  }

  if (isStoreNode4Available(state)) {
    actions.push(
      {
        id: 'kai_node4_contract',
        kind: 'shop',
        label: '【前置仓邀约】逐条算扣点、押金与损耗账',
        detail: '平台扣点狠，损耗全归小店兜底。',
        costTag: '90 分钟 · 体力 -6 · 压力 +1',
        rewardTag: '阿凯好感 +8 · 节点 5 合资成本 -¥1,000',
        disabled: state.stats.stamina < 6,
        disabledReason: state.stats.stamina < 6 ? '体力不足' : undefined,
      },
      {
        id: 'kai_node4_loan',
        kind: 'shop',
        label: '【前置仓邀约】借 ¥500 补常销日用品劝稳街坊盘',
        detail: '「把熟客留住，比折腾前置仓稳。」',
        costTag: '10 分钟 · -¥500',
        rewardTag: '阿凯好感 +5 · 压力 -2',
        disabled: state.cash < 500,
        disabledReason: state.cash < 500 ? '需 ¥500' : undefined,
      },
      {
        id: 'kai_node4_rumor',
        kind: 'shop',
        label: '【前置仓邀约】传尾货改标查处风声',
        detail: hasStoreZhouBacking(state)
          ? '老周递来实锤：改标尾货窝点昨晚刚被端。'
          : '提醒阿凯最近查改标尾货盯得紧。',
        costTag: '30 分钟',
        rewardTag: hasStoreZhouBacking(state)
          ? '阿凯好感 +3 · 老周实锤（判定提前 1 季）'
          : '阿凯好感 +3',
        disabled: false,
      },
      {
        id: 'kai_node4_follow',
        kind: 'shop',
        label: '【前置仓邀约】跟投 ¥1,000 囤爆款礼盒',
        detail: '节前冲一波销量。',
        costTag: '10 分钟 · -¥1,000',
        rewardTag: '阿凯好感 +10 · 压力 +5',
        disabled: state.cash < 1000,
        disabledReason: state.cash < 1000 ? '需 ¥1,000' : undefined,
      },
    );
  }

  if (arc.stage === 'opportunity_ready' || isStoreOpportunityReady(state)) {
    const notReady = arc.stage !== 'opportunity_ready';
    const partnerCost = getStorePartnerCost(state);
    const grayCost = getStoreGrayCost(state);
    actions.push(
      {
        id: 'kai_branch_partner',
        kind: 'career',
        label: '【青禾升级】合资升级街坊便利仓',
        detail: `出 ${formatMoney(partnerCost)} 和阿凯升级便利仓：每季分红 ¥300（满 2 季且好感 ≥70 后 ¥500）。`,
        costTag: `-${formatMoney(partnerCost)}`,
        rewardTag: '每季分红 ¥300–500 · 阿凯好感 +12',
        disabled: notReady || state.cash < partnerCost,
        disabledReason: notReady
          ? '推至下季由阿凯正式开口'
          : state.cash < partnerCost
            ? `需 ${formatMoney(partnerCost)}`
            : undefined,
      },
      {
        id: 'kai_branch_craft_only',
        kind: 'career',
        label: '【青禾升级】不投钱，只当账务理货顾问',
        detail: '每季 1 次对账课 + 盘点班 ¥60–160。',
        costTag: '免费',
        rewardTag: '阿凯好感 +6 · 财务 ≥3 再 +1',
        disabled: notReady,
        disabledReason: notReady ? '推至下季由阿凯正式开口' : undefined,
      },
      {
        id: 'kai_branch_gray',
        kind: 'career',
        label: '【青禾升级】跟风吃临期尾货冲量',
        detail: '第 1 季有纸面利差，满 1 季判定抽检：热度 ≥3 或随机 <0.35 → 损失 ¥2,000–5,000、热度 +2。',
        costTag: `-${formatMoney(grayCost)}`,
        rewardTag: '阿凯好感 +8 · 压力 +4 · 高风险',
        disabled: notReady || state.cash < grayCost,
        disabledReason: notReady
          ? '推至下季由阿凯正式开口'
          : state.cash < grayCost
            ? `需 ${formatMoney(grayCost)}`
            : undefined,
      },
      {
        id: 'kai_branch_split',
        kind: 'career',
        label: '【青禾升级】切割各算各账',
        detail: '「这批货我不跟你分。」',
        costTag: '免费',
        rewardTag: '阿凯好感 -10 · 压力 -2',
        disabled: notReady,
        disabledReason: notReady ? '推至下季由阿凯正式开口' : undefined,
      },
    );
  }

  if (isStoreFinaleAvailable(state)) {
    if (arc.branch === 'partner') {
      actions.push(
        {
          id: 'kai_finale_a_expand',
          kind: 'shop',
          label: '【商店收束】追加 ¥1,000 升级驿站冷柜',
          detail: '每季分红 ¥300 → 满 2 季后 ¥500。',
          costTag: '-¥1,000',
          rewardTag: '每季分红 ¥500 · 结局「青禾长明」',
          disabled: state.cash < 1000,
          disabledReason: state.cash < 1000 ? '需 ¥1,000' : undefined,
        },
        {
          id: 'kai_finale_a_hold',
          kind: 'shop',
          label: '【商店收束】守住便利小店，不扩',
          detail: '青禾长明。',
          costTag: '免费',
          rewardTag: '每季分红 ¥300 · 结局「青禾长明」',
          disabled: false,
        },
      );
    } else if (arc.branch === 'craft_only') {
      actions.push(
        {
          id: 'kai_finale_b_accept',
          kind: 'shop',
          label: '【商店收束】收下红蓝账本，每季回来对账',
          detail: '解锁每季 1 次对账课 + 1 班盘点班。',
          costTag: '免费',
          rewardTag: '结局「红蓝账本」',
          disabled: false,
        },
        {
          id: 'kai_finale_b_decline',
          kind: 'shop',
          label: '【商店收束】婉拒，只当常客',
          detail: '常来买瓶冰汽水就行。',
          costTag: '免费',
          rewardTag: '阿凯好感 +2',
          disabled: false,
        },
      );
    } else if (arc.branch === 'gray') {
      actions.push(
        {
          id: 'kai_finale_c_help',
          kind: 'shop',
          label: '【商店收束】陪他清理退货向供货商追责',
          detail: '追回一部分损失。',
          costTag: '体力 -6',
          rewardTag: `阿凯好感 +6 · 追回 ¥1,000–2,000${hasStoreZhouBacking(state) ? '（老周实锤再 +¥500）' : ''}`,
          disabled: state.stats.stamina < 6,
          disabledReason: state.stats.stamina < 6 ? '体力不足' : undefined,
        },
        {
          id: 'kai_finale_c_ignore',
          kind: 'shop',
          label: '【商店收束】不掺和',
          detail: '阿凯一个人搬清仓纸箱。',
          costTag: '免费',
          rewardTag: '阿凯好感 -2 · 结局「清仓告示」',
          disabled: false,
        },
      );
    } else if (arc.branch === 'split') {
      actions.push(
        {
          id: 'kai_finale_d_soda',
          kind: 'shop',
          label: '【商店收束】放下一罐冰汽水说声保重',
          detail: '阿凯笑了笑，说下回再一起算账。',
          costTag: '免费',
          rewardTag: '阿凯好感 +4 · 结局「清仓告示」',
          disabled: false,
        },
        {
          id: 'kai_finale_d_cold',
          kind: 'shop',
          label: '【商店收束】没有进门',
          detail: '第二天青禾贴出清仓告示。',
          costTag: '免费',
          rewardTag: '阿凯好感 -2 · 结局「清仓告示」',
          disabled: false,
        },
      );
    }
  }

  if (isStoreCraftTeachingUnlocked(state)) {
    if ((visited.kai_teach_ledger ?? -1) !== state.turn) {
      actions.push({
        id: 'kai_teach_ledger',
        kind: 'study',
        label: '【对账课】在青禾商店上一堂对账课',
        detail: '每季一次：理清进销存与毛利账。',
        costTag: '45 分钟',
        rewardTag: '财务 +1 · 压力 -5 · 阿凯好感 +4',
        disabled: false,
      });
    }
    if ((visited.kai_teach_class ?? -1) !== state.turn) {
      actions.push({
        id: 'kai_teach_class',
        kind: 'shop',
        label: '【盘点班】带一班盘点班',
        detail: '每季一班：教新人核货清库。',
        costTag: '180 分钟 · -1 精力 · -8 体力 · 压力 +2',
        rewardTag: `班次费 +${formatMoney(getStoreTeachPay(state))}`,
        disabled: state.stats.energy < 1,
        disabledReason: state.stats.energy < 1 ? '精力不足' : undefined,
      });
    }
  }

  return actions;
}

/** 许哲（日和面包店主）跨季度长线：节点 1–6、4 分支抉择、分支 b 每季烘焙课/带徒班 */
export function getBakeryStreetActions(
  state: GameState,
  _config?: GameConfigBundle,
): StreetShopActionView[] {
  const arc = ensureBakeryArc(state);
  const visited = state.npcVisitedTurns ?? {};
  const actions: StreetShopActionView[] = [];

  if (arc.stage === 'unmet') {
    actions.push(
      {
        id: 'xu_meet_pack',
        kind: 'shop',
        label: '【清晨出炉】帮装第一炉吐司袋',
        detail: '许哲：「烫手，你手脚利索。」',
        costTag: '30 分钟 · 体力 -6',
        rewardTag: '+¥60 · 许哲好感 +5',
        disabled: state.stats.stamina < 6,
        disabledReason: state.stats.stamina < 6 ? '体力不足' : undefined,
      },
      {
        id: 'xu_meet_dough',
        kind: 'shop',
        label: '【清晨出炉】帮搬面粉袋看发酵箱',
        detail: '麦香扑面而来，顺势和许师傅搭上话。',
        costTag: '45 分钟 · 体力 -4',
        rewardTag: '压力 -2 · 许哲好感 +6',
        disabled: state.stats.stamina < 4,
        disabledReason: state.stats.stamina < 4 ? '体力不足' : undefined,
      },
      {
        id: 'xu_meet_buy',
        kind: 'shop',
        label: '【清晨出炉】买个刚出炉的碱水结',
        detail: '趁热咬一口，顺便认识后厨老板。',
        costTag: '10 分钟 · -¥25',
        rewardTag: '体力 +6 · 压力 -2 · 许哲好感 +4',
        disabled: state.cash < 25,
        disabledReason: state.cash < 25 ? '需 ¥25' : undefined,
      },
    );
  }

  if (isBakeryNode2Available(state)) {
    actions.push(
      {
        id: 'xu_node2_check',
        kind: 'shop',
        label: '【预制代工】陪看代工合同与保质期条款',
        detail: '网红渠道想找许哲贴牌预制面包，账期拖三个月。',
        costTag: '60 分钟 · 体力 -4 · 压力 +2',
        rewardTag: '许哲好感 +4',
        disabled: state.stats.stamina < 4,
        disabledReason: state.stats.stamina < 4 ? '体力不足' : undefined,
      },
      {
        id: 'xu_node2_warn',
        kind: 'shop',
        label: '【预制代工】直说“贴牌预制把口碑做坏，别接”',
        detail: '许哲拍拍面粉，没接话。',
        costTag: '10 分钟 · 压力 -1',
        rewardTag: '许哲好感 -3',
        disabled: false,
      },
      {
        id: 'xu_node2_bet',
        kind: 'shop',
        label: '【预制代工】凑 ¥200 帮试烤一炉样品',
        detail: '先看看对面结款爽不爽快。',
        costTag: '10 分钟 · -¥200',
        rewardTag: '许哲好感 +6',
        disabled: state.cash < 200,
        disabledReason: state.cash < 200 ? '需 ¥200' : undefined,
      },
    );
  }

  if (isBakeryCoverAvailable(state)) {
    actions.push(
      {
        id: 'xu_cover_early',
        kind: 'shop',
        label: '【后厨顶班】揉面早班',
        detail: '看发酵箱、出头一炉吐司。',
        costTag: '180 分钟 · -1 精力 · -8 体力 · 压力 +2',
        rewardTag: `班次费 +${formatMoney(getBakeryEarlyPay(state))} · 许哲好感 +4`,
        disabled: state.stats.energy < 1,
        disabledReason: state.stats.energy < 1 ? '精力不足' : undefined,
      },
      {
        id: 'xu_cover_rush',
        kind: 'shop',
        label: '【后厨顶班】晚高峰出炉打包班',
        detail: '下班人流涌进面包房，切片装袋连轴转。',
        costTag: '180 分钟 · -1 精力 · -10 体力 · 压力 +3',
        rewardTag: `班次费 +${formatMoney(getBakeryRushPay(state))} · 许哲好感 +6`,
        disabled: state.stats.energy < 1,
        disabledReason: state.stats.energy < 1 ? '精力不足' : undefined,
      },
      {
        id: 'xu_cover_neighbor',
        kind: 'shop',
        label: '【后厨顶班】喊周姨/马叔照看柜台',
        detail: '下一季许哲会给你留一条热吐司。',
        costTag: '20 分钟',
        rewardTag: '许哲好感 +2 · 街坊好感 +1',
        disabled: false,
      },
    );
  }

  if (isBakeryNode4Available(state)) {
    actions.push(
      {
        id: 'xu_node4_contract',
        kind: 'shop',
        label: '【设备分期】逐条算设备分期与原料绑定账',
        detail: '违约金比烤箱还贵，帮他捋清楚。',
        costTag: '90 分钟 · 体力 -6 · 压力 +1',
        rewardTag: '许哲好感 +8 · 节点 5 合资成本 -¥1,000',
        disabled: state.stats.stamina < 6,
        disabledReason: state.stats.stamina < 6 ? '体力不足' : undefined,
      },
      {
        id: 'xu_node4_loan',
        kind: 'shop',
        label: '【设备分期】借 ¥500 修旧烤箱劝守老面',
        detail: '「熟客认的是老面味。」',
        costTag: '10 分钟 · -¥500',
        rewardTag: '许哲好感 +5 · 压力 -2',
        disabled: state.cash < 500,
        disabledReason: state.cash < 500 ? '需 ¥500' : undefined,
      },
      {
        id: 'xu_node4_rumor',
        kind: 'shop',
        label: '【设备分期】传代工跑路风声',
        detail: hasBakeryDayuBacking(state)
          ? '大宇递来实锤：对面代工已拖欠两家货款。'
          : '把外头听到的风声告诉许哲。',
        costTag: '30 分钟',
        rewardTag: hasBakeryDayuBacking(state)
          ? '许哲好感 +3 · 大宇实锤（判定提前 1 季）'
          : '许哲好感 +3',
        disabled: false,
      },
      {
        id: 'xu_node4_follow',
        kind: 'shop',
        label: '【设备分期】跟投 ¥1,000 订新烤炉',
        detail: '一起赌这单代工。',
        costTag: '10 分钟 · -¥1,000',
        rewardTag: '许哲好感 +10 · 压力 +5',
        disabled: state.cash < 1000,
        disabledReason: state.cash < 1000 ? '需 ¥1,000' : undefined,
      },
    );
  }

  if (arc.stage === 'opportunity_ready' || isBakeryOpportunityReady(state)) {
    const notReady = arc.stage !== 'opportunity_ready';
    const partnerCost = getBakeryPartnerCost(state);
    const oemCost = getBakeryOemCost(state);
    actions.push(
      {
        id: 'xu_branch_partner',
        kind: 'career',
        label: '【老面招牌与扩张】合资换双层窑炉守店',
        detail: `出 ${formatMoney(partnerCost)} 和许哲守住老面招牌：每季分红 ¥300（满 2 季且好感 ≥70 后 ¥500）。`,
        costTag: `-${formatMoney(partnerCost)}`,
        rewardTag: '每季分红 ¥300–500 · 许哲好感 +12',
        disabled: notReady || state.cash < partnerCost,
        disabledReason: notReady
          ? '推至下季由许哲正式开口'
          : state.cash < partnerCost
            ? `需 ${formatMoney(partnerCost)}`
            : undefined,
      },
      {
        id: 'xu_branch_craft_only',
        kind: 'career',
        label: '【老面招牌与扩张】不投钱，只学老面烘焙',
        detail: '每季 1 次烘焙课 + 带徒班 ¥60–160。',
        costTag: '免费',
        rewardTag: '许哲好感 +6 · 厨艺 ≥3 再 +1',
        disabled: notReady,
        disabledReason: notReady ? '推至下季由许哲正式开口' : undefined,
      },
      {
        id: 'xu_branch_oem',
        kind: 'career',
        label: '【老面招牌与扩张】跟风签网红预制烘焙代工',
        detail: '第 1 季有纸面账款，满 1 季判定烂尾：热度 ≥3 或随机 <0.35 → 损失 ¥2,000–5,000、热度 +2。',
        costTag: `-${formatMoney(oemCost)}`,
        rewardTag: '许哲好感 +8 · 压力 +4 · 高风险',
        disabled: notReady || state.cash < oemCost,
        disabledReason: notReady
          ? '推至下季由许哲正式开口'
          : state.cash < oemCost
            ? `需 ${formatMoney(oemCost)}`
            : undefined,
      },
      {
        id: 'xu_branch_split',
        kind: 'career',
        label: '【老面招牌与扩张】切割各干各的',
        detail: '「这单我不跟着冒风险。」',
        costTag: '免费',
        rewardTag: '许哲好感 -10 · 压力 -2',
        disabled: notReady,
        disabledReason: notReady ? '推至下季由许哲正式开口' : undefined,
      },
    );
  }

  if (isBakeryFinaleAvailable(state)) {
    if (arc.branch === 'partner') {
      actions.push(
        {
          id: 'xu_finale_a_expand',
          kind: 'shop',
          label: '【面包房收束】追加 ¥1,000 添出炉橱窗',
          detail: '每季分红 ¥300 → 满 2 季后 ¥500。',
          costTag: '-¥1,000',
          rewardTag: '每季分红 ¥500 · 结局「晨炉常暖」',
          disabled: state.cash < 1000,
          disabledReason: state.cash < 1000 ? '需 ¥1,000' : undefined,
        },
        {
          id: 'xu_finale_a_hold',
          kind: 'shop',
          label: '【面包房收束】守住老窑炉，不扩',
          detail: '晨炉常暖。',
          costTag: '免费',
          rewardTag: '每季分红 ¥300 · 结局「晨炉常暖」',
          disabled: false,
        },
      );
    } else if (arc.branch === 'craft_only') {
      actions.push(
        {
          id: 'xu_finale_b_accept',
          kind: 'shop',
          label: '【面包房收束】收下半罐老面种，每季回来上课',
          detail: '解锁每季 1 次烘焙课 + 1 班烘焙带徒班。',
          costTag: '免费',
          rewardTag: '结局「一罐老面」',
          disabled: false,
        },
        {
          id: 'xu_finale_b_decline',
          kind: 'shop',
          label: '【面包房收束】婉拒，只当熟客',
          detail: '早起照常买个碱水结。',
          costTag: '免费',
          rewardTag: '许哲好感 +2',
          disabled: false,
        },
      );
    } else if (arc.branch === 'oem') {
      actions.push(
        {
          id: 'xu_finale_c_help',
          kind: 'shop',
          label: '【面包房收束】陪他清理代工烂尾追尾款',
          detail: '追回一部分损失。',
          costTag: '体力 -6',
          rewardTag: `许哲好感 +6 · 追回 ¥1,000–2,000${hasBakeryDayuBacking(state) ? '（大宇证词再 +¥500）' : ''}`,
          disabled: state.stats.stamina < 6,
          disabledReason: state.stats.stamina < 6 ? '体力不足' : undefined,
        },
        {
          id: 'xu_finale_c_ignore',
          kind: 'shop',
          label: '【面包房收束】不掺和',
          detail: '许哲一个人熄了发酵箱的灯。',
          costTag: '免费',
          rewardTag: '许哲好感 -2 · 结局「冷掉的烤盘」',
          disabled: false,
        },
      );
    } else if (arc.branch === 'split') {
      actions.push(
        {
          id: 'xu_finale_d_toast',
          kind: 'shop',
          label: '【面包房收束】买走最后一袋切片吐司说声保重',
          detail: '许哲点了点头。',
          costTag: '免费',
          rewardTag: '许哲好感 +4 · 结局「冷掉的烤盘」',
          disabled: false,
        },
        {
          id: 'xu_finale_d_cold',
          kind: 'shop',
          label: '【面包房收束】走过门口没停',
          detail: '第二天烤炉再没点亮。',
          costTag: '免费',
          rewardTag: '许哲好感 -2 · 结局「冷掉的烤盘」',
          disabled: false,
        },
      );
    }
  }

  if (isBakeryCraftTeachingUnlocked(state)) {
    if ((visited.xu_teach_bake ?? -1) !== state.turn) {
      actions.push({
        id: 'xu_teach_bake',
        kind: 'study',
        label: '【烘焙课】在日和后厨上一堂烘焙课',
        detail: '每季一次：喂老面、控炉温。',
        costTag: '45 分钟',
        rewardTag: '厨艺 +1 · 压力 -5 · 许哲好感 +4',
        disabled: false,
      });
    }
    if ((visited.xu_teach_class ?? -1) !== state.turn) {
      actions.push({
        id: 'xu_teach_class',
        kind: 'shop',
        label: '【烘焙带徒班】带一班学徒',
        detail: '每季一班：教新人揉面成型。',
        costTag: '180 分钟 · -1 精力 · -8 体力 · 压力 +2',
        rewardTag: `班次费 +${formatMoney(getBakeryTeachPay(state))}`,
        disabled: state.stats.energy < 1,
        disabledReason: state.stats.energy < 1 ? '精力不足' : undefined,
      });
    }
  }

  return actions;
}

/** 何老师（东桥书局店主）跨季度长线：节点 1–6、4 分支抉择、分支 b 每季读书课/账务讲习 */
export function getBooksStreetActions(
  state: GameState,
  _config?: GameConfigBundle,
): StreetShopActionView[] {
  const arc = ensureBooksArc(state);
  const visited = state.npcVisitedTurns ?? {};
  const actions: StreetShopActionView[] = [];

  if (arc.stage === 'unmet') {
    actions.push(
      {
        id: 'he_meet_sort',
        kind: 'shop',
        label: '【书架理旧书】帮理两箱旧书上架',
        detail: '何老师：「年轻人力气足，字也认得准。」',
        costTag: '30 分钟 · 体力 -5',
        rewardTag: '+¥60 · 何老师好感 +5',
        disabled: state.stats.stamina < 5,
        disabledReason: state.stats.stamina < 5 ? '体力不足' : undefined,
      },
      {
        id: 'he_meet_ledger',
        kind: 'shop',
        label: '【书架理旧书】帮核一页旧进书单',
        detail: '把进书折扣和账目理清。',
        costTag: '45 分钟 · 体力 -3',
        rewardTag: '压力 -2 · 何老师好感 +6',
        disabled: state.stats.stamina < 3,
        disabledReason: state.stats.stamina < 3 ? '体力不足' : undefined,
      },
      {
        id: 'he_meet_buy',
        kind: 'shop',
        label: '【书架理旧书】买一本旧词典搭话',
        detail: '在静读角挑本旧工具书，顺势认识何老师。',
        costTag: '10 分钟 · -¥30',
        rewardTag: '压力 -3 · 何老师好感 +4',
        disabled: state.cash < 30,
        disabledReason: state.cash < 30 ? '需 ¥30' : undefined,
      },
    );
  }

  if (isBooksNode2Available(state)) {
    actions.push(
      {
        id: 'he_node2_check',
        kind: 'shop',
        label: '【教辅拼印】陪他查出版社授权号',
        detail: '有人兜售低价冲刺卷，何老师拿不准底细。',
        costTag: '60 分钟 · 体力 -4 · 压力 +2',
        rewardTag: '何老师好感 +4',
        disabled: state.stats.stamina < 4,
        disabledReason: state.stats.stamina < 4 ? '体力不足' : undefined,
      },
      {
        id: 'he_node2_warn',
        kind: 'shop',
        label: '【教辅拼印】直说“来路不明的影印本别沾”',
        detail: '何老师合上账本，没说话。',
        costTag: '10 分钟 · 压力 -1',
        rewardTag: '何老师好感 -3',
        disabled: false,
      },
      {
        id: 'he_node2_bet',
        kind: 'shop',
        label: '【教辅拼印】借 ¥200 试买一批样书',
        detail: '先看看纸张和销路。',
        costTag: '10 分钟 · -¥200',
        rewardTag: '何老师好感 +6',
        disabled: state.cash < 200,
        disabledReason: state.cash < 200 ? '需 ¥200' : undefined,
      },
    );
  }

  if (isBooksCoverAvailable(state)) {
    actions.push(
      {
        id: 'he_cover_quiet',
        kind: 'shop',
        label: '【书局代班】守静读角早班',
        detail: '整理退还旧书、照看安静自习区。',
        costTag: '180 分钟 · -1 精力 · -8 体力 · 压力 +2',
        rewardTag: `班次费 +${formatMoney(getBooksQuietPay(state))} · 何老师好感 +4`,
        disabled: state.stats.energy < 1,
        disabledReason: state.stats.energy < 1 ? '精力不足' : undefined,
      },
      {
        id: 'he_cover_exam',
        kind: 'shop',
        label: '【书局代班】开学季教辅高峰班',
        detail: '家长学生排满柜台，按册点货结账。',
        costTag: '180 分钟 · -1 精力 · -10 体力 · 压力 +3',
        rewardTag: `班次费 +${formatMoney(getBooksExamPay(state))} · 何老师好感 +6`,
        disabled: state.stats.energy < 1,
        disabledReason: state.stats.energy < 1 ? '精力不足' : undefined,
      },
      {
        id: 'he_cover_neighbor',
        kind: 'shop',
        label: '【书局代班】请秦伯/周姨照看收书台',
        detail: '下一季何老师会送你一本旧书摘。',
        costTag: '20 分钟',
        rewardTag: '何老师好感 +2 · 街坊好感 +1',
        disabled: false,
      },
    );
  }

  if (isBooksNode4Available(state)) {
    actions.push(
      {
        id: 'he_node4_contract',
        kind: 'shop',
        label: '【书商押货】逐条核对经销协议与退货率',
        detail: '卖不掉不退货，压款半年。帮他把条款捋透。',
        costTag: '90 分钟 · 体力 -6 · 压力 +1',
        rewardTag: '何老师好感 +8 · 节点 5 合资成本 -¥1,000',
        disabled: state.stats.stamina < 6,
        disabledReason: state.stats.stamina < 6 ? '体力不足' : undefined,
      },
      {
        id: 'he_node4_loan',
        kind: 'shop',
        label: '【书商押货】借 ¥500 周转劝守旧书角',
        detail: '「守住老书客和静读角，比囤货踏实。」',
        costTag: '10 分钟 · -¥500',
        rewardTag: '何老师好感 +5 · 压力 -2',
        disabled: state.cash < 500,
        disabledReason: state.cash < 500 ? '需 ¥500' : undefined,
      },
      {
        id: 'he_node4_rumor',
        kind: 'shop',
        label: '【书商押货】告知影印教辅查缉风声',
        detail: hasBooksZhouBacking(state)
          ? '老周递来实锤：这批影印教辅已在查扣清单里。'
          : '「最近版权检查盯得紧。」',
        costTag: '30 分钟',
        rewardTag: hasBooksZhouBacking(state)
          ? '何老师好感 +3 · 老周实锤（判定提前 1 季）'
          : '何老师好感 +3',
        disabled: false,
      },
      {
        id: 'he_node4_follow',
        kind: 'shop',
        label: '【书商押货】跟投 ¥1,000 囤冲刺卷',
        detail: '「就赌开学季这一波。」',
        costTag: '10 分钟 · -¥1,000',
        rewardTag: '何老师好感 +10 · 压力 +5',
        disabled: state.cash < 1000,
        disabledReason: state.cash < 1000 ? '需 ¥1,000' : undefined,
      },
    );
  }

  if (arc.stage === 'opportunity_ready' || isBooksOpportunityReady(state)) {
    const notReady = arc.stage !== 'opportunity_ready';
    const partnerCost = getBooksPartnerCost(state);
    const pirateCost = getBooksPirateCost(state);
    actions.push(
      {
        id: 'he_branch_partner',
        kind: 'career',
        label: '【书局改制】合资做东桥自习旧书社',
        detail: `出 ${formatMoney(partnerCost)} 和何老师守住书局：每季分红 ¥300（扩桌满 2 季且好感 ≥70 后 ¥500）。`,
        costTag: `-${formatMoney(partnerCost)}`,
        rewardTag: '每季分红 ¥300–500 · 何老师好感 +12',
        disabled: notReady || state.cash < partnerCost,
        disabledReason: notReady
          ? '推至下季由何老师正式开口'
          : state.cash < partnerCost
            ? `需 ${formatMoney(partnerCost)}`
            : undefined,
      },
      {
        id: 'he_branch_craft_only',
        kind: 'career',
        label: '【书局改制】不投钱，只当夜读讲书人',
        detail: '每季 1 次读书课 + 账务讲习 ¥60–160。',
        costTag: '免费',
        rewardTag: '何老师好感 +6 · 口才 ≥3 再 +1',
        disabled: notReady,
        disabledReason: notReady ? '推至下季由何老师正式开口' : undefined,
      },
      {
        id: 'he_branch_pirate',
        kind: 'career',
        label: '【书局改制】跟风囤冲刺教辅灰渠道',
        detail: '第 1 季有纸面回款，满 1 季判定查扣：热度 ≥3 或随机 <0.35 → 损失 ¥2,000–5,000、热度 +2。',
        costTag: `-${formatMoney(pirateCost)}`,
        rewardTag: '何老师好感 +8 · 压力 +4 · 高风险',
        disabled: notReady || state.cash < pirateCost,
        disabledReason: notReady
          ? '推至下季由何老师正式开口'
          : state.cash < pirateCost
            ? `需 ${formatMoney(pirateCost)}`
            : undefined,
      },
      {
        id: 'he_branch_split',
        kind: 'career',
        label: '【书局改制】切割不掺和',
        detail: '「这批卷子我不碰。」',
        costTag: '免费',
        rewardTag: '何老师好感 -10 · 压力 -2',
        disabled: notReady,
        disabledReason: notReady ? '推至下季由何老师正式开口' : undefined,
      },
    );
  }

  if (isBooksFinaleAvailable(state)) {
    if (arc.branch === 'partner') {
      actions.push(
        {
          id: 'he_finale_a_expand',
          kind: 'shop',
          label: '【书局收束】追加 ¥1,000 添台灯自习桌',
          detail: '每季分红 ¥300 → 满 2 季后 ¥500。',
          costTag: '-¥1,000',
          rewardTag: '每季分红 ¥500 · 结局「静读角的灯」',
          disabled: state.cash < 1000,
          disabledReason: state.cash < 1000 ? '需 ¥1,000' : undefined,
        },
        {
          id: 'he_finale_a_hold',
          kind: 'shop',
          label: '【书局收束】守住旧书局，不扩',
          detail: '静读角的灯常亮。',
          costTag: '免费',
          rewardTag: '每季分红 ¥300 · 结局「静读角的灯」',
          disabled: false,
        },
      );
    } else if (arc.branch === 'craft_only') {
      actions.push(
        {
          id: 'he_finale_b_accept',
          kind: 'shop',
          label: '【书局收束】收下批注旧笔记，每季来开课',
          detail: '解锁每季 1 次读书课 + 1 班账务讲习。',
          costTag: '免费',
          rewardTag: '结局「页边批注」',
          disabled: false,
        },
        {
          id: 'he_finale_b_decline',
          kind: 'shop',
          label: '【书局收束】婉拒，只当常客',
          detail: '「静读角的位子随时给你留着。」',
          costTag: '免费',
          rewardTag: '何老师好感 +2',
          disabled: false,
        },
      );
    } else if (arc.branch === 'pirate') {
      actions.push(
        {
          id: 'he_finale_c_help',
          kind: 'shop',
          label: '【书局收束】陪他核单据走退赔',
          detail: '追回一部分压货损失。',
          costTag: '体力 -6',
          rewardTag: `何老师好感 +6 · 追回 ¥1,000–2,000${hasBooksZhouBacking(state) ? '（老周实锤再 +¥500）' : ''}`,
          disabled: state.stats.stamina < 6,
          disabledReason: state.stats.stamina < 6 ? '体力不足' : undefined,
        },
        {
          id: 'he_finale_c_ignore',
          kind: 'shop',
          label: '【书局收束】不掺和',
          detail: '何老师一个人打包旧书。',
          costTag: '免费',
          rewardTag: '何老师好感 -2 · 结局「打包旧书」',
          disabled: false,
        },
      );
    } else if (arc.branch === 'split') {
      actions.push(
        {
          id: 'he_finale_d_tea',
          kind: 'shop',
          label: '【书局收束】放下一杯热茶说声保重',
          detail: '何老师微微点头，把茶盖合上了。',
          costTag: '免费',
          rewardTag: '何老师好感 +4 · 结局「打包旧书」',
          disabled: false,
        },
        {
          id: 'he_finale_d_cold',
          kind: 'shop',
          label: '【书局收束】没有进去',
          detail: '两天后东桥书局拉下了卷帘门。',
          costTag: '免费',
          rewardTag: '何老师好感 -2 · 结局「打包旧书」',
          disabled: false,
        },
      );
    }
  }

  if (isBooksCraftTeachingUnlocked(state)) {
    if ((visited.he_teach_read ?? -1) !== state.turn) {
      actions.push({
        id: 'he_teach_read',
        kind: 'study',
        label: '【读书课】在静读角开一堂读书课',
        detail: '每季一次：拆解合同话术与经典书摘。',
        costTag: '45 分钟',
        rewardTag: '口才 +1 · 压力 -5 · 何老师好感 +4',
        disabled: false,
      });
    }
    if ((visited.he_teach_class ?? -1) !== state.turn) {
      actions.push({
        id: 'he_teach_class',
        kind: 'shop',
        label: '【账务讲习】带一班账务讲习',
        detail: '每季一班：教街坊新手理清流水账。',
        costTag: '180 分钟 · -1 精力 · -8 体力 · 压力 +2',
        rewardTag: `班次费 +${formatMoney(getBooksTeachPay(state))}`,
        disabled: state.stats.energy < 1,
        disabledReason: state.stats.energy < 1 ? '精力不足' : undefined,
      });
    }
  }

  return actions;
}

/** 林穗（南风花房店主）跨季度长线：节点 1–6、4 分支抉择、分支 b 每季插花课/带徒班 */
export function getFloristStreetActions(
  state: GameState,
  _config?: GameConfigBundle,
): StreetShopActionView[] {
  const arc = ensureFloristArc(state);
  const visited = state.npcVisitedTurns ?? {};
  const actions: StreetShopActionView[] = [];

  if (arc.stage === 'unmet') {
    actions.push(
      {
        id: 'lin_meet_carry',
        kind: 'shop',
        label: '【清晨卸花桶】帮搬三桶鲜切花',
        detail: '林穗：「水桶重，谢你搭把手。」',
        costTag: '30 分钟 · 体力 -6',
        rewardTag: '+¥60 · 林穗好感 +5',
        disabled: state.stats.stamina < 6,
        disabledReason: state.stats.stamina < 6 ? '体力不足' : undefined,
      },
      {
        id: 'lin_meet_trim',
        kind: 'shop',
        label: '【清晨卸花桶】帮修剪花枝贴价签',
        detail: '满屋青草味，把新到的枝条剪齐贴好签。',
        costTag: '45 分钟 · 体力 -3',
        rewardTag: '压力 -2 · 林穗好感 +6',
        disabled: state.stats.stamina < 3,
        disabledReason: state.stats.stamina < 3 ? '体力不足' : undefined,
      },
      {
        id: 'lin_meet_buy',
        kind: 'shop',
        label: '【清晨卸花桶】买一束小雏菊搭话',
        detail: '花点小钱认识这位早起的花房店主。',
        costTag: '10 分钟 · -¥30',
        rewardTag: '压力 -3 · 林穗好感 +4',
        disabled: state.cash < 30,
        disabledReason: state.cash < 30 ? '需 ¥30' : undefined,
      },
    );
  }

  if (isFloristNode2Available(state)) {
    actions.push(
      {
        id: 'lin_node2_check',
        kind: 'shop',
        label: '【婚庆大单】陪她核对婚庆公司尾款条款',
        detail: '婚庆单要花房先垫花材、尾款三个月结。林穗：「你帮我看看条款里有没有坑。」',
        costTag: '60 分钟 · 体力 -4 · 压力 +2',
        rewardTag: '林穗好感 +4',
        disabled: state.stats.stamina < 4,
        disabledReason: state.stats.stamina < 4 ? '体力不足' : undefined,
      },
      {
        id: 'lin_node2_warn',
        kind: 'shop',
        label: '【婚庆大单】直说“垫资尾款太长，别碰”',
        detail: '林穗剪枝的手顿了一下，没再接话。',
        costTag: '10 分钟 · 压力 -1',
        rewardTag: '林穗好感 -3',
        disabled: false,
      },
      {
        id: 'lin_node2_bet',
        kind: 'shop',
        label: '【婚庆大单】凑 ¥200 帮订试样花材',
        detail: '先试一小单，看看婚庆公司结账爽不爽快。',
        costTag: '10 分钟 · -¥200',
        rewardTag: '林穗好感 +6',
        disabled: state.cash < 200,
        disabledReason: state.cash < 200 ? '需 ¥200' : undefined,
      },
    );
  }

  if (isFloristCoverAvailable(state)) {
    actions.push(
      {
        id: 'lin_cover_morning',
        kind: 'shop',
        label: '【花房顶班】理花早班',
        detail: '清晨换水修枝、给花桶补冰。',
        costTag: '180 分钟 · -1 精力 · -8 体力 · 压力 +2',
        rewardTag: `班次费 +${formatMoney(getFloristMorningPay(state))} · 林穗好感 +4`,
        disabled: state.stats.energy < 1,
        disabledReason: state.stats.energy < 1 ? '精力不足' : undefined,
      },
      {
        id: 'lin_cover_holiday',
        kind: 'shop',
        label: '【花房顶班】节庆打包高峰班',
        detail: '节庆单子堆满案台，扎花打包一路忙到天黑。',
        costTag: '180 分钟 · -1 精力 · -10 体力 · 压力 +3',
        rewardTag: `班次费 +${formatMoney(getFloristHolidayPay(state))} · 林穗好感 +6`,
        disabled: state.stats.energy < 1,
        disabledReason: state.stats.energy < 1 ? '精力不足' : undefined,
      },
      {
        id: 'lin_cover_neighbor',
        kind: 'shop',
        label: '【花房顶班】请周姨/秦伯照看门面',
        detail: '自己不上手，喊街坊替看一会儿。下一季林穗会送你一束干花。',
        costTag: '20 分钟',
        rewardTag: '林穗好感 +2 · 街坊好感 +1',
        disabled: false,
      },
    );
  }

  if (isFloristNode4Available(state)) {
    actions.push(
      {
        id: 'lin_node4_contract',
        kind: 'shop',
        label: '【冷库团购】逐条对团购供货与损耗条款',
        detail: '团购压价狠、损耗全算花房。你陪她把合同逐条捋清。',
        costTag: '90 分钟 · 体力 -6 · 压力 +1',
        rewardTag: '林穗好感 +8 · 节点 5 合资成本 -¥1,000',
        disabled: state.stats.stamina < 6,
        disabledReason: state.stats.stamina < 6 ? '体力不足' : undefined,
      },
      {
        id: 'lin_node4_loan',
        kind: 'shop',
        label: '【冷库团购】借她 ¥500 修保鲜冰柜劝守零售',
        detail: '「东桥街熟客认的是你家的花够鲜。」',
        costTag: '10 分钟 · -¥500',
        rewardTag: '林穗好感 +5 · 压力 -2',
        disabled: state.cash < 500,
        disabledReason: state.cash < 500 ? '需 ¥500' : undefined,
      },
      {
        id: 'lin_node4_rumor',
        kind: 'shop',
        label: '【冷库团购】把听来的风声告诉她',
        detail: hasFloristLiuBacking(state)
          ? '刘站长在门口递了实锤：别家花店囤货烂库、团长卷款了。'
          : '「那帮团长只催压价，出事连门面都找不着。」',
        costTag: '30 分钟',
        rewardTag: hasFloristLiuBacking(state)
          ? '林穗好感 +3 · 刘站长实锤（判定提前 1 季）'
          : '林穗好感 +3',
        disabled: false,
      },
      {
        id: 'lin_node4_follow',
        kind: 'shop',
        label: '【冷库团购】跟投 ¥1,000 囤节庆花材',
        detail: '「这回冲一波，冷库满上。」',
        costTag: '10 分钟 · -¥1,000',
        rewardTag: '林穗好感 +10 · 压力 +5',
        disabled: state.cash < 1000,
        disabledReason: state.cash < 1000 ? '需 ¥1,000' : undefined,
      },
    );
  }

  if (arc.stage === 'opportunity_ready' || isFloristOpportunityReady(state)) {
    const notReady = arc.stage !== 'opportunity_ready';
    const partnerCost = getFloristPartnerCost(state);
    const wholesaleCost = getFloristWholesaleCost(state);
    actions.push(
      {
        id: 'lin_branch_partner',
        kind: 'career',
        label: '【扩冷库与合伙】合资盘冷库守店',
        detail: `出 ${formatMoney(partnerCost)} 和林穗一起盘下冷库：每季分红 ¥300（追加开窗满 2 季且好感 ≥70 后 ¥500）。`,
        costTag: `-${formatMoney(partnerCost)}`,
        rewardTag: '每季分红 ¥300–500 · 林穗好感 +12',
        disabled: notReady || state.cash < partnerCost,
        disabledReason: notReady
          ? '推至下季由林穗正式开口'
          : state.cash < partnerCost
            ? `需 ${formatMoney(partnerCost)}`
            : undefined,
      },
      {
        id: 'lin_branch_craft_only',
        kind: 'career',
        label: '【扩冷库与合伙】不投钱，只学插花手艺',
        detail: '每季 1 次插花课 + 花艺带徒班 ¥60–160。',
        costTag: '免费',
        rewardTag: '林穗好感 +6 · 手艺 ≥3 再 +1',
        disabled: notReady,
        disabledReason: notReady ? '推至下季由林穗正式开口' : undefined,
      },
      {
        id: 'lin_branch_wholesale',
        kind: 'career',
        label: '【扩冷库与合伙】跟风签社区鲜花团购冲量',
        detail: '第 1 季有纸面回款，满 1 季判定烂库：热度 ≥3 或随机 <0.35 → 损失 ¥2,000–5,000、热度 +2。',
        costTag: `-${formatMoney(wholesaleCost)}`,
        rewardTag: '林穗好感 +8 · 压力 +4 · 高风险',
        disabled: notReady || state.cash < wholesaleCost,
        disabledReason: notReady
          ? '推至下季由林穗正式开口'
          : state.cash < wholesaleCost
            ? `需 ${formatMoney(wholesaleCost)}`
            : undefined,
      },
      {
        id: 'lin_branch_split',
        kind: 'career',
        label: '【扩冷库与合伙】切割各顾各',
        detail: '把话挑明，不掺和团购账。',
        costTag: '免费',
        rewardTag: '林穗好感 -10 · 压力 -2',
        disabled: notReady,
        disabledReason: notReady ? '推至下季由林穗正式开口' : undefined,
      },
    );
  }

  if (isFloristFinaleAvailable(state)) {
    if (arc.branch === 'partner') {
      actions.push(
        {
          id: 'lin_finale_a_expand',
          kind: 'shop',
          label: '【花季收束】追加 ¥1,000 添花艺玻璃窗',
          detail: '每季分红 ¥300 → 满 2 季后 ¥500。',
          costTag: '-¥1,000',
          rewardTag: '每季分红 ¥500 · 结局「南风常开」',
          disabled: state.cash < 1000,
          disabledReason: state.cash < 1000 ? '需 ¥1,000' : undefined,
        },
        {
          id: 'lin_finale_a_hold',
          kind: 'shop',
          label: '【花季收束】守住小花房，不扩张',
          detail: '「花鲜、客熟，够了。」',
          costTag: '免费',
          rewardTag: '每季分红 ¥300 · 结局「南风常开」',
          disabled: false,
        },
      );
    } else if (arc.branch === 'craft_only') {
      actions.push(
        {
          id: 'lin_finale_b_accept',
          kind: 'shop',
          label: '【花季收束】收下修枝剪，每季回来上课',
          detail: '解锁每季 1 次插花课 + 1 班花艺带徒班。',
          costTag: '免费',
          rewardTag: '结局「窗台一枝」',
          disabled: false,
        },
        {
          id: 'lin_finale_b_decline',
          kind: 'shop',
          label: '【花季收束】婉拒，只当熟客',
          detail: '「行，换季新花到了给你留一束。」',
          costTag: '免费',
          rewardTag: '林穗好感 +2',
          disabled: false,
        },
      );
    } else if (arc.branch === 'wholesale') {
      actions.push(
        {
          id: 'lin_finale_c_help',
          kind: 'shop',
          label: '【花季收束】陪她对账报案追讨团款',
          detail: '整理单据去派出所报案，追回一部分损失。',
          costTag: '体力 -6',
          rewardTag: `林穗好感 +6 · 追回 ¥1,000–2,000${hasFloristLiuBacking(state) ? '（刘站长实锤再 +¥500）' : ''}`,
          disabled: state.stats.stamina < 6,
          disabledReason: state.stats.stamina < 6 ? '体力不足' : undefined,
        },
        {
          id: 'lin_finale_c_ignore',
          kind: 'shop',
          label: '【花季收束】不掺和',
          detail: '林穗一个人收拾冷库。',
          costTag: '免费',
          rewardTag: '林穗好感 -2 · 结局「残花装箱」',
          disabled: false,
        },
      );
    } else if (arc.branch === 'split') {
      actions.push(
        {
          id: 'lin_finale_d_flower',
          kind: 'shop',
          label: '【花季收束】买走最后一束白桔梗说声保重',
          detail: '林穗笑了笑，替你扎好了牛皮纸。',
          costTag: '免费',
          rewardTag: '林穗好感 +4 · 结局「残花装箱」',
          disabled: false,
        },
        {
          id: 'lin_finale_d_cold',
          kind: 'shop',
          label: '【花季收束】转身走开',
          detail: '第二天门口贴出转让告示。',
          costTag: '免费',
          rewardTag: '林穗好感 -2 · 结局「残花装箱」',
          disabled: false,
        },
      );
    }
  }

  if (isFloristCraftTeachingUnlocked(state)) {
    if ((visited.lin_teach_craft ?? -1) !== state.turn) {
      actions.push({
        id: 'lin_teach_craft',
        kind: 'study',
        label: '【插花课】回南风花房上一堂插花课',
        detail: '每季一次：修剪花枝、配色理瓶。',
        costTag: '45 分钟',
        rewardTag: '手艺 +1 · 压力 -5 · 林穗好感 +4',
        disabled: false,
      });
    }
    if ((visited.lin_teach_class ?? -1) !== state.turn) {
      actions.push({
        id: 'lin_teach_class',
        kind: 'shop',
        label: '【花艺带徒班】带一班学徒',
        detail: '每季一班：教新人打结包扎。',
        costTag: '180 分钟 · -1 精力 · -8 体力 · 压力 +2',
        rewardTag: `班次费 +${formatMoney(getFloristTeachPay(state))}`,
        disabled: state.stats.energy < 1,
        disabledReason: state.stats.energy < 1 ? '精力不足' : undefined,
      });
    }
  }

  return actions;
}

/** 大宇（山茶咖啡店员）跨季度长线：节点 2–6、4 分支抉择、分支 b 每季手冲课/带徒班 */
export function getDayuStreetActions(
  state: GameState,
  _config?: GameConfigBundle,
): StreetShopActionView[] {
  const dayuArc = ensureDayuArc(state);
  const visited = state.npcVisitedTurns ?? {};
  const actions: StreetShopActionView[] = [];

  // 节点 2 · 吧台角落的“内部消息”
  if (isDayuNode2Available(state)) {
    actions.push(
      {
        id: 'dayu_node2_check',
        kind: 'shop',
        label: '【内部消息】陪他去听招商会，把合同看一遍',
        detail: '新消费咖啡品牌招城市合伙人，先交 ¥3,000 保证金。大宇：「你眼尖，帮我看看合同里有没有坑。」',
        costTag: '60 分钟 · 体力 -4 · 压力 +2',
        rewardTag: '大宇好感 +4',
        disabled: state.stats.stamina < 4,
        disabledReason: state.stats.stamina < 4 ? '体力不足' : undefined,
      },
      {
        id: 'dayu_node2_warn',
        kind: 'shop',
        label: '【内部消息】直说“像割加盟商韭菜，别碰”',
        detail: '大宇脸上的笑僵了一下，没接话。',
        costTag: '10 分钟 · 压力 -1',
        rewardTag: '大宇好感 -3',
        disabled: false,
      },
      {
        id: 'dayu_node2_bet',
        kind: 'shop',
        label: '【内部消息】借他 ¥200 试水',
        detail: '“就当交个学费。”',
        costTag: '10 分钟 · -¥200',
        rewardTag: '大宇好感 +6',
        disabled: state.cash < 200,
        disabledReason: state.cash < 200 ? '需 ¥200' : undefined,
      },
    );
  }

  // 节点 3 · 代班（每季 1 次，可重复、不计节点进度）
  if (isDayuCoverAvailable(state)) {
    actions.push(
      {
        id: 'dayu_cover_morning',
        kind: 'shop',
        label: '【代班】顶早班',
        detail: '大宇起晚了，早班没人守。你替他开门、磨豆、备杯。',
        costTag: '180 分钟 · -1 精力 · -8 体力 · 压力 +2',
        rewardTag: `班次费 +${formatMoney(getDayuMorningPay(state))} · 大宇好感 +4`,
        disabled: state.stats.energy < 1,
        disabledReason: state.stats.energy < 1 ? '精力不足' : undefined,
      },
      {
        id: 'dayu_cover_lunch',
        kind: 'shop',
        label: '【代班】顶午市高峰班',
        detail: '午市排起长队，大宇一个人忙不过来。',
        costTag: '180 分钟 · -1 精力 · -10 体力 · 压力 +3',
        rewardTag: `班次费 +${formatMoney(getDayuLunchPay(state))} · 大宇好感 +6`,
        disabled: state.stats.energy < 1,
        disabledReason: state.stats.energy < 1 ? '精力不足' : undefined,
      },
      {
        id: 'dayu_cover_neighbor',
        kind: 'shop',
        label: '【代班】帮找街坊代班（问周姨/马叔）',
        detail: '自己不上手，去街坊那儿问问谁有空来替一班。下一季大宇会多带一份早点。',
        costTag: '20 分钟',
        rewardTag: '大宇好感 +2 · 周姨/马叔好感 +1',
        disabled: false,
      },
    );
  }

  // 节点 4 · 加盟商的电话
  if (isDayuNode4Available(state)) {
    actions.push(
      {
        id: 'dayu_node4_contract',
        kind: 'shop',
        label: '【加盟商的电话】逐条对合同',
        detail: '新品牌收加盟费/保证金 ¥3,000–5,000，还拉大宇垫资。你陪他把合同逐条对一遍。',
        costTag: '90 分钟 · 体力 -6 · 压力 +1',
        rewardTag: '大宇好感 +8 · 节点 5 合资成本 -¥1,000',
        disabled: state.stats.stamina < 6,
        disabledReason: state.stats.stamina < 6 ? '体力不足' : undefined,
      },
      {
        id: 'dayu_node4_loan',
        kind: 'shop',
        label: '【加盟商的电话】借他 ¥500 周转，劝他守店',
        detail: '“老客认的是你这个人。”',
        costTag: '10 分钟 · -¥500',
        rewardTag: '大宇好感 +5 · 压力 -2',
        disabled: state.cash < 500,
        disabledReason: state.cash < 500 ? '需 ¥500' : undefined,
      },
      {
        id: 'dayu_node4_rumor',
        kind: 'shop',
        label: '【加盟商的电话】只告诉他风声',
        detail: hasDayuZhouBacking(state)
          ? '老周在巷口递了实锤：别家加盟商已经堵过门。'
          : '“那帮人收完保证金就开始拉人头，你自己掂量。”',
        costTag: '30 分钟',
        rewardTag: hasDayuZhouBacking(state)
          ? '大宇好感 +3 · 老周实锤（跑路判定提前 1 季）'
          : '大宇好感 +3',
        disabled: false,
      },
      {
        id: 'dayu_node4_follow',
        kind: 'shop',
        label: '【加盟商的电话】跟投 ¥1,000',
        detail: '“够意思，这回咱俩一起上车。”',
        costTag: '10 分钟 · -¥1,000',
        rewardTag: '大宇好感 +10 · 压力 +5',
        disabled: state.cash < 1000,
        disabledReason: state.cash < 1000 ? '需 ¥1,000' : undefined,
      },
    );
  }

  // 节点 5 · 续租与合伙人（4 分支抉择）
  if (dayuArc.stage === 'opportunity_ready' || isDayuOpportunityReady(state)) {
    const notReady = dayuArc.stage !== 'opportunity_ready';
    const partnerCost = getDayuPartnerCost(state);
    const franchiseCost = getDayuFranchiseCost(state);
    actions.push(
      {
        id: 'dayu_branch_partner',
        kind: 'career',
        label: '【续租与合伙人】合资盘店（合伙守店）',
        detail: `你出 ${formatMoney(partnerCost)} 和大宇一起把山茶盘下来：每季分红 ¥300（满 2 季且好感 ≥70 后 ¥500）。`,
        costTag: `-${formatMoney(partnerCost)}`,
        rewardTag: '每季分红 ¥300–500 · 大宇好感 +12',
        disabled: notReady || state.cash < partnerCost,
        disabledReason: notReady
          ? '推至下季由大宇正式开口'
          : state.cash < partnerCost
            ? `需 ${formatMoney(partnerCost)}`
            : undefined,
      },
      {
        id: 'dayu_branch_craft_only',
        kind: 'career',
        label: '【续租与合伙人】不投钱，只教手艺（只做手艺）',
        detail: '不掺和钱的事，只把冲咖啡的手艺教给他：每季 1 次手冲课 + 带徒每季 1 班 ¥60–160。',
        costTag: '免费',
        rewardTag: '大宇好感 +6 · 厨艺 ≥3 再 +1',
        disabled: notReady,
        disabledReason: notReady ? '推至下季由大宇正式开口' : undefined,
      },
      {
        id: 'dayu_branch_franchise',
        kind: 'career',
        label: '【续租与合伙人】跟风签加盟（跟着追风口）',
        detail: '新品牌说“半年回本”。第 1 季有纸面分红，满 1 季判定跑路：热度 ≥3 或随机 <0.35 → 损失 ¥2,000–5,000、热度 +2。',
        costTag: `-${formatMoney(franchiseCost)}`,
        rewardTag: '大宇好感 +8 · 压力 +4 · 高风险',
        disabled: notReady || state.cash < franchiseCost,
        disabledReason: notReady
          ? '推至下季由大宇正式开口'
          : state.cash < franchiseCost
            ? `需 ${formatMoney(franchiseCost)}`
            : undefined,
      },
      {
        id: 'dayu_branch_split',
        kind: 'career',
        label: '【续租与合伙人】切割：“你要投自己投，别拉我。”',
        detail: '把话挑明，各走各的。吧台零工照常 ¥2,400/班，但不再有回访邀约。',
        costTag: '免费',
        rewardTag: '大宇好感 -10 · 压力 -2',
        disabled: notReady,
        disabledReason: notReady ? '推至下季由大宇正式开口' : undefined,
      },
    );
  }

  // 节点 6 · 半年后（收束，按分支）
  if (isDayuFinaleAvailable(state)) {
    if (dayuArc.branch === 'partner') {
      actions.push(
        {
          id: 'dayu_finale_a_expand',
          kind: 'shop',
          label: '【半年后】追加 ¥1,000，开第二家/加窗口',
          detail: '给山茶加个窗口、添台磨豆机：每季分红 ¥300 → 满 2 季后 ¥500。',
          costTag: '-¥1,000',
          rewardTag: '每季分红 ¥500 · 结局「山茶的灯」',
          disabled: state.cash < 1000,
          disabledReason: state.cash < 1000 ? '需 ¥1,000' : undefined,
        },
        {
          id: 'dayu_finale_a_hold',
          kind: 'shop',
          label: '【半年后】守住一家店，不扩',
          detail: '“一家店守好，比什么都强。”',
          costTag: '免费',
          rewardTag: '每季分红 ¥300 · 结局「山茶的灯」',
          disabled: false,
        },
      );
    } else if (dayuArc.branch === 'craft_only') {
      actions.push(
        {
          id: 'dayu_finale_b_accept',
          kind: 'shop',
          label: '【半年后】收下半包豆子，每季来教一次课',
          detail: '往后每季来山茶教一次手冲课，再带一班徒弟。',
          costTag: '免费',
          rewardTag: '结局「留一杯」 · 每季手冲课 + 带徒班',
          disabled: false,
        },
        {
          id: 'dayu_finale_b_decline',
          kind: 'shop',
          label: '【半年后】婉拒，只当熟客',
          detail: '“行，那我有好豆子还给你留着。”',
          costTag: '免费',
          rewardTag: '大宇好感 +2 · 不出结局',
          disabled: false,
        },
      );
    } else if (dayuArc.branch === 'franchise') {
      actions.push(
        {
          id: 'dayu_finale_c_help',
          kind: 'shop',
          label: '【半年后】陪他维权/报警',
          detail: '整理转账记录、去派出所报案，追回一部分损失。',
          costTag: '体力 -6',
          rewardTag: `大宇好感 +6 · 追回 ¥1,000–2,000${hasDayuZhouBacking(state) ? '（老周实锤再 +¥500）' : ''}`,
          disabled: state.stats.stamina < 6,
          disabledReason: state.stats.stamina < 6 ? '体力不足' : undefined,
        },
        {
          id: 'dayu_finale_c_ignore',
          kind: 'shop',
          label: '【半年后】不掺和',
          detail: '大宇一个人守着被堵门的山茶。',
          costTag: '免费',
          rewardTag: '大宇好感 -2 · 结局「风口的车票」',
          disabled: false,
        },
      );
    } else if (dayuArc.branch === 'split') {
      actions.push(
        {
          id: 'dayu_finale_d_coffee',
          kind: 'shop',
          label: '【半年后】递一杯冰美式，说声“对不住”',
          detail: '大宇接过去，没说话，喝完把杯子洗净放回吧台。',
          costTag: '免费',
          rewardTag: '大宇好感 +4 · 结局「风口的车票」',
          disabled: false,
        },
        {
          id: 'dayu_finale_d_cold',
          kind: 'shop',
          label: '【半年后】关门不理',
          detail: '第二天山茶的卷帘门拉了下来。',
          costTag: '免费',
          rewardTag: '大宇好感 -2 · 结局「风口的车票」',
          disabled: false,
        },
      );
    }
  }

  // 分支 b 收下手艺课后：每季 1 次手冲课 / 1 班带徒班
  if (isDayuCraftTeachingUnlocked(state)) {
    if ((visited.dayu_teach_craft ?? -1) !== state.turn) {
      actions.push({
        id: 'dayu_teach_craft',
        kind: 'study',
        label: '【手冲课】回山茶教一堂手冲课',
        detail: '每季一次：和大宇一起试豆子、调水温。',
        costTag: '45 分钟',
        rewardTag: '厨艺 +1 · 压力 -5 · 大宇好感 +4',
        disabled: false,
      });
    }
    if ((visited.dayu_teach_class ?? -1) !== state.turn) {
      actions.push({
        id: 'dayu_teach_class',
        kind: 'shop',
        label: '【带徒班】带一班徒弟',
        detail: '每季一班：把吧台交给徒弟练手，你在旁边看着。',
        costTag: '180 分钟 · -1 精力 · -8 体力 · 压力 +2',
        rewardTag: `班次费 +${formatMoney(getDayuTeachPay(state))}`,
        disabled: state.stats.energy < 1,
        disabledReason: state.stats.energy < 1 ? '精力不足' : undefined,
      });
    }
  }

  return actions;
}

const ORDER_TIP = 300;

// Keep the same pay curve and event chances as the starter shift, with café-specific log text.
function cafeJobConfig(config: GameConfigBundle, order: boolean): GameConfigBundle {
  const notes: Record<string, string> = {
    helper_learn_craft: '跟大宇学会了扎杯托，手艺 +1。',
    helper_meal_bonus: '客人补了 ¥600 小费，大宇还给你留了三明治，体力 +6。',
  };
  return {
    ...config,
    parttime: config.parttime.map(job => job.id !== 'night_helper' ? job : {
      ...job, name: order ? '山茶咖啡团单' : '山茶咖啡吧台',
      events: job.events.map(e => ({ ...e, summary: notes[e.id] ?? e.summary })),
    }),
  };
}

export function dayuReturn(state: GameState) {
  const shift = state.dayuShift;
  if (!shift || shift.status === 'offered' || shift.followupReceipt || state.turn !== shift.turn + 1) return;
  const favor = getNpcFavorability(state, 'old_classmate');
  const order = shift.status === 'order';
  return {
    order, favor, ready: favor >= 25,
    title: order ? '接下楼上的回头单' : '独立试冲当季拼配',
    words: order ? '楼上又订了二十杯。上回你按工位贴的杯签，他们还留着呢。这回还交给你？'
      : '上回你说尾味有点苦。我把那包豆子留了半袋，这次你来定水温，我当客人。',
  };
}

function cafeOffers(state: GameState, config: GameConfigBundle, mult: number): StreetShopActionView[] {
  const visit = dayuReturn(state);
  if (state.dayuShift?.status !== 'offered' && !visit) return [];
  const order = getPartTimeView(state, config, 'night_helper', 'dayu_order', '「团单我来打包。」',
    '替大宇赶出二十杯，照常发工钱，另加 ¥300。占一次兼职。', mult);
  const max = config.skills.find(s => s.id === 'cooking')?.maxLevel ?? 10;
  const full = state.skills.cooking >= max;
  const duration = (id: string) => actionClockMinutes(id, undefined, config.clock);
  const choices: StreetShopActionView[] = [
    { ...order, rewardTag: '大宇好感 +3', costTag: order.rewardTag + ' + ¥300 · ' + duration(order.id) + ' 分钟 · ' + order.costTag },
    { id: 'dayu_lesson', kind: 'study', label: '「教我冲一杯吧。」',
      detail: '让大宇把团单交给别人。一起试豆子、调水温，不收学费，也没有工钱。',
      rewardTag: '大宇好感 +6', costTag: duration('dayu_lesson') + ' 分钟 · ' + (full ? '厨艺已满' : '厨艺 +1') + ' · 压力 -5',
      disabled: false },
  ];
  if (!visit) return choices;
  const choice = choices[visit.order ? 0 : 1];
  return [{
    ...choice, id: visit.order ? 'dayu_repeat' : 'dayu_brew', label: visit.title,
    detail: visit.words + '（仅本季一次，可稍后回来。大宇好感 ' + visit.favor + '/25）',
    disabled: !visit.ready || choice.disabled,
    disabledReason: visit.ready ? choice.disabledReason : '大宇好感需达到 25',
  }];
}

export function getStreetShopActions(
  state: GameState,
  config: GameConfigBundle,
  shopId: StreetShopId,
): StreetShopActionView[] {
  const cs = getCareerState(state);
  const wangArc = ensureWangArc(state);
  const wangMods = getWangShopModifiers(state);
  const liuArc = ensureLiuArc(state);
  const liuMods = getLiuShopModifiers(state);
  const visited = state.npcVisitedTurns ?? {};
  const ptTag = wangMods.partTimePayMultiplier > 1 ? '王婶推荐 +15%' : undefined;
  const storeTag = wangMods.storePriceMultiplier > 1 ? '街坊抵制加价 +15%' : undefined;
  const supplyDiscountTag = liuMods.storeSupplyDiscount < 1 ? '站点补给 85折' : undefined;
  const combinedSupplyTag =
    [storeTag, supplyDiscountTag].filter(Boolean).join(' · ') || undefined;
  const supplyMult = wangMods.storePriceMultiplier * liuMods.storeSupplyDiscount;

  switch (shopId) {
    case 'camellia_cafe': {
      const cafePayMult = wangMods.partTimePayMultiplier * liuMods.cafeExpressMultiplier;
      const cafeBonusTag =
        [ptTag, liuMods.cafeExpressMultiplier > 1 ? '站点外带 +20%' : undefined]
          .filter(Boolean)
          .join(' · ') || undefined;
      // 老周（片区民警 · 东桥街巡了十六年）：节点 1–6、夜里那批货四分支、日常对话池
      const zhouArc = ensureZhouArc(state);
      const zhouVisited = state.npcVisitedTurns ?? {};
      const zhouActions: StreetShopActionView[] = [];
      if (isZhouMeetAvailable(state)) {
        zhouActions.push(
          {
            id: 'zhou_meet_honest',
            kind: 'shop',
            label: '【照面】老实报上名字和来处',
            detail: '老周：「新来的？叫什么，从哪儿来。」「街上过了十一点，别在巷子里蹲着。有事打我电话。」',
            rewardTag: '老周好感 +4',
            disabled: false,
          },
          {
            id: 'zhou_meet_vague',
            kind: 'shop',
            label: '【照面】含糊两句带过',
            detail: '老周没再多问，把你的脸记下了。',
            rewardTag: '老周好感 -3',
            disabled: false,
          },
          {
            id: 'zhou_meet_chat',
            kind: 'shop',
            label: '【照面】顺势打听夜市几点收摊',
            detail: '老周：「十一点前后。你问这个做什么？」',
            rewardTag: '老周好感 +2',
            disabled: false,
          },
        );
      }
      if (isZhouPatrolAvailable(state)) {
        zhouActions.push(
          {
            id: 'zhou_patrol_accept',
            kind: 'shop',
            label: '【治安协管】接下协管',
            detail: '老周：「夜市那头缺个看灯的。一晚六十到九十，你来不来？」「不用你抓人，看着点，有事喊我。」',
            costTag: '-8 体力/晚',
            rewardTag: '每季 2–4 晚 · 每晚 ¥60–90 · 好感+10',
            disabled: state.stats.stamina < 8,
            disabledReason: state.stats.stamina < 8 ? '体力不足' : undefined,
          },
          {
            id: 'zhou_patrol_decline',
            kind: 'shop',
            label: '【治安协管】婉拒',
            detail: '老周摆摆手，没往心里去。',
            rewardTag: '好感不变',
            disabled: false,
          },
          {
            id: 'zhou_patrol_occasional',
            kind: 'shop',
            label: '【治安协管】只答应偶尔帮忙',
            detail: '每季抽一晚去夜市看灯。',
            costTag: '-8 体力',
            rewardTag: '每季 1 晚 · 好感+4',
            disabled: state.stats.stamina < 8,
            disabledReason: state.stats.stamina < 8 ? '体力不足' : undefined,
          },
        );
      }
      if (isZhouFavorAvailable(state, config)) {
        zhouActions.push(
          {
            id: 'zhou_favor_stop',
            kind: 'shop',
            label: '【第一份人情】就此收手',
            detail: '老周：「这回我当没看见。别让我看见第二回。」',
            rewardTag: '好感+8 · 灰色行动被查概率降低',
            disabled: false,
          },
          {
            id: 'zhou_favor_report',
            kind: 'shop',
            label: '【第一份人情】继续做，但提前跟他报备',
            detail: '灰色收益 -10%，被查时优先轻放。',
            rewardTag: '好感+3 · 下季灰色收益 -10%',
            disabled: false,
          },
          {
            id: 'zhou_favor_silent',
            kind: 'shop',
            label: '【第一份人情】什么也不说，继续干',
            detail: '老周的目光在你背上停了一会儿。',
            rewardTag: '好感-5 · 热度+1',
            disabled: false,
          },
        );
      }
      if (isZhouReminderAvailable(state, config)) {
        zhouActions.push(
          {
            id: 'zhou_tip_heed',
            kind: 'shop',
            label: '【一句提醒】领情，照做',
            detail: '老周：「明晚街面上要查。你的摊子，早点收。」',
            rewardTag: '好感+5',
            disabled: false,
          },
          {
            id: 'zhou_tip_tell',
            kind: 'shop',
            label: '【一句提醒】转告街坊',
            detail: '老周：「我信你才说这一句。」之后不再给提醒。',
            rewardTag: '声望+3 · 好感-2',
            disabled: false,
          },
          {
            id: 'zhou_tip_sell',
            kind: 'shop',
            label: '【一句提醒】把消息卖给外人（灰色）',
            detail: '一次性 ¥200–¥500；老周察觉后好感 -15，后续风险 +。',
            rewardTag: '+¥200~500 · 好感-15',
            disabled: false,
          },
        );
      }
      if (zhouArc.stage === 'opportunity_ready' || isZhouOpportunityReady(state, config)) {
        const ready = zhouArc.stage === 'opportunity_ready';
        const notReadyHint = '推至下季由老周正式开口';
        zhouActions.push(
          {
            id: 'zhou_branch_a',
            kind: 'career',
            label: '【夜里那批货】A 收手，把线断干净',
            detail: `灰色存货与渠道一次性损失 ¥2,000–¥5,000；正规产业成本 -5%（清白证明）；老周（${ZHOU_NPC_ID}）好感 +20；解锁治安协管队长。`,
            rewardTag: '好感+20 · 清白证明 · 队长补贴',
            disabled: !ready,
            disabledReason: ready ? undefined : notReadyHint,
          },
          {
            id: 'zhou_branch_b',
            kind: 'career',
            label: '【夜里那批货】B 请老周睁一只眼（人情）',
            detail: '条件：好感 ≥70，且协管 ≥1 季或帮过街坊。本次免查，灰色收益保留 ¥1,500–¥4,000；此后 25%/35% 概率被翻旧账。',
            rewardTag: '+¥1,500~4,000 · 好感-10',
            disabled:
              !ready ||
              getNpcFavorability(state, ZHOU_NPC_ID) < 70 ||
              (zhouArc.patrolQuarters < 1 && !state.flags.includes('zhou_helped_neighbor')),
            disabledReason: !ready
              ? notReadyHint
              : getNpcFavorability(state, ZHOU_NPC_ID) < 70
                ? '需老周好感 ≥70'
                : '需协管 ≥1 季或帮过街坊',
          },
          {
            id: 'zhou_branch_c',
            kind: 'career',
            label: '【夜里那批货】C 秉公办理，自己走完流程',
            detail: '罚款 ¥1,000–¥3,000；灰色存货没收；热度清零；解锁合规资质（正规产业成本 -5%）。',
            costTag: '-¥1,000~3,000',
            rewardTag: '好感+10 · 热度清零 · 合规资质',
            disabled: !ready || state.cash < 1000,
            disabledReason: !ready ? notReadyHint : state.cash < 1000 ? '罚款至少需 ¥1,000' : undefined,
          },
          {
            id: 'zhou_branch_d',
            kind: 'career',
            label: '【夜里那批货】D 硬扛或拉街坊一起（对抗）',
            detail: '灰色线被端，损失 ¥3,000–¥8,000；下一季行动力减半；老周好感 -30；王阿姨等街坊好感 -10。',
            rewardTag: '损失 ¥3,000~8,000 · 好感-30',
            disabled: !ready,
            disabledReason: ready ? undefined : notReadyHint,
          },
        );
      }
      if (isZhouHandoverAvailable(state)) {
        const line = '老周：「再过一年我就退了。这条街，得靠眼睛多的人盯着。你愿不愿意接？」';
        zhouActions.push(
          {
            id: 'zhou_handover_captain',
            kind: 'career',
            label: '【交棒】接协管队长',
            detail: line,
            rewardTag: '每季补贴 ¥300~500 · 好感+12',
            disabled: false,
          },
          {
            id: 'zhou_handover_informant',
            kind: 'career',
            label: '【交棒】只当线人，不挂名',
            detail: line,
            rewardTag: '每季 ¥150~300 · 好感+6',
            disabled: false,
          },
          {
            id: 'zhou_handover_decline',
            kind: 'career',
            label: '【交棒】不接',
            detail: `${line}你说这条街还得靠他自己多盯两年。`,
            rewardTag: '好感不变',
            disabled: false,
          },
        );
      }
      if (zhouArc.stage !== 'unmet' && (zhouVisited.zhou_chat ?? -1) !== state.turn) {
        zhouActions.push({
          id: 'zhou_chat',
          kind: 'rest',
          label: '跟老周唠两句',
          detail: `老周：「${getZhouDialogue(state)}」`,
          rewardTag:
            zhouArc.stage === 'acquainted'
              ? `灰色收入 ${formatMoney(getZhouGrayIncome(state, config))} / 门槛 ${formatMoney(getZhouGrayThreshold(state))}`
              : '日常对话',
          disabled: false,
        });
      }
      return [
        ...cafeOffers(state, config, cafePayMult),
        getPartTimeView(
          state,
          config,
          'night_helper',
          'cafe_parttime',
          '吧台打零工',
          `备杯、打包、收桌，${actionClockMinutes('cafe_parttime', 'work', config.clock)} 分钟现结。${dayOneStatus(state).started && !state.dayuShift ? '首班大宇好感 +5，收工后找他聊聊。' : ''}`,
          cafePayMult,
          cafeBonusTag,
        ),
        getItemBuyView(
          state,
          config,
          'coffee',
          'cafe_coffee',
          '买杯冰美式',
          `现做需 ${actionClockMinutes('cafe_coffee', 'shop', config.clock)} 分钟。放入随身包，饮用后精力 +1、压力 -4。`,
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
        ...zhouActions,
        ...getDayuStreetActions(state, config),
      ];
    }

    case 'dongqiao_fruit':
      return [
        getPartTimeView(state,config,'village_porter','fruit_porter','帮忙卸果箱','把今天到货的箱子搬进库房，按搬运散工日结。',wangMods.partTimePayMultiplier,ptTag),
        getItemBuyView(state,config,'tea_gift_box','fruit_tea','买茶叶礼盒','随果篮搭售的街坊伴手礼。'),
        ...getFruitStreetActions(state, config),
      ];
    case 'qinghe_store': {
      const offer = streetPackOffer(state, config);
      const upgrade: StreetShopActionView = {
        id: 'store_pack', kind: 'shop', label: '背包扩格',
        detail: offer ? '永久增加随身空间，不占物品格。' : '已达到本店扩容上限。',
        rewardTag: offer ? '+' + offer.size + ' 格' : '满级',
        costTag: offer ? '-' + formatMoney(offer.price) : undefined,
        disabled: !offer || state.cash < offer.price,
        disabledReason: offer && state.cash < offer.price ? '现金不足' : undefined,
      };
      const dayOne = dayOneStatus(state);
      const room: StreetShopActionView[] =
        dayOne.active && !dayOne.completed.lodging && !state.flags.includes('room_tip')
          ? [
              {
                id: 'store_ask_room',
                kind: 'shop',
                label: '打听附近租房',
                detail: '初来乍到，先跟阿凯问问附近哪儿有房出租。',
                rewardTag: '租房线索',
                disabled: false,
              },
            ]
          : [];
      // 陈姐（包租婆 · 东桥街三栋自建房）
      const chenActions = getChenStreetActions(state, config);
      return [
        ...room,
        ...chenActions,
        ...getStoreStreetActions(state, config),
        upgrade,
        getPartTimeView(
          state,
          config,
          'village_porter',
          'store_porter',
          '帮店里卸货理货',
          '零门槛日结散工，帮青禾商店搬货上柜。',
          wangMods.partTimePayMultiplier,
          ptTag,
        ),
        getItemBuyView(
          state,
          config,
          'grocery_pack',
          'store_buy_grocery',
          '买买菜食材包',
          '青菜鸡蛋豆腐组合，带回出租屋小厨房做饭不花钱。',
          1,
        ),
        getItemBuyView(
          state,
          config,
          'energy_drink',
          'store_buy_energy',
          '买魔瓜功能饮料',
          '赶单必备提神水（随身包饮用 +1 精力）。',
          supplyMult,
          combinedSupplyTag,
        ),
        getItemBuyView(
          state,
          config,
          'medicine_kit',
          'store_buy_med',
          '买外伤急救药包',
          '备着防擦伤磕碰（使用恢复体力 +18）。',
          supplyMult,
          combinedSupplyTag,
        ),
        getItemBuyView(
          state,
          config,
          'tea_gift_box',
          'store_buy_tea',
          '买茶叶礼盒',
          '体面街坊伴手礼，走亲访友或送给王婶/刘站长/大宇都能用得上。',
          wangMods.storePriceMultiplier,
          storeTag,
        ),
      ];
    }

    case 'rihe_bakery': {
      const cookUnlocked = cs.careers.night_cook.unlocked;
      const cookActive = cs.activeCareer === 'night_cook';
      const extra: StreetShopActionView[] = [];

      if (wangArc.stage === 'acquainted') {
        const prepDone = (visited['auntie_wang_prep'] ?? -1) === state.turn;
        const soupDone = (visited['auntie_wang'] ?? -1) === state.turn;
        extra.push(
          {
            id: 'wang_help_prep',
            label: '帮王婶备料试菜',
            detail: '搭把手切菜调汤，快速拉近与王婶的交情（每季 1 次）。',
            costTag: '-1 精力 · -8 体力',
            rewardTag: '+¥900 · 好感+16',
            kind: 'work',
            disabled: prepDone || state.stats.energy < 1,
            disabledReason: prepDone ? '本季已备料' : state.stats.energy < 1 ? '精力不足' : undefined,
          },
          {
            id: 'wang_supper',
            label: '吃碗王婶热汤面',
            detail: '夜市老手艺暖胃汤面（每季 1 次）。',
            costTag: '-¥300',
            rewardTag: '体力+16 · 压力-5 · 好感+8',
            kind: 'rest',
            disabled: soupDone || state.cash < 300,
            disabledReason: soupDone ? '本季已吃过' : state.cash < 300 ? '需 ¥300' : undefined,
          },
        );
      } else if (wangArc.stage === 'opportunity_ready') {
        extra.push(
          {
            id: 'wang_branch_partner',
            label: '【合作抉择】合伙共营夜宵档口',
            detail: '出资与王婶合伙，解锁每季自动分红、联名急送+25%、半价暖胃面。',
            costTag: `-¥${WANG_PARTNER_COST.toLocaleString('zh-CN')}`,
            rewardTag: '长期分红 · 好感+22',
            kind: 'career',
            disabled: state.cash < WANG_PARTNER_COST,
            disabledReason: state.cash < WANG_PARTNER_COST ? `需 ${formatMoney(WANG_PARTNER_COST)}` : undefined,
          },
          {
            id: 'wang_branch_decline',
            label: '【合作抉择】体面婉拒，自立走正道',
            detail: '零成本保留好交情，获赠手艺+1、全街零工永久+15%、书局进修8折。',
            costTag: '免费',
            rewardTag: '手艺+1 · 零工+15%',
            kind: 'career',
            disabled: false,
          },
          {
            id: 'wang_branch_poach',
            label: '【合作抉择】借熟客与货源自己单干',
            detail: '在夜市自营小吃摊，但王婶永久拉黑、青禾商店临时加价15%。',
            costTag: `-¥${WANG_POACH_COST.toLocaleString('zh-CN')}`,
            rewardTag: '拥有夜市摊 · 反目代价',
            kind: 'career',
            disabled: state.cash < WANG_POACH_COST,
            disabledReason: state.cash < WANG_POACH_COST ? `需 ${formatMoney(WANG_POACH_COST)}` : undefined,
          },
        );
      } else if (wangArc.stage === 'resolved_partner') {
        const soupDone = (visited['auntie_wang'] ?? -1) === state.turn;
        extra.push(
          getPartTimeView(
            state,
            config,
            'night_helper',
            'bakery_partner_shift',
            '合伙档口备料（联名）',
            '与王婶联名出品，效率更高、现结溢价 30%。',
            wangMods.partnerPrepMultiplier,
            '合伙加成 +30%',
          ),
          {
            id: 'wang_partner_supper',
            label: '王婶合伙人半价暖胃面',
            detail: '自己人专属福利，恢复体力更多（每季 1 次）。',
            costTag: '-¥150',
            rewardTag: '体力+22 · 压力-8 · 好感+4',
            kind: 'rest',
            disabled: soupDone || state.cash < 150,
            disabledReason: soupDone ? '本季已享用' : state.cash < 150 ? '需 ¥150' : undefined,
          },
        );
      } else if (wangArc.stage === 'resolved_decline') {
        const tipDone = (visited['auntie_wang_tip'] ?? -1) === state.turn;
        const soupDone = (visited['auntie_wang'] ?? -1) === state.turn;
        extra.push(
          {
            id: 'wang_market_tip',
            label: '向王婶请教街面风口',
            detail: '独立前辈不藏私，免费点拨当季市场行情（每季 1 次）。',
            costTag: '免费',
            rewardTag: '声望+2 · 好感+3',
            kind: 'study',
            disabled: tipDone,
            disabledReason: tipDone ? '本季已请教' : undefined,
          },
          {
            id: 'wang_supper',
            label: '吃碗王婶热汤面',
            detail: '老熟人照旧有热面吃（每季 1 次）。',
            costTag: '-¥300',
            rewardTag: '体力+16 · 压力-5 · 好感+8',
            kind: 'rest',
            disabled: soupDone || state.cash < 300,
            disabledReason: soupDone ? '本季已吃过' : state.cash < 300 ? '需 ¥300' : undefined,
          },
        );
      } else if (wangArc.stage === 'resolved_poach') {
        extra.push({
          id: 'wang_poach_promo',
          label: '自营夜市摊街面促销',
          detail: '低价抢客提升名下 stall_snack 口碑与估值（王婶已拒绝往来）。',
          costTag: '-¥600 · -1 精力',
          rewardTag: '净赚+¥500 · 口碑+8 · 估值+¥1,800',
          kind: 'work',
          disabled: state.stats.energy < 1 || state.cash < 600,
          disabledReason:
            state.stats.energy < 1
              ? '精力不足'
              : state.cash < 600
                ? '需 ¥600'
                : undefined,
        });
      }

      return [
        ...extra,
        ...getBakeryStreetActions(state, config),
        getPartTimeView(
          state,
          config,
          'night_helper',
          'bakery_helper',
          '后厨帮工打包',
          '帮忙打包刚出炉的吐司点心，零门槛现结并概率涨手艺。',
          wangMods.partTimePayMultiplier,
          ptTag,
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
          wangMods.bookStudyDiscount,
        ),
        getStudyView(
          state,
          config,
          'finance',
          'books_study_finance',
          '翻阅理财与账务',
          '学习账目与成本控制，为开店做生意打底子。',
          wangMods.bookStudyDiscount,
        ),
        ...getBooksStreetActions(state, config),
      ];

    case 'nanfeng_florist': {
      const delivProg = cs.careers.delivery;
      const delivUnlocked = delivProg.unlocked;
      const delivActive = cs.activeCareer === 'delivery';
      const delivBonusNotes = [
        wangMods.deliveryPayMultiplier > 1 ? '王婶联名急送 +25%' : undefined,
        liuMods.deliveryPayMultiplier > 1 ? '自由挂靠 +20%' : undefined,
      ]
        .filter(Boolean)
        .join(' · ');
      const delivBonusText = delivBonusNotes ? ` · ${delivBonusNotes}` : '';
      const delivMult = wangMods.deliveryPayMultiplier * liuMods.deliveryPayMultiplier;

      const liuActions: StreetShopActionView[] = [];
      if (liuArc.stage === 'acquainted') {
        const drillDone = (visited['liu_route_drill'] ?? -1) === state.turn;
        const dispDone = (visited['station_master_liu'] ?? -1) === state.turn;
        liuActions.push(
          {
            id: 'liu_route_drill',
            label: '跟刘站长摸路线熟路',
            detail: '跟着熟悉东桥街近道与高峰单规律（每季 1 次）。',
            costTag: '-1 精力 · -8 体力',
            rewardTag: '+¥850 · 好感+16',
            kind: 'work',
            disabled: drillDone || state.stats.energy < 1,
            disabledReason: drillDone ? '本季已跟车' : state.stats.energy < 1 ? '精力不足' : undefined,
          },
          {
            id: 'liu_dispatch',
            label: '向刘站长讨教派单近道',
            detail: '老站长亲授抄近道与避差评门道（每季 1 次）。',
            costTag: `-${formatMoney(liuMods.dispatchCost)}`,
            rewardTag: '驾驶+1 · 体力+8 · 好感+8',
            kind: 'study',
            disabled: dispDone || state.cash < liuMods.dispatchCost,
            disabledReason: dispDone
              ? '本季已讨教'
              : state.cash < liuMods.dispatchCost
                ? `需 ${formatMoney(liuMods.dispatchCost)}`
                : undefined,
          },
        );
      } else if (liuArc.stage === 'opportunity_ready') {
        liuActions.push(
          {
            id: 'liu_branch_deputy',
            label: '【站点抉择】就任东桥片区副站长',
            detail: '每季自动抽成 + 获配/升级改装电动车 + 站内高优调度+35% + 咖啡外带+20%。',
            costTag: `-¥${LIU_DEPUTY_COST.toLocaleString('zh-CN')}`,
            rewardTag: '长期抽成 · 电动车配车',
            kind: 'career',
            disabled: state.cash < LIU_DEPUTY_COST,
            disabledReason: state.cash < LIU_DEPUTY_COST ? `需 ${formatMoney(LIU_DEPUTY_COST)}` : undefined,
          },
          {
            id: 'liu_branch_freelance',
            label: '【站点抉择】保持自由挂靠跑单',
            detail: '免费保留好关系，获驾驶+1、跑腿+20%、青禾补给85折、派单讨教半价。',
            costTag: '免费',
            rewardTag: '驾驶+1 · 跑腿+20%',
            kind: 'career',
            disabled: false,
          },
          {
            id: 'liu_branch_poach',
            label: '【站点抉择】建私单群抢熟客线路',
            detail: '解锁高收益高风险私单急送 1.45×，但正规跑腿永久封杀、遭遇站点清查。',
            costTag: `-¥${LIU_POACH_COST.toLocaleString('zh-CN')}`,
            rewardTag: '私单 1.45× · 封杀代价',
            kind: 'career',
            disabled: state.cash < LIU_POACH_COST,
            disabledReason: state.cash < LIU_POACH_COST ? `需 ${formatMoney(LIU_POACH_COST)}` : undefined,
          },
        );
      } else if (liuArc.stage === 'resolved_deputy') {
        const restDone = (visited['liu_station_rest'] ?? -1) === state.turn;
        liuActions.push(
          {
            id: 'liu_deputy_dispatch',
            label: '副站高优调度派送',
            detail: '调用站点高优单池（未解锁外卖员将自动开通），实发薪资 +35%。',
            costTag: '-1 精力 · -12 体力',
            rewardTag: '高优 +35% · +25 XP',
            kind: 'work',
            disabled: state.stats.energy < 1,
            disabledReason: state.stats.energy < 1 ? '精力不足' : undefined,
          },
          {
            id: 'liu_station_rest',
            label: '站内快充休整间',
            detail: '副站长专属休息区，补满精神少花冤枉钱（每季 1 次）。',
            costTag: '-¥120',
            rewardTag: '体力+24 · 压力-6 · 好感+4',
            kind: 'rest',
            disabled: restDone || state.cash < 120,
            disabledReason: restDone ? '本季已休整' : state.cash < 120 ? '需 ¥120' : undefined,
          },
        );
      } else if (liuArc.stage === 'resolved_freelance') {
        const tipDone = (visited['liu_peak_tip'] ?? -1) === state.turn;
        const dispDone = (visited['station_master_liu'] ?? -1) === state.turn;
        liuActions.push(
          {
            id: 'liu_peak_tip',
            label: '免费领高峰时段预测',
            detail: '金牌外援待遇，刘站长免费分享当季高峰行情（每季 1 次）。',
            costTag: '免费',
            rewardTag: '声望+2 · 好感+3',
            kind: 'study',
            disabled: tipDone,
            disabledReason: tipDone ? '本季已领取' : undefined,
          },
          {
            id: 'liu_dispatch',
            label: '半价讨教派单近道',
            detail: '自由挂靠专属半价讨教（每季 1 次）。',
            costTag: `-${formatMoney(liuMods.dispatchCost)}`,
            rewardTag: '驾驶+1 · 体力+8 · 好感+8',
            kind: 'study',
            disabled: dispDone || state.cash < liuMods.dispatchCost,
            disabledReason: dispDone
              ? '本季已讨教'
              : state.cash < liuMods.dispatchCost
                ? `需 ${formatMoney(liuMods.dispatchCost)}`
                : undefined,
          },
        );
      } else if (liuArc.stage === 'resolved_poach_route') {
        const driving = state.skills.driving ?? 0;
        const privPay = Math.round(3200 * 1.45 * (1 + driving * 0.08));
        liuActions.push({
          id: 'liu_private_run',
          label: '跑一趟东桥私单急送',
          detail: '绕开平台直接接熟客私单，收益高但抬升热度与压力。',
          costTag: '-1 精力 · -14 体力',
          rewardTag: `预计 +${formatMoney(privPay)} · 热度+4`,
          kind: 'work',
          disabled: state.stats.energy < 1,
          disabledReason: state.stats.energy < 1 ? '精力不足' : undefined,
        });
      }

      const deliveryBlocked = liuMods.platformDeliveryBlocked;
      return [
        ...liuActions,
        ...getFloristStreetActions(state, config),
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
          detail: deliveryBlocked
            ? '已被刘站长站点封杀，正规平台派单不可用。'
            : delivActive
              ? `调用「城市外卖员」职业系统派送鲜花/低档区急单（Lv.${delivProg.level} · 经验 ${delivProg.xp}/100${delivBonusText}）。`
              : '需先注册并激活「城市外卖员」职业资格。',
          costTag: '-1 精力 · -12 体力',
          rewardTag:
            delivMult > 1
              ? `实发 ×${delivMult.toFixed(2)} · +25 XP`
              : '实发薪资 · +25 职业XP',
          kind: 'work',
          disabled: deliveryBlocked || !delivActive || state.stats.energy < 1,
          disabledReason: deliveryBlocked
            ? '已被刘站长站点封杀'
            : !delivActive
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

export const STREET_RIDE = {
  minigameId: 'delivery', careerId: 'delivery', locationId: 'delivery_hub', deliveryZone: 'low_residence',
} as const;

export function settleStreetRide(state: GameState, config: GameConfigBundle, outcome: MinigamePlayOutcome) {
  const check = validateMinigameLaunch(state, config, STREET_RIDE);
  if (!check.ok) return { ok: false as const, state, message: check.reason ?? '暂不可接单' };
  const result = settleMinigameOutcome(state, config, STREET_RIDE, outcome, getRngFromState(state));
  if (!result.ok) return { ok: false as const, state, message: result.message };
  const timed = advanceClockForAction(result.state, 'delivery_ride', 'work', config.clock);
  const job = completeDayOneGoal(timed, 'job');
  const delta = (key: 'energy' | 'stamina' | 'stress') => {
    const value = timed.stats[key] - state.stats[key];
    return (value > 0 ? '+' : '') + value;
  };
  const detail = [
    outcome.skipped ? '跳过骑行 · B 档' : '鲜花送达',
    formatClock(state.clockMinutes ?? 510) + ' → ' + formatClock(timed.clockMinutes ?? 510),
    '精力 ' + delta('energy'), '体力 ' + delta('stamina'), '压力 ' + delta('stress'),
    job.changed ? '✓ 第一份活到手' : '',
  ].filter(Boolean).join(' · ');
  return { ...result, ok: true as const, state: job.state, report: { ...result.report, streetRideDetail: detail } };
}

export function executeStreetShopAction(
  state: GameState,
  config: GameConfigBundle,
  shopId: StreetShopId,
  actionId: string,
): StreetActionResult {
  const rng = getRngFromState(state);
  const prevCash = state.cash;
  const wangMods = getWangShopModifiers(state);
  const liuMods = getLiuShopModifiers(state);
  const action = getStreetShopActions(state, config, shopId).find((a) => a.id === actionId);
  const actionKind = action?.kind;
  const clockId = actionId === 'dayu_repeat' ? 'dayu_order' : actionId === 'dayu_brew' ? 'dayu_lesson' : actionId;
  const finish = (res: { ok: boolean; message: string; state: GameState }): StreetActionResult => {
    // 行动驱动：成功动作按任务类型推进城市时钟；季度、现金与结算结果不受影响。
    let next = res.ok ? advanceClockForAction(res.state, clockId, actionKind, config.clock) : res.state;
    // 新手第一天：第一份活（任意成功的零工/工作类动作）自动记为完成。
    if (res.ok && actionKind === 'work') next = completeDayOneGoal(next, 'job').state;
    return {
      ok: res.ok,
      message: res.message,
      cashDelta: next.cash - prevCash,
      state: next,
    };
  };

  const applyWorkBonusAndArc = (
    res: { ok: boolean; message: string; state: GameState },
    jobLabel: string,
    extraMult: number,
    liuHook?: { enabled: boolean; favorGain?: number },
  ): StreetActionResult => {
    if (!res.ok) return finish(res);
    let next = res.state;
    let extraNote = '';
    if (extraMult > 1) {
      const baseEarned = Math.max(0, next.cash - prevCash);
      const bonus = Math.round(baseEarned * (extraMult - 1));
      if (bonus > 0) {
        next = {
          ...next,
          cash: next.cash + bonus,
          // Delivery uses this wrapper too, but does not consume a part-time slot.
          ...((next.partTimeCountThisTurn ?? 0) > (state.partTimeCountThisTurn ?? 0)
            ? { partTimeIncomeThisTurn: (next.partTimeIncomeThisTurn ?? 0) + bonus } : {}),
          statsSummary: {
            ...next.statsSummary,
            totalEarned: next.statsSummary.totalEarned + bonus,
          },
        };
        extraNote = `（含加成 +${formatMoney(bonus)}）`;
      }
    }
    const arcRes = recordStreetWorkForWangArc(next, config, jobLabel);
    next = arcRes.state;
    const notices: string[] = [];
    if (arcRes.notice) notices.push(arcRes.notice);
    if (liuHook?.enabled) {
      const liuRes = recordStreetWorkForLiuArc(next, config, jobLabel, liuHook.favorGain ?? 5);
      next = liuRes.state;
      if (liuRes.notice) notices.push(liuRes.notice);
    }
    const noticeSuffix = notices.length > 0 ? ` · ${notices.join(' · ')}` : '';
    const msg = `${res.message}${extraNote}${noticeSuffix}`;
    return finish({ ok: true, message: msg, state: next });
  };

  const buyWithStoreMarkup = (
    itemId: string,
    applySupplyDiscount = false,
  ): StreetActionResult => {
    const def = config.items.find((i) => i.id === itemId);
    if (!def) return finish({ ok: false, message: '商品不存在', state });
    const mult =
      wangMods.storePriceMultiplier * (applySupplyDiscount ? liuMods.storeSupplyDiscount : 1);
    const finalPrice = Math.round(def.price * mult);
    const priceDiff = finalPrice - def.price;
    if (state.cash < finalPrice) {
      return finish({
        ok: false,
        message: `现金不足（需 ${formatMoney(finalPrice)}${priceDiff > 0 ? '，含抵制加价 +15%' : priceDiff < 0 ? '，已享补给折扣' : ''}）`,
        state,
      });
    }
    const funded = priceDiff < 0 ? { ...state, cash: state.cash + (-priceDiff) } : state;
    const res = buyShopItem(funded, config, itemId);
    if (!res.ok) return finish({ ...res, state });
    if (priceDiff === 0) return finish(res);
    if (priceDiff > 0) {
      return finish({
        ok: true,
        message: `${res.message}（街坊抵制加价 +${formatMoney(priceDiff)}）`,
        state: { ...res.state, cash: res.state.cash - priceDiff },
      });
    }
    return finish({
      ok: true,
      message: `${res.message}（站点补给省 ${formatMoney(-priceDiff)}）`,
      state: res.state,
    });
  };

  const studyWithDiscount = (skillId: SkillKey): StreetActionResult => {
    const curr = state.skills[skillId] ?? 0;
    const fullCost = getSkillTrainingCost(curr);
    const discountedCost = Math.round(fullCost * wangMods.bookStudyDiscount);
    const rebate = fullCost - discountedCost;
    if (rebate <= 0) {
      return finish(
        performQuarterlyAction(ensureActionPhase(state), config, 'study_skill', rng, {
          skillId,
        }),
      );
    }
    if (state.cash < discountedCost) {
      return finish({
        ok: false,
        message: `进修费用不足（折后需 ${formatMoney(discountedCost)}）`,
        state,
      });
    }
    // Temporarily lend rebate so performQuarterlyAction's affordability check matches discounted price
    const funded = { ...ensureActionPhase(state), cash: state.cash + rebate };
    const res = performQuarterlyAction(funded, config, 'study_skill', rng, { skillId });
    if (!res.ok) return finish({ ...res, state });
    return finish({
      ok: true,
      message: `${res.message}（王婶引荐 8折省 ${formatMoney(rebate)}）`,
      state: res.state,
    });
  };

  if (shopId === 'camellia_cafe') {
    if (actionId.startsWith('zhou_')) {
      const zhouBranchByAction: Record<string, ZhouArcBranch | undefined> = {
        zhou_branch_a: 'a',
        zhou_branch_b: 'b',
        zhou_branch_c: 'c',
        zhou_branch_d: 'd',
      };
      const zBranch = zhouBranchByAction[actionId];
      if (zBranch) return finish(chooseZhouOpportunityBranch(state, config, zBranch, rng));
      return finish(interactWithZhou(state, config, actionId as ZhouInteractionId, rng));
    }
    // 大宇跨季度长线：节点 2–6、4 分支抉择、分支 b 每季手冲课/带徒班
    // （dayu_repeat / dayu_brew / dayu_order / dayu_lesson 仍走下方节点 1 回访逻辑）
    if (actionId.startsWith('dayu_')) {
      const dayuBranchByAction: Record<string, DayuArcBranch | undefined> = {
        dayu_branch_partner: 'partner',
        dayu_branch_craft_only: 'craft_only',
        dayu_branch_franchise: 'franchise',
        dayu_branch_split: 'split',
      };
      const legacyDayuIds = ['dayu_repeat', 'dayu_brew', 'dayu_order', 'dayu_lesson'];
      if (!legacyDayuIds.includes(actionId)) {
        const dBranch = dayuBranchByAction[actionId];
        // 引擎内部已按动作推进时钟与体力/精力/压力，这里不再走 finish 的二次时钟推进
        const res = dBranch
          ? chooseDayuOpportunityBranch(state, config, dBranch, rng)
          : interactWithDayu(state, config, actionId as DayuInteractionId, rng);
        return {
          ok: res.ok,
          message: res.message,
          cashDelta: res.state.cash - prevCash,
          state: res.state,
        };
      }
    }
    const revisit = actionId === 'dayu_repeat' || actionId === 'dayu_brew';
    if (revisit && (!action || action.disabled))
      return finish({ ok: false, message: action?.disabledReason ?? '这次回访机会已结束。', state });
    const order = clockId === 'dayu_order';
    const lesson = clockId === 'dayu_lesson';
    if (order || lesson || actionId === 'cafe_parttime') {
      if (!revisit && (order || lesson) && (state.dayuShift?.status !== 'offered' || !actionKind))
        return finish({ ok: false, message: '大宇这次的邀约已经结束。', state });
      if (state.phase !== 'business' && state.phase !== 'action')
        return finish({ ok: false, message: '先处理当前事件或结算。', state });

      let result: StreetActionResult;
      if (lesson) {
        const max = config.skills.find(s => s.id === 'cooking')?.maxLevel ?? 10;
        const trained = applyStressDelta(state, config, -5);
        result = finish({ ok: true, message: '手冲课', state: {
          ...trained, skills: { ...trained.skills, cooking: Math.min(max, state.skills.cooking + 1) },
          statsSummary: { ...trained.statsSummary, actionsTaken: trained.statsSummary.actionsTaken + 1 },
        } });
      } else {
        result = applyWorkBonusAndArc(
          performPartTimeJob(state, cafeJobConfig(config, order), 'night_helper', rng),
          order ? '咖啡团单' : '吧台零工',
          wangMods.partTimePayMultiplier * liuMods.cafeExpressMultiplier,
          { enabled: true, favorGain: 5 },
        );
      }
      if (!result.ok) return result;
      if (!order && !lesson && (state.dayuShift || !dayOneStatus(state).started)) return result;

      let next = result.state;
      if (order) {
        next = { ...next, cash: next.cash + ORDER_TIP,
          partTimeIncomeThisTurn: (next.partTimeIncomeThisTurn ?? 0) + ORDER_TIP,
          statsSummary: { ...next.statsSummary, totalEarned: next.statsSummary.totalEarned + ORDER_TIP } };
      }
      next = adjustArcNpcFavor(next, 'old_classmate', lesson ? 6 : order ? 3 : 5);
      if (order || lesson) next = completeDayOneGoal(next, 'met').state;
      const delta = (n: number) => n > 0 ? '+' + n : String(n);
      const cashDelta = next.cash - state.cash;
      const receipt = [
        (revisit ? action!.label : lesson ? '手冲课' : order ? '团单' : '首班') + ' ' + formatClock(state.clockMinutes ?? 510) + ' → ' + formatClock(next.clockMinutes ?? 510),
        lesson ? '厨艺 ' + delta(next.skills.cooking - state.skills.cooking) : '+' + formatMoney(cashDelta),
        '精力 ' + delta(next.stats.energy - state.stats.energy),
        '体力 ' + delta(next.stats.stamina - state.stats.stamina),
        '压力 ' + delta(next.stats.stress - state.stats.stress),
        '大宇好感 ' + delta(getNpcFavorability(next, 'old_classmate') - getNpcFavorability(state, 'old_classmate')),
      ].join(' · ');
      next = { ...next, dayuShift: revisit ? { ...state.dayuShift!, followupReceipt: receipt } : { status: lesson ? 'lesson' : order ? 'order' : 'offered', receipt, turn: state.turn } };
      if (revisit) {
        // 节点 1 · 回访邀约完成：大宇线进入 acquainted，节点 2 起可推进
        const curArc = ensureDayuArc(next);
        const hasFollowup = curArc.nodesDone.includes('followup');
        next = {
          ...next,
          dayuArc: {
            ...curArc,
            stage: curArc.stage === 'unmet' ? 'acquainted' : curArc.stage,
            workShiftsCount: hasFollowup ? curArc.workShiftsCount : curArc.workShiftsCount + 1,
            metTurn: curArc.metTurn ?? state.turn,
            nodesDone: hasFollowup ? curArc.nodesDone : [...curArc.nodesDone, 'followup'],
            unreadNotice: `第 ${state.turn} 季：回访完成。大宇在吧台角落给你留了位置：「往后有新消息，我先跟你说。」`,
          },
        };
      }
      return { ok: true, cashDelta, state: next, message: receipt };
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

  if (shopId === 'dongqiao_fruit') {
    if (actionId.startsWith('hai_')) {
      const haiBranchByAction: Record<string, FruitArcBranch | undefined> = {
        hai_branch_partner: 'partner',
        hai_branch_craft_only: 'craft_only',
        hai_branch_smuggle: 'smuggle',
        hai_branch_split: 'split',
      };
      const frBranch = haiBranchByAction[actionId];
      const res = frBranch
        ? chooseFruitOpportunityBranch(state, config, frBranch, rng)
        : interactWithFruit(state, config, actionId as FruitInteractionId, rng);
      return {
        ok: res.ok,
        message: res.message,
        cashDelta: res.state.cash - prevCash,
        state: res.state,
      };
    }
    if (actionId === 'fruit_porter') return applyWorkBonusAndArc(
      performPartTimeJob(state,config,'village_porter',rng), '搬运果箱', wangMods.partTimePayMultiplier);
    if (actionId === 'fruit_tea') return finish(buyShopItem(state, config, 'tea_gift_box'));
  }
  if (shopId === 'qinghe_store') {
    if (actionId.startsWith('kai_')) {
      const kaiBranchByAction: Record<string, StoreArcBranch | undefined> = {
        kai_branch_partner: 'partner',
        kai_branch_craft_only: 'craft_only',
        kai_branch_gray: 'gray',
        kai_branch_split: 'split',
      };
      const sBranch = kaiBranchByAction[actionId];
      const res = sBranch
        ? chooseStoreOpportunityBranch(state, config, sBranch, rng)
        : interactWithStore(state, config, actionId as StoreInteractionId, rng);
      return {
        ok: res.ok,
        message: res.message,
        cashDelta: res.state.cash - prevCash,
        state: res.state,
      };
    }
    if (actionId.startsWith('chen_')) {
      const branchByAction: Record<string, ChenArcBranch | undefined> = {
        chen_branch_contract: 'contract',
        chen_branch_sublet_fitout: 'sublet_fitout',
        chen_branch_keep_agent: 'keep_agent',
        chen_branch_broker: 'broker',
      };
      const branch = branchByAction[actionId];
      if (branch) return finish(chooseChenOpportunityBranch(state, config, branch, rng));
      const chenRes = interactWithChen(state, config, actionId as ChenInteractionId, rng);
      if (actionId === 'chen_view_room' && chenRes.ok) {
        const dayOne = completeDayOneGoal(chenRes.state, 'lodging');
        return finish({ ...chenRes, state: dayOne.state });
      }
      return finish(chenRes);
    }
    if (actionId === 'store_ask_room') {
      const day = dayOneStatus(state);
      if (!day.active || day.completed.lodging || state.flags.includes('room_tip'))
        return finish({ ok: false, message: '已经打听过了。', state });
      return finish({
        ok: true,
        message: '阿凯：穿过巷子去生活区，2号楼找陈姐。3号楼的顶楼单间，月租四百五，押一付一。',
        state: { ...state, flags: [...state.flags, 'room_tip'] },
      });
    }
    if (actionId === 'store_pack') {
      const offer = streetPackOffer(state, config);
      if (!offer || state.cash < offer.price)
        return finish({ ok: false, message: offer ? '现金不足' : '背包已满级', state });
      const result = addItemToInventory(state, config, 'backpack_expand');
      return finish(result.ok ? { ...result, state: { ...result.state, cash: state.cash - offer.price } } : result);
    }
    if (actionId === 'store_porter') {
      return applyWorkBonusAndArc(
        performPartTimeJob(state, config, 'village_porter', rng),
        '卸货理货',
        wangMods.partTimePayMultiplier,
        { enabled: true, favorGain: 5 },
      );
    }
    if (actionId === 'store_buy_grocery') return finish(buyShopItem(state, config, 'grocery_pack'));
    if (actionId === 'store_buy_energy') return buyWithStoreMarkup('energy_drink', true);
    if (actionId === 'store_buy_med') return buyWithStoreMarkup('medicine_kit', true);
    if (actionId === 'store_buy_tea') return buyWithStoreMarkup('tea_gift_box', false);
  }

  if (shopId === 'rihe_bakery') {
    if (actionId.startsWith('xu_')) {
      const xuBranchByAction: Record<string, BakeryArcBranch | undefined> = {
        xu_branch_partner: 'partner',
        xu_branch_craft_only: 'craft_only',
        xu_branch_oem: 'oem',
        xu_branch_split: 'split',
      };
      const kBranch = xuBranchByAction[actionId];
      const res = kBranch
        ? chooseBakeryOpportunityBranch(state, config, kBranch, rng)
        : interactWithBakery(state, config, actionId as BakeryInteractionId, rng);
      return {
        ok: res.ok,
        message: res.message,
        cashDelta: res.state.cash - prevCash,
        state: res.state,
      };
    }
    if (actionId === 'wang_help_prep') {
      return finish(interactWithWang(state, config, 'wang_help_prep'));
    }
    if (actionId === 'wang_supper') {
      return finish(interactWithWang(state, config, 'wang_supper'));
    }
    if (actionId === 'wang_partner_supper') {
      return finish(interactWithWang(state, config, 'wang_partner_supper'));
    }
    if (actionId === 'wang_market_tip') {
      return finish(interactWithWang(state, config, 'wang_market_tip'));
    }
    if (actionId === 'wang_poach_promo') {
      return finish(interactWithWang(state, config, 'wang_poach_promo'));
    }
    if (actionId === 'wang_branch_partner') {
      return finish(chooseWangOpportunityBranch(state, config, 'partner'));
    }
    if (actionId === 'wang_branch_decline') {
      return finish(chooseWangOpportunityBranch(state, config, 'decline'));
    }
    if (actionId === 'wang_branch_poach') {
      return finish(chooseWangOpportunityBranch(state, config, 'poach'));
    }
    if (actionId === 'bakery_partner_shift') {
      return applyWorkBonusAndArc(
        performPartTimeJob(state, config, 'night_helper', rng),
        '合伙备料',
        wangMods.partnerPrepMultiplier,
      );
    }
    if (actionId === 'bakery_helper') {
      return applyWorkBonusAndArc(
        performPartTimeJob(state, config, 'night_helper', rng),
        '后厨帮工',
        wangMods.partTimePayMultiplier,
      );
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
    if (actionId.startsWith('he_')) {
      const heBranchByAction: Record<string, BooksArcBranch | undefined> = {
        he_branch_partner: 'partner',
        he_branch_craft_only: 'craft_only',
        he_branch_pirate: 'pirate',
        he_branch_split: 'split',
      };
      const bBranch = heBranchByAction[actionId];
      const res = bBranch
        ? chooseBooksOpportunityBranch(state, config, bBranch, rng)
        : interactWithBooks(state, config, actionId as BooksInteractionId, rng);
      return {
        ok: res.ok,
        message: res.message,
        cashDelta: res.state.cash - prevCash,
        state: res.state,
      };
    }
    if (actionId === 'books_study_eloquence') return studyWithDiscount('eloquence');
    if (actionId === 'books_study_finance') return studyWithDiscount('finance');
  }

  if (shopId === 'nanfeng_florist') {
    if (actionId.startsWith('lin_')) {
      const linBranchByAction: Record<string, FloristArcBranch | undefined> = {
        lin_branch_partner: 'partner',
        lin_branch_craft_only: 'craft_only',
        lin_branch_wholesale: 'wholesale',
        lin_branch_split: 'split',
      };
      const fBranch = linBranchByAction[actionId];
      const res = fBranch
        ? chooseFloristOpportunityBranch(state, config, fBranch, rng)
        : interactWithFlorist(state, config, actionId as FloristInteractionId, rng);
      return {
        ok: res.ok,
        message: res.message,
        cashDelta: res.state.cash - prevCash,
        state: res.state,
      };
    }
    if (actionId === 'liu_route_drill') {
      return finish(interactWithLiu(state, config, 'liu_route_drill', rng));
    }
    if (actionId === 'liu_dispatch') {
      return finish(interactWithLiu(state, config, 'liu_dispatch', rng));
    }
    if (actionId === 'liu_deputy_dispatch') {
      return finish(interactWithLiu(state, config, 'liu_deputy_dispatch', rng));
    }
    if (actionId === 'liu_station_rest') {
      return finish(interactWithLiu(state, config, 'liu_station_rest', rng));
    }
    if (actionId === 'liu_peak_tip') {
      return finish(interactWithLiu(state, config, 'liu_peak_tip', rng));
    }
    if (actionId === 'liu_private_run') {
      return finish(interactWithLiu(state, config, 'liu_private_run', rng));
    }
    if (actionId === 'liu_branch_deputy') {
      return finish(chooseLiuOpportunityBranch(state, config, 'deputy'));
    }
    if (actionId === 'liu_branch_freelance') {
      return finish(chooseLiuOpportunityBranch(state, config, 'freelance'));
    }
    if (actionId === 'liu_branch_poach') {
      return finish(chooseLiuOpportunityBranch(state, config, 'poach_route'));
    }
    if (actionId === 'florist_unlock_delivery') {
      const cs = getCareerState(state);
      if (cs.careers.delivery.unlocked) {
        return finish(switchActiveCareer(state, config, 'delivery'));
      }
      return finish(unlockCareer(state, config, 'delivery', 'delivery_hub'));
    }
    if (actionId === 'florist_delivery_run') {
      if (liuMods.platformDeliveryBlocked) {
        return finish({
          ok: false,
          message: '已被刘站长站点封杀，正规平台派单不可用。',
          state,
        });
      }
      return applyWorkBonusAndArc(
        executeDeliveryWork(state, config, 'low_residence', rng),
        '鲜花急送',
        wangMods.deliveryPayMultiplier * liuMods.deliveryPayMultiplier,
        { enabled: true, favorGain: 8 },
      );
    }
    if (actionId === 'florist_buy_tea') {
      return finish(buyShopItem(state, config, 'tea_gift_box'));
    }
  }

  return { ok: false, message: '未知的店铺互动项', cashDelta: 0, state };
}

export function chooseStreetWangBranch(
  state: GameState,
  config: GameConfigBundle,
  branch: WangArcBranch,
): StreetActionResult {
  const prevCash = state.cash;
  const res = chooseWangOpportunityBranch(state, config, branch);
  return {
    ok: res.ok,
    message: res.message,
    cashDelta: res.state.cash - prevCash,
    state: res.state,
  };
}

export function sendStreetWangGift(
  state: GameState,
  config: GameConfigBundle,
): StreetActionResult {
  const prevCash = state.cash;
  const res = sendGiftToWangViaPhone(state, config);
  return {
    ok: res.ok,
    message: res.message,
    cashDelta: res.state.cash - prevCash,
    state: res.state,
  };
}

export {
  clearWangUnreadNotice as clearStreetWangUnread,
  clearLiuUnreadNotice as clearStreetLiuUnread,
  clearChenUnreadNotice as clearStreetChenUnread,
  clearZhouUnreadNotice as clearStreetZhouUnread,
  clearDayuUnreadNotice as clearStreetDayuUnread,
  clearFloristUnreadNotice as clearStreetFloristUnread,
  clearBooksUnreadNotice as clearStreetBooksUnread,
  clearBakeryUnreadNotice as clearStreetBakeryUnread,
  clearStoreUnreadNotice as clearStreetStoreUnread,
  clearFruitUnreadNotice as clearStreetFruitUnread,
  getWangArcOverview,
  getLiuArcOverview,
  getChenArcOverview,
  getZhouArcOverview,
  getDayuArcOverview,
  getFloristArcOverview,
  getBooksArcOverview,
  getBakeryArcOverview,
  getStoreArcOverview,
  getFruitArcOverview,
};

export function chooseStreetFruitBranch(
  state: GameState,
  config: GameConfigBundle,
  branch: FruitArcBranch,
): StreetActionResult {
  const prevCash = state.cash;
  const res = chooseFruitOpportunityBranch(state, config, branch);
  return {
    ok: res.ok,
    message: res.message,
    cashDelta: res.state.cash - prevCash,
    state: res.state,
  };
}

export function sendStreetFruitGift(
  state: GameState,
  config: GameConfigBundle,
): StreetActionResult {
  const prevCash = state.cash;
  const res = sendGiftToFruitViaPhone(state, config);
  return {
    ok: res.ok,
    message: res.message,
    cashDelta: res.state.cash - prevCash,
    state: res.state,
  };
}

export function chooseStreetStoreBranch(
  state: GameState,
  config: GameConfigBundle,
  branch: StoreArcBranch,
): StreetActionResult {
  const prevCash = state.cash;
  const res = chooseStoreOpportunityBranch(state, config, branch);
  return {
    ok: res.ok,
    message: res.message,
    cashDelta: res.state.cash - prevCash,
    state: res.state,
  };
}

export function sendStreetStoreGift(
  state: GameState,
  config: GameConfigBundle,
): StreetActionResult {
  const prevCash = state.cash;
  const res = sendGiftToStoreViaPhone(state, config);
  return {
    ok: res.ok,
    message: res.message,
    cashDelta: res.state.cash - prevCash,
    state: res.state,
  };
}

export function chooseStreetBakeryBranch(
  state: GameState,
  config: GameConfigBundle,
  branch: BakeryArcBranch,
): StreetActionResult {
  const prevCash = state.cash;
  const res = chooseBakeryOpportunityBranch(state, config, branch);
  return {
    ok: res.ok,
    message: res.message,
    cashDelta: res.state.cash - prevCash,
    state: res.state,
  };
}

export function sendStreetBakeryGift(
  state: GameState,
  config: GameConfigBundle,
): StreetActionResult {
  const prevCash = state.cash;
  const res = sendGiftToBakeryViaPhone(state, config);
  return {
    ok: res.ok,
    message: res.message,
    cashDelta: res.state.cash - prevCash,
    state: res.state,
  };
}

export function chooseStreetBooksBranch(
  state: GameState,
  config: GameConfigBundle,
  branch: BooksArcBranch,
): StreetActionResult {
  const prevCash = state.cash;
  const res = chooseBooksOpportunityBranch(state, config, branch);
  return {
    ok: res.ok,
    message: res.message,
    cashDelta: res.state.cash - prevCash,
    state: res.state,
  };
}

export function sendStreetBooksGift(
  state: GameState,
  config: GameConfigBundle,
): StreetActionResult {
  const prevCash = state.cash;
  const res = sendGiftToBooksViaPhone(state, config);
  return {
    ok: res.ok,
    message: res.message,
    cashDelta: res.state.cash - prevCash,
    state: res.state,
  };
}

export function chooseStreetFloristBranch(
  state: GameState,
  config: GameConfigBundle,
  branch: FloristArcBranch,
): StreetActionResult {
  const prevCash = state.cash;
  const res = chooseFloristOpportunityBranch(state, config, branch);
  return {
    ok: res.ok,
    message: res.message,
    cashDelta: res.state.cash - prevCash,
    state: res.state,
  };
}

export function sendStreetFloristGift(
  state: GameState,
  config: GameConfigBundle,
): StreetActionResult {
  const prevCash = state.cash;
  const res = sendGiftToFloristViaPhone(state, config);
  return {
    ok: res.ok,
    message: res.message,
    cashDelta: res.state.cash - prevCash,
    state: res.state,
  };
}

export function chooseStreetDayuBranch(
  state: GameState,
  config: GameConfigBundle,
  branch: DayuArcBranch,
): StreetActionResult {
  const prevCash = state.cash;
  const res = chooseDayuOpportunityBranch(state, config, branch);
  return {
    ok: res.ok,
    message: res.message,
    cashDelta: res.state.cash - prevCash,
    state: res.state,
  };
}

export function sendStreetDayuGift(
  state: GameState,
  config: GameConfigBundle,
): StreetActionResult {
  const prevCash = state.cash;
  const res = sendGiftToDayuViaPhone(state, config);
  return {
    ok: res.ok,
    message: res.message,
    cashDelta: res.state.cash - prevCash,
    state: res.state,
  };
}

export function chooseStreetZhouBranch(
  state: GameState,
  config: GameConfigBundle,
  branch: ZhouArcBranch,
): StreetActionResult {
  const prevCash = state.cash;
  const res = chooseZhouOpportunityBranch(state, config, branch);
  return {
    ok: res.ok,
    message: res.message,
    cashDelta: res.state.cash - prevCash,
    state: res.state,
  };
}

export function sendStreetZhouGift(
  state: GameState,
  config: GameConfigBundle,
): StreetActionResult {
  const prevCash = state.cash;
  const res = sendGiftToZhouViaPhone(state, config);
  return {
    ok: res.ok,
    message: res.message,
    cashDelta: res.state.cash - prevCash,
    state: res.state,
  };
}

export function chooseStreetChenBranch(
  state: GameState,
  config: GameConfigBundle,
  branch: ChenArcBranch,
): StreetActionResult {
  const prevCash = state.cash;
  const res = chooseChenOpportunityBranch(state, config, branch);
  return {
    ok: res.ok,
    message: res.message,
    cashDelta: res.state.cash - prevCash,
    state: res.state,
  };
}

export function sendStreetChenGift(
  state: GameState,
  config: GameConfigBundle,
): StreetActionResult {
  const prevCash = state.cash;
  const res = sendGiftToChenViaPhone(state, config);
  return {
    ok: res.ok,
    message: res.message,
    cashDelta: res.state.cash - prevCash,
    state: res.state,
  };
}

export function chooseStreetLiuBranch(
  state: GameState,
  config: GameConfigBundle,
  branch: LiuArcBranch,
): StreetActionResult {
  const prevCash = state.cash;
  const res = chooseLiuOpportunityBranch(state, config, branch);
  return {
    ok: res.ok,
    message: res.message,
    cashDelta: res.state.cash - prevCash,
    state: res.state,
  };
}

export function sendStreetLiuGift(
  state: GameState,
  config: GameConfigBundle,
): StreetActionResult {
  const prevCash = state.cash;
  const res = sendGiftToLiuViaPhone(state, config);
  return {
    ok: res.ok,
    message: res.message,
    cashDelta: res.state.cash - prevCash,
    state: res.state,
  };
}

export interface StreetQuarterAdvanceResult {
  state: GameState;
  summary: string;
  eventNote: string | null;
  cashDelta: number;
}

// Persist a drawn event before asking for a decision. Re-opening a pending
// quarter never settles the business ledger or draws the event twice.
export function advanceStreetQuarter(
  state: GameState,
  config: GameConfigBundle,
  choiceId?: string,
): StreetQuarterAdvanceResult {
  const result = (s: GameState, summary: string, eventNote: string | null = null) => ({
    state: s,
    summary,
    eventNote,
    cashDelta: s.cash - state.cash,
  });
  if (state.streetJournal?.report || state.phase === 'ended') return result(state, '本季已结算');
  let settled = state;
  if (state.phase === 'business' || state.phase === 'action') {
    const raw = advanceToEventPhase(
      { ...state, stats: { ...state.stats } },
      config,
      getRngFromState(state),
      { autoAdvance: false },
    );
    const q = raw.lastQuarterSummary,
      turn = state.turn;
    settled = recordChange(state, raw, '医疗及其他调整', [
      { turn, label: '产业营收', amount: q.revenue },
      { turn, label: '经营支出', amount: -q.cost },
      { turn, label: '生活开销', amount: -q.livingCost },
    ]);
    if (settled.phase === 'event') return result(settled, '请决定这件事的处理方式');
  } else if (state.phase === 'event') {
    if (!choiceId) return result(state, '等待你的决定');
    const evt = config.events.find((e) => e.id === state.currentEventId);
    if (
      choiceId === 'defer-unavailable' &&
      !evt?.choices.some((c) => checkChoiceRequirement(state, c, config).ok)
    ) {
      settled = {
        ...state,
        phase: 'summary',
        currentEventId: null,
        lastResolvedEvent: {
          eventId: state.currentEventId ?? '',
          title: evt?.title ?? '事件已失效',
          choiceLabel: '暂不处理',
          summary: '没有满足条件的选项，本季未执行事件。',
        },
      };
    } else {
      const res = resolveEventChoice(state, config, choiceId, getRngFromState(state));
      if (!res.ok) return result(state, res.message);
      settled = recordChange(state, res.state, evt?.title ?? '季度事件');
    }
  }
  if (settled.phase === 'ended')
    return result(finishReport(settled, settled, []), '本轮人生已结束');
  const raw = startNextQuarter(settled, config, getRngFromState(settled), false);
  const wang =
    raw.phase === 'ended'
      ? { state: raw, notice: null }
      : evaluateWangArcOnQuarterAdvance(raw, config);
  const liu =
    raw.phase === 'ended'
      ? { state: raw, notice: null }
      : evaluateLiuArcOnQuarterAdvance(wang.state, config);
  const chen =
    raw.phase === 'ended'
      ? { state: liu.state, notice: null }
      : evaluateChenArcOnQuarterAdvance(liu.state, config);
  const zhou =
    raw.phase === 'ended'
      ? { state: chen.state, notice: null }
      : evaluateZhouArcOnQuarterAdvance(chen.state, config);
  const dayu =
    raw.phase === 'ended'
      ? { state: zhou.state, notice: null }
      : evaluateDayuArcOnQuarterAdvance(zhou.state, config);
  const florist =
    raw.phase === 'ended'
      ? { state: dayu.state, notice: null }
      : evaluateFloristArcOnQuarterAdvance(dayu.state, config);
  const books =
    raw.phase === 'ended'
      ? { state: florist.state, notice: null }
      : evaluateBooksArcOnQuarterAdvance(florist.state, config);
  const bakery =
    raw.phase === 'ended'
      ? { state: books.state, notice: null }
      : evaluateBakeryArcOnQuarterAdvance(books.state, config);
  const store =
    raw.phase === 'ended'
      ? { state: bakery.state, notice: null }
      : evaluateStoreArcOnQuarterAdvance(bakery.state, config);
  const fruit =
    raw.phase === 'ended'
      ? { state: store.state, notice: null }
      : evaluateFruitArcOnQuarterAdvance(store.state, config);
  const turn = settled.turn;
  const wangDelta = wang.state.cash - raw.cash;
  const liuDelta = liu.state.cash - wang.state.cash;
  const chenDelta = chen.state.cash - liu.state.cash;
  const zhouDelta = zhou.state.cash - chen.state.cash;
  const dayuDelta = dayu.state.cash - zhou.state.cash;
  const floristDelta = florist.state.cash - dayu.state.cash;
  const booksDelta = books.state.cash - florist.state.cash;
  const bakeryDelta = bakery.state.cash - books.state.cash;
  const storeDelta = store.state.cash - bakery.state.cash;
  const fruitDelta = fruit.state.cash - store.state.cash;
  const next = recordChange(
    settled,
    fruit.state,
    '跨季调整',
    [
      { turn, label: '王婶 · 分红与补贴', amount: wangDelta, dividend: true },
      { turn, label: '刘站长 · 抽成与补贴', amount: liuDelta, dividend: true },
      { turn, label: '陈姐 · 房租与分成', amount: chenDelta, dividend: chenDelta >= 0 },
      { turn, label: '老周 · 协管与补贴', amount: zhouDelta, dividend: zhouDelta >= 0 },
      { turn, label: '大宇 · 班次与分红', amount: dayuDelta, dividend: dayuDelta >= 0 },
      { turn, label: '林穗 · 班次与分红', amount: floristDelta, dividend: floristDelta >= 0 },
      { turn, label: '何老师 · 班次与分红', amount: booksDelta, dividend: booksDelta >= 0 },
      { turn, label: '许哲 · 班次与分红', amount: bakeryDelta, dividend: bakeryDelta >= 0 },
      { turn, label: '阿凯 · 班次与分红', amount: storeDelta, dividend: storeDelta >= 0 },
      { turn, label: '老海 · 班次与分红', amount: fruitDelta, dividend: fruitDelta >= 0 },
    ].map((r) =>
      r.amount < 0 &&
      !r.label.startsWith('陈姐') &&
      !r.label.startsWith('老周') &&
      !r.label.startsWith('大宇') &&
      !r.label.startsWith('林穗') &&
      !r.label.startsWith('何老师') &&
      !r.label.startsWith('许哲') &&
      !r.label.startsWith('阿凯') &&
      !r.label.startsWith('老海')
        ? { ...r, label: r.label.split(' · ')[0] + ' · 关系损失', dividend: false }
        : r.amount < 0
          ? { ...r, dividend: false }
          : r,
    ),
  );
  const notes = [wang.notice, liu.notice, chen.notice, zhou.notice, dayu.notice, florist.notice, books.notice, bakery.notice, store.notice, fruit.notice].filter(
    (s): s is string => !!s,
  );
  return result(finishReport(settled, next, notes), '季度结算', notes.join(' ｜ ') || null);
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
    energyMax: Math.max(state.stats.energy, getEffectiveEnergyMax(state, config)),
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

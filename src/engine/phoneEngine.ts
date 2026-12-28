import type {
  DayPhase,
  GameConfigBundle,
  GameState,
  ItemDef,
  LocationDef,
  NpcDef,
  PendingPhoneDelivery,
  PhoneCommission,
  PhoneNewsItem,
  PhoneState,
  PxxShelfListing,
  TgChatMessage,
} from '../types/game';
import { clamp, formatMoney, getAgeAndQuarter, getHeatTier } from './formatters';
import {
  addItemToInventory,
  hasInventoryItem,
  removeItemFromInventory,
} from './inventoryEngine';
import { getNpcFavorability, getNpcFavorabilityTier } from './npcEngine';
import { findExtraShopkeeper } from '../data/shopkeepers';
import { createRng, type Rng } from './rng';
import { applyStressDelta } from './stressEngine';
import { getTimeOfDayInfo, resolveScheduledLocationForNpc } from './worldClock';

/** 灰黑道具清单：绝不在「拼夕夕」上架，只能通过隐藏 TG 黑市或线下特殊渠道获取 */
export const GRAY_BLACK_ITEM_IDS = new Set<string>([
  'lockpick_set',
  'fake_id',
  'signal_jammer',
  'pos_machine',
  'walkie_talkie',
]);

/** 稀有高价道具：在拼夕夕刷新权重低，避免玩家随时买齐 */
export const RARE_PXX_ITEM_IDS = new Set<string>([
  'gold_bar',
  'luxury_watch_own',
  'club_membership',
  'gold_chain',
  'tailored_suit',
  'laptop',
  'camera',
  'maotai',
  'stab_vest',
]);

/** 隐藏 TG 伪装计算器暗号 */
export const TG_SECRET_PASSCODES = ['404', '996', '8888'] as const;

export function isGrayBlackItem(item: ItemDef): boolean {
  return GRAY_BLACK_ITEM_IDS.has(item.id) || item.category === 'loot';
}

export function isPxxEligibleItem(item: ItemDef): boolean {
  if (item.price <= 0) return false;
  if (item.category === 'core' || item.category === 'loot' || item.category === 'trash') {
    return false;
  }
  if (isGrayBlackItem(item)) return false;
  return true;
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

function makePhoneRng(state: GameState, salt: number): Rng {
  return createRng(state.seed * 13 + state.turn * 977 + salt * 37);
}

/** ① 拼夕夕：生成每日随机货架（8-12件，不含灰黑道具，稀有低概率，价格±20%，限购1-3） */
export function generatePxxDailyShelf(
  config: GameConfigBundle,
  rng: Rng,
): PxxShelfListing[] {
  const eligible = config.items.filter(isPxxEligibleItem);
  const commonPool = eligible.filter((i) => !RARE_PXX_ITEM_IDS.has(i.id));
  const rarePool = eligible.filter((i) => RARE_PXX_ITEM_IDS.has(i.id));

  const targetCount = clamp(rng.int(8, 12), 8, Math.min(12, eligible.length));
  const picked: ItemDef[] = [];
  const usedIds = new Set<string>();

  // 稀有道具最多随机出现 1-2 件且低概率（~22% 每槽触发）
  const maxRare = Math.min(2, rarePool.length);
  const shuffledRare = [...rarePool].sort(() => rng.next() - 0.5);
  for (let i = 0; i < maxRare; i += 1) {
    if (rng.next() < 0.25 && picked.length < targetCount) {
      picked.push(shuffledRare[i]);
      usedIds.add(shuffledRare[i].id);
    }
  }

  // 其余名额优先从常规合法道具池抽取
  const shuffledCommon = [...commonPool].sort(() => rng.next() - 0.5);
  for (const item of shuffledCommon) {
    if (picked.length >= targetCount) break;
    if (!usedIds.has(item.id)) {
      picked.push(item);
      usedIds.add(item.id);
    }
  }

  // 若常规池不足（极端自定义配置），再从稀有池补齐至下限
  for (const item of shuffledRare) {
    if (picked.length >= targetCount) break;
    if (!usedIds.has(item.id)) {
      picked.push(item);
      usedIds.add(item.id);
    }
  }

  return picked.map((item) => {
    const discountPct = rng.int(-20, 20);
    const fluctuated = Math.max(
      10,
      Math.round((item.price * (100 + discountPct)) / 100 / 10) * 10,
    );
    const isRare = RARE_PXX_ITEM_IDS.has(item.id);
    const maxLimit = !item.stackable
      ? 1
      : isRare
        ? rng.int(1, 2)
        : rng.int(1, 3);
    return {
      itemId: item.id,
      basePrice: item.price,
      price: fluctuated,
      discountPct,
      stock: maxLimit,
      maxLimit,
      rarity: isRare ? 'rare' : 'common',
    };
  });
}

/** ⑤ 隐藏 TG：黑市道具货架（专门上架拼夕夕禁售的灰黑道具） */
export function generateTgBlackMarketShelf(
  config: GameConfigBundle,
  rng: Rng,
): PxxShelfListing[] {
  const darkItems = config.items.filter(
    (item) => GRAY_BLACK_ITEM_IDS.has(item.id) && item.price > 0,
  );
  return darkItems.map((item) => {
    // 黑市小幅溢价或暗盘波动 -10%..+25%
    const discountPct = rng.int(-10, 25);
    const price = Math.max(
      100,
      Math.round((item.price * (100 + discountPct)) / 100 / 10) * 10,
    );
    return {
      itemId: item.id,
      basePrice: item.price,
      price,
      discountPct,
      stock: 1,
      maxLimit: 1,
      rarity: 'rare',
    };
  });
}

/** ② 小城头条：每季生成 3-5 条本地资讯（风口预告 / 严打预警 / 政策变化 / NPC八卦） */
export function generateQuarterNews(
  state: GameState,
  config: GameConfigBundle,
  rng: Rng,
): PhoneNewsItem[] {
  const turn = state.turn;
  const items: PhoneNewsItem[] = [];

  // 1. 风口预告
  const activeTrend = state.activeTrends[0]
    ? config.trends.find((t) => t.id === state.activeTrends[0].trendId)
    : undefined;
  const nextTrendCandidates = config.trends.filter((t) => t.id !== activeTrend?.id);
  const previewTrend =
    nextTrendCandidates.length > 0
      ? nextTrendCandidates[rng.int(0, nextTrendCandidates.length - 1)]
      : activeTrend;
  items.push({
    id: `news_trend_${turn}`,
    category: 'trend_preview',
    tag: '风口预告',
    title: activeTrend
      ? `热潮追踪：【${activeTrend.name}】持续升温，下一波或转向【${previewTrend?.name ?? '新消费'}】`
      : `市场风向：业内热议【${previewTrend?.name ?? '夜间经济'}】赛道机会`,
    body: activeTrend
      ? `本季【${activeTrend.name}】相关业务营收系数约 ×${activeTrend.revenueMultiplier}（剩余 ${state.activeTrends[0]?.remainingQuarters ?? 1} 季）。圈内分析师称【${previewTrend?.name ?? '实体升级'}】正在蓄势。`
      : `${previewTrend?.description ?? '全城商圈消费结构持续轮动，建议提前布局高毛利路线。'}`,
    turn,
  });

  // 2. 严打预警
  const heat = state.stats.heat;
  const heatTier = getHeatTier(heat);
  items.push({
    id: `news_crackdown_${turn}`,
    category: 'crackdown_warning',
    tag: '严打预警',
    title:
      heat >= 55
        ? `治安快报：全城启动专项整治，警务巡查频次明显上调`
        : `街区警情：片区维持「${heatTier.label}」巡防节奏`,
    body:
      heat >= 55
        ? `老周带队加密夜间临检与资金流核查，高风险灰黑业务及无照流动摊点成为重点关注对象，建议及时降热合规。`
        : `目前治安巡逻以常规登记与反诈宣传为主，商业街与夜市夜间照明良好，合法经营环境平稳。`,
    turn,
  });

  // 3. 政策变化
  const policyTemplates = [
    {
      title: '政策变化：市监部门优化小微个体办证流程，合规门店口碑加分',
      body: '持有营业执照与正规账目的创业项目在商圈招租、银行授信环节更易通过审批。',
    },
    {
      title: '政策变化：外卖骑手与夜间兼职结算规范出台，高峰时段补贴提升',
      body: '生活区外卖站点与商业街晚班岗位需求旺盛，考取实用技能更易拿到高单价兼职。',
    },
    {
      title: '政策变化：银行加强异常大额流水风控抽检',
      body: '个人账户如关联高热度风险记录，可能触发临时风控冻结；建议保持合规现金流与备付金。',
    },
    {
      title: '政策变化：旧城改造与夜市规范化试点同步推进',
      body: '城中村与老城区人流结构正在调整，餐饮与数码回收等接地气路线客流稳定。',
    },
  ];
  const policy = policyTemplates[(turn + rng.int(0, policyTemplates.length - 1)) % policyTemplates.length];
  items.push({
    id: `news_policy_${turn}`,
    category: 'policy_change',
    tag: '政策变化',
    title: policy.title,
    body: policy.body,
    turn,
  });

  // 4. NPC 八卦（1-2 条，使总数严格落在 3-5 条）
  const gossipCount = rng.int(1, 2);
  const shuffledNpcs = [...config.npcs].sort(() => rng.next() - 0.5);
  const gossipTemplates = [
    (npc: NpcDef) => ({
      title: `城中热议：${npc.name}最近频频现身商圈，疑似物色新合作人`,
      body: `据街坊透露，身为「${npc.role}」的${npc.name}手头握着不少一手门路，多走动打听或许有意外收获。`,
    }),
    (npc: NpcDef) => ({
      title: `小道八卦：有人拍到${npc.name}深夜喝茶谈大单`,
      body: `知情人称「${npc.role}」${npc.name}对爽快讲信用的熟人一向大方，送点合心意的礼能省不少弯路。`,
    }),
    (npc: NpcDef) => ({
      title: `街坊闲谈：${npc.name}放话本季要整顿圈内规矩`,
      body: `${npc.description.slice(0, 42)}……路过附近不妨去通讯录看看他眼下在哪个地段。`,
    }),
  ];
  for (let i = 0; i < gossipCount && i < shuffledNpcs.length; i += 1) {
    const npc = shuffledNpcs[i];
    const tpl = gossipTemplates[(turn + i) % gossipTemplates.length](npc);
    items.push({
      id: `news_gossip_${turn}_${npc.id}`,
      category: 'npc_gossip',
      tag: 'NPC八卦',
      title: tpl.title,
      body: tpl.body,
      turn,
    });
  }

  return items.slice(0, 5);
}

/** ③ 接单大厅 + ⑤ TG 灰色委托：每季生成可追踪委托列表 */
export function generateQuarterCommissions(
  state: GameState,
  config: GameConfigBundle,
  rng: Rng,
): PhoneCommission[] {
  const turn = state.turn;
  const pickNpc = (id: string) =>
    config.npcs.find((n) => n.id === id) ?? config.npcs[0];

  const hallPool: PhoneCommission[] = [
    {
      id: `comm_hall_action_${turn}`,
      title: '同城跑腿与市场调研',
      issuerNpcId: 'station_master_liu',
      issuerName: pickNpc('station_master_liu').name,
      channel: 'hall',
      description: '本季累计完成 2 次季度行动（学习、社交、跑市场或兼职调研），提交街区热度反馈表。',
      metric: 'actions_taken',
      targetValue: 2,
      startBaseline: state.statsSummary.actionsTaken,
      rewardCash: 2800 + rng.int(0, 600),
      rewardRep: 3,
      status: 'available',
    },
    {
      id: `comm_hall_parttime_${turn}`,
      title: '高峰期临时兼职增援',
      issuerNpcId: 'auntie_wang',
      issuerName: pickNpc('auntie_wang').name,
      channel: 'hall',
      description: '本季在任意合法地点完成至少 1 次兼职打工，帮商圈缓解旺季人手紧缺。',
      metric: 'parttime_done',
      targetValue: 1,
      startBaseline: state.partTimeCountThisTurn ?? 0,
      rewardCash: 2200 + rng.int(0, 500),
      rewardRep: 2,
      status: 'available',
    },
    {
      id: `comm_hall_biz_${turn}`,
      title: '小微创业实体孵化悬赏',
      issuerNpcId: 'angel_investor',
      issuerName: pickNpc('angel_investor').name,
      channel: 'hall',
      description: `名下在营产业数量达到 ${Math.max(1, state.businesses.length + 1)} 项，展示你的落地执行力。`,
      metric: 'business_count',
      targetValue: Math.max(1, state.businesses.length + 1),
      startBaseline: state.businesses.length,
      rewardCash: 6500 + rng.int(0, 1500),
      rewardRep: 5,
      status: 'available',
    },
    {
      id: `comm_hall_rep_${turn}`,
      title: '城市体面口碑打卡',
      issuerNpcId: 'tabloid_reporter',
      issuerName: pickNpc('tabloid_reporter').name,
      channel: 'hall',
      description: `将社会声望提升至 ${Math.min(100, Math.max(15, state.stats.reputation + 8))} 以上，配合都市专栏出镜。`,
      metric: 'reputation_target',
      targetValue: Math.min(100, Math.max(15, state.stats.reputation + 8)),
      startBaseline: state.stats.reputation,
      rewardCash: 4200 + rng.int(0, 800),
      rewardRep: 4,
      status: 'available',
    },
  ];

  // 灰色委托（仅在隐藏 TG 中展示和接取）
  const tgPool: PhoneCommission[] = [
    {
      id: `comm_tg_cash_${turn}`,
      title: '暗盘过桥资金周转',
      issuerNpcId: 'underground_boss',
      issuerName: pickNpc('underground_boss').name,
      channel: 'tg',
      description: '接单后使手头现金净增 ¥8,000 以上（证明出货/拆借能力），结清暗盘抽佣。',
      metric: 'cash_gain',
      targetValue: 8000,
      startBaseline: state.cash,
      rewardCash: 11000 + rng.int(0, 2500),
      rewardHeat: 7,
      status: 'available',
    },
    {
      id: `comm_tg_clean_${turn}`,
      title: '风声降噪：压低监控指数',
      issuerNpcId: 'old_hai',
      issuerName: pickNpc('old_hai').name,
      channel: 'tg',
      description: `将当前警方热度压到 ${Math.max(15, state.stats.heat - 10)} 以下，保证码头线本季安稳出货。`,
      metric: 'heat_below',
      targetValue: Math.max(15, state.stats.heat - 10),
      startBaseline: state.stats.heat,
      rewardCash: 7500 + rng.int(0, 1500),
      rewardHeat: 3,
      status: 'available',
    },
  ];

  return [...hallPool.slice(0, 3), ...tgPool];
}

export function createInitialPhoneState(
  state: GameState,
  config: GameConfigBundle,
  rng?: Rng,
): PhoneState {
  const r = rng ?? makePhoneRng(state, 1);
  return {
    day: 1,
    pxxShelfDay: 1,
    pxxShelf: generatePxxDailyShelf(config, r),
    pendingDeliveries: [],
    newsTurn: state.turn,
    news: generateQuarterNews(state, config, r),
    commissionsTurn: state.turn,
    commissions: generateQuarterCommissions(state, config, r),
    tgUnlocked: false,
    tgMessages: [
      {
        id: 'tg_welcome',
        turn: state.turn,
        sender: 'system',
        senderName: '端到端加密通道',
        text: '阅后即焚频道已就绪。高热度下通话与交易记录可能成为调查证据，用完记得手动销毁。',
        incriminating: false,
      },
    ],
    tgBlackMarketTurn: state.turn,
    tgBlackMarketItems: generateTgBlackMarketShelf(config, r),
    contactGiftTurns: {},
    contactInquireTurns: {},
  };
}

/** 保证任意存档/旧状态都有完整、同步到当前季度的 PhoneState */
export function ensurePhoneState(
  state: GameState,
  config: GameConfigBundle,
): PhoneState {
  const base = state.phoneState ?? createInitialPhoneState(state, config);
  let next = base;
  const rng = makePhoneRng(state, base.day + 17);

  if (next.pxxShelf.length === 0) {
    next = {
      ...next,
      pxxShelfDay: next.day,
      pxxShelf: generatePxxDailyShelf(config, rng),
    };
  }
  if (next.newsTurn !== state.turn || next.news.length === 0) {
    next = {
      ...next,
      newsTurn: state.turn,
      news: generateQuarterNews(state, config, rng),
    };
  }
  if (next.commissionsTurn !== state.turn || next.commissions.length === 0) {
    // 保留未领奖的进行中委托，同时补充本季新委托
    const activeCarry = next.commissions.filter((c) => c.status === 'active');
    const fresh = generateQuarterCommissions(state, config, rng).filter(
      (f) => !activeCarry.some((a) => a.metric === f.metric && a.channel === f.channel),
    );
    next = {
      ...next,
      commissionsTurn: state.turn,
      commissions: [...activeCarry, ...fresh],
    };
  }
  if (next.tgBlackMarketTurn !== state.turn || next.tgBlackMarketItems.length === 0) {
    next = {
      ...next,
      tgBlackMarketTurn: state.turn,
      tgBlackMarketItems: generateTgBlackMarketShelf(config, rng),
    };
  }
  return next;
}

/** ① 拼夕夕下单：扣款、扣限购库存、加入次日到货队列（售罄不可买，灰黑道具不在货架） */
export function buyPxxItem(
  state: GameState,
  config: GameConfigBundle,
  itemId: string,
): { ok: boolean; message: string; state: GameState } {
  const phone = ensurePhoneState(state, config);
  const idx = phone.pxxShelf.findIndex((s) => s.itemId === itemId);
  if (idx < 0) {
    return { ok: false, message: '今日拼夕夕货架未上架该商品', state };
  }
  const listing = phone.pxxShelf[idx];
  const def = config.items.find((i) => i.id === itemId);
  if (!def || isGrayBlackItem(def)) {
    return { ok: false, message: '该商品不符合拼夕夕合规上架标准', state };
  }
  if (listing.stock <= 0) {
    return { ok: false, message: '该商品今日已售罄，请等次日刷新货架', state };
  }
  if (!def.stackable && (hasInventoryItem(state, itemId) || phone.pendingDeliveries.some((d) => d.itemId === itemId))) {
    return { ok: false, message: `你已拥有或已下单「${def.name}」`, state };
  }
  if (state.cash < listing.price) {
    return { ok: false, message: `现金不足（需 ${formatMoney(listing.price)}）`, state };
  }

  const nextShelf = phone.pxxShelf.map((entry, i) =>
    i === idx ? { ...entry, stock: entry.stock - 1 } : entry,
  );
  const delivery: PendingPhoneDelivery = {
    id: `pxx_${phone.day}_${phone.pendingDeliveries.length}_${itemId}`,
    itemId,
    qty: 1,
    deliverOnDay: phone.day + 1,
    source: 'pxx',
    orderedPrice: listing.price,
  };

  let next: GameState = {
    ...state,
    cash: state.cash - listing.price,
    phoneState: {
      ...phone,
      pxxShelf: nextShelf,
      pendingDeliveries: [...phone.pendingDeliveries, delivery],
    },
  };
  next = appendLog(
    next,
    'info',
    `【拼夕夕下单】购买 ${def.icon}${def.name}（-${formatMoney(listing.price)}），预计次日送达背包。`,
  );
  return {
    ok: true,
    message: `下单成功！${def.name} 将于次日到货（剩余限购 ${listing.stock - 1}）`,
    state: next,
  };
}

/** 每日/跨季推进：派送次日到货包裹 + 刷新拼夕夕货架 + 同步头条/委托 */
export function advancePhoneDayAndDeliver(
  state: GameState,
  config: GameConfigBundle,
  rng?: Rng,
): { state: GameState; deliveredNames: string[]; heldNames: string[] } {
  const prevPhone = ensurePhoneState(state, config);
  const nextDay = prevPhone.day + 1;
  const r = rng ?? makePhoneRng(state, nextDay * 19);

  let next: GameState = { ...state };
  const deliveredNames: string[] = [];
  const heldNames: string[] = [];
  const stillPending: PendingPhoneDelivery[] = [];

  for (const order of prevPhone.pendingDeliveries) {
    if (order.deliverOnDay > nextDay) {
      stillPending.push(order);
      continue;
    }
    const def = config.items.find((i) => i.id === order.itemId);
    const added = addItemToInventory(next, config, order.itemId, order.qty);
    if (added.ok) {
      next = added.state;
      deliveredNames.push(def ? `${def.icon}${def.name}` : order.itemId);
    } else {
      // 背包满时暂存快递柜，绝不丢件
      stillPending.push(order);
      heldNames.push(def ? `${def.icon}${def.name}` : order.itemId);
    }
  }

  const refreshedPhone: PhoneState = {
    ...prevPhone,
    day: nextDay,
    pxxShelfDay: nextDay,
    pxxShelf: generatePxxDailyShelf(config, r),
    pendingDeliveries: stillPending,
  };

  next = {
    ...next,
    phoneState: refreshedPhone,
  };

  // 若已进入新季度，同步刷新头条、委托、黑市货架
  next = {
    ...next,
    phoneState: ensurePhoneState(next, config),
  };

  if (deliveredNames.length > 0) {
    next = appendLog(
      next,
      'info',
      `【快递到货】手机网购包裹已签收入包：${deliveredNames.join('、')}。`,
    );
  }
  if (heldNames.length > 0) {
    next = appendLog(
      next,
      'risk',
      `【快递滞留】背包空间不足，${heldNames.join('、')} 暂存快递柜，清理背包后可在拼夕夕签收。`,
    );
  }

  return { state: next, deliveredNames, heldNames };
}

/** 滞留快递柜手动签收（当到货日已到但先前背包已满时） */
export function claimArrivedDelivery(
  state: GameState,
  config: GameConfigBundle,
  deliveryId: string,
): { ok: boolean; message: string; state: GameState } {
  const phone = ensurePhoneState(state, config);
  const target = phone.pendingDeliveries.find((d) => d.id === deliveryId);
  if (!target) return { ok: false, message: '未找到该快递单号', state };
  if (target.deliverOnDay > phone.day) {
    return { ok: false, message: '包裹仍在运输中，预计次日送达', state };
  }
  const added = addItemToInventory(state, config, target.itemId, target.qty);
  if (!added.ok) return added;
  const def = config.items.find((i) => i.id === target.itemId);
  const next: GameState = {
    ...added.state,
    phoneState: {
      ...phone,
      pendingDeliveries: phone.pendingDeliveries.filter((d) => d.id !== deliveryId),
    },
  };
  return {
    ok: true,
    message: `已签收 ${def?.name ?? target.itemId}`,
    state: next,
  };
}

/** ③ 接单大厅 / TG 委托：计算实时进度 */
export function getCommissionProgress(
  state: GameState,
  commission: PhoneCommission,
): { current: number; target: number; completed: boolean; label: string } {
  switch (commission.metric) {
    case 'actions_taken': {
      const done = Math.max(0, state.statsSummary.actionsTaken - commission.startBaseline);
      return {
        current: done,
        target: commission.targetValue,
        completed: done >= commission.targetValue,
        label: `${Math.min(done, commission.targetValue)}/${commission.targetValue} 次行动`,
      };
    }
    case 'parttime_done': {
      const done = Math.max(0, (state.partTimeCountThisTurn ?? 0) - commission.startBaseline);
      return {
        current: done,
        target: commission.targetValue,
        completed: done >= commission.targetValue,
        label: `${Math.min(done, commission.targetValue)}/${commission.targetValue} 次兼职`,
      };
    }
    case 'business_count': {
      const count = state.businesses.length;
      return {
        current: count,
        target: commission.targetValue,
        completed: count >= commission.targetValue,
        label: `${count}/${commission.targetValue} 项产业`,
      };
    }
    case 'reputation_target': {
      const rep = state.stats.reputation;
      return {
        current: rep,
        target: commission.targetValue,
        completed: rep >= commission.targetValue,
        label: `声望 ${rep}/${commission.targetValue}`,
      };
    }
    case 'cash_gain': {
      const gain = Math.max(0, state.cash - commission.startBaseline);
      return {
        current: gain,
        target: commission.targetValue,
        completed: gain >= commission.targetValue,
        label: `净增 ${formatMoney(gain)} / ${formatMoney(commission.targetValue)}`,
      };
    }
    case 'heat_below': {
      const heat = state.stats.heat;
      const completed = heat <= commission.targetValue;
      return {
        current: heat,
        target: commission.targetValue,
        completed,
        label: `当前热度 ${heat}（需 ≤ ${commission.targetValue}）`,
      };
    }
  }
}

export function acceptPhoneCommission(
  state: GameState,
  config: GameConfigBundle,
  commissionId: string,
): { ok: boolean; message: string; state: GameState } {
  const phone = ensurePhoneState(state, config);
  const target = phone.commissions.find((c) => c.id === commissionId);
  if (!target) return { ok: false, message: '未找到该委托', state };
  if (target.status !== 'available') {
    return { ok: false, message: '该委托已接取或已结清', state };
  }

  // 重置基线为接单瞬间快照，确保进度从接单起准确计算
  const freshBaseline =
    target.metric === 'actions_taken'
      ? state.statsSummary.actionsTaken
      : target.metric === 'parttime_done'
        ? (state.partTimeCountThisTurn ?? 0)
        : target.metric === 'cash_gain'
          ? state.cash
          : target.startBaseline;

  const updated = phone.commissions.map((c) =>
    c.id === commissionId
      ? { ...c, status: 'active' as const, startBaseline: freshBaseline }
      : c,
  );

  let nextMessages = phone.tgMessages;
  if (target.channel === 'tg') {
    nextMessages = [
      ...phone.tgMessages,
      {
        id: `tg_acc_${state.turn}_${phone.tgMessages.length}`,
        turn: state.turn,
        sender: 'me',
        senderName: '我',
        text: `已接暗单「${target.title}」，完成后按约定暗号结算。`,
        incriminating: true,
      },
    ];
  }

  let next: GameState = {
    ...state,
    phoneState: {
      ...phone,
      commissions: updated,
      tgMessages: nextMessages,
    },
  };
  next = appendLog(
    next,
    target.channel === 'tg' ? 'risk' : 'info',
    `【${target.channel === 'tg' ? 'TG灰色委托' : '接单大厅'}】已接取委托「${target.title}」。`,
  );
  return { ok: true, message: `已接取「${target.title}」`, state: next };
}

export function claimPhoneCommission(
  state: GameState,
  config: GameConfigBundle,
  commissionId: string,
): { ok: boolean; message: string; state: GameState } {
  const phone = ensurePhoneState(state, config);
  const target = phone.commissions.find((c) => c.id === commissionId);
  if (!target) return { ok: false, message: '未找到该委托', state };
  if (target.status !== 'active') {
    return { ok: false, message: '请先接取该委托', state };
  }
  const prog = getCommissionProgress(state, target);
  if (!prog.completed) {
    return { ok: false, message: `尚未达成委托目标（${prog.label}）`, state };
  }

  const updated = phone.commissions.map((c) =>
    c.id === commissionId ? { ...c, status: 'claimed' as const } : c,
  );

  const monitoringExtraHeat =
    target.channel === 'tg' && state.stats.heat >= 50 ? 4 : 0;
  const heatAdd = (target.rewardHeat ?? 0) + monitoringExtraHeat;

  let nextMessages = phone.tgMessages;
  if (target.channel === 'tg') {
    nextMessages = [
      ...phone.tgMessages,
      {
        id: `tg_claim_${state.turn}_${phone.tgMessages.length}`,
        turn: state.turn,
        sender: 'contact',
        senderName: target.issuerName,
        text: `货款 ${formatMoney(target.rewardCash)} 已走暗账打入，记得清聊天记录。`,
        incriminating: true,
      },
    ];
  }

  let next: GameState = {
    ...state,
    cash: state.cash + target.rewardCash,
    stats: {
      ...state.stats,
      reputation: clamp(state.stats.reputation + (target.rewardRep ?? 0), -100, 100),
      heat: clamp(state.stats.heat + heatAdd, 0, 100),
    },
    statsSummary: {
      ...state.statsSummary,
      totalEarned: state.statsSummary.totalEarned + target.rewardCash,
    },
    phoneState: {
      ...phone,
      commissions: updated,
      tgMessages: nextMessages,
    },
  };

  next = appendLog(
    next,
    target.channel === 'tg' ? 'risk' : 'income',
    `【委托结算】完成「${target.title}」，到账 ${formatMoney(target.rewardCash)}${target.rewardRep ? `，声望 +${target.rewardRep}` : ''}${heatAdd ? `，热度 +${heatAdd}` : ''}。`,
  );
  return {
    ok: true,
    message: `结算成功！+${formatMoney(target.rewardCash)}`,
    state: next,
  };
}

/** ④ 通讯录：解析全部 27 名 NPC 的实时位置、好感与状态 */
export interface PhoneContactEntry {
  npc: NpcDef;
  favorability: number;
  favorLabel: string;
  favorColor: string;
  location: LocationDef | null;
  giftedThisTurn: boolean;
  inquiredThisTurn: boolean;
}

export function getNpcCurrentLocation(
  npc: NpcDef,
  config: GameConfigBundle,
  dayPhase: DayPhase,
): LocationDef | null {
  for (const mapId of ['business', 'living'] as const) {
    const mapLocs = config.locations.filter((l) => l.mapId === mapId);
    const sched = resolveScheduledLocationForNpc(npc, mapId, dayPhase, mapLocs);
    if (sched) return sched;
  }
  return config.locations.find((l) => l.npcIds.includes(npc.id)) ?? config.locations[0] ?? null;
}

export function getPhoneContacts(
  state: GameState,
  config: GameConfigBundle,
): PhoneContactEntry[] {
  const phone = ensurePhoneState(state, config);
  const { phase } = getTimeOfDayInfo(state.clockMinutes ?? 510);

  return config.npcs.map((npc) => {
    const fav = getNpcFavorability(state, npc.id);
    const tier = getNpcFavorabilityTier(fav);
    const loc = getNpcCurrentLocation(npc, config, phase);
    return {
      npc,
      favorability: fav,
      favorLabel: tier.label,
      favorColor: tier.color,
      location: loc,
      giftedThisTurn: (phone.contactGiftTurns[npc.id] ?? -1) === state.turn,
      inquiredThisTurn: (phone.contactInquireTurns[npc.id] ?? -1) === state.turn,
    };
  });
}

/** ④ 通讯录：远程送礼（优先消耗茅台/茶叶礼盒，无礼盒可发 ¥300 红包奶茶） */
export function sendContactGift(
  state: GameState,
  config: GameConfigBundle,
  npcId: string,
  giftMode: 'maotai' | 'tea_gift_box' | 'redpacket',
): { ok: boolean; message: string; state: GameState } {
  const phone = ensurePhoneState(state, config);
  const npc = config.npcs.find((n) => n.id === npcId) ?? findExtraShopkeeper(npcId);
  if (!npc) return { ok: false, message: '联系人不存在', state };
  if ((phone.contactGiftTurns[npcId] ?? -1) === state.turn) {
    return { ok: false, message: `本季已给 ${npc.name} 送过礼`, state };
  }

  let next = state;
  let favGain = 5;
  let giftLabel = '奶茶小红包（-¥300）';

  if (giftMode === 'maotai') {
    if (!hasInventoryItem(state, 'maotai')) {
      return { ok: false, message: '背包里没有飞天茅台', state };
    }
    next = removeItemFromInventory(state, 'maotai', 1);
    favGain = 18;
    giftLabel = '飞天茅台 ×1';
  } else if (giftMode === 'tea_gift_box') {
    if (!hasInventoryItem(state, 'tea_gift_box')) {
      return { ok: false, message: '背包里没有茶叶礼盒', state };
    }
    next = removeItemFromInventory(state, 'tea_gift_box', 1);
    favGain = 9;
    giftLabel = '茶叶礼盒 ×1';
  } else {
    if (state.cash < 300) {
      return { ok: false, message: '现金不足 ¥300', state };
    }
    next = { ...state, cash: state.cash - 300 };
  }

  const nextFav = clamp(getNpcFavorability(next, npcId) + favGain, 0, 100);
  next = {
    ...next,
    npcFavorability: {
      ...(next.npcFavorability ?? {}),
      [npcId]: nextFav,
    },
    phoneState: {
      ...phone,
      contactGiftTurns: {
        ...phone.contactGiftTurns,
        [npcId]: state.turn,
      },
    },
  };
  next = appendLog(
    next,
    'info',
    `【通讯录送礼】给 ${npc.name} 送去${giftLabel}，好感度 +${favGain}（当前 ${nextFav}）。`,
  );
  return {
    ok: true,
    message: `已向 ${npc.name} 送出${giftLabel}，好感 +${favGain}`,
    state: next,
  };
}

/** ④ 通讯录：发消息打听近况/风口/地段情报 */
export function inquireContact(
  state: GameState,
  config: GameConfigBundle,
  npcId: string,
): { ok: boolean; message: string; intel: string; state: GameState } {
  const phone = ensurePhoneState(state, config);
  const npc = config.npcs.find((n) => n.id === npcId) ?? findExtraShopkeeper(npcId);
  if (!npc) return { ok: false, message: '联系人不存在', intel: '', state };
  if ((phone.contactInquireTurns[npcId] ?? -1) === state.turn) {
    return { ok: false, message: `本季已向 ${npc.name} 打听过消息`, intel: '', state };
  }

  const { phase } = getTimeOfDayInfo(state.clockMinutes ?? 510);
  const loc = getNpcCurrentLocation(npc, config, phase);
  const activeTrend = state.activeTrends[0]
    ? config.trends.find((t) => t.id === state.activeTrends[0].trendId)
    : undefined;
  const fav = getNpcFavorability(state, npcId);
  const nextFav = clamp(fav + 2, 0, 100);

  const intel =
    npc.faction === 'official'
      ? `${npc.name}回复：「眼下全城热度 ${state.stats.heat}（${getHeatTier(state.stats.heat).label}），我这会儿在${loc?.name ?? '街区'}值守，有正经事过来聊。」`
      : npc.faction === 'underground' || npc.faction === 'gray'
        ? `${npc.name}发来语音：「风口在【${activeTrend?.name ?? '夜间新消费'}】那边，我现在在${loc?.name ?? '老地方'}，要走捷径记得藏好聊天记录。」`
        : `${npc.name}回消息：「我这会儿在${loc?.name ?? '商圈'}呢！听说【${activeTrend?.name ?? '本地生意'}】最近很火，有空过来坐坐。」`;

  let next: GameState = {
    ...state,
    npcFavorability: {
      ...(state.npcFavorability ?? {}),
      [npcId]: nextFav,
    },
    phoneState: {
      ...phone,
      contactInquireTurns: {
        ...phone.contactInquireTurns,
        [npcId]: state.turn,
      },
    },
  };
  next = appendLog(next, 'info', `【通讯录打听】${intel}`);
  return { ok: true, message: `已打听 ${npc.name} 的近况（好感 +2）`, intel, state: next };
}

/** ⑤ 隐藏 TG：证据条数与高热度监控风险评估 */
export function getTgEvidenceCount(phone: PhoneState): number {
  return phone.tgMessages.filter((m) => m.incriminating).length;
}

export function getTgMonitoringStatus(
  state: GameState,
  phone: PhoneState,
): {
  level: 'low' | 'elevated' | 'critical';
  label: string;
  evidenceCount: number;
  monitored: boolean;
} {
  const evidenceCount = getTgEvidenceCount(phone);
  const heat = state.stats.heat;
  if (heat >= 65 || (heat >= 45 && evidenceCount >= 3)) {
    return {
      level: 'critical',
      label: '高危监控：网安已盯上暗网信道，未销毁记录将成实锤证据！',
      evidenceCount,
      monitored: true,
    };
  }
  if (heat >= 40 || evidenceCount >= 2) {
    return {
      level: 'elevated',
      label: '中度风险：当前热度偏高，建议交易后立即销毁聊天记录。',
      evidenceCount,
      monitored: true,
    };
  }
  return {
    level: 'low',
    label: '信道加密正常（低热度），仍建议定期清痕。',
    evidenceCount,
    monitored: false,
  };
}

export function unlockHiddenTg(
  state: GameState,
  config: GameConfigBundle,
  method: 'long_press' | 'passcode',
  passcode?: string,
): { ok: boolean; message: string; state: GameState } {
  if (
    method === 'passcode' &&
    !TG_SECRET_PASSCODES.includes((passcode ?? '').trim() as (typeof TG_SECRET_PASSCODES)[number])
  ) {
    return { ok: false, message: '暗号无效', state };
  }
  const phone = ensurePhoneState(state, config);
  return {
    ok: true,
    message: method === 'long_press' ? '长按触发暗门，已进入加密 TG' : '暗号验证通过，已进入加密 TG',
    state: {
      ...state,
      phoneState: {
        ...phone,
        tgUnlocked: true,
      },
    },
  };
}

/** ⑤ TG 黑市道具购买（次日暗线送达 + 留存证据记录 + 热度风险） */
export function buyTgBlackMarketItem(
  state: GameState,
  config: GameConfigBundle,
  itemId: string,
): { ok: boolean; message: string; state: GameState } {
  const phone = ensurePhoneState(state, config);
  const idx = phone.tgBlackMarketItems.findIndex((i) => i.itemId === itemId);
  if (idx < 0) return { ok: false, message: '黑市货架暂无该物', state };
  const listing = phone.tgBlackMarketItems[idx];
  const def = config.items.find((i) => i.id === itemId);
  if (!def) return { ok: false, message: '未知道具', state };
  if (listing.stock <= 0) return { ok: false, message: '本季黑市库存已出清', state };
  if (!def.stackable && (hasInventoryItem(state, itemId) || phone.pendingDeliveries.some((d) => d.itemId === itemId))) {
    return { ok: false, message: `你已持有或已订购「${def.name}」`, state };
  }
  if (state.cash < listing.price) {
    return { ok: false, message: `现金不足（需 ${formatMoney(listing.price)}）`, state };
  }

  const extraHeat = state.stats.heat >= 50 ? 6 : 3;
  const nextItems = phone.tgBlackMarketItems.map((entry, i) =>
    i === idx ? { ...entry, stock: entry.stock - 1 } : entry,
  );
  const delivery: PendingPhoneDelivery = {
    id: `tg_bm_${phone.day}_${phone.pendingDeliveries.length}_${itemId}`,
    itemId,
    qty: 1,
    deliverOnDay: phone.day + 1,
    source: 'tg_blackmarket',
    orderedPrice: listing.price,
  };
  const chatMsg: TgChatMessage = {
    id: `tg_buy_${state.turn}_${phone.tgMessages.length}`,
    turn: state.turn,
    sender: 'contact',
    senderName: '暗市货头',
    text: `已收 ${formatMoney(listing.price)}，【${def.name}】明晚放老地方储物柜。`,
    incriminating: true,
  };

  let next: GameState = {
    ...state,
    cash: state.cash - listing.price,
    stats: {
      ...state.stats,
      heat: clamp(state.stats.heat + extraHeat, 0, 100),
    },
    phoneState: {
      ...phone,
      tgBlackMarketItems: nextItems,
      pendingDeliveries: [...phone.pendingDeliveries, delivery],
      tgMessages: [...phone.tgMessages, chatMsg],
    },
  };
  next = appendLog(
    next,
    'risk',
    `【TG黑市】暗购 ${def.icon}${def.name}（-${formatMoney(listing.price)}，热度 +${extraHeat}），已留存交易聊天记录。`,
  );
  return {
    ok: true,
    message: `黑市下单成功（次日暗线送达，热度 +${extraHeat}，注意清痕）`,
    state: next,
  };
}

/** ⑤ TG 黑灰招募与暗账结算 */
export function runTgRecruitOrSettle(
  state: GameState,
  config: GameConfigBundle,
  mode: 'recruit_scapegoat' | 'gray_settle',
): { ok: boolean; message: string; state: GameState } {
  const phone = ensurePhoneState(state, config);
  if (phone.tgRecruitTurn === state.turn) {
    return { ok: false, message: '本季已走过一笔暗线招募/结算，下季再联系防暴露', state };
  }

  const monitorExtraHeat = state.stats.heat >= 50 ? 5 : 0;

  if (mode === 'recruit_scapegoat') {
    const cost = 15000;
    if (state.cash < cost) {
      return { ok: false, message: `招募顶缸人手需准备 ${formatMoney(cost)}`, state };
    }
    const heatAdd = 4 + monitorExtraHeat;
    const msg: TgChatMessage = {
      id: `tg_rec_${state.turn}_${phone.tgMessages.length}`,
      turn: state.turn,
      sender: 'contact',
      senderName: '刀疤强·暗线',
      text: `顶罪马仔已签暗契（定金 ${formatMoney(cost)}），出事替你扛一轮。`,
      incriminating: true,
    };
    let next: GameState = {
      ...state,
      cash: state.cash - cost,
      scapegoats: state.scapegoats + 1,
      stats: { ...state.stats, heat: clamp(state.stats.heat + heatAdd, 0, 100) },
      phoneState: {
        ...phone,
        tgRecruitTurn: state.turn,
        tgMessages: [...phone.tgMessages, msg],
      },
    };
    next = appendLog(
      next,
      'risk',
      `【TG黑灰招募】私下招募 1 名替罪人手（-${formatMoney(cost)}，热度 +${heatAdd}）。`,
    );
    return { ok: true, message: `已招募替罪人手 +1（热度 +${heatAdd}）`, state: next };
  }

  // gray_settle: 灰黑暗账速结（需要至少 1 个灰/黑产业，或按抽象通道小额分润）
  const darkBizCount = state.businesses.filter(
    (b) => b.category === 'gray' || b.category === 'illegal',
  ).length;
  const payout = darkBizCount > 0 ? 6000 + darkBizCount * 3500 : 4500;
  const heatAdd = 6 + monitorExtraHeat;
  const msg: TgChatMessage = {
    id: `tg_settle_${state.turn}_${phone.tgMessages.length}`,
    turn: state.turn,
    sender: 'contact',
    senderName: '地下账房',
    text: `灰账抽成 ${formatMoney(payout)} 已拆分结算完毕，切勿长期保留对话。`,
    incriminating: true,
  };
  let next: GameState = {
    ...state,
    cash: state.cash + payout,
    stats: { ...state.stats, heat: clamp(state.stats.heat + heatAdd, 0, 100) },
    statsSummary: {
      ...state.statsSummary,
      totalEarned: state.statsSummary.totalEarned + payout,
    },
    phoneState: {
      ...phone,
      tgRecruitTurn: state.turn,
      tgMessages: [...phone.tgMessages, msg],
    },
  };
  next = appendLog(
    next,
    'risk',
    `【TG暗账结算】黑灰渠道拆账入袋 +${formatMoney(payout)}（热度 +${heatAdd}，聊天已留痕）。`,
  );
  return { ok: true, message: `暗账结算 +${formatMoney(payout)}（热度 +${heatAdd}）`, state: next };
}

/** ⑤ TG 地下情报：付费买严打风声/风口内幕，降压或提前规避风险 */
export function buyTgUndergroundIntel(
  state: GameState,
  config: GameConfigBundle,
): { ok: boolean; message: string; state: GameState } {
  const phone = ensurePhoneState(state, config);
  if (phone.tgIntelTurn === state.turn) {
    return { ok: false, message: '本季地下情报已买过，下季再刷新', state };
  }
  const fee = 1800;
  if (state.cash < fee) {
    return { ok: false, message: `购买地下情报需 ${formatMoney(fee)}`, state };
  }
  const activeTrend = state.activeTrends[0]
    ? config.trends.find((t) => t.id === state.activeTrends[0].trendId)
    : undefined;
  const heatDrop = state.stats.heat >= 25 ? -5 : -2;
  const msg: TgChatMessage = {
    id: `tg_intel_${state.turn}_${phone.tgMessages.length}`,
    turn: state.turn,
    sender: 'contact',
    senderName: '耳钉哥·加密号',
    text: `内线消息：片区下轮临检避开正午时段；【${activeTrend?.name ?? '新风口'}】仍有 ${state.activeTrends[0]?.remainingQuarters ?? 1} 季窗口期。已帮你压下部分风声（热度 ${heatDrop}）。`,
    incriminating: true,
  };

  let next: GameState = {
    ...state,
    cash: state.cash - fee,
    stats: {
      ...state.stats,
      heat: clamp(state.stats.heat + heatDrop, 0, 100),
    },
    phoneState: {
      ...phone,
      tgIntelTurn: state.turn,
      tgMessages: [...phone.tgMessages, msg],
    },
  };
  next = applyStressDelta(next, config, -3);
  next = appendLog(
    next,
    'info',
    `【TG地下情报】花费 ${formatMoney(fee)} 买到片区风声与风口情报（热度 ${heatDrop}，压力 -3）。`,
  );
  return { ok: true, message: `已购入地下情报（热度 ${heatDrop}，压力 -3）`, state: next };
}

/** ⑤ TG 删除/销毁聊天记录：清除全部可作证据的记录 */
export function clearTgChatHistory(
  state: GameState,
  config: GameConfigBundle,
): { ok: boolean; clearedCount: number; message: string; state: GameState } {
  const phone = ensurePhoneState(state, config);
  const clearedCount = getTgEvidenceCount(phone);
  const heatRelief = clearedCount > 0 && state.stats.heat >= 30 ? -2 : 0;

  let next: GameState = {
    ...state,
    stats: {
      ...state.stats,
      heat: clamp(state.stats.heat + heatRelief, 0, 100),
    },
    phoneState: {
      ...phone,
      tgMessages: [
        {
          id: `tg_wiped_${state.turn}_${Date.now()}`,
          turn: state.turn,
          sender: 'system',
          senderName: '端到端加密通道',
          text:
            clearedCount > 0
              ? `已双向焚毁 ${clearedCount} 条涉敏记录，当前留存证据：0 条。`
              : '聊天记录已清空，当前留存证据：0 条。',
          incriminating: false,
        },
      ],
    },
  };
  if (clearedCount > 0) {
    next = appendLog(
      next,
      'info',
      `【TG清痕】已销毁 ${clearedCount} 条暗网聊天记录，消除潜在取证风险${heatRelief ? `（热度 ${heatRelief}）` : ''}。`,
    );
  }
  return {
    ok: true,
    clearedCount,
    message: clearedCount > 0 ? `已焚毁 ${clearedCount} 条涉敏记录` : '当前无可销毁记录',
    state: next,
  };
}

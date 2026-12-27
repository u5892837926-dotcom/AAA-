import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { BusinessInstance, EndingDef, EventDef, GameConfigBundle, GameState } from '../types/game';
import { createNewGame, startNextQuarter } from './gameLoop';
import { checkMidgameEnding } from './endingEngine';
import { isEventEligible, resolveEventChoice } from './eventEngine';
import { settleBusinessesForQuarter } from './businessEngine';
import { createRng } from './rng';
import {
  BLACK_TECH_ENDING_IDS,
  BLACK_TECH_EVENT_IDS,
  BLACK_TECH_FLAGS,
  ZHOU_TALK_LINES,
  applyBlackTechZhouIntervention,
  getZhouBranch,
  zhouTalkLine,
} from './blackTechEngine';
import { recordRouteIncome, markRouteExit, isRouteExitSettled } from './routeLedger';

function loadConfig(): GameConfigBundle {
  const dir = path.resolve(process.cwd(), 'public/data');
  const read = (name: string) => JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), 'utf8'));
  return {
    origins: read('origins'),
    talents: read('talents'),
    skills: read('skills'),
    routes: read('routes'),
    trends: read('trends'),
    npcs: read('npcs'),
    events: read('events'),
    endings: read('endings'),
    locations: read('locations'),
    parttime: read('parttime'),
    stress: read('stress'),
    items: read('items'),
    careers: read('careers'),
    roads: { business: read('roads_business'), living: read('roads_living') },
    interiors: read('interiors'),
    clock: read('clock'),
  };
}

const config = loadConfig();
const endingById = (id: string) => config.endings.find((e) => e.id === id) as EndingDef;
const eventById = (id: string) => config.events.find((e) => e.id === id) as EventDef;

function blackTechBiz(routeId = 'black_tech_ops'): BusinessInstance {
  return {
    instanceId: 'biz_bt_1',
    routeId,
    name: '暗网技术黑产接单',
    category: routeId === 'black_tech_ops' ? 'illegal' : 'illegal',
    level: 1,
    branches: 1,
    staffCount: 0,
    eliteStaffCount: 0,
    loyalty: 60,
    moleRisk: 20,
    wordOfMouth: 50,
    valuation: 60000,
    launderedAmount: 0,
    lastQuarterRevenue: 0,
    lastQuarterCost: 0,
    lastQuarterNet: 0,
    suspendedQuarters: 0,
  };
}

interface Opts {
  income?: number;
  quarters?: number;
  exitTurn?: number;
  lastIncomeTurn?: number;
  heat?: number;
  turn?: number;
  cash?: number;
  favor?: number;
  flags?: string[];
  businesses?: BusinessInstance[];
  routeId?: string;
}

/** 构造一个处在 black_tech_ops 路线上的状态（默认：累计 15 万、经营 3 季） */
function btState(opts: Opts = {}): GameState {
  const {
    income = 150000,
    quarters = 3,
    exitTurn,
    lastIncomeTurn,
    heat = 30,
    turn = 4,
    cash = 100000,
    favor = 50,
    flags = [],
    routeId = 'black_tech_ops',
  } = opts;
  const base = createNewGame(config, 'urban_village_youth', [], 'normal', 42);
  const businesses = opts.businesses ?? [blackTechBiz(routeId)];
  return {
    ...base,
    phase: 'action',
    turn,
    cash,
    businesses,
    flags,
    routeLedger: {
      black_tech_ops: {
        income,
        quarters,
        ...(exitTurn !== undefined ? { exitTurn } : {}),
        ...(lastIncomeTurn !== undefined ? { lastIncomeTurn } : {}),
      },
    },
    npcFavorability: { district_cop: favor },
    stats: { ...base.stats, heat, stress: 30, stamina: 80, energy: 3 },
  };
}

function eventState(eventId: string, opts: Opts = {}): GameState {
  return { ...btState({ turn: 5, ...opts }), phase: 'event', currentEventId: eventId };
}

describe('black_tech_ops 三变体结局 · 配置', () => {
  it('三个变体进入 endings 配置，优先级 101 / 84 / 80，均在中途结局判定', () => {
    const caught = endingById(BLACK_TECH_ENDING_IDS.caught);
    const walk = endingById(BLACK_TECH_ENDING_IDS.walkAway);
    const trapped = endingById(BLACK_TECH_ENDING_IDS.trapped);
    expect(caught).toMatchObject({ title: '门被敲响的早上', tier: 'bad', triggerType: 'midgame' });
    expect(walk).toMatchObject({ title: '收手的人', tier: 'good', triggerType: 'midgame' });
    expect(trapped).toMatchObject({ title: '收不了手', triggerType: 'midgame' });
    expect([caught.condition.priority, walk.condition.priority, trapped.condition.priority]).toEqual([
      101, 84, 80,
    ]);
  });

  it('结局正文带落点句，正文长度在 150~260 字之间', () => {
    const expectTail: Record<string, string> = {
      [BLACK_TECH_ENDING_IDS.caught]: '那笔钱，最后变成了罚单上的一行字。',
      [BLACK_TECH_ENDING_IDS.walkAway]: '收手不是不欠了，是终于肯一笔一笔还。',
      [BLACK_TECH_ENDING_IDS.trapped]: '赚得越多，能回去的路越窄。',
    };
    for (const [id, tail] of Object.entries(expectTail)) {
      const ending = endingById(id);
      expect(ending.epilogue.endsWith(tail), id).toBe(true);
      const body = ending.epilogue.split('\n\n')[0];
      const len = Array.from(body).length;
      expect(len, id).toBeGreaterThanOrEqual(150);
      expect(len, id).toBeLessThanOrEqual(260);
    }
  });

  it('命中顺序：东窗事发 101 排在最前，压过通用锒铛入狱 100', () => {
    const midgame = config.endings
      .filter((e) => e.triggerType === 'midgame')
      .sort((a, b) => (b.condition.priority ?? 0) - (a.condition.priority ?? 0))
      .slice(0, 2)
      .map((e) => e.id);
    expect(midgame).toEqual([BLACK_TECH_ENDING_IDS.caught, 'ending_arrested']);
  });
});

describe('black_tech_ops · 东窗事发（priority 101）', () => {
  it('累计 ≥ ¥150,000 且热度 ≥ 100：替换通用锒铛入狱', () => {
    const s = btState({ heat: 100 });
    expect(checkMidgameEnding(s, config)?.id).toBe(BLACK_TECH_ENDING_IDS.caught);
  });

  it('没有黑产累计收益时仍走通用锒铛入狱', () => {
    const s = btState({ income: 120000, heat: 100 });
    expect(checkMidgameEnding(s, config)?.id).toBe('ending_arrested');
    const plain = { ...createNewGame(config, 'urban_village_youth', [], 'normal', 7), stats: { ...btState().stats, heat: 100 } };
    expect(checkMidgameEnding(plain, config)?.id).toBe('ending_arrested');
  });

  it('热度 80–99：老周好感 < 40 或老周线选 D 才东窗事发', () => {
    expect(checkMidgameEnding(btState({ heat: 80, favor: 39 }), config)?.id).toBe(
      BLACK_TECH_ENDING_IDS.caught,
    );
    expect(checkMidgameEnding(btState({ heat: 85, flags: ['zhou_branch_d'], favor: 80 }), config)?.id).toBe(
      BLACK_TECH_ENDING_IDS.caught,
    );
    // 好感 40 以上、没走对抗：热度 85 不东窗事发，也不够越陷越深（经营不足 5 季）
    expect(checkMidgameEnding(btState({ heat: 85, favor: 50 }), config)).toBeNull();
    expect(checkMidgameEnding(btState({ heat: 79, favor: 20 }), config)).toBeNull();
  });

  it('选了收手窗口的「最后一单」：热度 ≥ 85 直接东窗事发', () => {
    const s = btState({ heat: 85, favor: 70, flags: [BLACK_TECH_FLAGS.lastOrder] });
    expect(checkMidgameEnding(s, config)?.id).toBe(BLACK_TECH_ENDING_IDS.caught);
    expect(
      checkMidgameEnding(btState({ heat: 84, favor: 70, flags: [BLACK_TECH_FLAGS.lastOrder] }), config),
    ).toBeNull();
  });

  it('老周线选 B（睁一只眼）只抵一次：约谈过后再上 85 直接东窗事发', () => {
    const second = btState({
      heat: 85,
      favor: 70,
      flags: ['zhou_branch_b', BLACK_TECH_FLAGS.zhouTalked],
    });
    expect(checkMidgameEnding(second, config)?.id).toBe(BLACK_TECH_ENDING_IDS.caught);
    // 还没约谈过的时候由巷口约谈接管（先降温，不直接结局）
    const first = btState({ heat: 85, favor: 70, flags: ['zhou_branch_b'] });
    const res = applyBlackTechZhouIntervention(first);
    expect(res.intervened).toBe(true);
    expect(res.state.stats.heat).toBe(70);
  });
});

describe('black_tech_ops · 全身而退（priority 84）', () => {
  const walked = (over: Partial<Opts> = {}) =>
    btState({
      businesses: [],
      income: 160000,
      quarters: 3,
      exitTurn: 3,
      lastIncomeTurn: 3,
      turn: 5,
      heat: 40,
      favor: 50,
      cash: 300000,
      flags: [BLACK_TECH_FLAGS.exit],
      ...over,
    });

  it('已收手满 1 季未再接单、热度 ≤ 45、老周好感 ≥ 45、净资产 ≥ ¥250,000 → 收手的人', () => {
    const s = walked();
    const net = s.cash;
    expect(net).toBeGreaterThanOrEqual(250000);
    expect(checkMidgameEnding(s, config)?.id).toBe(BLACK_TECH_ENDING_IDS.walkAway);
  });

  it('老周线选 A / C 时，好感不到 45 也能全身而退', () => {
    expect(checkMidgameEnding(walked({ favor: 30, flags: ['black_tech_exit', 'zhou_branch_a'] }), config)?.id).toBe(
      BLACK_TECH_ENDING_IDS.walkAway,
    );
    expect(checkMidgameEnding(walked({ favor: 30, flags: ['black_tech_exit', 'zhou_branch_c'] }), config)?.id).toBe(
      BLACK_TECH_ENDING_IDS.walkAway,
    );
    expect(checkMidgameEnding(walked({ favor: 44 }), config)).toBeNull();
    expect(checkMidgameEnding(walked({ favor: 45 }), config)?.id).toBe(BLACK_TECH_ENDING_IDS.walkAway);
  });

  it('任一门槛不满足都不成立：热度 / 净资产 / 季度数 / 未满 1 季 / 又接单 / 升级', () => {
    expect(checkMidgameEnding(walked({ heat: 46 }), config)).toBeNull();
    expect(checkMidgameEnding(walked({ cash: 249999 }), config)).toBeNull();
    expect(checkMidgameEnding(walked({ quarters: 2 }), config)).toBeNull();
    expect(checkMidgameEnding(walked({ turn: 4, exitTurn: 4 }), config)).toBeNull(); // 未满 1 季
    expect(checkMidgameEnding(walked({ lastIncomeTurn: 4 }), config)).toBeNull(); // 收手后又接单
    expect(checkMidgameEnding(walked({ income: 149999 }), config)).toBeNull();
    expect(
      checkMidgameEnding(walked({ businesses: [blackTechBiz('scam_syndicate')] }), config),
    ).toBeNull();
  });

  it('最后一单后再收手：净资产门槛提到 ¥350,000', () => {
    const flags = [BLACK_TECH_FLAGS.exit, BLACK_TECH_FLAGS.lastOrder];
    expect(checkMidgameEnding(walked({ flags, cash: 300000 }), config)).toBeNull();
    expect(checkMidgameEnding(walked({ flags, cash: 350000 }), config)?.id).toBe(
      BLACK_TECH_ENDING_IDS.walkAway,
    );
  });

  it('东窗事发优先于全身而退（互斥条件错开，但同场命中时 101 先走）', () => {
    const s = walked({ heat: 100, flags: ['black_tech_exit'] });
    // 收手后热度爆表但已无在营产业：全身而退要求 ≤ 45，不成立；东窗事发只认累计收益
    expect(checkMidgameEnding(s, config)?.id).toBe(BLACK_TECH_ENDING_IDS.caught);
  });
});

describe('black_tech_ops · 越陷越深（priority 80）', () => {
  const deep = (over: Partial<Opts> = {}) =>
    btState({ income: 820000, quarters: 5, turn: 8, heat: 70, favor: 55, ...over });

  it('累计 ≥ ¥800,000、经营 ≥ 5 季、第 8 季起、热度 55–89、未收手、未升级 → 收不了手', () => {
    expect(checkMidgameEnding(deep(), config)?.id).toBe(BLACK_TECH_ENDING_IDS.trapped);
    expect(checkMidgameEnding(deep({ heat: 55 }), config)?.id).toBe(BLACK_TECH_ENDING_IDS.trapped);
    expect(checkMidgameEnding(deep({ heat: 89 }), config)?.id).toBe(BLACK_TECH_ENDING_IDS.trapped);
  });

  it('任一门槛不满足都不成立', () => {
    expect(checkMidgameEnding(deep({ income: 799999 }), config)).toBeNull();
    expect(checkMidgameEnding(deep({ quarters: 4 }), config)).toBeNull();
    expect(checkMidgameEnding(deep({ turn: 7 }), config)).toBeNull();
    expect(checkMidgameEnding(deep({ heat: 54 }), config)).toBeNull();
    expect(checkMidgameEnding(deep({ heat: 90 }), config)).toBeNull();
    expect(
      checkMidgameEnding(deep({ flags: [BLACK_TECH_FLAGS.exit], exitTurn: 7, lastIncomeTurn: 7 }), config),
    ).toBeNull();
    expect(checkMidgameEnding(deep({ routeId: 'scam_syndicate' }), config)).toBeNull();
  });
});

describe('预警节点 · 事件配置与触发条件', () => {
  it('3 个预警节点进入事件池：风声冷却 2 季、熟人提醒冷却 1 季、收手窗口仅一次', () => {
    const wind = eventById(BLACK_TECH_EVENT_IDS.wind);
    const reminder = eventById(BLACK_TECH_EVENT_IDS.reminder);
    const windowEvt = eventById(BLACK_TECH_EVENT_IDS.exitWindow);
    expect(wind).toMatchObject({ title: '风声', repeatable: true, cooldownQuarters: 2 });
    expect(reminder).toMatchObject({ title: '熟人提醒', repeatable: true, cooldownQuarters: 1 });
    expect(windowEvt).toMatchObject({ title: '收手窗口', repeatable: false });
    expect(wind.description).toContain('通报里那个界面，跟你做的东西长得挺像。');
    expect(wind.description).toContain('最近所里在整理材料。你别挑这个时候往前凑。');
    expect(reminder.description).toContain('明晚街面上要查。你的摊子，早点收。');
    expect(reminder.description).toContain('前两天有两个生面孔在楼下打听你，问得挺细。');
    expect(windowEvt.description).toContain('现在收，还来得及。我陪你去把话说清楚。');
    expect(windowEvt.description).toContain('街口那间铺面空出来了。你要盘，我帮你压价。');
  });

  it('风声：路线内第 2–3 季，且热度 ≥ 40 或反诈通报后 1 季内', () => {
    const wind = eventById(BLACK_TECH_EVENT_IDS.wind);
    expect(isEventEligible(btState({ quarters: 2, heat: 40 }), wind)).toBe(true);
    expect(isEventEligible(btState({ quarters: 3, heat: 39 }), wind)).toBe(false);
    expect(isEventEligible(btState({ quarters: 1, heat: 90 }), wind)).toBe(false);
    expect(isEventEligible(btState({ quarters: 4, heat: 90 }), wind)).toBe(false);
    const newsRecent = {
      ...btState({ quarters: 2, heat: 10, turn: 5 }),
      eventHistory: { evt_black_tech_news_hit: 4 },
    };
    expect(isEventEligible(newsRecent, wind)).toBe(true);
    const newsOld = {
      ...btState({ quarters: 2, heat: 10, turn: 6 }),
      eventHistory: { evt_black_tech_news_hit: 4 },
    };
    expect(isEventEligible(newsOld, wind)).toBe(false);
  });

  it('熟人提醒：第 3 季起热度 ≥ 60 / 累计 ≥ ¥200,000 / 老周线节点 4 已触发 / 清理过一次提前 1 季', () => {
    const reminder = eventById(BLACK_TECH_EVENT_IDS.reminder);
    expect(isEventEligible(btState({ quarters: 3, heat: 60, income: 100000 }), reminder)).toBe(true);
    expect(isEventEligible(btState({ quarters: 3, heat: 10, income: 200000 }), reminder)).toBe(true);
    expect(isEventEligible(btState({ quarters: 1, heat: 10, income: 10000, flags: ['zhou_node4_reminder'] }), reminder)).toBe(true);
    expect(isEventEligible(btState({ quarters: 2, heat: 10, income: 10000, flags: ['black_tech_clean_once'] }), reminder)).toBe(true);
    expect(isEventEligible(btState({ quarters: 2, heat: 80, income: 500000 }), reminder)).toBe(false);
    expect(isEventEligible(btState({ quarters: 3, heat: 59, income: 199999 }), reminder)).toBe(false);
    // 冷却 1 季
    const justHappened = { ...btState({ quarters: 3, heat: 70, turn: 4 }), eventHistory: { evt_black_tech_reminder: 4 } };
    expect(isEventEligible(justHappened, reminder)).toBe(false);
    expect(isEventEligible({ ...justHappened, turn: 5 }, reminder)).toBe(true);
  });

  it('收手窗口：累计 ≥ ¥300,000 且（热度 ≥ 70 或经营满 4 季）；老周好感 ≤ 29 或选 D 不再出现', () => {
    const windowEvt = eventById(BLACK_TECH_EVENT_IDS.exitWindow);
    expect(isEventEligible(btState({ income: 320000, quarters: 4, heat: 30, favor: 40 }), windowEvt)).toBe(true);
    expect(isEventEligible(btState({ income: 320000, quarters: 2, heat: 70, favor: 40 }), windowEvt)).toBe(true);
    expect(isEventEligible(btState({ income: 299999, quarters: 5, heat: 90, favor: 40 }), windowEvt)).toBe(false);
    expect(isEventEligible(btState({ income: 320000, quarters: 4, heat: 30, favor: 29 }), windowEvt)).toBe(false);
    expect(isEventEligible(btState({ income: 320000, quarters: 2, heat: 30, favor: 40 }), windowEvt)).toBe(false);
    expect(
      isEventEligible(btState({ income: 320000, quarters: 4, heat: 30, favor: 80, flags: ['zhou_branch_d'] }), windowEvt),
    ).toBe(false);
  });

  it('现有两个黑产事件的「收手」选项已挂上 black_tech_exit 与路线退出标记', () => {
    const betrayal = eventById('evt_black_tech_client_betrayal');
    const news = eventById('evt_black_tech_news_hit');
    const goLegit = betrayal.choices.find((c) => c.id === 'go_legit')!;
    const wipe = news.choices.find((c) => c.id === 'wipe_and_refund')!;
    expect(goLegit.outcome).toMatchObject({ setFlags: ['black_tech_exit'], markRouteExit: 'black_tech_ops' });
    expect(wipe.outcome).toMatchObject({ setFlags: ['black_tech_exit'], markRouteExit: 'black_tech_ops' });
  });
});

describe('预警节点 · 选项后果', () => {
  it('风声 ① 停工半个月：-¥10,000、热度 -5、压力 +4、下一季营收 ×0.7', () => {
    const s = eventState(BLACK_TECH_EVENT_IDS.wind, { heat: 50, cash: 50000 });
    const res = resolveEventChoice(s, config, 'pause_and_close', createRng(1));
    expect(res.ok).toBe(true);
    expect(res.state.cash - s.cash).toBe(-10000);
    expect(res.state.stats.heat - s.stats.heat).toBe(-5);
    expect(res.state.routeModifiers).toContainEqual({ routeId: 'black_tech_ops', quarters: 1, multiplier: 0.7 });
  });

  it('风声 ② 退尾款：-¥800~¥3,000、热度 -3、压力 +4、标记 black_tech_clean_once', () => {
    for (const seed of [1, 2, 3, 9]) {
      const s = eventState(BLACK_TECH_EVENT_IDS.wind, { heat: 50, cash: 50000 });
      const res = resolveEventChoice(s, config, 'refund_last_order', createRng(seed));
      expect(res.ok).toBe(true);
      const delta = res.state.cash - s.cash;
      expect(delta).toBeGreaterThanOrEqual(-3000);
      expect(delta).toBeLessThanOrEqual(-800);
      expect(res.state.stats.heat).toBe(47);
      expect(res.state.flags).toContain('black_tech_clean_once');
    }
  });

  it('风声 ③ 照常接单：+¥1,600~¥9,000、热度 +2~3，并计入累计黑产收益（金额一致）', () => {
    for (const seed of [1, 2, 3, 9]) {
      const s = eventState(BLACK_TECH_EVENT_IDS.wind, { heat: 50, cash: 50000, income: 100000 });
      const res = resolveEventChoice(s, config, 'business_as_usual', createRng(seed));
      expect(res.ok).toBe(true);
      const delta = res.state.cash - s.cash;
      expect(delta).toBeGreaterThanOrEqual(1600);
      expect(delta).toBeLessThanOrEqual(9000);
      expect(res.state.routeLedger!.black_tech_ops.income - 100000).toBe(delta);
      expect(res.state.stats.heat - s.stats.heat).toBeGreaterThanOrEqual(2);
      expect(res.state.stats.heat - s.stats.heat).toBeLessThanOrEqual(3);
    }
  });

  it('熟人提醒 ① 听劝停工一季：热度 -8、老周 +3、陈姐 +2、本季营收 ×0', () => {
    const s = eventState(BLACK_TECH_EVENT_IDS.reminder, { heat: 65, favor: 40 });
    const res = resolveEventChoice(s, config, 'listen_and_pause', createRng(2));
    expect(res.ok).toBe(true);
    expect(res.state.stats.heat).toBe(57);
    expect(res.state.npcFavorability!.district_cop).toBe(43);
    expect(res.state.npcFavorability!.landlord).toBe(22);
    expect(res.state.routeModifiers).toContainEqual({ routeId: 'black_tech_ops', quarters: 1, multiplier: 0 });
  });

  it('熟人提醒 ② 单子减量：热度 -3、本季营收 ×0.5；③ 不当回事：热度 +2、老周 -2、陈姐 -2', () => {
    const s = eventState(BLACK_TECH_EVENT_IDS.reminder, { heat: 65, favor: 40 });
    const half = resolveEventChoice(s, config, 'half_pace', createRng(2));
    expect(half.state.stats.heat).toBe(62);
    expect(half.state.routeModifiers).toContainEqual({ routeId: 'black_tech_ops', quarters: 1, multiplier: 0.5 });
    const ignore = resolveEventChoice(s, config, 'ignore_reminder', createRng(2));
    expect(ignore.state.stats.heat).toBe(67);
    expect(ignore.state.npcFavorability!.district_cop).toBe(38);
    expect(ignore.state.npcFavorability!.landlord).toBe(18);
  });

  it('收手窗口 ① 收手转正规外包：一次性支出、热度 -25、black_tech_exit、解锁正规外包工作室、记录退出回合', () => {
    const s = eventState(BLACK_TECH_EVENT_IDS.exitWindow, { heat: 80, cash: 100000, turn: 6 });
    const res = resolveEventChoice(s, config, 'take_exit', createRng(3));
    expect(res.ok).toBe(true);
    const spent = s.cash - res.state.cash;
    expect(spent).toBeGreaterThanOrEqual(15000);
    expect(spent).toBeLessThanOrEqual(40000);
    expect(res.state.stats.heat).toBe(55);
    expect(res.state.flags).toEqual(
      expect.arrayContaining(['black_tech_exit', 'legit_outsourcing_studio']),
    );
    expect(res.state.routeLedger!.black_tech_ops.exitTurn).toBe(6);
    expect(isRouteExitSettled({ ...res.state, turn: 7 }, 'black_tech_ops', 1)).toBe(true);
    // 现金不够 ¥40,000 时选不了
    const poor = eventState(BLACK_TECH_EVENT_IDS.exitWindow, { heat: 80, cash: 30000 });
    expect(resolveEventChoice(poor, config, 'take_exit', createRng(3)).ok).toBe(false);
  });

  it('收手窗口 ② 最后一单：+¥800~¥3,000、热度 +3、标记 black_tech_last_order 并计入累计收益', () => {
    const s = eventState(BLACK_TECH_EVENT_IDS.exitWindow, { heat: 60, cash: 50000, income: 300000 });
    const res = resolveEventChoice(s, config, 'last_order', createRng(4));
    expect(res.ok).toBe(true);
    const delta = res.state.cash - s.cash;
    expect(delta).toBeGreaterThanOrEqual(800);
    expect(delta).toBeLessThanOrEqual(3000);
    expect(res.state.routeLedger!.black_tech_ops.income - 300000).toBe(delta);
    expect(res.state.stats.heat).toBe(63);
    expect(res.state.flags).toContain('black_tech_last_order');
  });

  it('收手窗口 ③ 不收：无标记无收支变化', () => {
    const s = eventState(BLACK_TECH_EVENT_IDS.exitWindow, { heat: 60, cash: 50000 });
    const res = resolveEventChoice(s, config, 'decline_exit', createRng(4));
    expect(res.ok).toBe(true);
    expect(res.state.cash).toBe(s.cash);
    expect(res.state.flags).not.toContain('black_tech_exit');
    expect(res.state.flags).not.toContain('black_tech_last_order');
  });

  it('最后一单之后再从别的出口收手：多扣 ¥20,000–¥50,000', () => {
    const s = eventState('evt_black_tech_client_betrayal', {
      cash: 200000,
      flags: ['black_tech_last_order'],
    });
    const res = resolveEventChoice(s, config, 'go_legit', createRng(5));
    expect(res.ok).toBe(true);
    const paid = s.cash - res.state.cash - 5000;
    expect(paid).toBeGreaterThanOrEqual(20000);
    expect(paid).toBeLessThanOrEqual(50000);
    expect(res.state.flags).toEqual(expect.arrayContaining(['black_tech_exit', 'black_tech_last_order']));
    expect(res.state.routeLedger!.black_tech_ops.exitTurn).toBe(s.turn);
    expect(res.state.logs.some((l) => l.text.includes('最后一单的尾巴') && l.kind === 'risk')).toBe(true);

    // 没选过最后一单：只扣原本的 ¥5,000
    const plain = eventState('evt_black_tech_client_betrayal', { cash: 200000 });
    const plainRes = resolveEventChoice(plain, config, 'go_legit', createRng(5));
    expect(plainRes.state.cash - plain.cash).toBe(-5000);
    expect(plainRes.state.flags).toContain('black_tech_exit');
  });

  it('反诈通报选「退钱删库」：记录退出回合，之后再接单收手作废', () => {
    const s = eventState('evt_black_tech_news_hit', { cash: 50000, turn: 9 });
    const res = resolveEventChoice(s, config, 'wipe_and_refund', createRng(6));
    expect(res.ok).toBe(true);
    expect(res.state.flags).toContain('black_tech_exit');
    expect(res.state.routeLedger!.black_tech_ops.exitTurn).toBe(9);
    // 下一季又进账 → 收手作废
    const again = recordRouteIncome({ ...res.state, turn: 10 }, 'black_tech_ops', 90000, 10);
    expect(again.flags).not.toContain('black_tech_exit');
    expect(again.routeLedger!.black_tech_ops.exitTurn).toBeUndefined();
    expect(again.routeLedger!.black_tech_ops.income).toBe(s.routeLedger!.black_tech_ops.income + 90000);
  });
});

describe('路线账本 · 季度结算挂钩', () => {
  it('正常经营：记录本季实际到账营收与经营季度数', () => {
    const s = btState({ income: 150000, quarters: 3, turn: 4 });
    const next = settleBusinessesForQuarter(s, config, createRng(11));
    const rev = next.businesses[0].lastQuarterRevenue;
    expect(rev).toBeGreaterThan(0);
    expect(next.routeLedger!.black_tech_ops.income).toBe(150000 + rev);
    expect(next.routeLedger!.black_tech_ops.quarters).toBe(4);
    expect(next.routeLedger!.black_tech_ops.lastIncomeTurn).toBe(4);
  });

  it('停工一季（×0）：本季营收为 0，不计入累计收益与经营季度数，倍率消耗掉', () => {
    const s: GameState = {
      ...btState({ income: 150000, quarters: 3, turn: 4 }),
      routeModifiers: [{ routeId: 'black_tech_ops', quarters: 1, multiplier: 0 }],
    };
    const next = settleBusinessesForQuarter(s, config, createRng(11));
    expect(next.businesses[0].lastQuarterRevenue).toBe(0);
    expect(next.routeLedger!.black_tech_ops.income).toBe(150000);
    expect(next.routeLedger!.black_tech_ops.quarters).toBe(3);
    expect(next.routeModifiers).toEqual([]);
  });

  it('单子减量（×0.5）：同种子下营收正好减半', () => {
    const base = btState({ income: 150000, quarters: 3, turn: 4 });
    const full = settleBusinessesForQuarter(base, config, createRng(11));
    const half = settleBusinessesForQuarter(
      { ...base, routeModifiers: [{ routeId: 'black_tech_ops', quarters: 1, multiplier: 0.5 }] },
      config,
      createRng(11),
    );
    expect(half.businesses[0].lastQuarterRevenue).toBe(
      Math.round(full.businesses[0].lastQuarterRevenue * 0.5),
    );
  });

  it('解锁正规外包工作室后：每季多一笔 ¥12,000–¥25,000 净收入', () => {
    const base = btState({ businesses: [], flags: ['legit_outsourcing_studio'] });
    const next = settleBusinessesForQuarter(base, config, createRng(12));
    expect(next.lastQuarterSummary.revenue).toBeGreaterThanOrEqual(12000);
    expect(next.lastQuarterSummary.revenue).toBeLessThanOrEqual(25000);
    const without = settleBusinessesForQuarter(btState({ businesses: [] }), config, createRng(12));
    expect(without.lastQuarterSummary.revenue).toBe(0);
  });

  it('收手满 1 季未再接单：在营产业继续有进账时不算收手', () => {
    let s = markRouteExit(btState({ income: 160000, quarters: 3, turn: 4 }), 'black_tech_ops', 4);
    expect(s.flags).toContain('black_tech_exit');
    expect(isRouteExitSettled({ ...s, turn: 5 }, 'black_tech_ops', 1)).toBe(true);
    const next = settleBusinessesForQuarter({ ...s, turn: 5 }, config, createRng(13));
    expect(next.flags).not.toContain('black_tech_exit');
    expect(isRouteExitSettled(next, 'black_tech_ops', 1)).toBe(false);
  });
});

describe('老周交汇规则', () => {
  it('好感 ≥ 60 且未退休：第一次热度达 85 → 巷口约谈（热度 -15、老周好感 -5）并强制打开收手窗口', () => {
    const s = btState({ heat: 85, favor: 70, turn: 5 });
    const res = applyBlackTechZhouIntervention(s);
    expect(res.intervened).toBe(true);
    const next = res.state;
    expect(next.stats.heat).toBe(70);
    expect(next.npcFavorability!.district_cop).toBe(65);
    expect(next.flags).toContain(BLACK_TECH_FLAGS.zhouTalked);
    expect(next.chainQueue).toContainEqual({
      eventId: BLACK_TECH_EVENT_IDS.exitWindow,
      triggerTurn: 5,
      sourceEventId: 'zhou_heat85_talk',
    });
    expect(next.logs[0].text).toContain('巷口约谈');
    expect(next.logs[0].text).toContain(ZHOU_TALK_LINES.warm);
  });

  it('只约谈一次：第二次达到 85 不再降温', () => {
    const first = applyBlackTechZhouIntervention(btState({ heat: 85, favor: 70 })).state;
    const second = applyBlackTechZhouIntervention({ ...first, stats: { ...first.stats, heat: 85 } });
    expect(second.intervened).toBe(false);
    expect(second.state.stats.heat).toBe(85);
  });

  it('好感不到 60 / 已退休 / 热度不到 85 / 没有黑产记录：不约谈', () => {
    expect(applyBlackTechZhouIntervention(btState({ heat: 85, favor: 59 })).intervened).toBe(false);
    expect(
      applyBlackTechZhouIntervention(btState({ heat: 85, favor: 80, flags: ['zhou_retired'] })).intervened,
    ).toBe(false);
    expect(applyBlackTechZhouIntervention(btState({ heat: 84, favor: 80 })).intervened).toBe(false);
    const nonBlack: GameState = (() => {
      const s = btState({ heat: 90, favor: 80 });
      const { routeLedger: _drop, ...rest } = s;
      return { ...rest, businesses: [] };
    })();
    expect(applyBlackTechZhouIntervention(nonBlack).intervened).toBe(false);
    // 没有账本、但仍在经营黑产（旧存档迁移过来的中间态）也算黑产记录
    const legacy: GameState = { ...nonBlack, businesses: [blackTechBiz()] };
    expect(applyBlackTechZhouIntervention(legacy).intervened).toBe(true);
  });

  it('好感 ≤ 29 或老周线选 D：不约谈、不打开收手窗口，硬话生效', () => {
    const low = applyBlackTechZhouIntervention(btState({ heat: 85, favor: 29 }));
    expect(low.intervened).toBe(false);
    expect(low.state.chainQueue).toEqual([]);
    const hostile = applyBlackTechZhouIntervention(btState({ heat: 85, favor: 80, flags: ['zhou_branch_d'] }));
    expect(hostile.intervened).toBe(false);
    expect(zhouTalkLine(btState({ favor: 29 }))).toBe(ZHOU_TALK_LINES.hostile);
    expect(zhouTalkLine(btState({ favor: 80, flags: ['zhou_branch_d'] }))).toBe(ZHOU_TALK_LINES.hostile);
    expect(zhouTalkLine(btState({ favor: 80 }))).toBe(ZHOU_TALK_LINES.warm);
    expect(ZHOU_TALK_LINES.warm).toBe('东桥街就这么大，我不想哪天来敲你的门。');
    expect(ZHOU_TALK_LINES.hostile).toBe('先把话说清楚。这回我按规矩来。');
  });

  it('老周线分支可从 zhouArc.branch 或 zhou_branch_* 标记读取', () => {
    expect(getZhouBranch(btState({ flags: ['zhou_branch_c'] }))).toBe('c');
    expect(
      getZhouBranch({ ...btState(), zhouArc: { branch: 'a', stage: 'resolved' } } as GameState),
    ).toBe('a');
    expect(getZhouBranch(btState())).toBeUndefined();
  });

  it('跨季流程接入：summary 阶段热度 85 先约谈再判结局（不直接东窗事发）', () => {
    const s: GameState = { ...btState({ heat: 85, favor: 70, turn: 3, income: 160000, quarters: 2 }), phase: 'summary' };
    const next = startNextQuarter(s, config, createRng(21), false);
    expect(next.endingId).toBeNull();
    expect(next.turn).toBe(4);
    expect(next.stats.heat).toBe(70);
    expect(next.npcFavorability!.district_cop).toBe(65);
    expect(next.chainQueue.some((c) => c.eventId === BLACK_TECH_EVENT_IDS.exitWindow)).toBe(true);
  });

  it('跨季流程接入：选 B 约谈过一次后再上 85 → 直接东窗事发，并补老周硬话', () => {
    const s: GameState = {
      ...btState({
        heat: 85,
        favor: 70,
        turn: 4,
        flags: ['zhou_branch_b', BLACK_TECH_FLAGS.zhouTalked],
      }),
      phase: 'summary',
    };
    const next = startNextQuarter(s, config, createRng(21), false);
    expect(next.phase).toBe('ended');
    expect(next.endingId).toBe(BLACK_TECH_ENDING_IDS.caught);
  });

  it('跨季流程接入：好感 25 时热度 82 直接东窗事发，并补老周硬话', () => {
    const s: GameState = {
      ...btState({ heat: 82, favor: 25, turn: 4, flags: [BLACK_TECH_FLAGS.exit], businesses: [] }),
      phase: 'summary',
    };
    const next = startNextQuarter(s, config, createRng(21), false);
    expect(next.endingId).toBe(BLACK_TECH_ENDING_IDS.caught);
    expect(next.logs[0].text).toContain(ZHOU_TALK_LINES.hostile);
  });
});

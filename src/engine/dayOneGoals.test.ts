import { settleStreetRide } from './streetSession';
import { settleBusinessesForQuarter } from "./businessEngine";
import { getRngFromState } from "./gameLoop";
import { getHomeAccessStatus } from './homeEngine';
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameConfigBundle, GameState } from '../types/game';
import { createNewGame } from './gameLoop';
import {
  DAY_ONE_COPY,
  DAY_ONE_FLAGS,
  DAY_ONE_GOALS,
  completeDayOneGoal,
  dayOneStatus,
  markDayOneIntroSeen,
  shouldShowDayOneIntro,
  startDayOne,
} from './dayOneGoals';
import { goals, tracked } from './streetGoals';
import {
  executeStreetShopAction,
  getStreetShopActions,
  cashRecoveryHint,
  loadOrCreateStreetSession,
  persistStreetState,
  resetStreetSession,
  type StreetNewGameSetup,
} from './streetSession';
import { migrateSaveState } from './storage';
import {
  CONFIRM_COPY,
  DAY_ONE_COPY as INTRO_DAY_ONE_COPY,
  DEFAULT_NAMES,
  NAME_COPY,
  OPENING_SHOTS,
  OPENING_SKIP_DELAY_MS,
  OPENING_SKIP_LABEL,
  OPENING_TOTAL_MS,
  ORIGIN_COPY,
  TALENT_COPY,
  normalizePlayerName,
  validatePlayerName,
} from '../street/introStory';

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

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

const config = loadConfig();
const legacySave = () => createNewGame(config, 'urban_village_youth', [], 'normal', 438);

const SETUP: StreetNewGameSetup = {
  playerName: '陈小满',
  originId: 'small_town_grind',
  talentIds: ['photographic_memory', 'bargain_king', 'social_anxiety'],
  difficulty: 'normal',
};

describe('开场分镜 · 文本与时间轴', () => {
  it('8 镜黑屏开场，时长 3/3/4/3/4/4/4/3 秒，合计 28 秒', () => {
    expect(OPENING_SHOTS).toHaveLength(8);
    expect(OPENING_TOTAL_MS).toBe(28000);
    expect(OPENING_SHOTS.map((s) => s.toMs - s.fromMs)).toEqual([
      3000, 3000, 4000, 3000, 4000, 4000, 4000, 3000,
    ]);
    expect(OPENING_SHOTS[0].fromMs).toBe(0);
    for (let i = 1; i < OPENING_SHOTS.length; i++) {
      expect(OPENING_SHOTS[i].fromMs, OPENING_SHOTS[i].title).toBe(OPENING_SHOTS[i - 1].toMs);
    }
    expect(OPENING_SHOTS.at(-1)!.toMs).toBe(OPENING_TOTAL_MS);
  });

  it('旁白单句不超过 25 字，最后一镜只有终幕字幕', () => {
    for (const shot of OPENING_SHOTS.slice(0, 7)) {
      expect(Array.from(shot.narration).length, shot.title).toBeGreaterThan(0);
      expect(Array.from(shot.narration).length, shot.title).toBeLessThanOrEqual(25);
      expect(shot.caption, shot.title).toBeUndefined();
    }
    const last = OPENING_SHOTS[7];
    expect(last.narration).toBe('');
    expect(last.caption).toBe('东桥街不大，日子得自己一天一天过。');
    expect(Array.from(last.caption!).length).toBeLessThanOrEqual(25);
    expect(last.transition).toBe('auto');
  });

  it('旁白原文可直接进游戏文本池', () => {
    expect(OPENING_SHOTS.map((s) => s.narration || s.caption)).toEqual([
      '十八岁那年，我背着包离开了家。',
      '到站了。没人来接，也没人催。',
      '兜里没几个钱，脚下却很宽。',
      '花房先醒，水珠滚在石板上。',
      '咖啡在煮，有人在等今天开张。',
      '天黑以后，路灯下还有一口热锅。',
      '站台的老刘，认得每个早出晚归的人。',
      '东桥街不大，日子得自己一天一天过。',
    ]);
  });

  it('开场 1.5 秒后出现跳过按钮，文案不与旧引导的「跳过」完全重名', () => {
    expect(OPENING_SKIP_DELAY_MS).toBe(1500);
    expect(OPENING_SKIP_LABEL).toBe('跳过 ›');
    expect(OPENING_SKIP_LABEL).not.toBe('跳过');
  });
});

describe('取名流程 · 文案与校验', () => {
  it('引导语与默认名齐全', () => {
    expect(NAME_COPY.prompt).toBe('先给自己起个名字。往后东桥街的人，都这么叫你。');
    expect(NAME_COPY.placeholder).toBe('两到六个字，叫得顺口就行');
    expect(NAME_COPY.emptyHint).toBe('名字空着，街坊可没法喊你。');
    expect(NAME_COPY.longHint).toBe('名字太长，街坊记不住。');
    expect(NAME_COPY.defaultHint).toBe('拿不定主意，就看看这几个。');
    expect(DEFAULT_NAMES.map((d) => d.name)).toEqual(['陈小满', '李冬生', '张明亮']);
    expect(ORIGIN_COPY.prompt).toBe('挑一个出身。每条路都有人走通，也都不好走。');
    expect(ORIGIN_COPY.previewHint).toBe('你的起点在这儿。房租、饭钱、工作，都得自己张罗。');
    expect(ORIGIN_COPY.randomHint).toBe('拿不定主意？让它替你选。');
    expect(TALENT_COPY.prompt).toBe('挑两个长处，再认一个短板。人嘛，总有不擅长的。');
    expect(TALENT_COPY.flawHint).toBe('短板不丢人，知道它在哪儿就行。');
    expect(CONFIRM_COPY.prompt).toBe('行，就这样。十八岁，从东桥街开始。');
  });

  it('两到六个字合法；留空 / 太短 / 太长各有提示', () => {
    expect(validatePlayerName('')).toMatchObject({ ok: false, error: NAME_COPY.emptyHint });
    expect(validatePlayerName('   ')).toMatchObject({ ok: false, error: NAME_COPY.emptyHint });
    expect(validatePlayerName('陈')).toMatchObject({ ok: false, error: NAME_COPY.shortHint });
    expect(validatePlayerName('陈小满')).toEqual({ ok: true, name: '陈小满' });
    expect(validatePlayerName(' 陈小满 ')).toEqual({ ok: true, name: '陈小满' });
    expect(validatePlayerName('欧阳小二郎当当')).toMatchObject({ ok: false, error: NAME_COPY.longHint });
    expect(validatePlayerName('一二三四五六')).toMatchObject({ ok: true, name: '一二三四五六' });
    expect(validatePlayerName('一二三四五六七')).toMatchObject({ ok: false, error: NAME_COPY.longHint });
  });

  it('normalizePlayerName 只保留合法名字', () => {
    expect(normalizePlayerName('李冬生')).toBe('李冬生');
    expect(normalizePlayerName('')).toBeUndefined();
    expect(normalizePlayerName(undefined)).toBeUndefined();
    expect(normalizePlayerName('这个名字实在是太长了')).toBeUndefined();
  });
});

describe('第一天目标链 · 状态机', () => {
  it('旧存档没有 day1_started：不出现第一天目标，完成调用也不生效', () => {
    const s = legacySave();
    const status = dayOneStatus(s);
    expect(status.started).toBe(false);
    expect(status.active).toBe(false);
    expect(goals(s, config).some((g) => g.id.startsWith('day1_'))).toBe(false);
    expect(tracked(goals(s, config))[0].id).toBe('reserve');
    const res = completeDayOneGoal(s, 'lodging');
    expect(res.changed).toBe(false);
    expect(res.state).toBe(s);
    expect(shouldShowDayOneIntro(s)).toBe(false);
  });

  it('新档：三条目标置顶，第一条是找住处', () => {
    const s = startDayOne(legacySave());
    const status = dayOneStatus(s);
    expect(status).toMatchObject({ started: true, active: true, done: false, next: 'lodging' });
    const list = goals(s, config);
    const day1 = list.filter((g) => g.id.startsWith('day1_'));
    expect(day1.map((g) => g.id)).toEqual(['day1_lodging', 'day1_job', 'day1_met']);
    expect(day1.map((g) => g.title)).toEqual([
      '先找个住处，把行李放下。',
      '去店里问问，找第一份活。',
      '跟街上的人说上话，记住他叫什么。',
    ]);
    expect(day1.every((g) => g.group === 0 && !g.complete)).toBe(true);
    expect(tracked(list)[0].id).toBe('day1_lodging');
    expect(tracked(list)[0].place).toBe('residential');
  });

  it('欠租剧情已结束后再次连欠，仍能在陈姐处结清并解除门禁', async () => {
    const fresh = await resetStreetSession(config, 'auto', SETUP);
    const signed = executeStreetShopAction(fresh, config, 'qinghe_store', 'chen_view_room').state;
    const locked = { ...signed, flags: [...signed.flags, 'chen_arrears', 'chen_rent_hide'],
      chenArc: { ...signed.chenArc!, arrearsCount: 2, nodesDone: ['view_room', 'arrears'] } };
    expect(getHomeAccessStatus(locked).allowed).toBe(false);
    expect(getStreetShopActions(locked, config, 'qinghe_store').some(a => a.id === 'chen_arrears_clear')).toBe(true);
    const paid = executeStreetShopAction(locked, config, 'qinghe_store', 'chen_arrears_clear');
    expect(paid.ok).toBe(true);
    expect(getHomeAccessStatus(paid.state).status).toBe('renting');
  });

  it('找陈姐租房完成「先找住处」，退租锁门、续租重新开门', async () => {
    const s = await resetStreetSession(config, 'auto', SETUP);
    const rented = executeStreetShopAction(s, config, 'qinghe_store', 'chen_view_room');
    expect(rented.ok).toBe(true);
    expect(rented.state.flags).toContain(DAY_ONE_FLAGS.lodging);
    expect(rented.state.chenArc?.renting).toBe(true);

    const movedOut = executeStreetShopAction(rented.state, config, 'qinghe_store', 'chen_move_out');
    expect(movedOut.ok).toBe(true);
    expect(movedOut.state.chenArc?.renting).toBe(false);
    expect(movedOut.state.flags).toContain('chen_vacated');

    const reRented = executeStreetShopAction(movedOut.state, config, 'qinghe_store', 'chen_re_rent');
    expect(reRented.ok).toBe(true);
    expect(reRented.state.chenArc?.renting).toBe(true);
    expect(reRented.state.flags).not.toContain('chen_vacated');
  });

  it('逐条完成：反馈文案、下一条补位、第三条后整条链清空', () => {
    let s = startDayOne(legacySave());
    const a = completeDayOneGoal(s, 'lodging');
    expect(a).toMatchObject({ changed: true, finished: false, feedback: '行李放下了，今晚有地方睡。' });
    s = a.state;
    expect(dayOneStatus(s).next).toBe('job');
    expect(tracked(goals(s, config))[0].id).toBe('day1_job');
    expect(goals(s, config).find((g) => g.id === 'day1_lodging')?.complete).toBe(true);

    const repeat = completeDayOneGoal(s, 'lodging');
    expect(repeat.changed).toBe(false);
    expect(repeat.state).toBe(s);

    const b = completeDayOneGoal(s, 'job');
    expect(b).toMatchObject({ changed: true, finished: false, feedback: '第一份活到手。工钱不多，饭钱够了。' });
    s = b.state;
    expect(tracked(goals(s, config))[0].id).toBe('day1_met');

    const c = completeDayOneGoal(s, 'met');
    expect(c).toMatchObject({ changed: true, finished: true, feedback: '这条街上，有一个人认得你了。' });
    s = c.state;
    expect(s.flags).toEqual(expect.arrayContaining([DAY_ONE_FLAGS.done]));
    expect(dayOneStatus(s)).toMatchObject({ active: false, done: true, next: undefined });
    expect(goals(s, config).some((g) => g.id.startsWith('day1_'))).toBe(false);
    expect(tracked(goals(s, config))[0].id).toBe('reserve');
    expect(completeDayOneGoal(s, 'met').changed).toBe(false);
  });

  it('开场旁白只提示一次', () => {
    let s = startDayOne(legacySave());
    expect(shouldShowDayOneIntro(s)).toBe(true);
    s = markDayOneIntroSeen(s);
    expect(shouldShowDayOneIntro(s)).toBe(false);
    expect(DAY_ONE_COPY.intro).toBe('初来乍到，先把日子安顿下来。');
    expect(DAY_ONE_COPY.outro).toBe('三件事办完了。剩下的日子，自己安排。');
    expect(INTRO_DAY_ONE_COPY).toBe(DAY_ONE_COPY);
  });
});

describe('新游戏流程接入 · 存档与行动', () => {
  beforeEach(() => vi.stubGlobal('localStorage', createMemoryStorage()));

  it('带 setup 重开：写入名字 / 出身 / 天赋 / 难度，并开启第一天目标链', async () => {
    const fresh = await resetStreetSession(config, 'auto', SETUP);
    expect(fresh.playerName).toBe('陈小满');
    expect(fresh.originId).toBe('small_town_grind');
    expect(fresh.talentIds).toEqual(SETUP.talentIds);
    expect(fresh.difficulty).toBe('normal');
    expect(fresh.flags).toContain(DAY_ONE_FLAGS.started);
    expect(dayOneStatus(fresh).active).toBe(true);

    const loaded = await loadOrCreateStreetSession(config);
    expect(loaded.loadedFromSave).toBe(true);
    expect(loaded.state.playerName).toBe('陈小满');
    expect(dayOneStatus(loaded.state).next).toBe('lodging');
  });

  it('不带 setup 的旧入口保持原样：不写名字、不开第一天', async () => {
    const fresh = await resetStreetSession(config);
    expect(fresh.playerName).toBeUndefined();
    expect(fresh.originId).toBe('urban_village_youth');
    expect(dayOneStatus(fresh).started).toBe(false);
  });

  it('非法出身 / 天赋 / 名字回退到安全值', async () => {
    const fresh = await resetStreetSession(config, 'auto', {
      playerName: '这名字实在是太长了一点',
      originId: 'not_an_origin',
      talentIds: ['photographic_memory', 'nope'],
    });
    expect(fresh.originId).toBe('urban_village_youth');
    expect(fresh.talentIds).toEqual(['photographic_memory']);
    expect(fresh.playerName).toBeUndefined();
    expect(dayOneStatus(fresh).active).toBe(true);
  });

  it('青禾商店「打听附近租房」：只给线索，签约才完成', async () => {
    const s = await resetStreetSession(config, 'auto', SETUP);
    const before = getStreetShopActions(s, config, 'qinghe_store');
    expect(before.some((a) => a.id === 'store_ask_room')).toBe(true);

    const res = executeStreetShopAction(s, config, 'qinghe_store', 'store_ask_room');
    expect(res.ok).toBe(true);
    expect(res.state.flags).not.toContain(DAY_ONE_FLAGS.lodging);
    expect(res.message).toContain('顶楼单间');
    expect(res.message).toContain('陈姐');
    expect(dayOneStatus(res.state).next).toBe('lodging');
    const rent = (cash: number) => executeStreetShopAction({ ...res.state, cash }, config, 'qinghe_store', 'chen_view_room');
    expect(dayOneStatus(rent(899).state).completed.lodging).toBe(false);
    const signed = rent(900);
    expect(signed.state.chenArc?.renting).toBe(true);
    expect(dayOneStatus(signed.state).next).toBe('job');

    const after = getStreetShopActions(res.state, config, 'qinghe_store');
    expect(after.some((a) => a.id === 'store_ask_room')).toBe(false);
    const again = executeStreetShopAction(res.state, config, 'qinghe_store', 'store_ask_room');
    expect(again.ok).toBe(false);
    expect(again.state.flags).toEqual(res.state.flags);
  });

  it('任意成功的零工/工作动作完成「第一份活」；失败动作不算', async () => {
    const s = await resetStreetSession(config, 'auto', SETUP);
    const work = executeStreetShopAction(s, config, 'camellia_cafe', 'cafe_parttime');
    expect(work.ok).toBe(true);
    expect(work.state.flags).toContain(DAY_ONE_FLAGS.job);
    expect(dayOneStatus(work.state).completed).toMatchObject({ lodging: false, job: true, met: false });
    expect(dayOneStatus(work.state).next).toBe('lodging');

    // 精力耗尽后零工失败，不应误记完成
    const tired = { ...s, stats: { ...s.stats, energy: 0 } };
    const failed = executeStreetShopAction(tired, config, 'camellia_cafe', 'cafe_parttime');
    expect(failed.ok).toBe(false);
    expect(failed.state.flags).not.toContain(DAY_ONE_FLAGS.job);
  });

  it('旧存档：青禾商店没有租房动作，工作动作也不会冒出第一天标记', () => {
    const s = legacySave();
    expect(getStreetShopActions(s, config, 'qinghe_store').some((a) => a.id === 'store_ask_room')).toBe(false);
    const work = executeStreetShopAction(s, config, 'camellia_cafe', 'cafe_parttime');
    expect(work.ok).toBe(true);
    expect(work.state.flags.some((f) => f.startsWith('day1_'))).toBe(false);
  });

  it('第一天状态随存档持久化，迁移旧存档不丢字段也不多出第一天', async () => {
    const s = await resetStreetSession(config, 'auto', SETUP);
    const res = executeStreetShopAction(s, config, 'qinghe_store', 'store_ask_room');
    await persistStreetState(res.state);
    const restored = (await loadOrCreateStreetSession(config)).state;
    expect(restored.playerName).toBe('陈小满');
    expect(restored.flags).toContain('room_tip');
    expect(dayOneStatus(restored).completed.lodging).toBe(false);

    const oldRaw: GameState = {
      ...legacySave(),
      flags: legacySave().flags.filter((f) => !f.startsWith('day1_')),
    };
    delete oldRaw.playerName;
    const migrated = migrateSaveState(oldRaw, config);
    expect(migrated.playerName).toBeUndefined();
    expect(dayOneStatus(migrated).active).toBe(false);
    expect(DAY_ONE_GOALS.lodging.feedback).toBe('行李放下了，今晚有地方睡。');
  });
});

describe('山茶咖啡 · 大宇首班邀约', () => {
  const run = (s: GameState, action = 'cafe_parttime') =>
    executeStreetShopAction(s, config, 'camellia_cafe', action);
  const fresh = () => completeDayOneGoal(startDayOne(legacySave()), 'lodging').state;
  const first = () => run(fresh()).state;
  it.each(['order','lesson'])('大宇 %s 只在下一季按好感兑现一次', async route => {
    vi.stubGlobal('localStorage', createMemoryStorage());
    const order = route === 'order';
    const id = order ? 'dayu_repeat' : 'dayu_brew';
    const initial = run(first(), 'dayu_' + route).state;
    expect(run(initial,id).ok).toBe(false);
    const s = { ...initial, turn: initial.turn + 1, partTimeCountThisTurn: 0, clockMinutes: 510 };
    expect(run({ ...s, turn: s.turn + 1 }, id).ok).toBe(false);
    expect(run({ ...s, npcFavorability: { ...s.npcFavorability, old_classmate: 24 } },id).ok).toBe(false);
    expect(run(s,order ? 'dayu_brew' : 'dayu_repeat').ok).toBe(false);
    if (order) expect(run({ ...s, partTimeCountThisTurn: 2 },id).ok).toBe(false);
    expect(goals(s,config).some(g => g.id === 'dayu_return')).toBe(true);
    const result = run(s,id);
    expect(result.ok).toBe(true);
    expect(result.cashDelta).toBe(order ? run(s).cashDelta + 300 : 0);
    expect(result.state.skills.cooking).toBe(s.skills.cooking + (order ? 0 : 1));
    expect(result.state.clockMinutes).toBe(510 + (order ? 180 : 45));
    expect(result.state.dayuShift?.receipt).toBe(initial.dayuShift?.receipt);
    expect(result.state.turn).toBe(s.turn);
    await persistStreetState(result.state);
    const saved = (await loadOrCreateStreetSession(config)).state;
    expect(saved.dayuShift).toEqual(result.state.dayuShift);
    expect(goals(saved,config).some(g => g.id === 'dayu_return')).toBe(false);
    expect(run(saved,id).ok).toBe(false);
  });
  it('首班让柜台本人记住你，保留王婶与刘站长的原有工作进度', () => {
    const s = fresh();
    const worked = run(s);
    expect(worked.ok).toBe(true);
    expect(worked.state.npcFavorability?.old_classmate).toBe(25);
    expect(worked.state.wangArc).toBeDefined();
    expect(worked.state.liuArc).toBeDefined();
    expect(worked.state.dayuShift?.status).toBe('offered');
    expect(worked.state.dayuShift?.receipt).toContain('大宇好感 +5');
    expect(worked.state.logs.some(l => l.text.includes('山茶咖啡吧台'))).toBe(true);
    expect(dayOneStatus(worked.state).next).toBe('met');
  });
  it('接团单只占一次兼职，额外酬劳按实际收入结算，不自动结季', () => {
    const s = first();
    const ordinary = run(s);
    const order = run(s, 'dayu_order');
    expect(order.ok).toBe(true);
    expect(order.cashDelta).toBe(ordinary.cashDelta + 300);
    expect(order.state.statsSummary.totalEarned).toBe(ordinary.state.statsSummary.totalEarned + 300);
    expect(order.state.partTimeIncomeThisTurn).toBe(ordinary.state.partTimeIncomeThisTurn! + 300);
    expect(order.state.partTimeCountThisTurn).toBe(2);
    expect(order.state.turn).toBe(s.turn);
    expect(order.state.clockMinutes).toBe(s.clockMinutes! + 180);
    expect(order.state.npcFavorability?.old_classmate).toBe(28);
    expect(dayOneStatus(order.state).done).toBe(true);
    expect(goals(order.state, config).some(g => g.id === 'dayu_invite')).toBe(false);
    expect(run(order.state,'dayu_lesson').ok).toBe(false);
  });
  it('手冲课与团单互斥，兼职满员时仍能学，跨午夜保留季度', () => {
    const s = { ...first(), clockMinutes: 1430, partTimeCountThisTurn: 2 };
    expect(run(s,'dayu_order')).toMatchObject({ok:false,state:s});
    const lesson = run(s,'dayu_lesson');
    expect(lesson.ok).toBe(true);
    expect(lesson.state.skills.cooking).toBe(s.skills.cooking + 1);
    expect(lesson.state.stats.stress).toBe(s.stats.stress - 5);
    expect(lesson.state.stats.energy).toBe(s.stats.energy);
    expect(lesson.state.cash).toBe(s.cash);
    expect(lesson.state.turn).toBe(s.turn);
    expect(lesson.state.clockMinutes).toBe(35);
    expect(lesson.state.npcFavorability?.old_classmate).toBe(31);
    expect(run(lesson.state,'dayu_lesson').ok).toBe(false);
    expect(dayOneStatus(lesson.state).done).toBe(true);
  });
  it('不能抢先领单，失败不消耗时间或给好感，旧档不重开引导', () => {
    const s = fresh();
    expect(run(s,'dayu_lesson')).toMatchObject({ok:false,state:s});
    const tired = { ...s, stats: {...s.stats,energy:0} };
    expect(run(tired)).toMatchObject({ok:false,state:tired});
    expect(run(legacySave()).state.dayuShift).toBeUndefined();
  });
  it('暂不答复可存读档，重复普通班不反复加好感', async () => {
    vi.stubGlobal('localStorage', createMemoryStorage());
    const s = first();
    await persistStreetState(s);
    const saved = (await loadOrCreateStreetSession(config)).state;
    expect(saved.dayuShift).toEqual(s.dayuShift);
    expect(tracked(goals(saved, config))[0]).toMatchObject({ id: 'dayu_invite', place: 'camellia_cafe' });
    const next = run(saved).state;
    expect(next.npcFavorability?.old_classmate).toBe(25);
    expect(next.dayuShift?.status).toBe('offered');
    expect(run(next,'dayu_lesson').ok).toBe(true);
  });
});

it('首日小费、团单与兼职加成按实收记账，跨夜存读档不重发，季末只扣生活费', async () => {
  vi.stubGlobal('localStorage', createMemoryStorage());
  const s = await resetStreetSession(config, 'auto', SETUP);
  const tipped = { ...config, parttime: config.parttime.map(job => job.id !== 'night_helper' ? job :
    { ...job, events: job.events.filter(e => e.id === 'helper_meal_bonus').map(e => ({ ...e, probability: 1 })) }) };
  const work = (st: GameState, id: string) => executeStreetShopAction(st, tipped, 'camellia_cafe', id);
  const first = work(s, 'cafe_parttime');
  expect(first.cashDelta).toBe(3000);
  expect(first.state.clockMinutes).toBe(s.clockMinutes! + 180);
  const order = work({ ...first.state, clockMinutes: 1380 }, 'dayu_order');
  expect(order.state.clockMinutes).toBe(120);
  expect(order.state.turn).toBe(s.turn);
  const income = order.state.cash - s.cash;
  expect(income).toBe(6300);
  expect(order.state.statsSummary.totalEarned - s.statsSummary.totalEarned).toBe(income);
  await persistStreetState(order.state);
  const saved = (await loadOrCreateStreetSession(config)).state;
  expect(saved.partTimeIncomeThisTurn).toBe(income);
  expect(work(saved, 'dayu_order')).toMatchObject({ ok: false, state: saved });
  const end = settleBusinessesForQuarter(saved, config, getRngFromState(saved));
  expect(end.lastQuarterSummary?.partTimeIncome).toBe(income);
  expect(end.cash).toBe(saved.cash - end.lastQuarterSummary!.livingCost);
  const boosted = work({ ...first.state, wangArc: { ...first.state.wangArc!, stage: 'resolved_decline' } }, 'cafe_parttime');
  expect(boosted.cashDelta).toBe(3450);
  expect(boosted.state.partTimeIncomeThisTurn).toBe(boosted.state.cash - s.cash);
});

it('先送花再租房，注册不算工作，骑行只结算一次并保留首日进度', async () => {
  vi.stubGlobal('localStorage', createMemoryStorage());
  const s = await resetStreetSession(config, 'auto', SETUP);
  expect(settleStreetRide(s, config, { score: 85 })).toMatchObject({ ok: false, state: s });
  const registered = executeStreetShopAction(s, config, 'nanfeng_florist', 'florist_unlock_delivery').state;
  expect(registered.cash).toBe(s.cash - 300);
  expect(registered.flags).not.toContain('day1_job');
  const ride = settleStreetRide(registered, config, { score: 85 });
  if (!ride.ok) throw new Error(ride.message);
  expect(ride.report.streetRideDetail).toContain('第一份活到手');
  expect(ride.state.cash).toBe(registered.cash + ride.report.cashDelta);
  expect(ride.report.cashDelta).toBeGreaterThan(0);
  expect(ride.state.stats.energy).toBe(registered.stats.energy - 1);
  expect(ride.state.clockMinutes).toBe(registered.clockMinutes! + 240);
  expect(ride.state.turn).toBe(s.turn);
  expect(ride.state.flags).not.toContain('day1_lodging');
  await persistStreetState(ride.state);
  const saved = (await loadOrCreateStreetSession(config)).state;
  expect(saved.flags).toContain('day1_job');
  const repeat = settleStreetRide(saved, config, { score: 50, skipped: true });
  if (!repeat.ok) throw new Error(repeat.message);
  expect(repeat.report.streetRideDetail).not.toContain('第一份活到手');
  const last = completeDayOneGoal(completeDayOneGoal(registered, 'lodging').state, 'met').state;
  expect(settleStreetRide(last, config, { score: 50, skipped: true }).state.flags).toContain('day1_done');
});

describe('负现金下的柜台提示', () => {
  const counter = (s: GameState) => getStreetShopActions(s, config, 'camellia_cafe');
  const hint = (s: GameState) => cashRecoveryHint(s, counter(s));
  it('单列负债，按实际差额提示消费，打工不自动还债或结季', () => {
    const s = { ...legacySave(), cash: -9200, debt: 500 };
    expect(hint(s)).toContain('另计负债 ¥500');
    expect(hint(s)).toContain('吧台打零工');
    expect(counter(s).find(a => a.id === 'cafe_coffee')).toMatchObject({
      disabled: true, disabledReason: '还差 ¥9,380',
    });
    const work = executeStreetShopAction(s, config, 'camellia_cafe', 'cafe_parttime');
    expect(work.ok).toBe(true);
    expect(work.state.cash).toBeGreaterThan(s.cash);
    expect(work.state.debt).toBe(s.debt);
    expect(work.state.turn).toBe(s.turn);
    expect(hint({ ...s, cash: 0 })).toBe('');
  });
  it('精力不足或次数已满时不推荐不可接的班', () => {
    const s = { ...legacySave(), cash: -1 };
    expect(hint({ ...s, partTimeCountThisTurn: 2 })).not.toContain('本店可接');
    expect(hint({ ...s, stats: { ...s.stats, energy: 0 } })).not.toContain('本店可接');
  });
});

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { NEIGHBOR_IDS, NEIGHBOR_PROFILES } from '../data/neighbors';
import type { GameConfigBundle, GameState } from '../types/game';
import { getChenDialogue } from './chenArcEngine';
import { createNewGame } from './gameLoop';
import { hasInventoryItem, getInventoryState } from './inventoryEngine';
import {
  claimNeighborFollowup,
  revisitMei,
  ensureNeighborState,
  getActiveNeighborsAt,
  getNeighborCrossoverQuote,
  getNeighborDialogue,
  getNeighborFavorTier,
  resolveNeighborEventChoice,
  talkToNeighbor,
} from './neighborEngine';
import { getNpcFavorability } from './npcEngine';
import { createRng } from './rng';
import { getZhouDialogue } from './zhouArcEngine';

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

function makeState(over: Partial<GameState> = {}): GameState {
  const base = createNewGame(config, 'urban_village_youth', [], 'normal', 99);
  return {
    ...base,
    cash: 200,
    stats: { ...base.stats, stamina: 60, stress: 40 },
    npcFavorability: {},
    ...over,
  };
}

describe('邻里 NPC（秦伯 / 周姨 / 马叔）时间表与原文对话', () => {
  it('三人档案与立绘文件均已就绪，时间表按昼夜切换且雨天秦伯移至檐下', () => {
    for (const id of NEIGHBOR_IDS) {
      const profile = NEIGHBOR_PROFILES[id];
      expect(profile).toBeDefined();
      expect(fs.existsSync(path.resolve(process.cwd(), 'public/assets', `${profile.portraitKey}.png`))).toBe(true);
    }
    expect(getActiveNeighborsAt(420).map((n) => n.id)).toEqual(['neighbor_qin', 'neighbor_ma']);
    expect(getActiveNeighborsAt(540).map((n) => n.id)).toEqual(['neighbor_qin', 'neighbor_mei', 'neighbor_ma']);
    expect(getActiveNeighborsAt(780).map((n) => n.id)).toEqual(['neighbor_ma']);
    expect(getActiveNeighborsAt(1020).map((n) => n.id)).toEqual(['neighbor_qin', 'neighbor_mei', 'neighbor_ma']);
    expect(getActiveNeighborsAt(1410)).toEqual([]);

    const rainyQin = getActiveNeighborsAt(420, true).find((n) => n.id === 'neighbor_qin')!;
    expect(rainyQin.activity).toContain('檐下');
    expect(rainyQin.y).toBe(58);
  });

  it('黄昏和接娃时段仅雨天移到檐下的秦伯避雨', () => {
    for (const minute of [990, 1100]) {
      expect(getActiveNeighborsAt(minute, true).filter(n => !n.sheltered).map(n => n.id))
        .toEqual(['neighbor_mei', 'neighbor_ma']);
      expect(getActiveNeighborsAt(minute, false).every(n => !n.sheltered)).toBe(true);
    }
  });

  it('好感三档 0-29 / 30-69 / 70-100 返回原稿对话', () => {
    expect(getNeighborFavorTier(29)).toBe('low');
    expect(getNeighborFavorTier(30)).toBe('mid');
    expect(getNeighborFavorTier(69)).toBe('mid');
    expect(getNeighborFavorTier(70)).toBe('high');

    for (const id of NEIGHBOR_IDS) {
      for (const [favor, tier] of [[10, 'low'], [45, 'mid'], [85, 'high']] as const) {
        const s = makeState({ npcFavorability: { [id]: favor } });
        const line = getNeighborDialogue(s, id, createRng(1));
        expect(NEIGHBOR_PROFILES[id].dialogue[tier]).toContain(line);
      }
    }
  });

  it('秦伯两个小事件（借米 / 快递）全部选项后果精确', () => {
    const base = makeState();
    const a1 = resolveNeighborEventChoice(base, config, 'neighbor_qin', 'qin_borrow_rice', 'give_bowl');
    expect(getNpcFavorability(a1.state, 'neighbor_qin')).toBe(26);

    const a2 = resolveNeighborEventChoice(base, config, 'neighbor_qin', 'qin_borrow_rice', 'buy_bag');
    expect(a2.state.cash).toBe(197);
    expect(a2.state.stats.stamina).toBe(56);
    expect(getNpcFavorability(a2.state, 'neighbor_qin')).toBe(30);

    const a3 = resolveNeighborEventChoice(base, config, 'neighbor_qin', 'qin_borrow_rice', 'no_rice');
    expect(getNpcFavorability(a3.state, 'neighbor_qin')).toBe(18);

    const b1 = resolveNeighborEventChoice(base, config, 'neighbor_qin', 'qin_son_parcel', 'carry_up');
    expect(b1.state.stats.stamina).toBe(52);
    expect(b1.state.stats.stress).toBe(38);
    expect(getNpcFavorability(b1.state, 'neighbor_qin')).toBe(30);

    const b2 = resolveNeighborEventChoice(base, config, 'neighbor_qin', 'qin_son_parcel', 'call_ma');
    expect(b2.state.cash).toBe(190);
    expect(b2.state.stats.stamina).toBe(58);
    expect(getNpcFavorability(b2.state, 'neighbor_qin')).toBe(25);
    expect(getNpcFavorability(b2.state, 'neighbor_ma')).toBe(21);

    const b3 = resolveNeighborEventChoice(base, config, 'neighbor_qin', 'qin_son_parcel', 'call_mei');
    expect(getNpcFavorability(b3.state, 'neighbor_qin')).toBe(22);
  });

  it('周姨两个小事件（借酱油 / 搬冰柜）与好感后续准确落地', () => {
    const s30 = makeState({ npcFavorability: { neighbor_mei: 25 } });
    const soy = resolveNeighborEventChoice(s30, config, 'neighbor_mei', 'mei_borrow_soy', 'give_new');
    expect(soy.state.cash).toBe(192);
    expect(getNpcFavorability(soy.state, 'neighbor_mei')).toBe(33);
    expect(ensureNeighborState(soy.state).pendingFollowups).toContain('mei_radish');

    expect(claimNeighborFollowup(soy.state, config, 'mei_radish').ok).toBe(false);
    const visit = revisitMei({ ...soy.state, clockMinutes: 540 });
    expect(visit.greeting).toContain('新酱油');
    const claimedRadish = claimNeighborFollowup(visit.state, config, 'mei_radish');
    expect(claimedRadish.ok).toBe(true);
    expect(hasInventoryItem(claimedRadish.state, 'soy_sauce')).toBe(true);
    expect(claimedRadish.message).toContain('腌的萝卜');

    const s50 = makeState({ npcFavorability: { neighbor_mei: 42 } });
    const freezer = resolveNeighborEventChoice(s50, config, 'neighbor_mei', 'mei_move_freezer', 'carry_freezer');
    expect(freezer.state.stats.stamina).toBe(50);
    expect(getNpcFavorability(freezer.state, 'neighbor_mei')).toBe(52);
    expect(ensureNeighborState(freezer.state).pendingFollowups).toContain('mei_mungbean');

    const claimedSoup = claimNeighborFollowup(freezer.state, config, 'mei_mungbean');
    expect(claimedSoup.ok).toBe(true);
    expect(claimedSoup.state.stats.stress).toBe(34);
    expect(claimedSoup.message).toContain('绿豆汤');
  });

  it('马叔两个小事件（赊账 / 卸货）及补钱送蛋后续精确', () => {
    const base = makeState({ npcFavorability: { neighbor_ma: 26 } });
    const credit = resolveNeighborEventChoice(base, config, 'neighbor_ma', 'ma_credit_soy', 'on_credit');
    expect(getNpcFavorability(credit.state, 'neighbor_ma')).toBe(31);
    expect(ensureNeighborState(credit.state).maDebtYuan).toBe(8);
    expect(ensureNeighborState(credit.state).pendingFollowups).toContain('ma_repay_soy');

    const repaid = claimNeighborFollowup(credit.state, config, 'ma_repay_soy');
    expect(repaid.ok).toBe(true);
    expect(repaid.state.cash).toBe(192);
    expect(hasInventoryItem(repaid.state, 'grocery_pack')).toBe(true);
    expect(repaid.message).toContain('两颗鸡蛋');

    const unload = resolveNeighborEventChoice(makeState(), config, 'neighbor_ma', 'ma_unload_cargo', 'unload_all');
    expect(unload.state.stats.stamina).toBe(48);
    expect(unload.state.stats.stress).toBe(37);
    expect(getNpcFavorability(unload.state, 'neighbor_ma')).toBe(32);

    const watch = resolveNeighborEventChoice(makeState(), config, 'neighbor_ma', 'ma_unload_cargo', 'watch_cart');
    expect(getNpcFavorability(watch.state, 'neighbor_ma')).toBe(23);
    expect(getNpcFavorability(watch.state, 'neighbor_mei')).toBe(21);
  });

  it('交汇句接入陈姐与老周对话池，且高好感下邻里档案展示交汇句', () => {
    const s = talkToNeighbor(
      talkToNeighbor(makeState({ npcFavorability: { neighbor_qin: 75, neighbor_mei: 75, neighbor_ma: 75 } }), 'neighbor_qin').state,
      'neighbor_ma',
    ).state;
    expect(getNeighborCrossoverQuote(s, 'neighbor_qin')?.speaker).toBe('陈姐');
    expect(getNeighborCrossoverQuote(s, 'neighbor_mei')?.speaker).toBe('陈姐');
    expect(getNeighborCrossoverQuote(s, 'neighbor_ma')?.speaker).toBe('老周');

    const chenSamples = new Set<string>();
    const zhouSamples = new Set<string>();
    for (let i = 1; i < 40; i++) {
      chenSamples.add(getChenDialogue(s, createRng(i)));
      zhouSamples.add(getZhouDialogue(s, createRng(i)));
    }
    expect(chenSamples.has(NEIGHBOR_PROFILES.neighbor_qin.crossover.line)).toBe(true);
    expect(chenSamples.has(NEIGHBOR_PROFILES.neighbor_mei.crossover.line)).toBe(true);
    expect(zhouSamples.has(NEIGHBOR_PROFILES.neighbor_ma.crossover.line)).toBe(true);
  });
});

it('择菜桌和收音机只在对应的活动地点出现', () => {
  const props = (minute: number, rain = false) =>
    getActiveNeighborsAt(minute, rain).map(n => n.prop).filter(Boolean);
  expect(props(360)).toEqual([]);
  expect(props(510)).toEqual(['prepTable']);
  expect(props(959)).toEqual(['radio', 'prepTable']);
  expect(props(960)).toEqual(['radio']);
  expect(props(990, true)).toEqual([]);
  expect(props(1050)).toEqual(['radio', 'prepTable']);
});

it('周姨下午离开楼道去巷口接娃，放学后回楼下', () => {
  const mei = (m: number) => getActiveNeighborsAt(m).find(n => n.id === 'neighbor_mei');
  expect(mei(959)?.x).toBe(-160);
  expect(mei(960)).toMatchObject({ x: 92, y: 325, activity: '巷口接娃' });
  expect(getNeighborDialogue(makeState({ clockMinutes: 1049 }), 'neighbor_mei')).toContain('放学');
  expect(mei(1050)?.x).toBe(-160);
});

describe('周姨的酱油回访', () => {
  function choose(choice: string) {
    const s = talkToNeighbor(makeState({ clockMinutes: 530 }), 'neighbor_mei').state;
    return resolveNeighborEventChoice(s, config, 'neighbor_mei', 'mei_borrow_soy', choice).state;
  }
  it('拒绝有记忆，重开对话不能再改选或加好感', () => {
    const s = choose('no_soy');
    const visit = revisitMei(JSON.parse(JSON.stringify(s)));
    expect(visit.greeting).toContain('咱俩家里都没酱油');
    expect(revisitMei(visit.state).greeting).toBeUndefined();
    expect(talkToNeighbor(visit.state, 'neighbor_mei').state.npcFavorability).toEqual(s.npcFavorability);
    expect(resolveNeighborEventChoice(visit.state, config, 'neighbor_mei', 'mei_borrow_soy', 'give_new').ok).toBe(false);
    expect(claimNeighborFollowup(visit.state, config, 'mei_radish').ok).toBe(false);
    expect(revisitMei(choose('lend_bottle')).greeting).toContain('半瓶');
    expect(choose('lend_bottle').neighborState?.pendingFollowups).toEqual([]);
  });
  it('不在楼道和接娃时不能领，满包保留，存读档不重复发', () => {
    const s = choose('give_new');
    for (const clockMinutes of [720, 970, 1300]) {
      expect(revisitMei({ ...s, clockMinutes }).greeting).toBeUndefined();
    }
    const back = revisitMei(s).state;
    const claim = (st: GameState) => claimNeighborFollowup(st, config, 'mei_radish');
    expect(claim({ ...back, clockMinutes: 980 }).ok).toBe(false);
    const full = { ...back, inventoryState: { ...getInventoryState(back), baseCapacity: 0 } };
    expect(claim(full)).toMatchObject({ ok: false, state: full });
    const paid = claim(back);
    expect(paid.ok).toBe(true);
    expect(paid.state.stats.stamina).toBe(back.stats.stamina + 6);
    expect(paid.state.stats.stress).toBe(back.stats.stress - 3);
    expect(claim(JSON.parse(JSON.stringify(paid.state)))).toMatchObject({ ok: false, state: paid.state });
  });
  it('旧档不猜测选项，既有待领回礼仍可收', () => {
    const old = choose('give_new');
    delete old.neighborState!.meiSoy;
    expect(revisitMei(old).greeting).toBeUndefined();
    expect(claimNeighborFollowup(old, config, 'mei_radish').ok).toBe(true);
  });
});

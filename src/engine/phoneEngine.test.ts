import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { GameConfigBundle, InteriorDef, RoadNetworkDef } from '../types/game';
import { createNewGame, startNextQuarter } from './gameLoop';
import { hasInventoryItem } from './inventoryEngine';
import {
  acceptPhoneCommission,
  advancePhoneDayAndDeliver,
  buyPxxItem,
  buyTgBlackMarketItem,
  buyTgUndergroundIntel,
  claimPhoneCommission,
  clearTgChatHistory,
  ensurePhoneState,
  generatePxxDailyShelf,
  generateQuarterNews,
  getCommissionProgress,
  getPhoneContacts,
  getTgEvidenceCount,
  getTgMonitoringStatus,
  GRAY_BLACK_ITEM_IDS,
  inquireContact,
  isPxxEligibleItem,
  RARE_PXX_ITEM_IDS,
  runTgRecruitOrSettle,
  sendContactGift,
  unlockHiddenTg,
} from './phoneEngine';
import { createRng } from './rng';

function loadFullDiskConfig(): GameConfigBundle {
  const dataDir = path.resolve(process.cwd(), 'public/data');
  const read = <T>(file: string): T =>
    JSON.parse(fs.readFileSync(path.join(dataDir, file), 'utf8')) as T;

  return {
    origins: read('origins.json'),
    talents: read('talents.json'),
    skills: read('skills.json'),
    routes: read('routes.json'),
    trends: read('trends.json'),
    npcs: read('npcs.json'),
    events: read('events.json'),
    endings: read('endings.json'),
    locations: read('locations.json'),
    parttime: read('parttime.json'),
    stress: read('stress.json'),
    items: read('items.json'),
    careers: read('careers.json'),
    interiors: read<InteriorDef[]>('interiors.json'),
    roads: {
      business: read<RoadNetworkDef>('roads_business.json'),
      living: read<RoadNetworkDef>('roads_living.json'),
    },
  };
}

describe('Task 3 Smartphone UI Engine (5 Apps)', () => {
  const config = loadFullDiskConfig();

  it('① 拼夕夕：每日随机上架 8-12 件，绝不含灰黑道具，稀有低概率，价格±20%，限购1-3，售罄即无，次日到货', () => {
    const walkieTalkie = config.items.find((i) => i.id === 'walkie_talkie')!;
    const capMask = config.items.find((i) => i.id === 'cap_mask')!;
    expect(GRAY_BLACK_ITEM_IDS.has('walkie_talkie')).toBe(true);
    expect(isPxxEligibleItem(walkieTalkie)).toBe(false);
    expect(GRAY_BLACK_ITEM_IDS.has('cap_mask')).toBe(false);
    expect(isPxxEligibleItem(capMask)).toBe(true);
    expect(config.items.filter(isPxxEligibleItem).length).toBeGreaterThanOrEqual(12);

    let rareTotal = 0;
    let totalSlots = 0;
    for (let seed = 1; seed <= 30; seed += 1) {
      const shelf = generatePxxDailyShelf(config, createRng(seed * 97));
      expect(shelf.length).toBeGreaterThanOrEqual(8);
      expect(shelf.length).toBeLessThanOrEqual(12);
      for (const entry of shelf) {
        expect(GRAY_BLACK_ITEM_IDS.has(entry.itemId)).toBe(false);
        expect(entry.itemId).not.toBe('walkie_talkie');
        expect(entry.discountPct).toBeGreaterThanOrEqual(-20);
        expect(entry.discountPct).toBeLessThanOrEqual(20);
        expect(entry.maxLimit).toBeGreaterThanOrEqual(1);
        expect(entry.maxLimit).toBeLessThanOrEqual(3);
        expect(entry.stock).toBe(entry.maxLimit);
        if (RARE_PXX_ITEM_IDS.has(entry.itemId)) rareTotal += 1;
        totalSlots += 1;
      }
    }
    // 稀有道具占比显著低于常规道具
    expect(rareTotal / totalSlots).toBeLessThan(0.25);

    // 下单后不立刻进包，买满限购即售罄，次日推进才自动派送进背包
    let state = createNewGame(config, 'urban_village_youth', ['number_sense'], 'normal', 2026);
    state.cash = 100000;
    const phone = ensurePhoneState(state, config);
    const target = phone.pxxShelf.find((x) => {
      const def = config.items.find((i) => i.id === x.itemId);
      return Boolean(def?.stackable);
    }) ?? phone.pxxShelf[0];

    const hadBefore = hasInventoryItem(state, target.itemId);
    for (let k = 0; k < target.maxLimit; k += 1) {
      const bought = buyPxxItem(state, config, target.itemId);
      expect(bought.ok).toBe(true);
      state = bought.state;
    }
    // 限购已空 -> 售罄拒买
    const soldOutTry = buyPxxItem(state, config, target.itemId);
    expect(soldOutTry.ok).toBe(false);
    expect(soldOutTry.message).toContain('售罄');

    // 当日尚未到货
    if (!hadBefore) {
      expect(hasInventoryItem(state, target.itemId)).toBe(false);
    }
    expect(state.phoneState!.pendingDeliveries.some((d) => d.itemId === target.itemId)).toBe(true);

    // 推进次日 -> 自动派送入包并刷新货架
    const delivered = advancePhoneDayAndDeliver(state, config, createRng(999));
    expect(delivered.deliveredNames.length).toBeGreaterThanOrEqual(1);
    expect(hasInventoryItem(delivered.state, target.itemId)).toBe(true);
    expect(delivered.state.phoneState!.pxxShelfDay).toBe(phone.day + 1);
  });

  it('② 小城头条：每季生成 3-5 条新闻，覆盖风口预告/严打预警/政策变化/NPC八卦', () => {
    const state = createNewGame(config, 'urban_village_youth', [], 'normal', 88);
    const news = generateQuarterNews(state, config, createRng(88));
    expect(news.length).toBeGreaterThanOrEqual(3);
    expect(news.length).toBeLessThanOrEqual(5);
    const cats = new Set(news.map((n) => n.category));
    expect(cats.has('trend_preview')).toBe(true);
    expect(cats.has('crackdown_warning')).toBe(true);
    expect(cats.has('policy_change')).toBe(true);
    expect(cats.has('npc_gossip')).toBe(true);
  });

  it('③ 接单大厅：支持接取委托、实时进度追踪与达标领赏', () => {
    let state = createNewGame(config, 'urban_village_youth', [], 'normal', 555);
    const phone = ensurePhoneState(state, config);
    const hallTask = phone.commissions.find((c) => c.channel === 'hall' && c.metric === 'actions_taken')!;
    expect(hallTask).toBeDefined();

    const accepted = acceptPhoneCommission(state, config, hallTask.id);
    expect(accepted.ok).toBe(true);
    state = accepted.state;

    // 尚未完成行动不能领奖
    const earlyClaim = claimPhoneCommission(state, config, hallTask.id);
    expect(earlyClaim.ok).toBe(false);

    // 完成目标行动数后可领奖
    state = {
      ...state,
      statsSummary: {
        ...state.statsSummary,
        actionsTaken: state.statsSummary.actionsTaken + hallTask.targetValue,
      },
    };
    const activeTask = state.phoneState!.commissions.find((c) => c.id === hallTask.id)!;
    expect(getCommissionProgress(state, activeTask).completed).toBe(true);

    const cashBefore = state.cash;
    const claimed = claimPhoneCommission(state, config, hallTask.id);
    expect(claimed.ok).toBe(true);
    expect(claimed.state.cash).toBe(cashBefore + hallTask.rewardCash);
  });

  it('④ 通讯录：完整展示 27 个 NPC 的实时位置与好感，支持送礼与打听', () => {
    let state = createNewGame(config, 'urban_village_youth', [], 'normal', 321);
    state.cash = 5000;
    const contacts = getPhoneContacts(state, config);
    expect(contacts.length).toBe(27);
    for (const c of contacts) {
      expect(c.location).not.toBeNull();
      expect(c.npc.role.length).toBeGreaterThan(0);
    }

    const firstNpcId = contacts[0].npc.id;
    const favBefore = contacts[0].favorability;

    const gifted = sendContactGift(state, config, firstNpcId, 'redpacket');
    expect(gifted.ok).toBe(true);
    state = gifted.state;

    const inquired = inquireContact(state, config, firstNpcId);
    expect(inquired.ok).toBe(true);
    expect(inquired.intel.length).toBeGreaterThan(5);
    state = inquired.state;

    const updated = getPhoneContacts(state, config).find((c) => c.npc.id === firstNpcId)!;
    expect(updated.favorability).toBe(favBefore + 7); // +5 gift +2 inquire
    expect(updated.giftedThisTurn).toBe(true);
    expect(updated.inquiredThisTurn).toBe(true);
  });

  it('⑤ 隐藏 TG：暗号/长按解锁，黑市道具、暗账结算、地下情报留存证据，高热度监控预警且可删记录清零证据', () => {
    let state = createNewGame(config, 'urban_village_youth', [], 'normal', 404);
    state.cash = 50000;
    state.stats.heat = 60;

    // 错误暗号拒绝，正确暗号 404 解锁
    expect(unlockHiddenTg(state, config, 'passcode', '123').ok).toBe(false);
    const unlocked = unlockHiddenTg(state, config, 'passcode', '404');
    expect(unlocked.ok).toBe(true);
    state = unlocked.state;
    expect(state.phoneState!.tgUnlocked).toBe(true);

    // 黑市道具包含灰黑道具（含对讲机），下单产生涉敏证据并提升热度
    expect(state.phoneState!.tgBlackMarketItems.some((x) => x.itemId === 'walkie_talkie')).toBe(true);
    const bmItem = state.phoneState!.tgBlackMarketItems[0];
    expect(GRAY_BLACK_ITEM_IDS.has(bmItem.itemId)).toBe(true);
    const bmRes = buyTgBlackMarketItem(state, config, bmItem.itemId);
    expect(bmRes.ok).toBe(true);
    state = bmRes.state;

    // 暗账结算 + 地下情报
    const settleRes = runTgRecruitOrSettle(state, config, 'gray_settle');
    expect(settleRes.ok).toBe(true);
    state = settleRes.state;

    const intelRes = buyTgUndergroundIntel(state, config);
    expect(intelRes.ok).toBe(true);
    state = intelRes.state;

    const evidenceBefore = getTgEvidenceCount(state.phoneState!);
    expect(evidenceBefore).toBeGreaterThanOrEqual(3);
    const monitor = getTgMonitoringStatus(state, state.phoneState!);
    expect(monitor.monitored).toBe(true);
    expect(monitor.level).toBe('critical');

    // 高热度跨季不删记录会触发取证热度惩罚
    const summaryState = { ...state, phase: 'summary' as const };
    const nextQUnwiped = startNextQuarter(summaryState, config, createRng(12));
    expect(nextQUnwiped.logs.some((l) => l.text.includes('TG取证风险'))).toBe(true);

    // 一键删记录清空全部涉敏证据
    const cleared = clearTgChatHistory(state, config);
    expect(cleared.ok).toBe(true);
    expect(cleared.clearedCount).toBe(evidenceBefore);
    expect(getTgEvidenceCount(cleared.state.phoneState!)).toBe(0);
  });
});

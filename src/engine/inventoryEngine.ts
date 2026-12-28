import type {
  GameConfigBundle,
  GameState,
  InventorySlot,
  InventoryState,
  ItemCategory,
  ItemDef,
} from '../types/game';
import { clamp, formatMoney, getAgeAndQuarter, getNetWorth } from './formatters';
import {
  getEffectiveSkillLevel,
  getEffectiveSkills,
  getEffectiveStat,
  getEffectiveStats,
  getInventoryPassiveModifiers,
  type InventoryPassiveModifiers,
} from './itemModifiers';
import { applyStressDelta, computeStaminaMax } from './stressEngine';

export {
  getEffectiveSkillLevel,
  getEffectiveSkills,
  getEffectiveStat,
  getEffectiveStats,
  getInventoryPassiveModifiers,
};
export type { InventoryPassiveModifiers };

export const DEFAULT_INVENTORY_STATE: InventoryState = {
  baseCapacity: 12,
  items: [
    { itemId: 'cash_wallet', quantity: 1 },
    { itemId: 'smartphone', quantity: 1 },
    { itemId: 'bank_card', quantity: 1 },
  ],
  bankSavings: 0,
  bankFrozen: false,
  smokeStreak: 0,
  smokedThisTurn: false,
  nicotineAddicted: false,
  energyDrinksThisTurn: 0,
  ebikeLevel: 0,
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

export function getInventoryState(state: GameState): InventoryState {
  return state.inventoryState ?? {
    ...DEFAULT_INVENTORY_STATE,
    items: DEFAULT_INVENTORY_STATE.items.map((x) => ({ ...x })),
  };
}

export function getInventoryCapacity(
  state: GameState,
  config: GameConfigBundle,
): number {
  const inv = getInventoryState(state);
  const itemMap = new Map(config.items.map((i) => [i.id, i]));
  let bonus = 0;
  for (const slot of inv.items) {
    const def = itemMap.get(slot.itemId);
    if (def?.effects?.capacityBonus) {
      bonus += def.effects.capacityBonus * slot.quantity;
    }
  }
  return inv.baseCapacity + bonus;
}

export function getUsedInventorySlots(
  state: GameState,
  config: GameConfigBundle,
): number {
  const inv = getInventoryState(state);
  const itemMap = new Map(config.items.map((i) => [i.id, i]));
  return inv.items.reduce((sum, slot) => {
    const def = itemMap.get(slot.itemId);
    return sum + (def?.slots ?? 1);
  }, 0);
}

export function hasInventoryItem(state: GameState, itemId: string): boolean {
  const inv = getInventoryState(state);
  return inv.items.some((s) => s.itemId === itemId && s.quantity > 0);
}

export function addItemToInventory(
  state: GameState,
  config: GameConfigBundle,
  itemId: string,
  qty = 1,
): { ok: boolean; message: string; state: GameState } {
  const def = config.items.find((i) => i.id === itemId);
  if (!def) return { ok: false, message: '未知道具', state };
  const inv = getInventoryState(state);

  // Special non-slot permanent bag expansion
  if (itemId === 'backpack_expand') {
    return {
      ok: true,
      message: `装备「${def.name}」，背包上限永久 +${def.effects?.capacityBonus ?? 4} 格`,
      state: {
        ...state,
        inventoryState: {
          ...inv,
          baseCapacity: inv.baseCapacity + (def.effects?.capacityBonus ?? 4),
        },
      },
    };
  }

  const nextItems: InventorySlot[] = inv.items.map((s) => ({ ...s }));
  let remaining = qty;

  if (def.stackable) {
    for (const slot of nextItems) {
      if (slot.itemId === itemId && slot.quantity < def.maxStack) {
        const take = Math.min(remaining, def.maxStack - slot.quantity);
        slot.quantity += take;
        remaining -= take;
        if (remaining <= 0) break;
      }
    }
  }

  const maxCap = getInventoryCapacity(state, config);
  while (remaining > 0) {
    const used = nextItems.reduce((sum, s) => {
      const d = config.items.find((x) => x.id === s.itemId);
      return sum + (d?.slots ?? 1);
    }, 0);
    if (used + def.slots > maxCap) {
      return {
        ok: false,
        message: `背包空间已满（${used}/${maxCap} 格），请先清理或出售物品`,
        state,
      };
    }
    const addAmt = def.stackable ? Math.min(remaining, def.maxStack) : 1;
    nextItems.push({ itemId, quantity: addAmt });
    remaining -= addAmt;
  }

  return {
    ok: true,
    message: `获得 ${def.icon} ${def.name} ×${qty}`,
    state: {
      ...state,
      inventoryState: {
        ...inv,
        items: nextItems,
      },
    },
  };
}

export function removeItemFromInventory(
  state: GameState,
  itemId: string,
  qty = 1,
): GameState {
  const inv = getInventoryState(state);
  let remaining = qty;
  const nextItems: InventorySlot[] = [];

  for (const slot of inv.items) {
    if (slot.itemId === itemId && remaining > 0) {
      if (slot.quantity > remaining) {
        nextItems.push({ ...slot, quantity: slot.quantity - remaining });
        remaining = 0;
      } else {
        remaining -= slot.quantity;
      }
    } else {
      nextItems.push({ ...slot });
    }
  }

  return {
    ...state,
    inventoryState: {
      ...inv,
      items: nextItems,
    },
  };
}

export function buyShopItem(
  state: GameState,
  config: GameConfigBundle,
  itemId: string,
): { ok: boolean; message: string; state: GameState } {
  const def = config.items.find((i) => i.id === itemId);
  if (!def || def.price <= 0) return { ok: false, message: '该物品不可购买', state };

  const inv = getInventoryState(state);
  if (itemId === 'ebike_key' && hasInventoryItem(state, 'ebike_key')) {
    if (inv.ebikeLevel >= 2) {
      return { ok: false, message: '电动车已升至满级', state };
    }
    const upgradePrice = 4000;
    if (state.cash < upgradePrice) {
      return { ok: false, message: `升级双电续航电动车需 ${formatMoney(upgradePrice)}`, state };
    }
    let next: GameState = {
      ...state,
      cash: state.cash - upgradePrice,
      inventoryState: { ...inv, ebikeLevel: 2 },
    };
    next = appendLog(next, 'info', `升级改装电动车至 Lv.2（-${formatMoney(upgradePrice)}），外卖配送效率暴涨！`);
    return { ok: true, message: '电动车已升级至 Lv.2', state: next };
  }

  if (!def.stackable && hasInventoryItem(state, itemId)) {
    return { ok: false, message: `你已持有「${def.name}」`, state };
  }
  if (state.cash < def.price) {
    return { ok: false, message: `现金不足（需 ${formatMoney(def.price)}）`, state };
  }

  const added = addItemToInventory(state, config, itemId, 1);
  if (!added.ok) return added;

  let next: GameState = {
    ...added.state,
    cash: added.state.cash - def.price,
  };
  if (itemId === 'ebike_key') {
    next = {
      ...next,
      inventoryState: {
        ...getInventoryState(next),
        ebikeLevel: Math.max(1, getInventoryState(next).ebikeLevel),
      },
    };
  }

  // Apply immediate item effects on acquisition (e.g. reputationDelta, staminaMax boost, fake_id heat risk)
  const eff = def.effects;
  if (eff?.reputationDelta) {
    next = {
      ...next,
      stats: {
        ...next.stats,
        reputation: clamp(next.stats.reputation + eff.reputationDelta, -100, 100),
      },
    };
  }
  if (eff?.statsDelta?.stamina || eff?.statsDelta?.physique) {
    const nextMax = computeStaminaMax(next, config);
    next = {
      ...next,
      stats: {
        ...next.stats,
        staminaMax: nextMax,
        stamina: eff.statsDelta.stamina
          ? clamp(next.stats.stamina + eff.statsDelta.stamina, 0, nextMax)
          : next.stats.stamina,
      },
    };
  }

  const effectHints: string[] = [];
  if (eff?.statsDelta?.charm) effectHints.push(`魅力 +${eff.statsDelta.charm}`);
  if (eff?.statsDelta?.physique) effectHints.push(`体魄 +${eff.statsDelta.physique}`);
  if (eff?.statsDelta?.stamina) effectHints.push(`体力上限 +${eff.statsDelta.stamina}`);
  if (eff?.reputationDelta) effectHints.push(`声望 +${eff.reputationDelta}`);
  if (eff?.incomeMultiplier && eff.incomeMultiplier > 1) {
    effectHints.push(`营收 +${Math.round((eff.incomeMultiplier - 1) * 100)}%`);
  }
  if (eff?.giftValue) effectHints.push(`送礼好感加成 +${eff.giftValue}`);
  const hintSuffix = effectHints.length > 0 ? `（${effectHints.join('，')}）` : '';

  next = appendLog(next, 'info', `购买 ${def.icon}${def.name}（-${formatMoney(def.price)}）${hintSuffix}。`);
  return { ok: true, message: `已购买 ${def.name}${hintSuffix}`, state: next };
}

export function drinkLimitReached(state: GameState, itemId: string): boolean {
  return itemId === 'energy_drink' && getInventoryState(state).energyDrinksThisTurn >= 2;
}

export function useInventoryItem(
  state: GameState,
  config: GameConfigBundle,
  itemId: string,
): { ok: boolean; message: string; state: GameState } {
  if (!hasInventoryItem(state, itemId)) {
    return { ok: false, message: '背包中没有该道具', state };
  }
  const def: ItemDef | undefined = config.items.find((i) => i.id === itemId);
  const isSelfUsable =
    def?.category === 'consumable' ||
    Boolean(
      def?.effects?.stressDelta ||
        def?.effects?.staminaDelta ||
        def?.effects?.energyDelta,
    );
  if (!def || !isSelfUsable) {
    return { ok: false, message: '该道具不可直接消耗使用', state };
  }

  if (drinkLimitReached(state, itemId)) {
    return { ok: false, message: '本季度已喝 2 瓶功能饮料，再喝心脏受不了！', state };
  }

  let next = removeItemFromInventory(state, itemId, 1);
  const nextInv = getInventoryState(next);

  if (itemId === 'cigarette') {
    const nextStreak = nextInv.smokeStreak + 1;
    const newlyAddicted = !nextInv.nicotineAddicted && nextStreak >= 3;
    next = {
      ...next,
      inventoryState: {
        ...nextInv,
        smokeStreak: nextStreak,
        smokedThisTurn: true,
        nicotineAddicted: nextInv.nicotineAddicted || newlyAddicted,
      },
    };
    next = applyStressDelta(next, config, def.effects?.stressDelta ?? -5);
    next = appendLog(
      next,
      newlyAddicted ? 'risk' : 'info',
      newlyAddicted
        ? '抽了一根烟（压力 -5）……但连续抽烟已染上「烟瘾」！以后每季不抽压力 +3（可去中心医院戒烟）。'
        : '点了一根老牌香烟吞云吐雾，压力 -5。',
    );
    return {
      ok: true,
      message: newlyAddicted ? '压力 -5，警告：已染上烟瘾！' : '抽烟减压 -5',
      state: next,
    };
  }

  if (itemId === 'energy_drink') {
    next = {
      ...next,
      inventoryState: {
        ...nextInv,
        energyDrinksThisTurn: nextInv.energyDrinksThisTurn + 1,
      },
      stats: {
        ...next.stats,
        energy: next.stats.energy + (def.effects?.energyDelta ?? 1),
      },
    };
    if (def.effects?.stressDelta) {
      next = applyStressDelta(next, config, def.effects.stressDelta);
    }
    next = appendLog(next, 'info', '喝下一罐功能饮料，精力 AP +1！');
    return { ok: true, message: '精力 AP +1', state: next };
  }

  if (itemId === 'medicine_kit') {
    next = {
      ...next,
      stats: {
        ...next.stats,
        stamina: clamp(
          next.stats.stamina + (def.effects?.staminaDelta ?? 18),
          0,
          next.stats.staminaMax,
        ),
      },
    };
    next = appendLog(next, 'info', '使用外伤急救药包，体力恢复 +18。');
    return { ok: true, message: '体力 +18', state: next };
  }

  if (def.effects?.stressDelta || def.effects?.staminaDelta || def.effects?.energyDelta) {
    if (def.effects.stressDelta) {
      next = applyStressDelta(next, config, def.effects.stressDelta);
    }
    if (def.effects.staminaDelta) {
      next = {
        ...next,
        stats: {
          ...next.stats,
          stamina: clamp(next.stats.stamina + def.effects.staminaDelta, 0, next.stats.staminaMax),
        },
      };
    }
    if (def.effects.energyDelta) {
      next = {
        ...next,
        stats: {
          ...next.stats,
          energy: next.stats.energy + def.effects.energyDelta,
        },
      };
    }
    const label = def.id === 'maotai' ? '开了一瓶飞天茅台独酌一口，压力 -15！' : `使用了 ${def.name}`;
    next = appendLog(next, 'info', label);
    return {
      ok: true,
      message: def.effects.stressDelta ? `压力 ${def.effects.stressDelta}` : `${def.name} 已生效`,
      state: next,
    };
  }

  return { ok: false, message: '暂无使用效果', state };
}

export function sellInventoryCategories(
  state: GameState,
  config: GameConfigBundle,
  categories: ItemCategory[],
  mode: 'fence' | 'waste',
): { ok: boolean; message: string; state: GameState } {
  const inv = getInventoryState(state);
  const itemMap = new Map(config.items.map((i) => [i.id, i]));
  const hasRefurbish = state.businesses.some((b) => b.routeId === 'phone_refurbish');
  const craftLvl = getEffectiveSkillLevel(state, config, 'craft');
  const craftBonus = 1 + craftLvl * 0.08;

  let totalValue = 0;
  let soldCount = 0;
  const remaining: InventorySlot[] = [];

  for (const slot of inv.items) {
    const def = itemMap.get(slot.itemId);
    if (!def || !categories.includes(def.category)) {
      remaining.push(slot);
      continue;
    }
    let unitPrice = def.sellPrice;
    if (mode === 'fence') {
      unitPrice = Math.round(unitPrice * 0.85);
    } else if (def.id === 'found_old_phone') {
      unitPrice = Math.round(unitPrice * (hasRefurbish ? 1.45 : craftBonus));
    } else if (def.category === 'trash') {
      unitPrice = Math.round(unitPrice * (1 + craftLvl * 0.05));
    }
    totalValue += unitPrice * slot.quantity;
    soldCount += slot.quantity;
  }

  if (soldCount === 0) {
    return {
      ok: false,
      message: mode === 'fence' ? '背包里没有可销赃的赃物或值钱物件' : '背包里没有可回收的废品',
      state,
    };
  }

  let next: GameState = {
    ...state,
    cash: state.cash + totalValue,
    inventoryState: {
      ...inv,
      items: remaining,
    },
    statsSummary: {
      ...state.statsSummary,
      totalEarned: state.statsSummary.totalEarned + totalValue,
    },
  };

  if (mode === 'fence') {
    next.stats.heat = clamp(next.stats.heat + 2, 0, 100);
    next = appendLog(next, 'risk', `黑市/当铺低声清点销赃 ${soldCount} 件物件，现金入账 ${formatMoney(totalValue)}。`);
  } else {
    next = appendLog(next, 'income', `在垃圾场过磅清算 ${soldCount} 件回收物，结款 ${formatMoney(totalValue)}！`);
  }
  return { ok: true, message: `变现成功，进账 ${formatMoney(totalValue)}`, state: next };
}

export function bankDeposit(state: GameState, amount: number): { ok: boolean; message: string; state: GameState } {
  const inv = getInventoryState(state);
  if (inv.bankFrozen) return { ok: false, message: '警方风控冻结中！请先把热度降至「风声渐紧」以下', state };
  if (amount <= 0 || state.cash < amount) return { ok: false, message: '可用现金不足', state };

  let next: GameState = {
    ...state,
    cash: state.cash - amount,
    inventoryState: { ...inv, bankSavings: inv.bankSavings + amount },
  };
  next = appendLog(next, 'info', `银行卡存入 ${formatMoney(amount)}（当前存款 ${formatMoney(inv.bankSavings + amount)}）。`);
  return { ok: true, message: `已存入 ${formatMoney(amount)}`, state: next };
}

export function bankWithdraw(state: GameState, amount: number): { ok: boolean; message: string; state: GameState } {
  const inv = getInventoryState(state);
  if (inv.bankFrozen) return { ok: false, message: '银行卡冻结中，暂时无法取款！', state };
  if (amount <= 0 || inv.bankSavings < amount) return { ok: false, message: '银行卡存款余额不足', state };

  let next: GameState = {
    ...state,
    cash: state.cash + amount,
    inventoryState: { ...inv, bankSavings: inv.bankSavings - amount },
  };
  next = appendLog(next, 'info', `银行卡取出 ${formatMoney(amount)} 至现金钱包。`);
  return { ok: true, message: `已取出 ${formatMoney(amount)}`, state: next };
}

export function bankTakeLoan(state: GameState, amount: number): { ok: boolean; message: string; state: GameState } {
  const inv = getInventoryState(state);
  if (inv.bankFrozen) return { ok: false, message: '银行卡冻结中，无法授信贷款', state };
  const maxCredit = Math.max(20000, Math.round(getNetWorth(state) * 0.4));
  if (state.debt + amount > maxCredit) {
    return { ok: false, message: `超出授信额度（总负债上限 ${formatMoney(maxCredit)}）`, state };
  }
  let next: GameState = {
    ...state,
    cash: state.cash + amount,
    debt: state.debt + amount,
  };
  next = appendLog(next, 'info', `通过银行卡办理正规低息贷款 ${formatMoney(amount)}（总负债 ${formatMoney(next.debt)}）。`);
  return { ok: true, message: `贷款到账 ${formatMoney(amount)}`, state: next };
}

export function bankRepayDebt(state: GameState, amount: number): { ok: boolean; message: string; state: GameState } {
  const repay = Math.min(amount, state.debt);
  if (repay <= 0) return { ok: false, message: '当前无待还负债', state };
  if (state.cash < repay) return { ok: false, message: '现金不足以偿还该金额', state };

  let next: GameState = {
    ...state,
    cash: state.cash - repay,
    debt: state.debt - repay,
  };
  next = appendLog(next, 'info', `主动偿还银行债务 ${formatMoney(repay)}。`);
  return { ok: true, message: `已还款 ${formatMoney(repay)}`, state: next };
}

export function settleInventoryForQuarter(state: GameState, config: GameConfigBundle): GameState {
  const inv = getInventoryState(state);
  let nextInv = { ...inv };
  let next = { ...state };

  // 1. Bank interest & heat freeze
  if (nextInv.bankSavings > 0 && !nextInv.bankFrozen) {
    const interest = Math.round(nextInv.bankSavings * 0.025);
    nextInv.bankSavings += interest;
    if (interest >= 100) {
      next = appendLog(next, 'income', `银行卡存款季度结息 +${formatMoney(interest)}。`);
    }
  }
  if (!nextInv.bankFrozen && next.stats.heat >= 80) {
    nextInv.bankFrozen = true;
    next = appendLog(next, 'risk', '警方热度达「专案高压」，名下银行卡被风控临时冻结！');
  } else if (nextInv.bankFrozen && next.stats.heat < 55) {
    nextInv.bankFrozen = false;
    next = appendLog(next, 'info', '热度回落，名下银行卡风控解除！');
  }

  // 2. Nicotine addiction check
  if (nextInv.nicotineAddicted && !nextInv.smokedThisTurn) {
    next = applyStressDelta(next, config, 3);
    next = appendLog(next, 'risk', '本季未抽烟导致烟瘾发作烦躁，压力 +3。');
  }
  if (!nextInv.smokedThisTurn && !nextInv.nicotineAddicted) {
    nextInv.smokeStreak = 0;
  }

  nextInv.smokedThisTurn = false;
  nextInv.energyDrinksThisTurn = 0;

  return {
    ...next,
    inventoryState: nextInv,
  };
}

import { describe, expect, it } from 'vitest';
import { createTrialLedger, GOODS, TRIAL_RULES } from './ledger';

describe('试玩账本', () => {
  it('开局快照符合口径', () => {
    const ledger = createTrialLedger();
    const state = ledger.getState();
    expect(state.cash).toBe(TRIAL_RULES.initialCash);
    expect(state.time).toBe(0);
    expect(state.inventory).toEqual({ drink: 0, snack: 0 });
    expect(state.prices).toEqual({
      drink: GOODS.drink.defaultPrice,
      snack: GOODS.snack.defaultPrice,
    });
    expect(state.phase).toBe('home');
    expect(state.objective).toContain('60');
  });

  it('第一版数值口径：成本／基准售价为 4／8、10／17', () => {
    expect([GOODS.drink.cost, GOODS.drink.defaultPrice]).toEqual([4, 8]);
    expect([GOODS.snack.cost, GOODS.snack.defaultPrice]).toEqual([10, 17]);
    expect(TRIAL_RULES.initialCash).toBe(100);
    expect(TRIAL_RULES.rentDue).toBe(60);
  });

  it('只读快照改不动账本', () => {
    const ledger = createTrialLedger();
    const state = ledger.getState();
    state.cash = 0;
    state.inventory.drink = 99;
    expect(ledger.getState().cash).toBe(100);
    expect(ledger.getState().inventory.drink).toBe(0);
  });

  it('进货扣钱、加库存，余额不足就不变', () => {
    const ledger = createTrialLedger();
    expect(ledger.dispatch({ type: 'purchase', quantities: { drink: 20, snack: 0 } }).ok).toBe(true);
    expect(ledger.getState().cash).toBe(20);
    expect(ledger.getState().inventory.drink).toBe(20);

    const before = ledger.getState();
    const result = ledger.dispatch({ type: 'purchase', quantities: { drink: 6, snack: 0 } });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('现金不足');
    expect(ledger.getState()).toEqual(before);
  });

  it('没货不能开摊；夜市口 15 元只扣一次', () => {
    const ledger = createTrialLedger();
    const noStock = ledger.dispatch({ type: 'startSelling', stall: 'alley' });
    expect(noStock.ok).toBe(false);

    ledger.dispatch({ type: 'purchase', quantities: { drink: 1, snack: 0 } });
    expect(ledger.getState().cash).toBe(96);
    expect(ledger.dispatch({ type: 'startSelling', stall: 'market' }).ok).toBe(true);
    expect(ledger.getState().cash).toBe(81);
    expect(ledger.getState().phase).toBe('selling');

    // 重复点击不重复扣费
    expect(ledger.dispatch({ type: 'startSelling', stall: 'market' }).ok).toBe(true);
    expect(ledger.getState().cash).toBe(81);
    // 已开摊后不能换到另一个摊位再收一次费
    expect(ledger.dispatch({ type: 'startSelling', stall: 'alley' }).ok).toBe(false);
    expect(ledger.getState().cash).toBe(81);
  });

  it('只有 advance 推进成交，收益进账本', () => {
    const ledger = createTrialLedger();
    ledger.dispatch({ type: 'purchase', quantities: { drink: 5, snack: 5 } });
    ledger.dispatch({ type: 'startSelling', stall: 'market' });
    const before = ledger.getState();
    const report = ledger.advance(4);
    const after = ledger.getState();
    expect(after.time).toBe(4);
    expect(report.sold).toBeGreaterThan(0);
    expect(report.revenue).toBeGreaterThan(0);
    expect(after.cash).toBe(before.cash + report.revenue);
    expect(after.inventory.drink + after.inventory.snack).toBe(
      before.inventory.drink + before.inventory.snack - report.sold,
    );
  });

  it('标价过高没人买，会给出“太贵了”反馈', () => {
    const ledger = createTrialLedger();
    ledger.dispatch({ type: 'purchase', quantities: { drink: 2, snack: 0 } });
    ledger.dispatch({ type: 'startSelling', stall: 'alley' });
    expect(ledger.dispatch({ type: 'setPrice', goods: 'drink', price: 50 }).ok).toBe(true);
    const report = ledger.advance(30);
    expect(report.sold).toBe(0);
    expect(report.feedback.some((f) => f.text === '太贵了')).toBe(true);
    expect(ledger.getState().cash).toBe(92);
  });

  it('非摆摊阶段不能调价或收摊', () => {
    const ledger = createTrialLedger();
    expect(ledger.dispatch({ type: 'setPrice', goods: 'drink', price: 5 }).ok).toBe(false);
    expect(ledger.dispatch({ type: 'closeStall' }).ok).toBe(false);
    expect(ledger.confirmRent().ok).toBe(false);
  });

  it('收摊先结算，再单独确认交租；够钱就扣 60', () => {
    const ledger = createTrialLedger();
    ledger.dispatch({ type: 'purchase', quantities: { drink: 1, snack: 0 } });
    ledger.dispatch({ type: 'startSelling', stall: 'alley' });
    ledger.dispatch({ type: 'closeStall' });
    expect(ledger.getState().phase).toBe('settlement');

    const settlement = ledger.getSettlement();
    expect(settlement).not.toBeNull();
    expect(settlement?.cash).toBe(96);
    expect(settlement?.netProfit).toBe(-4);

    const rent = ledger.confirmRent();
    expect(rent.ok).toBe(true);
    expect(rent.paid).toBe(true);
    expect(ledger.getState().cash).toBe(36);
    expect(ledger.getState().phase).toBe('finished');
  });

  it('余额不够也允许结束，并报出缺口', () => {
    const ledger = createTrialLedger();
    ledger.dispatch({ type: 'purchase', quantities: { drink: 20, snack: 0 } });
    ledger.dispatch({ type: 'startSelling', stall: 'market' });
    ledger.dispatch({ type: 'closeStall' });
    expect(ledger.getState().cash).toBe(5);

    const rent = ledger.confirmRent();
    expect(rent.ok).toBe(true);
    expect(rent.paid).toBe(false);
    expect(rent.shortfall).toBe(55);
    expect(ledger.getState().phase).toBe('finished');
    expect(ledger.getState().objective).toContain('55');
  });

  it('收摊后剩货不算进净赚', () => {
    const ledger = createTrialLedger();
    ledger.dispatch({ type: 'purchase', quantities: { drink: 10, snack: 0 } });
    ledger.dispatch({ type: 'startSelling', stall: 'alley' });
    ledger.dispatch({ type: 'closeStall' });
    const settlement = ledger.getSettlement();
    expect(settlement?.remaining.drink).toBe(10);
    expect(settlement?.revenue).toBe(0);
    expect(settlement?.netProfit).toBe(-40);
  });

  it('相同种子、库存和时长下，低价卖得更多', () => {
    const run = (prices: { drink: number; snack: number }) => {
      const ledger = createTrialLedger({ seed: 424242, cash: 100000 });
      ledger.dispatch({ type: 'purchase', quantities: { drink: 500, snack: 500 } });
      ledger.dispatch({ type: 'startSelling', stall: 'market' });
      ledger.dispatch({ type: 'setPrice', goods: 'drink', price: prices.drink });
      ledger.dispatch({ type: 'setPrice', goods: 'snack', price: prices.snack });
      const report = ledger.advance(60);
      return { sold: report.sold, customers: report.feedback.length };
    };

    const low = run({ drink: 8, snack: 17 });
    const high = run({ drink: 11, snack: 23 });
    // 到店顾客是同一批（客流相同、库存都没卖空），只是标价不同
    expect(low.customers).toBe(high.customers);
    expect(low.sold).toBeGreaterThan(high.sold);
  });

  it('恢复基准售价后，小吃不会普遍卖不掉', () => {
    const ledger = createTrialLedger({ cash: 100000 });
    ledger.dispatch({ type: 'purchase', quantities: { drink: 500, snack: 500 } });
    ledger.dispatch({ type: 'startSelling', stall: 'market' });
    const report = ledger.advance(60);
    const snackFeedback = report.feedback.filter((f) => f.goods === 'snack');
    const snackSold = snackFeedback.filter((f) => f.sold).length;
    expect(snackFeedback.length).toBeGreaterThan(0);
    expect(snackSold / snackFeedback.length).toBeGreaterThan(0.5);
  });
});

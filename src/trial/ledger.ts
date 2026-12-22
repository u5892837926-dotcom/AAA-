import type { Goods, Phase, Stall, TrialAction, TrialState } from './types';

/**
 * 10 分钟试玩的第一晚口径（Gpt 定，2026-12-22）：
 * 初始现金 ¥100、房租 ¥60、两种商品、两处摊位（巷口免费 / 夜市口 ¥15）。
 * 纯逻辑，不依赖 React / Three / 旧 store；数值集中放在这里，Gpt 可直接改。
 */
export const TRIAL_RULES = {
  initialCash: 100,
  rentDue: 60,
  /** 成功开始摆摊时只扣一次 */
  stallFee: { alley: 0, market: 15 } as Record<Stall, number>,
  /** 每游戏分钟的期望到访顾客数：夜市口收费，客流更高 */
  trafficPerMinute: { alley: 0.55, market: 1.1 } as Record<Stall, number>,
} as const;

export interface GoodsRule {
  label: string;
  cost: number;
  defaultPrice: number;
  /**
   * 每位顾客的“最多愿意付多少”在 [willingMin, willingMax] 里均匀取值，
   * 售价不高于它就成交。因此低价成交概率高、高价单笔利润高。
   */
  willingMin: number;
  willingMax: number;
}

export const GOODS: Record<Goods, GoodsRule> = {
  drink: { label: '饮料', cost: 4, defaultPrice: 8, willingMin: 6, willingMax: 12 },
  snack: { label: '小吃', cost: 10, defaultPrice: 17, willingMin: 14, willingMax: 24 },
};

export const GOODS_ORDER: Goods[] = ['drink', 'snack'];

export const STALLS: Record<Stall, { label: string; fee: number }> = {
  alley: { label: '巷口炒粉', fee: TRIAL_RULES.stallFee.alley },
  market: { label: '夜市烧烤', fee: TRIAL_RULES.stallFee.market },
};

export interface ActionResult {
  ok: boolean;
  error?: string;
}

export interface CustomerFeedback {
  /** 发生时刻：游戏内经过的分钟数 */
  at: number;
  goods: Goods;
  goodsLabel: string;
  price: number;
  sold: boolean;
  text: string;
  /** 成交时顾客付的钱；未成交为 0 */
  paid: number;
}

export interface AdvanceReport {
  time: number;
  sold: number;
  revenue: number;
  feedback: CustomerFeedback[];
}

export interface Settlement {
  stall: Stall;
  revenue: number;
  purchaseCost: number;
  stallFee: number;
  /** 营业额 - 进货支出 - 摊位费；剩货不算成已赚到的钱 */
  netProfit: number;
  cash: number;
  rentDue: number;
  rentShortfall: number;
  rentPaid: boolean;
  transactions: number;
  remaining: Record<Goods, number>;
}

export interface RentResult extends ActionResult {
  paid?: boolean;
  shortfall?: number;
  cash?: number;
}

export interface TrialLedgerOptions {
  seed?: number;
  cash?: number;
}

function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function initialObjective(): string {
  return `先到批发部进货，凑够 ¥${TRIAL_RULES.rentDue} 房租`;
}

export class TrialLedger {
  private cash: number;
  private time = 0;
  private inventory: Record<Goods, number> = { drink: 0, snack: 0 };
  private prices: Record<Goods, number> = {
    drink: GOODS.drink.defaultPrice,
    snack: GOODS.snack.defaultPrice,
  };
  private phase: Phase = 'home';
  private objective = initialObjective();

  // —— 以下都留在账本内部，不进 TrialState 快照 ——
  private stall: Stall | null = null;
  private arrivals = 0;
  private purchaseCost = 0;
  private revenue = 0;
  private stallFeePaid = 0;
  private transactions = 0;
  private settlement: Settlement | null = null;
  private rentPaid = false;
  private rng: () => number;

  constructor(options: TrialLedgerOptions = {}) {
    this.cash = options.cash ?? TRIAL_RULES.initialCash;
    this.rng = mulberry32(options.seed ?? 20261222);
  }

  /** HUD 只读快照：改它不会影响账本 */
  getState(): TrialState {
    return {
      cash: this.cash,
      time: this.time,
      inventory: { ...this.inventory },
      prices: { ...this.prices },
      objective: this.objective,
      phase: this.phase,
    };
  }

  getStall(): Stall | null {
    return this.stall;
  }

  getSettlement(): Settlement | null {
    return this.settlement ? { ...this.settlement, remaining: { ...this.settlement.remaining } } : null;
  }

  private stockTotal(): number {
    return this.inventory.drink + this.inventory.snack;
  }

  dispatch(action: TrialAction): ActionResult {
    switch (action.type) {
      case 'purchase':
        return this.purchase(action.quantities);
      case 'startSelling':
        return this.startSelling(action.stall);
      case 'setPrice':
        return this.setPrice(action.goods, action.price);
      case 'closeStall':
        return this.closeStall();
      default:
        return { ok: false, error: '未知动作' };
    }
  }

  private purchase(quantities: Record<Goods, number>): ActionResult {
    if (this.phase !== 'home' && this.phase !== 'purchase' && this.phase !== 'chooseStall') {
      return { ok: false, error: '现在不能进货' };
    }
    const qty: Record<Goods, number> = { drink: 0, snack: 0 };
    for (const goods of GOODS_ORDER) {
      const n = quantities[goods] ?? 0;
      if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0) {
        return { ok: false, error: `${GOODS[goods].label} 的数量不合法` };
      }
      qty[goods] = n;
    }
    if (qty.drink + qty.snack === 0) return { ok: false, error: '至少进一件货' };

    const total = qty.drink * GOODS.drink.cost + qty.snack * GOODS.snack.cost;
    if (total > this.cash) {
      return { ok: false, error: `现金不足：需要 ¥${total}，现有 ¥${this.cash}` };
    }
    this.cash -= total;
    this.purchaseCost += total;
    this.inventory.drink += qty.drink;
    this.inventory.snack += qty.snack;
    this.phase = 'purchase';
    this.objective = '去巷口或夜市口，选个摊位开始摆摊';
    return { ok: true };
  }

  private startSelling(stall: Stall): ActionResult {
    if (stall !== 'alley' && stall !== 'market') return { ok: false, error: '没有这个摊位' };
    // 幂等：重复点击不会重复扣摊位费
    if (this.phase === 'selling') {
      if (this.stall === stall) return { ok: true };
      return { ok: false, error: '已经在另一个摊位摆摊了' };
    }
    if (this.phase !== 'purchase' && this.phase !== 'chooseStall') {
      return { ok: false, error: '先到批发部进货' };
    }
    if (this.stockTotal() === 0) return { ok: false, error: '还没进货，摊上没东西卖' };

    const fee = TRIAL_RULES.stallFee[stall];
    if (fee > this.cash) {
      return { ok: false, error: `现金不足：${STALLS[stall].label}摊位费 ¥${fee}` };
    }
    this.cash -= fee;
    this.stallFeePaid += fee;
    this.stall = stall;
    this.arrivals = 0;
    this.phase = 'selling';
    this.objective = `在${STALLS[stall].label}卖货，凑够 ¥${TRIAL_RULES.rentDue} 房租`;
    return { ok: true };
  }

  private setPrice(goods: Goods, price: number): ActionResult {
    if (goods !== 'drink' && goods !== 'snack') return { ok: false, error: '没有这种商品' };
    if (this.phase !== 'selling') return { ok: false, error: '摆摊时才能调价' };
    if (!Number.isFinite(price) || !Number.isInteger(price) || price < 1 || price > 99) {
      return { ok: false, error: '售价需为 1–99 的整数' };
    }
    this.prices[goods] = price;
    return { ok: true };
  }

  private closeStall(): ActionResult {
    if (this.phase !== 'selling') return { ok: false, error: '现在没有在摆摊' };
    this.settlement = this.buildSettlement();
    this.phase = 'settlement';
    this.objective = `收摊结算，确认交租 ¥${TRIAL_RULES.rentDue}`;
    return { ok: true };
  }

  private buildSettlement(): Settlement {
    const rentShortfall = Math.max(0, TRIAL_RULES.rentDue - this.cash);
    return {
      stall: this.stall ?? 'alley',
      revenue: this.revenue,
      purchaseCost: this.purchaseCost,
      stallFee: this.stallFeePaid,
      netProfit: this.revenue - this.purchaseCost - this.stallFeePaid,
      cash: this.cash,
      rentDue: TRIAL_RULES.rentDue,
      rentShortfall,
      rentPaid: this.rentPaid,
      transactions: this.transactions,
      remaining: { ...this.inventory },
    };
  }

  /**
   * 推进游戏时间并结算成交。渲染层按固定时间步调用，不能按帧数算收益。
   * 非摆摊阶段只走时钟，不产生顾客。
   */
  advance(gameMinutes: number): AdvanceReport {
    const minutes = Number.isFinite(gameMinutes) ? Math.max(0, gameMinutes) : 0;
    const feedback: CustomerFeedback[] = [];
    let sold = 0;
    let revenue = 0;

    if (minutes > 0 && this.phase !== 'finished') this.time += minutes;

    if (this.phase === 'selling' && this.stall && this.stockTotal() > 0) {
      this.arrivals += TRIAL_RULES.trafficPerMinute[this.stall] * minutes;
      let guard = 0;
      while (this.arrivals >= 1 && guard < 300) {
        this.arrivals -= 1;
        guard += 1;
        const fb = this.serveCustomer();
        if (!fb) continue;
        feedback.push(fb);
        if (fb.sold) {
          sold += 1;
          revenue += fb.paid;
        }
      }
    } else if (this.phase === 'selling') {
      // 货卖完了，本段不再积压顾客
      this.arrivals = 0;
    }

    return { time: this.time, sold, revenue, feedback };
  }

  private serveCustomer(): CustomerFeedback | null {
    const want: Goods = this.rng() < 0.58 ? 'drink' : 'snack';
    let goods = want;
    if (this.inventory[goods] <= 0) {
      const other: Goods = goods === 'drink' ? 'snack' : 'drink';
      if (this.inventory[other] > 0) goods = other;
      else {
        return {
          at: this.time,
          goods: want,
          goodsLabel: GOODS[want].label,
          price: this.prices[want],
          sold: false,
          text: '卖完了？',
          paid: 0,
        };
      }
    }

    const rule = GOODS[goods];
    const price = this.prices[goods];
    // 顾客的出价只取决于自己的随机数、与售价无关：同一批顾客里，价格越低成交越多。
    const willing =
      rule.willingMin + Math.floor(this.rng() * (rule.willingMax - rule.willingMin + 1));
    if (price > willing) {
      return {
        at: this.time,
        goods,
        goodsLabel: rule.label,
        price,
        sold: false,
        text: '太贵了',
        paid: 0,
      };
    }

    let text = '价格合适';
    if (price >= willing) text = '有点贵，但能接受';
    if (price <= rule.cost * 1.25) text = '真便宜，来一份';

    this.inventory[goods] -= 1;
    this.cash += price;
    this.revenue += price;
    this.transactions += 1;
    return {
      at: this.time,
      goods,
      goodsLabel: rule.label,
      price,
      sold: true,
      text,
      paid: price,
    };
  }

  /**
   * 收摊后的独立交租入口：够 ¥60 就扣掉，不够就展示缺口并允许结束试玩。
   * 只能调用一次，完成后 phase 固定为 finished。
   */
  confirmRent(): RentResult {
    if (this.phase !== 'settlement') {
      return { ok: false, error: '先收摊结算，再确认交租' };
    }
    if (!this.settlement) this.settlement = this.buildSettlement();

    const due = TRIAL_RULES.rentDue;
    if (this.cash >= due) {
      this.cash -= due;
      this.rentPaid = true;
      this.phase = 'finished';
      this.objective = '第一晚结束，房租已交';
      this.settlement.rentPaid = true;
      this.settlement.rentShortfall = 0;
      return { ok: true, paid: true, shortfall: 0, cash: this.cash };
    }

    const shortfall = due - this.cash;
    this.rentPaid = false;
    this.phase = 'finished';
    this.objective = `试玩结束，还差 ¥${shortfall} 房租`;
    this.settlement.rentPaid = false;
    this.settlement.rentShortfall = shortfall;
    return { ok: true, paid: false, shortfall, cash: this.cash };
  }
}

export function createTrialLedger(options: TrialLedgerOptions = {}): TrialLedger {
  return new TrialLedger(options);
}

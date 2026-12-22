/**
 * 10 分钟试玩流程的类型契约（Gpt 定，2026-12-22）。
 * 六字段是给 HUD 的只读快照；摊位、摊位费、交易明细留在账本内部，
 * 渲染层只能读快照、派发动作，不能直接改 cash。
 */

export type Goods = 'drink' | 'snack';

export type Stall = 'alley' | 'market';

export type Phase =
  | 'home'
  | 'purchase'
  | 'chooseStall'
  | 'selling'
  | 'settlement'
  | 'finished';

export interface TrialState {
  cash: number;
  time: number; // 游戏内经过的分钟数
  inventory: Record<Goods, number>;
  prices: Record<Goods, number>;
  objective: string;
  phase: Phase;
}

export type TrialAction =
  | { type: 'purchase'; quantities: Record<Goods, number> }
  | { type: 'startSelling'; stall: Stall }
  | { type: 'setPrice'; goods: Goods; price: number }
  | { type: 'closeStall' };

import type { GameState } from '../types/game';

export interface AgeQuarterInfo {
  age: number;
  quarter: number;
  label: string;
}

export function getAgeAndQuarter(turn: number, maxTurns = 168): AgeQuarterInfo {
  if (turn > maxTurns) {
    return { age: 60, quarter: 1, label: '60岁 · 退休结算' };
  }
  const safeTurn = Math.max(1, turn);
  const age = 18 + Math.floor((safeTurn - 1) / 4);
  const quarter = ((safeTurn - 1) % 4) + 1;
  return {
    age,
    quarter,
    label: `${age}岁 Q${quarter}`,
  };
}

export function getBusinessTotalValuation(state: GameState): number {
  return state.businesses.reduce((sum, b) => sum + b.valuation, 0);
}

export function getNetWorth(state: GameState): number {
  return Math.round(state.cash + getBusinessTotalValuation(state) - state.debt);
}

export function formatMoney(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(Math.round(amount));
  if (abs >= 100000000) {
    return `${sign}¥${(abs / 100000000).toFixed(2)}亿`;
  }
  if (abs >= 100000) {
    return `${sign}¥${(abs / 10000).toFixed(1)}万`;
  }
  return `${sign}¥${abs.toLocaleString('zh-CN')}`;
}

export interface AxisTierDisplay {
  label: string;
  segmentsFilled: number; // 1..5 coarse bar, hiding exact raw integer
  totalSegments: number;
  tone: 'safe' | 'info' | 'warn' | 'danger' | 'critical' | 'gold';
  hint: string;
}

/**
 * 混合式声望显示：档位文字 + 5格大致区间条，不暴露精确数值。
 */
export function getReputationTier(reputation: number): AxisTierDisplay {
  if (reputation <= -60) {
    return {
      label: '过街老鼠',
      segmentsFilled: 1,
      totalSegments: 5,
      tone: 'critical',
      hint: '全城差评如潮，正规融资与牌照极难审批',
    };
  }
  if (reputation <= -20) {
    return {
      label: '恶名昭彰',
      segmentsFilled: 2,
      totalSegments: 5,
      tone: 'danger',
      hint: '名声较臭，易遭顾客投诉和同行抓把柄',
    };
  }
  if (reputation < 20) {
    return {
      label: '籍籍无名',
      segmentsFilled: 3,
      totalSegments: 5,
      tone: 'info',
      hint: '市井里的普通面孔，黑白两道都不算特别在意你',
    };
  }
  if (reputation < 50) {
    return {
      label: '小有名气',
      segmentsFilled: 4,
      totalSegments: 5,
      tone: 'safe',
      hint: '在所在圈层攒下了体面口碑，能谈正规合作',
    };
  }
  if (reputation < 80) {
    return {
      label: '商界新锐',
      segmentsFilled: 5,
      totalSegments: 5,
      tone: 'gold',
      hint: '媒体与天使投资人开始主动留意你的名字',
    };
  }
  return {
    label: '德高望重',
    segmentsFilled: 5,
    totalSegments: 5,
    tone: 'gold',
    hint: '城市商业名片级人物，自带正统背书与保护层',
  };
}

/**
 * 混合式热度显示：档位文字 + 5格警灯区间条，不暴露精确数值。
 */
export function getHeatTier(heat: number): AxisTierDisplay {
  if (heat < 20) {
    return {
      label: '风平浪静',
      segmentsFilled: 1,
      totalSegments: 5,
      tone: 'safe',
      hint: '片区账目干净，暂未进入重点视线',
    };
  }
  if (heat < 40) {
    return {
      label: '略有风闻',
      segmentsFilled: 2,
      totalSegments: 5,
      tone: 'info',
      hint: '偶有举报或灰产余波，建议留一手缓冲',
    };
  }
  if (heat < 60) {
    return {
      label: '风声渐紧',
      segmentsFilled: 3,
      totalSegments: 5,
      tone: 'warn',
      hint: '片区民警已开始留意异常流水，注意低调或洗白',
    };
  }
  if (heat < 80) {
    return {
      label: '警方盯梢',
      segmentsFilled: 4,
      totalSegments: 5,
      tone: 'danger',
      hint: '调查线索正在收拢，随时可能触发专案连锁事件',
    };
  }
  if (heat < 100) {
    return {
      label: '专案高压',
      segmentsFilled: 5,
      totalSegments: 5,
      tone: 'critical',
      hint: '距离收网仅一步之遥！请立刻洗白、找伞或准备跑路',
    };
  }
  return {
    label: '全城通缉',
    segmentsFilled: 5,
    totalSegments: 5,
    tone: 'critical',
    hint: '警灯已锁定门牌号，即将收网',
  };
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

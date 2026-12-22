import React, { useEffect, useState } from 'react';
import type { GameState } from '../types/game';
import { formatMoney, getAgeAndQuarter, getNetWorth } from '../engine/formatters';
import { evaluateUnlockedMilestones } from '../engine/visualMeta';

interface SettlementOverlayProps {
  state: GameState;
  defaultAutoAdvance: boolean;
  onNextQuarter: (autoAdvanceNext: boolean) => void;
  onDismiss: () => void;
}

export const SettlementOverlay: React.FC<SettlementOverlayProps> = ({
  state,
  defaultAutoAdvance,
  onNextQuarter,
  onDismiss,
}) => {
  const ageInfo = getAgeAndQuarter(state.turn, state.maxTurns);
  const isAnnual = ageInfo.quarter === 4;
  const s = state.lastQuarterSummary;
  const partTimeIncome = s.partTimeIncome ?? 0;
  const netWorth = getNetWorth(state);
  const unlocked = evaluateUnlockedMilestones(state);
  const [step, setStep] = useState(0);

  useEffect(() => {
    setStep(0);
    const t = window.setInterval(() => {
      setStep((prev) => {
        if (prev >= 5) {
          window.clearInterval(t);
          return prev;
        }
        return prev + 1;
      });
    }, 150);
    return () => window.clearInterval(t);
  }, [state.turn]);

  const rows = [
    { label: '🏢 名下产业总营收', val: s.revenue, sign: '+', tone: 'pos' },
    { label: '🛵 兼职与零工所得', val: partTimeIncome, sign: '+', tone: 'pos' },
    { label: '📉 产业成本与薪酬', val: s.cost, sign: '-', tone: 'neg' },
    { label: '🍜 都市生活刚性开支', val: s.livingCost, sign: '-', tone: 'neg' },
  ];

  return (
    <div className="modal-backdrop settlement-backdrop">
      <div className={`modal-box settlement-card ${isAnnual ? 'annual-report' : ''}`}>
        <div className="panel-heading">
          <span>
            {isAnnual
              ? `📰 年度经营年报 · ${ageInfo.age}岁年终大盘点`
              : `📊 季度收支结算 · ${ageInfo.label}`}
          </span>
          <button type="button" className="pixel-btn" style={{ padding: '3px 8px', fontSize: 11 }} onClick={onDismiss}>
            ✕ 收起
          </button>
        </div>

        {isAnnual && (
          <div className="annual-banner">
            ★ 第 {Math.ceil(state.turn / 4)} 年度圆满收官！全年经营与抗压表现已录入档案。
          </div>
        )}

        {state.lastResolvedEvent && (
          <div className="pixel-card" style={{ borderColor: 'var(--neon-cyan)' }}>
            <div style={{ fontSize: 11, color: 'var(--neon-cyan)', marginBottom: 3 }}>
              本季终局事件 · {state.lastResolvedEvent.title}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-primary)' }}>
              {state.lastResolvedEvent.summary}
            </div>
          </div>
        )}

        <div className="settlement-rows">
          {rows.map((r, idx) => (
            <div
              key={r.label}
              className={`settlement-row ${step > idx ? 'visible' : ''}`}
            >
              <span>{r.label}</span>
              <strong className={r.tone === 'pos' ? 'text-pos' : 'text-neg'}>
                {r.sign}
                {formatMoney(r.val)}
              </strong>
            </div>
          ))}
        </div>

        <div className={`settlement-net-hero ${step >= 5 ? 'popped' : ''}`}>
          <div>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>本季经营净现金流</div>
            <div
              className={`settlement-net-num ${s.netCashFlow >= 0 ? 'pos' : 'neg'}`}
            >
              {s.netCashFlow >= 0 ? '+' : ''}
              {formatMoney(s.netCashFlow)}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>当前个人净资产</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--neon-amber)' }}>
              {formatMoney(netWorth)}
            </div>
            {isAnnual && (
              <div style={{ fontSize: 11, color: 'var(--neon-cyan)' }}>
                已解锁里程碑：{unlocked.length} 项 · 峰值 {formatMoney(state.statsSummary.peakNetWorth)}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            声望变化 {s.reputationDelta >= 0 ? '+' : ''}
            {s.reputationDelta} · 热度变化 {s.heatDelta >= 0 ? '+' : ''}
            {s.heatDelta}
          </span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`pixel-btn ${defaultAutoAdvance ? '' : 'primary'}`}
              onClick={() => onNextQuarter(false)}
            >
              进入下一季（手动经营）
            </button>
            <button
              type="button"
              className={`pixel-btn ${defaultAutoAdvance ? 'primary' : 'auto'}`}
              onClick={() => onNextQuarter(true)}
            >
              ⚡ 自动推进下一季
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

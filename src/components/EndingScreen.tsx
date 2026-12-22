import React from 'react';
import type { GameConfigBundle, GameState } from '../types/game';
import { isHealthyRetirement } from '../engine/endingEngine';
import { formatMoney, getHeatTier, getNetWorth, getReputationTier } from '../engine/formatters';
import { getEffectiveStressModifiers } from '../engine/stressEngine';

interface EndingScreenProps {
  state: GameState;
  config: GameConfigBundle;
  onRestart: () => void;
  onBackToTitle: () => void;
}

export const EndingScreen: React.FC<EndingScreenProps> = ({
  state,
  config,
  onRestart,
  onBackToTitle,
}) => {
  const ending = config.endings.find((e) => e.id === state.endingId) ?? config.endings[0];
  const repTier = getReputationTier(state.stats.reputation);
  const heatTier = getHeatTier(state.stats.heat);
  const stressStage = getEffectiveStressModifiers(state, config);
  const healthyRetirement =
    ending?.triggerType === 'retirement' && isHealthyRetirement(state);

  return (
    <div className="modal-backdrop">
      <div className="modal-box" style={{ maxWidth: 680 }}>
        <div className="panel-heading">
          <span>人生结算 · {ending?.triggerType === 'retirement' ? '60岁退休结局' : '中途结局'}</span>
          <span className="tag legal">{ending?.tier.toUpperCase()}</span>
        </div>

        <h2 style={{ margin: 0, color: 'var(--neon-amber)', fontSize: 24 }}>{ending?.title}</h2>
        <div style={{ color: 'var(--neon-cyan)', fontSize: 13 }}>{ending?.subtitle}</div>
        <p style={{ margin: '6px 0', color: 'var(--text-primary)', lineHeight: 1.7 }}>
          {ending?.epilogue}
        </p>

        {healthyRetirement && (
          <div className="pixel-card" style={{ borderColor: 'var(--neon-green)', background: 'rgba(74, 222, 128, 0.1)' }}>
            <strong style={{ color: 'var(--neon-green)' }}>
              🏆 隐藏加分评价：身心健康退休
            </strong>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
              赚得了城市里的体面身家，也守住了心绪平稳与健康体魄，算得上真正的赢家。
            </div>
          </div>
        )}

        <div className="stat-grid">
          <div className="stat-cell">
            <div className="stat-label">最终净资产</div>
            <div className="stat-val" style={{ color: 'var(--neon-green)' }}>
              {formatMoney(getNetWorth(state))}
            </div>
          </div>
          <div className="stat-cell">
            <div className="stat-label">历史峰值净资产</div>
            <div className="stat-val" style={{ color: 'var(--neon-amber)' }}>
              {formatMoney(state.statsSummary.peakNetWorth)}
            </div>
          </div>
          <div className="stat-cell">
            <div className="stat-label">最终社会声望 / 热度</div>
            <div className="stat-val" style={{ fontSize: 12 }}>
              {repTier.label} / {heatTier.label}
            </div>
          </div>
          <div className="stat-cell">
            <div className="stat-label">身心状态（压力 / 体魄）</div>
            <div className="stat-val" style={{ fontSize: 12 }}>
              {stressStage.label} ({state.stats.stress}) / 体魄 {state.stats.physique}
            </div>
          </div>
        </div>

        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
          共度过 {Math.min(state.turn, state.maxTurns)} 季度 · 处理事件 {state.statsSummary.eventsResolved} 次 · 自动推进 {state.statsSummary.autoAdvancesUsed} 次
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
          <button className="pixel-btn" onClick={onBackToTitle}>
            返回标题页
          </button>
          <button className="pixel-btn primary" onClick={onRestart}>
            重开一局
          </button>
        </div>
      </div>
    </div>
  );
};

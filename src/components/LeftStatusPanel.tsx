import React, { useEffect, useRef, useState } from 'react';
import type { GameConfigBundle, GameState } from '../types/game';
import { getCareerState } from '../engine/careerEngine';
import {
  formatMoney,
  getAgeAndQuarter,
  getBusinessTotalValuation,
  getHeatTier,
  getNetWorth,
  getReputationTier,
} from '../engine/formatters';
import {
  getInventoryCapacity,
  getInventoryState,
  getUsedInventorySlots,
} from '../engine/inventoryEngine';
import {
  getEffectiveEnergyMax,
  getEffectiveStressModifiers,
  getStressHealthState,
} from '../engine/stressEngine';
import {
  evaluateUnlockedMilestones,
  getStressExpressionInfo,
  getWealthStage,
  MILESTONES,
} from '../engine/visualMeta';
import { PixelArtBox } from './PixelArtBox';

interface LeftStatusPanelProps {
  state: GameState;
  config: GameConfigBundle;
  onOpenInventory: () => void;
}

const AnimatedMoneyText: React.FC<{ value: number }> = ({ value }) => {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = value;
    prevRef.current = value;
    if (startVal === endVal) return;

    const startTime = performance.now();
    const duration = 420;
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(startVal + (endVal - startVal) * eased));
      if (t < 1) {
        raf = requestAnimationFrame(step);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return <>{formatMoney(display)}</>;
};

interface CashFloatPopup {
  id: number;
  delta: number;
}

export const LeftStatusPanel: React.FC<LeftStatusPanelProps> = ({
  state,
  config,
  onOpenInventory,
}) => {
  const origin = config.origins.find((o) => o.id === state.originId);
  const ageInfo = getAgeAndQuarter(state.turn, state.maxTurns);
  const repTier = getReputationTier(state.stats.reputation);
  const heatTier = getHeatTier(state.stats.heat);
  const stressStage = getEffectiveStressModifiers(state, config);
  const moodInfo = getStressExpressionInfo(state, config);
  const wealthStage = getWealthStage(state);
  const sh = getStressHealthState(state);
  const cs = getCareerState(state);
  const inv = getInventoryState(state);
  const usedSlots = getUsedInventorySlots(state, config);
  const maxSlots = getInventoryCapacity(state, config);
  const activeCareerDef = cs.activeCareer
    ? config.careers.find((c) => c.id === cs.activeCareer)
    : null;
  const activeCareerProg = cs.activeCareer ? cs.careers[cs.activeCareer] : null;
  const effectiveEnergyMax = getEffectiveEnergyMax(state, config);
  const valuation = getBusinessTotalValuation(state);
  const netWorth = getNetWorth(state);
  const unlockedMilestones = evaluateUnlockedMilestones(state);

  const [popups, setPopups] = useState<CashFloatPopup[]>([]);
  const prevCashRef = useRef<{ cash: number; seed: number }>({
    cash: state.cash,
    seed: state.seed,
  });
  const popupSeqRef = useRef(0);

  useEffect(() => {
    const prev = prevCashRef.current;
    prevCashRef.current = { cash: state.cash, seed: state.seed };
    if (prev.seed !== state.seed) return;
    const diff = state.cash - prev.cash;
    if (diff === 0) return;

    const id = ++popupSeqRef.current;
    setPopups((list) => [...list.slice(-4), { id, delta: diff }]);
    const timer = window.setTimeout(() => {
      setPopups((list) => list.filter((p) => p.id !== id));
    }, 1150);
    return () => window.clearTimeout(timer);
  }, [state.cash, state.seed]);

  const staminaPct = Math.round((state.stats.stamina / Math.max(1, state.stats.staminaMax)) * 100);
  const stressPct = Math.round(state.stats.stress);

  const stressBarClass =
    stressStage.id === 'depressed' || stressStage.id === 'breakdown'
      ? 'stress-bar-depressed'
      : stressStage.id === 'anxious'
        ? 'stress-bar-anxious'
        : '';

  const portraitKey =
    wealthStage.portraitOverride ?? origin?.portraitKey ?? 'portraits/protagonist/urban_village_youth';

  return (
    <aside className="pixel-panel">
      <div className="panel-heading">
        <span>角色档案</span>
        <span>
          {ageInfo.label} ({Math.min(state.turn, state.maxTurns)}/{state.maxTurns})
        </span>
      </div>

      <PixelArtBox
        assetKey={portraitKey}
        label={origin?.name ?? '主角'}
        badge={wealthStage.tier >= 2 ? wealthStage.label : wealthStage.outfitLabel}
        tone={wealthStage.tier >= 2 ? 'amber' : 'cyan'}
        moodClass={moodInfo.moodClass}
        moodBadge={`${moodInfo.faceEmoji} ${moodInfo.faceLabel}`}
      />

      {/* 快捷背包 + 当前激活职业 */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
        <button className="pixel-btn primary" onClick={onOpenInventory} title="快捷键 B 打开随身背包">
          🎒 背包 ({usedSlots}/{maxSlots})
        </button>
        <div className="stat-cell" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <div className="stat-label">激活职业</div>
          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              color: activeCareerDef ? 'var(--neon-amber)' : 'var(--text-muted)',
            }}
          >
            {activeCareerDef ? `${activeCareerDef.name} Lv.${activeCareerProg?.level ?? 1}` : '自由人 / 未激活'}
          </div>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-cell" style={{ position: 'relative', overflow: 'visible' }}>
          <div className="stat-label">现金 / 存款</div>
          <div
            className="stat-val"
            style={{ fontSize: 13, color: state.cash >= 0 ? 'var(--neon-green)' : 'var(--neon-red)' }}
          >
            <AnimatedMoneyText value={state.cash} />
            {inv.bankSavings > 0 && (
              <span style={{ color: 'var(--neon-cyan)', fontSize: 11 }}>
                {' '}
                +{formatMoney(inv.bankSavings)}
              </span>
            )}
          </div>
          {popups.map((p) => (
            <span key={p.id} className={`cash-float-delta ${p.delta > 0 ? 'pos' : 'neg'}`}>
              {p.delta > 0 ? `+¥${p.delta.toLocaleString('zh-CN')}` : `-¥${Math.abs(p.delta).toLocaleString('zh-CN')}`}
            </span>
          ))}
        </div>
        <div className="stat-cell">
          <div className="stat-label">净资产（含估值）</div>
          <div className="stat-val" style={{ color: 'var(--neon-amber)' }}>
            <AnimatedMoneyText value={netWorth} />
          </div>
        </div>
        <div className="stat-cell">
          <div className="stat-label">产业总估值</div>
          <div className="stat-val">{formatMoney(valuation)}</div>
        </div>
        <div className="stat-cell">
          <div className="stat-label">当前负债</div>
          <div
            className="stat-val"
            style={{ color: state.debt > 0 ? 'var(--neon-magenta)' : 'var(--text-secondary)' }}
          >
            {formatMoney(state.debt)}
          </div>
        </div>
      </div>

      {/* 体力与压力并列条 */}
      <div className="dual-vitals-grid">
        <div className="vital-bar-card">
          <div className="axis-header">
            <span style={{ color: 'var(--text-secondary)' }}>体力健康</span>
            <strong style={{ color: state.stats.stamina <= 25 ? 'var(--neon-red)' : 'var(--neon-green)' }}>
              {state.stats.stamina}/{state.stats.staminaMax}
            </strong>
          </div>
          <div className="vital-track">
            <div
              className={`vital-fill ${state.stats.stamina <= 25 ? 'vital-low-blink' : ''}`}
              style={{
                width: `${staminaPct}%`,
                background: state.stats.stamina <= 25 ? 'var(--neon-red)' : 'var(--neon-green)',
              }}
            />
          </div>
        </div>

        <div className="vital-bar-card" title={stressStage.hint}>
          <div className="axis-header">
            <span style={{ color: 'var(--text-secondary)' }}>精神压力</span>
            <strong style={{ color: stressStage.colorToken }}>
              {state.stats.stress} · {stressStage.label}
            </strong>
          </div>
          <div className="vital-track">
            <div
              className={`vital-fill ${stressBarClass}`}
              style={{
                width: `${stressPct}%`,
                background: stressStage.colorToken,
              }}
            />
          </div>
        </div>
      </div>

      {(inv.nicotineAddicted ||
        sh.stdDiagnosed ||
        sh.stdStatus === 'active' ||
        sh.therapyClearDebuffTurns > 0 ||
        sh.breakdownStreak > 0) && (
        <div
          className="pixel-card"
          style={{ padding: '5px 8px', fontSize: 11, display: 'flex', flexWrap: 'wrap', gap: 6 }}
        >
          {inv.nicotineAddicted && <span className="tag gray">🚬 烟瘾（不抽压+3）</span>}
          {sh.breakdownStreak > 0 && <span className="tag illegal">⚠ 崩溃链 {sh.breakdownStreak}/2 季</span>}
          {sh.therapyClearDebuffTurns > 0 && (
            <span className="tag legal">心理护航 ({sh.therapyClearDebuffTurns}季)</span>
          )}
          {sh.stdStatus === 'active' && <span className="tag illegal">健康警报：隐疾发作</span>}
          {sh.stdStatus === 'latent' && sh.stdDiagnosed && (
            <span className="tag gray">体检阳性：早治 ¥5,000</span>
          )}
        </div>
      )}

      {/* 混合式声望与热度指示 */}
      <div className="axis-meter" title={repTier.hint}>
        <div className="axis-header">
          <span style={{ color: 'var(--text-secondary)' }}>社会声望</span>
          <strong style={{ color: 'var(--neon-cyan)' }}>{repTier.label}</strong>
        </div>
        <div className="axis-blocks">
          {Array.from({ length: repTier.totalSegments }).map((_, i) => (
            <div
              key={i}
              className={`axis-block ${i < repTier.segmentsFilled ? `filled ${repTier.tone}` : ''}`}
            />
          ))}
        </div>
      </div>

      <div className="axis-meter" title={heatTier.hint}>
        <div className="axis-header">
          <span style={{ color: 'var(--text-secondary)' }}>警方热度</span>
          <strong
            style={{
              color:
                heatTier.tone === 'critical' || heatTier.tone === 'danger'
                  ? 'var(--neon-red)'
                  : 'var(--neon-amber)',
            }}
          >
            {heatTier.label}
          </strong>
        </div>
        <div className="axis-blocks">
          {Array.from({ length: heatTier.totalSegments }).map((_, i) => (
            <div
              key={i}
              className={`axis-block ${i < heatTier.segmentsFilled ? `filled ${heatTier.tone}` : ''}`}
            />
          ))}
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-cell">
          <div className="stat-label">精力 AP</div>
          <div className="stat-val" style={{ color: 'var(--neon-cyan)' }}>
            {state.stats.energy} / {effectiveEnergyMax}
          </div>
        </div>
        <div className="stat-cell">
          <div className="stat-label">底牌保护</div>
          <div className="stat-val" style={{ fontSize: 12 }}>
            顶罪{state.scapegoats} · 伞Lv.{state.umbrellaLevel}
          </div>
        </div>
        <div className="stat-cell" style={{ gridColumn: '1 / -1' }}>
          <div className="stat-label">智力 / 魅力 / 运气 / 体魄</div>
          <div className="stat-val" style={{ fontSize: 13 }}>
            {state.stats.intelligence} / {state.stats.charm} / {state.stats.luck} /{' '}
            <span style={{ color: 'var(--neon-amber)' }}>{state.stats.physique}</span>
          </div>
        </div>
      </div>

      {/* 成就里程碑条 */}
      <div className="pixel-card" style={{ padding: '7px 8px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--neon-amber)', marginBottom: 4 }}>
          <span>🏆 都市里程碑</span>
          <span>
            {unlockedMilestones.length}/{MILESTONES.length}
          </span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {MILESTONES.map((m) => {
            const ok = unlockedMilestones.some((u) => u.id === m.id);
            return (
              <span
                key={m.id}
                className={`tag ${ok ? 'milestone-lit' : ''}`}
                style={{ opacity: ok ? 1 : 0.35 }}
                title={`${m.title}：${m.subtitle}`}
              >
                {m.icon} {m.title}
              </span>
            );
          })}
        </div>
      </div>

      <div className="pixel-card">
        <div style={{ fontSize: 11, color: 'var(--neon-amber)', marginBottom: 4 }}>
          已掌握技能（共 {config.skills.length} 项）
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {config.skills.map((sk) => {
            const lvl = state.skills[sk.id] ?? 0;
            return (
              <span
                key={sk.id}
                className="tag"
                style={lvl > 0 ? { borderColor: 'var(--neon-cyan)', color: 'var(--neon-cyan)' } : undefined}
              >
                {sk.name} Lv.{lvl}
              </span>
            );
          })}
        </div>
      </div>
    </aside>
  );
};

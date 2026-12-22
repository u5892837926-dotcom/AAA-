import React, { useEffect, useState } from 'react';
import type { GameConfigBundle, GameState, MapId } from '../types/game';
import { pixelAudio } from '../engine/audio';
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
  getEffectiveSkills,
  getEffectiveStats,
  getInventoryCapacity,
  getInventoryPassiveModifiers,
  getInventoryState,
  getUsedInventorySlots,
} from '../engine/inventoryEngine';
import {
  getCareerStageInfo,
  getLegalReputation,
  getLegalReputationTier,
} from '../engine/minigameEngine';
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

export type ProfileTab = 'overview' | 'skills' | 'businesses' | 'bag' | 'career';

interface CharacterProfilePageProps {
  state: GameState;
  config: GameConfigBundle;
  initialTab: ProfileTab;
  onChangeTab: (tab: ProfileTab) => void;
  onBackToMap: () => void;
  onFocusLocation: (locationId: string, mapId: MapId) => void;
  // Business operations inside Profile > Businesses
  onOpenBranch: (instanceId: string) => void;
  onAcquireCompetitor: (instanceId: string) => void;
  onHireStaff: (instanceId: string, kind: 'normal' | 'elite') => void;
  onDismissStaff: (instanceId: string) => void;
  onUpgradeRoute: (instanceId: string, targetRouteId: string) => void;
  onLiquidate: (instanceId: string) => void;
  onLaunder: (instanceId: string, amount: number) => void;
  // Bag / Phone / Bank inside Profile > Bag
  onUseItem: (itemId: string) => void;
  onBankDeposit: (amount: number) => void;
  onBankWithdraw: (amount: number) => void;
  onBankTakeLoan: (amount: number) => void;
  onBankRepayDebt: (amount: number) => void;
}

const SKILL_CATEGORY_LABEL: Record<string, string> = {
  social: '社交口才',
  tech: '技术计算',
  street: '街头手腕',
  ops: '商业运营',
};

export const CharacterProfilePage: React.FC<CharacterProfilePageProps> = ({
  state,
  config,
  initialTab,
  onChangeTab,
  onBackToMap,
  onFocusLocation,
  onOpenBranch,
  onAcquireCompetitor,
  onHireStaff,
  onDismissStaff,
  onUpgradeRoute,
  onLiquidate,
  onLaunder,
  onUseItem,
  onBankDeposit,
  onBankWithdraw,
  onBankTakeLoan,
  onBankRepayDebt,
}) => {
  const [bagSubView, setBagSubView] = useState<'grid' | 'phone' | 'bank'>('grid');
  const [bankAmount, setBankAmount] = useState<number>(5000);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        pixelAudio.play('click');
        onBackToMap();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBackToMap]);

  const origin = config.origins.find((o) => o.id === state.originId);
  const talents = state.talentIds
    .map((tid) => config.talents.find((t) => t.id === tid))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));
  const ageInfo = getAgeAndQuarter(state.turn, state.maxTurns);
  const repTier = getReputationTier(state.stats.reputation);
  const heatTier = getHeatTier(state.stats.heat);
  const stressStage = getEffectiveStressModifiers(state, config);
  const moodInfo = getStressExpressionInfo(state, config);
  const wealthStage = getWealthStage(state);
  const sh = getStressHealthState(state);
  const cs = getCareerState(state);
  const inv = getInventoryState(state);
  const invMods = getInventoryPassiveModifiers(state, config);
  const effStats = getEffectiveStats(state, config);
  const effSkills = getEffectiveSkills(state, config);
  const usedSlots = getUsedInventorySlots(state, config);
  const capacity = getInventoryCapacity(state, config);
  const activeCareerDef = cs.activeCareer
    ? config.careers.find((c) => c.id === cs.activeCareer)
    : null;
  const activeCareerProg = cs.activeCareer ? cs.careers[cs.activeCareer] : null;
  const activeCareerStage = activeCareerProg ? getCareerStageInfo(activeCareerProg) : null;
  const legalRep = getLegalReputation(state);
  const legalRepTier = getLegalReputationTier(legalRep);
  const effectiveEnergyMax = getEffectiveEnergyMax(state, config);
  const valuation = getBusinessTotalValuation(state);
  const netWorth = getNetWorth(state);
  const unlockedMilestones = evaluateUnlockedMilestones(state);
  const itemMap = new Map(config.items.map((i) => [i.id, i]));
  const isBusinessPhase = state.phase === 'business';

  const activeTrends = state.activeTrends
    .map((at) => ({
      def: config.trends.find((t) => t.id === at.trendId),
      rem: at.remainingQuarters,
    }))
    .filter((x) => x.def);

  const routePrimaryLocation = new Map<string, { id: string; mapId: MapId; name: string }>();
  for (const loc of config.locations) {
    for (const rId of loc.routeIds) {
      if (!routePrimaryLocation.has(rId)) {
        routePrimaryLocation.set(rId, { id: loc.id, mapId: loc.mapId, name: loc.name });
      }
    }
  }

  const portraitKey =
    wealthStage.portraitOverride ?? origin?.portraitKey ?? 'portraits/protagonist/urban_village_youth';

  const staminaPct = Math.round((state.stats.stamina / Math.max(1, state.stats.staminaMax)) * 100);
  const stressPct = Math.round(state.stats.stress);

  const tabs: Array<{ id: ProfileTab; label: string }> = [
    { id: 'overview', label: '👤 总览' },
    { id: 'skills', label: `📚 技能 (${config.skills.length})` },
    { id: 'businesses', label: `🏢 产业 (${state.businesses.length})` },
    { id: 'bag', label: `🎒 背包 (${usedSlots}/${capacity})` },
    { id: 'career', label: '📜 生涯' },
  ];

  const hasDirtyCash =
    state.businesses.some((b) => b.category === 'gray' || b.category === 'illegal') &&
    state.cash >= 10000;

  return (
    <div className="profile-dossier-page profile-dossier-enter">
      {/* 档案顶部切换栏 */}
      <div className="pixel-panel profile-header-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="pixel-btn primary"
            onClick={onBackToMap}
          >
            ← 返回城市地图 (Esc)
          </button>
          <div>
            <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--neon-amber)' }}>
              📋 个人档案册 · {origin?.name ?? '都市闯荡者'}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
              {ageInfo.label}（第 {Math.min(state.turn, state.maxTurns)}/{state.maxTurns} 季）·{' '}
              阶段：{wealthStage.label}（{wealthStage.outfitLabel}）· 净资产{' '}
              <strong style={{ color: 'var(--neon-green)' }}>{formatMoney(netWorth)}</strong>
            </div>
          </div>
        </div>

        <div className="profile-tab-bar">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`pixel-btn ${initialTab === t.id ? 'primary' : ''}`}
              onClick={() => onChangeTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* 档案主体内容 */}
      <div className="profile-body-scroll">
        {initialTab === 'overview' && (
          <div className="profile-overview-grid">
            {/* 左列：大立绘 + 出身 + 天赋 */}
            <div className="pixel-panel">
              <div className="panel-heading">
                <span>个人立绘与出身</span>
                <span>{wealthStage.label}</span>
              </div>

              <div style={{ maxWidth: 260, margin: '0 auto', width: '100%' }}>
                <PixelArtBox
                  assetKey={portraitKey}
                  label={origin?.name ?? '主角'}
                  badge={wealthStage.tier >= 2 ? wealthStage.outfitLabel : origin?.subtitle.slice(0, 6)}
                  tone={wealthStage.tier >= 2 ? 'amber' : 'cyan'}
                  moodClass={moodInfo.moodClass}
                  moodBadge={`${moodInfo.faceEmoji} ${moodInfo.faceLabel}`}
                />
              </div>

              <div className="pixel-card">
                <div style={{ fontWeight: 700, color: 'var(--neon-cyan)', marginBottom: 4 }}>
                  {origin?.name} · {origin?.subtitle}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  {origin?.description}
                </div>
              </div>

              <div className="pixel-card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--neon-amber)' }}>
                  开局天赋特质（{talents.length}）
                </div>
                {talents.map((tal) => (
                  <div
                    key={tal.id}
                    className="stat-cell"
                    style={{
                      borderColor: tal.polarity === 'positive' ? 'var(--neon-green)' : 'var(--neon-magenta)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong
                        style={{
                          fontSize: 12,
                          color: tal.polarity === 'positive' ? 'var(--neon-green)' : 'var(--neon-magenta)',
                        }}
                      >
                        {tal.name}
                      </strong>
                      <span className={`tag ${tal.polarity === 'positive' ? 'legal' : 'illegal'}`}>
                        {tal.polarity === 'positive' ? '天赋增益' : '性格隐患'}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
                      {tal.description}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 右列：五维属性 + 声望/热度/压力 + 职业/底牌 */}
            <div className="pixel-panel">
              <div className="panel-heading">
                <span>五维属性与状态监测</span>
                <span>精力 {state.stats.energy}/{effectiveEnergyMax} AP</span>
              </div>

              <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
                <div className="stat-cell">
                  <div className="stat-label">随身现金</div>
                  <div className="stat-val" style={{ color: 'var(--neon-green)' }}>{formatMoney(state.cash)}</div>
                </div>
                <div className="stat-cell">
                  <div className="stat-label">银行存款</div>
                  <div className="stat-val" style={{ color: 'var(--neon-cyan)' }}>{formatMoney(inv.bankSavings)}</div>
                </div>
                <div className="stat-cell">
                  <div className="stat-label">产业总估值</div>
                  <div className="stat-val" style={{ color: 'var(--neon-amber)' }}>{formatMoney(valuation)}</div>
                </div>
                <div className="stat-cell">
                  <div className="stat-label">当前总负债</div>
                  <div className="stat-val" style={{ color: state.debt > 0 ? 'var(--neon-magenta)' : 'var(--text-secondary)' }}>
                    {formatMoney(state.debt)}
                  </div>
                </div>
              </div>

              {/* 五维进度条 */}
              <div className="pixel-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--neon-cyan)' }}>
                  五维基础属性
                </div>
                {(
                  [
                    { label: '体力健康', val: state.stats.stamina, max: state.stats.staminaMax, bonus: invMods.statsBonus.stamina, color: state.stats.stamina <= 25 ? 'var(--neon-red)' : 'var(--neon-green)' },
                    { label: '智力洞察', val: effStats.intelligence, max: 100, bonus: invMods.statsBonus.intelligence, color: 'var(--neon-cyan)' },
                    { label: '社交魅力', val: effStats.charm, max: 100, bonus: invMods.statsBonus.charm, color: 'var(--neon-magenta)' },
                    { label: '江湖运气', val: effStats.luck, max: 100, bonus: invMods.statsBonus.luck, color: 'var(--neon-amber)' },
                    { label: '身体体魄', val: effStats.physique, max: 100, bonus: invMods.statsBonus.physique, color: '#fb923c' },
                  ] as const
                ).map((item) => (
                  <div key={item.label}>
                    <div className="axis-header" style={{ marginBottom: 3 }}>
                      <span>{item.label}</span>
                      <strong style={{ color: item.color }}>
                        {item.val} / {item.max}
                        {item.bonus > 0 && <span style={{ fontSize: 10, color: 'var(--neon-amber)', marginLeft: 4 }}>(+{item.bonus} 装备)</span>}
                      </strong>
                    </div>
                    <div className="vital-track">
                      <div
                        className="vital-fill"
                        style={{
                          width: `${Math.min(100, Math.round((item.val / Math.max(1, item.max)) * 100))}%`,
                          background: item.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* 压力 / 声望 / 热度 */}
              <div className="pixel-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div title={stressStage.hint}>
                  <div className="axis-header">
                    <span>精神压力</span>
                    <strong style={{ color: stressStage.colorToken }}>
                      {stressPct}/100 · {stressStage.label}
                    </strong>
                  </div>
                  <div className="vital-track">
                    <div
                      className={`vital-fill ${
                        stressStage.id === 'anxious'
                          ? 'stress-bar-anxious'
                          : stressStage.id === 'depressed' || stressStage.id === 'breakdown'
                            ? 'stress-bar-depressed'
                            : ''
                      }`}
                      style={{ width: `${stressPct}%`, background: stressStage.colorToken }}
                    />
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>{stressStage.hint}</div>
                </div>

                <div className="axis-meter" title={repTier.hint}>
                  <div className="axis-header">
                    <span>社会声望</span>
                    <strong style={{ color: 'var(--neon-cyan)' }}>
                      {repTier.label} ({state.stats.reputation})
                    </strong>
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
                    <span>警方热度</span>
                    <strong
                      style={{
                        color:
                          heatTier.tone === 'critical' || heatTier.tone === 'danger'
                            ? 'var(--neon-red)'
                            : 'var(--neon-amber)',
                      }}
                    >
                      {heatTier.label} ({state.stats.heat}/100)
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
              </div>

              <div className="stat-grid">
                <div className="stat-cell">
                  <div className="stat-label">激活职业与阶段</div>
                  <div className="stat-val" style={{ fontSize: 13, color: 'var(--neon-amber)' }}>
                    {activeCareerDef
                      ? `${activeCareerDef.name} Lv.${activeCareerProg?.level ?? 1}（${activeCareerStage?.label}）`
                      : '自由人 / 未激活'}
                  </div>
                </div>
                <div className="stat-cell" title={legalRepTier.hint}>
                  <div className="stat-label">行业口碑（正道单价加成）</div>
                  <div className="stat-val" style={{ fontSize: 13, color: legalRepTier.color }}>
                    ⭐ {legalRep} · {legalRepTier.label} (×{legalRepTier.payMultiplier.toFixed(2)})
                  </div>
                </div>
                <div className="stat-cell">
                  <div className="stat-label">风险底牌与护佑</div>
                  <div className="stat-val" style={{ fontSize: 13 }}>
                    顶罪 {state.scapegoats} · 保护伞 Lv.{state.umbrellaLevel}
                  </div>
                </div>
              </div>

              {(inv.nicotineAddicted ||
                sh.stdDiagnosed ||
                sh.stdStatus === 'active' ||
                sh.therapyClearDebuffTurns > 0 ||
                sh.breakdownStreak > 0 ||
                staminaPct <= 25) && (
                <div className="pixel-card" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {inv.nicotineAddicted && <span className="tag gray">🚬 烟瘾状态</span>}
                  {sh.breakdownStreak > 0 && <span className="tag illegal">⚠ 崩溃链 {sh.breakdownStreak}/2</span>}
                  {sh.therapyClearDebuffTurns > 0 && <span className="tag legal">心理护航 {sh.therapyClearDebuffTurns}季</span>}
                  {sh.stdStatus === 'active' && <span className="tag illegal">健康警报：隐疾发作</span>}
                  {sh.stdStatus === 'latent' && sh.stdDiagnosed && <span className="tag gray">体检阳性：待早治</span>}
                  {staminaPct <= 25 && <span className="tag illegal">体力过低：易进医院</span>}
                </div>
              )}
            </div>
          </div>
        )}

        {initialTab === 'skills' && (
          <div className="pixel-panel">
            <div className="panel-heading">
              <span>十一项城市生存技能详情</span>
              <span>提示：可在「大学城」「培训中心」「CBD」进修</span>
            </div>
            <div className="profile-skills-grid">
              {config.skills.map((sk) => {
                const baseLvl = state.skills[sk.id] ?? 0;
                const bonusLvl = invMods.skillBonus[sk.id] ?? 0;
                const lvl = effSkills[sk.id] ?? baseLvl;
                const pct = Math.min(100, Math.round((lvl / Math.max(1, sk.maxLevel)) * 100));
                return (
                  <div
                    key={sk.id}
                    className="pixel-card"
                    style={{
                      borderColor: lvl > 0 ? 'var(--neon-cyan)' : undefined,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 7,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: 14, color: lvl > 0 ? 'var(--neon-amber)' : 'var(--text-primary)' }}>
                        {sk.name}
                      </strong>
                      <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                        <span className="tag">{SKILL_CATEGORY_LABEL[sk.category] ?? sk.category}</span>
                        <span className={`tag ${lvl > 0 ? 'legal' : ''}`}>
                          Lv.{lvl}{bonusLvl > 0 ? `(+${bonusLvl})` : ''} / {sk.maxLevel}
                        </span>
                      </div>
                    </div>
                    <div className="vital-track" style={{ height: 10 }}>
                      <div
                        className="vital-fill"
                        style={{
                          width: `${pct}%`,
                          background: lvl >= 6 ? 'var(--neon-amber)' : 'var(--neon-cyan)',
                        }}
                      />
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{sk.description}</div>
                    <div style={{ fontSize: 11, color: 'var(--neon-green)' }}>关联赛道：{sk.linkedRouteHint}</div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {initialTab === 'businesses' && (
          <div className="pixel-panel">
            <div className="panel-heading">
              <span>名下产业全览与经营调度（共 {state.businesses.length} 项）</span>
              <span>
                {isBusinessPhase ? '🟢 当前处于经营阶段，可直接操作' : '🟡 已过经营阶段（部分扩建下季生效）'}
              </span>
            </div>

            {state.businesses.length === 0 ? (
              <div className="pixel-card" style={{ textAlign: 'center', padding: 28 }}>
                <div style={{ fontSize: 14, color: 'var(--neon-amber)', marginBottom: 8 }}>
                  目前名下尚无任何产业
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 14 }}>
                  返回城市地图前往「城中村」「夜市街」「商业街」「CBD写字楼」等热点立项开干！
                </div>
                <button type="button" className="pixel-btn primary" onClick={onBackToMap}>
                  🗺️ 回地图去逛逛
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {state.businesses.map((biz) => {
                  const routeDef = config.routes.find((r) => r.id === biz.routeId);
                  const maxSlots = (routeDef?.staffSlotsBase ?? 0) * biz.branches;
                  const upgrades = (routeDef?.upgradeToIds ?? [])
                    .map((uid) => config.routes.find((r) => r.id === uid))
                    .filter((r): r is NonNullable<typeof r> => Boolean(r));
                  const locInfo = routePrimaryLocation.get(biz.routeId);

                  return (
                    <div key={biz.instanceId} className="pixel-card" style={{ borderColor: 'var(--neon-cyan)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                        <div>
                          <span className={`tag ${biz.category}`} style={{ marginRight: 6 }}>
                            {biz.category === 'legal' ? '合法' : biz.category === 'gray' ? '灰色' : '非法'}
                          </span>
                          <strong style={{ fontSize: 15, color: 'var(--neon-amber)' }}>{biz.name}</strong>
                          <span style={{ marginLeft: 8, fontSize: 12, color: 'var(--neon-cyan)' }}>
                            Lv.{biz.level} · {biz.branches} 家门店 · 估值 {formatMoney(biz.valuation)}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span
                            style={{
                              fontSize: 13,
                              fontWeight: 700,
                              color: biz.lastQuarterNet >= 0 ? 'var(--neon-green)' : 'var(--neon-red)',
                            }}
                          >
                            上季净利 {biz.lastQuarterNet >= 0 ? '+' : ''}
                            {formatMoney(biz.lastQuarterNet)}
                          </span>
                          {locInfo && (
                            <button
                              type="button"
                              className="pixel-btn"
                              style={{ padding: '4px 8px', fontSize: 11 }}
                              onClick={() => onFocusLocation(locInfo.id, locInfo.mapId)}
                            >
                              📍 {locInfo.name}
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', margin: '8px 0' }}>
                        <div className="stat-cell">
                          <div className="stat-label">员工编制（精英）</div>
                          <div className="stat-val" style={{ fontSize: 12 }}>
                            {biz.staffCount}/{maxSlots}（精英 {biz.eliteStaffCount}）
                          </div>
                        </div>
                        <div className="stat-cell">
                          <div className="stat-label">口碑 / 忠诚</div>
                          <div className="stat-val" style={{ fontSize: 12 }}>
                            口碑 {biz.wordOfMouth} · 忠诚 {biz.loyalty}
                          </div>
                        </div>
                        <div className="stat-cell">
                          <div className="stat-label">上季营收 / 成本</div>
                          <div className="stat-val" style={{ fontSize: 12 }}>
                            {formatMoney(biz.lastQuarterRevenue)} / {formatMoney(biz.lastQuarterCost)}
                          </div>
                        </div>
                        <div className="stat-cell">
                          <div className="stat-label">已洗白资金</div>
                          <div className="stat-val" style={{ fontSize: 12, color: 'var(--neon-green)' }}>
                            {formatMoney(biz.launderedAmount ?? 0)}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        <button className="pixel-btn" disabled={!isBusinessPhase} onClick={() => onOpenBranch(biz.instanceId)}>
                          开分店
                        </button>
                        <button className="pixel-btn" disabled={!isBusinessPhase} onClick={() => onAcquireCompetitor(biz.instanceId)}>
                          收购竞品
                        </button>
                        {maxSlots > 0 && (
                          <>
                            <button className="pixel-btn" disabled={!isBusinessPhase} onClick={() => onHireStaff(biz.instanceId, 'normal')}>
                              招员工
                            </button>
                            <button className="pixel-btn" disabled={!isBusinessPhase} onClick={() => onHireStaff(biz.instanceId, 'elite')}>
                              挖精英
                            </button>
                            {biz.staffCount > 0 && (
                              <button className="pixel-btn" disabled={!isBusinessPhase} onClick={() => onDismissStaff(biz.instanceId)}>
                                精简人手
                              </button>
                            )}
                          </>
                        )}
                        {upgrades.map((up) => (
                          <button
                            key={up.id}
                            className="pixel-btn primary"
                            disabled={!isBusinessPhase}
                            onClick={() => onUpgradeRoute(biz.instanceId, up.id)}
                          >
                            升级→{up.name}
                          </button>
                        ))}
                        {routeDef?.category === 'legal' && routeDef?.isWashFriendly && hasDirtyCash && (
                          <button
                            className="pixel-btn auto"
                            disabled={!isBusinessPhase}
                            onClick={() => onLaunder(biz.instanceId, 10000)}
                          >
                            🛡 洗白注资 ¥10,000
                          </button>
                        )}
                        <button className="pixel-btn danger" disabled={!isBusinessPhase} onClick={() => onLiquidate(biz.instanceId)}>
                          盘出变现
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {initialTab === 'bag' && (
          <div className="pixel-panel">
            <div className="panel-heading">
              <span>随身背包与金融终端（{usedSlots}/{capacity} 格）</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className={`pixel-btn ${bagSubView === 'grid' ? 'primary' : ''}`} onClick={() => setBagSubView('grid')}>
                  🎒 格子背包
                </button>
                <button className={`pixel-btn ${bagSubView === 'phone' ? 'primary' : ''}`} onClick={() => setBagSubView('phone')}>
                  📱 智能手机
                </button>
                <button className={`pixel-btn ${bagSubView === 'bank' ? 'primary' : ''}`} onClick={() => setBagSubView('bank')}>
                  💳 银行卡
                </button>
              </div>
            </div>

            {inv.nicotineAddicted && (
              <div className="pixel-card" style={{ borderColor: 'var(--neon-red)', fontSize: 12 }}>
                🚬 <strong>已染上烟瘾</strong>：每季度未抽烟会额外增加 3 点压力（可前往产业区「中心医院」做戒烟门诊治愈）。
              </div>
            )}

            {bagSubView === 'grid' && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-secondary)' }}>
                  <span>钱包现金：<strong style={{ color: 'var(--neon-green)' }}>{formatMoney(state.cash)}</strong></span>
                  <span>
                    银行存款：<strong style={{ color: 'var(--neon-cyan)' }}>{formatMoney(inv.bankSavings)}</strong>
                    {inv.bankFrozen && <span style={{ color: 'var(--neon-red)', marginLeft: 6 }}>[已冻结]</span>}
                  </span>
                </div>

                <div className="inventory-grid">
                  {inv.items.map((slot, idx) => {
                    const def = itemMap.get(slot.itemId);
                    if (!def) return null;
                    const openTarget = def.effects?.openApp;
                    const catLabel =
                      def.category === 'loot'
                        ? '赃物'
                        : def.category === 'trash'
                          ? '废品'
                          : def.category === 'equipment'
                            ? '装备'
                            : def.category === 'tool'
                              ? '工具'
                              : def.category === 'document'
                                ? '证件'
                                : def.category === 'gift'
                                  ? '礼品'
                                  : '1格';
                    const canSelfUse =
                      def.category === 'consumable' ||
                      Boolean(
                        def.effects?.stressDelta ||
                          def.effects?.staminaDelta ||
                          def.effects?.energyDelta,
                      );
                    return (
                      <div key={`${slot.itemId}_${idx}`} className="pixel-card inv-slot-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: 18 }}>{def.icon}</span>
                          <span className="tag">
                            {slot.quantity > 1 ? `${catLabel} ×${slot.quantity}` : catLabel}
                          </span>
                        </div>
                        <strong style={{ fontSize: 12, color: 'var(--neon-amber)' }}>{def.name}</strong>
                        <div style={{ fontSize: 11, color: 'var(--text-secondary)', flex: 1 }}>
                          {def.id === 'cash_wallet'
                            ? `随身现金：${formatMoney(state.cash)}`
                            : def.id === 'bank_card'
                              ? `活期存款：${formatMoney(inv.bankSavings)}${inv.bankFrozen ? '（风控冻结中）' : ''}`
                              : def.description}
                        </div>
                        {canSelfUse && (
                          <button className="pixel-btn primary" onClick={() => onUseItem(def.id)}>
                            {def.id === 'maotai' ? '独酌饮用 (-15压力)' : '使用'}
                          </button>
                        )}
                        {openTarget === 'phone' && (
                          <button className="pixel-btn primary" onClick={() => setBagSubView('phone')}>
                            打开手机
                          </button>
                        )}
                        {openTarget === 'bank' && (
                          <button className="pixel-btn primary" onClick={() => setBagSubView('bank')}>
                            打开网银
                          </button>
                        )}
                      </div>
                    );
                  })}

                  {Array.from({ length: Math.max(0, capacity - usedSlots) }).map((_, i) => (
                    <div key={`empty_${i}`} className="inv-empty-slot">
                      空格
                    </div>
                  ))}
                </div>
              </>
            )}

            {bagSubView === 'phone' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="pixel-card">
                  <strong style={{ color: 'var(--neon-cyan)' }}>📰 都市商业快讯（当季风口）</strong>
                  {activeTrends.map(({ def, rem }) => (
                    <div key={def!.id} style={{ marginTop: 6, fontSize: 12 }}>
                      <strong>🔥 {def!.name}</strong>（余 {rem} 季 · 收益 ×{def!.revenueMultiplier}）
                      <div style={{ color: 'var(--text-secondary)' }}>{def!.description}</div>
                    </div>
                  ))}
                </div>
                <div className="pixel-card" style={{ fontSize: 12 }}>
                  <strong style={{ color: 'var(--neon-amber)' }}>📊 资产与股市备忘</strong>
                  <div style={{ marginTop: 4 }}>
                    当前净资产：{formatMoney(netWorth)} · 持有产业：{state.businesses.length} 项
                  </div>
                  <div style={{ color: 'var(--text-secondary)', marginTop: 4 }}>
                    提示：炒股与创业请前往「产业区 · CBD写字楼」；接外卖或生活减压请切至「生活区」。
                  </div>
                </div>
              </div>
            )}

            {bagSubView === 'bank' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {inv.bankFrozen && (
                  <div className="pixel-card" style={{ borderColor: 'var(--neon-red)', color: 'var(--neon-red)' }}>
                    ⚠ 警方热度达「专案高压」，名下银行账户已被风控冻结！请先压低热度至 55 以下解冻。
                  </div>
                )}
                <div className="stat-grid">
                  <div className="stat-cell">
                    <div className="stat-label">可用现金</div>
                    <div className="stat-val" style={{ color: 'var(--neon-green)' }}>{formatMoney(state.cash)}</div>
                  </div>
                  <div className="stat-cell">
                    <div className="stat-label">银行存款（季息 +2.5%）</div>
                    <div className="stat-val" style={{ color: 'var(--neon-cyan)' }}>{formatMoney(inv.bankSavings)}</div>
                  </div>
                  <div className="stat-cell">
                    <div className="stat-label">当前总负债</div>
                    <div className="stat-val" style={{ color: 'var(--neon-magenta)' }}>{formatMoney(state.debt)}</div>
                  </div>
                  <div className="stat-cell">
                    <div className="stat-label">快捷金额</div>
                    <div style={{ display: 'flex', gap: 4, marginTop: 4, flexWrap: 'wrap' }}>
                      {[1000, 5000, 20000, 50000].map((amt) => (
                        <button
                          key={amt}
                          className={`pixel-btn ${bankAmount === amt ? 'primary' : ''}`}
                          style={{ padding: '3px 6px', fontSize: 11 }}
                          onClick={() => setBankAmount(amt)}
                        >
                          {formatMoney(amt)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button className="pixel-btn primary" disabled={inv.bankFrozen} onClick={() => onBankDeposit(bankAmount)}>
                    存入 {formatMoney(bankAmount)}
                  </button>
                  <button className="pixel-btn" disabled={inv.bankFrozen} onClick={() => onBankWithdraw(bankAmount)}>
                    取出 {formatMoney(bankAmount)}
                  </button>
                  <button className="pixel-btn auto" disabled={inv.bankFrozen} onClick={() => onBankTakeLoan(bankAmount)}>
                    申请贷款 {formatMoney(bankAmount)}
                  </button>
                  <button className="pixel-btn" onClick={() => onBankRepayDebt(bankAmount)}>
                    偿还债务 {formatMoney(bankAmount)}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {initialTab === 'career' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="pixel-panel">
              <div className="panel-heading">
                <span>季度财务总账与生涯里程碑</span>
                <span>事件已处理 {state.statsSummary.eventsResolved} 次</span>
              </div>

              <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
                <div className="stat-cell">
                  <div className="stat-label">历史峰值净资产</div>
                  <div className="stat-val" style={{ color: 'var(--neon-amber)' }}>{formatMoney(state.statsSummary.peakNetWorth)}</div>
                </div>
                <div className="stat-cell">
                  <div className="stat-label">上季营收（产业+兼职）</div>
                  <div className="stat-val" style={{ color: 'var(--neon-green)' }}>
                    +{formatMoney(state.lastQuarterSummary.revenue + (state.lastQuarterSummary.partTimeIncome ?? 0))}
                  </div>
                </div>
                <div className="stat-cell">
                  <div className="stat-label">上季支出（成本+生活）</div>
                  <div className="stat-val" style={{ color: 'var(--neon-magenta)' }}>
                    -{formatMoney(state.lastQuarterSummary.cost + state.lastQuarterSummary.livingCost)}
                  </div>
                </div>
                <div className="stat-cell">
                  <div className="stat-label">上季净现金流</div>
                  <div
                    className="stat-val"
                    style={{
                      color: state.lastQuarterSummary.netCashFlow >= 0 ? 'var(--neon-green)' : 'var(--neon-red)',
                    }}
                  >
                    {state.lastQuarterSummary.netCashFlow >= 0 ? '+' : ''}
                    {formatMoney(state.lastQuarterSummary.netCashFlow)}
                  </div>
                </div>
              </div>

              <div className="pixel-card">
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--neon-amber)', marginBottom: 6 }}>
                  🏆 都市成就奖杯墙（{unlockedMilestones.length}/{MILESTONES.length}）
                </div>
                <div className="talent-grid">
                  {MILESTONES.map((m) => {
                    const ok = unlockedMilestones.some((u) => u.id === m.id);
                    return (
                      <div
                        key={m.id}
                        className="stat-cell"
                        style={{
                          borderColor: ok ? 'var(--neon-amber)' : 'var(--border-pixel)',
                          opacity: ok ? 1 : 0.45,
                        }}
                      >
                        <div style={{ fontSize: 13, fontWeight: 700, color: ok ? '#fef08a' : 'var(--text-secondary)' }}>
                          {m.icon} {m.title}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{m.subtitle}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="pixel-panel">
              <div className="panel-heading">
                <span>都市事件回顾与见闻流水</span>
                <span>共 {state.logs.length} 条记录</span>
              </div>
              <div className="log-list" style={{ maxHeight: 360 }}>
                {state.logs.map((entry) => (
                  <div key={entry.id} className={`log-item ${entry.kind}`}>
                    <span style={{ color: 'var(--text-muted)', marginRight: 6 }}>[{entry.ageLabel}]</span>
                    <span>{entry.text}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

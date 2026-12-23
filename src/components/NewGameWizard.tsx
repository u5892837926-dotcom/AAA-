import React, { useState } from 'react';
import type { GameConfigBundle, OriginDef } from '../types/game';
import { getDifficultyModifiers, type DifficultyLevel } from '../engine/settings';
import { formatMoney } from '../engine/formatters';
import { hasRasterPortrait, PixelArtBox } from './PixelArtBox';

interface NewGameWizardProps {
  config: GameConfigBundle;
  initialDifficulty: DifficultyLevel;
  onStartGame: (originId: string, talentIds: string[], difficulty: DifficultyLevel) => void;
  onBackToTitle: () => void;
}

export const NewGameWizard: React.FC<NewGameWizardProps> = ({
  config,
  initialDifficulty,
  onStartGame,
  onBackToTitle,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(initialDifficulty);
  const [originId, setOriginId] = useState<string>(config.origins[0]?.id ?? '');
  const [posTalents, setPosTalents] = useState<string[]>(
    config.talents.filter((t) => t.polarity === 'positive').slice(0, 2).map((t) => t.id),
  );
  const [negTalent, setNegTalent] = useState<string>(
    config.talents.find((t) => t.id === 'bad_sense_of_direction')?.id ??
      config.talents.find((t) => t.polarity === 'negative')?.id ??
      '',
  );

  const selectedOrigin: OriginDef | undefined = config.origins.find((o) => o.id === originId);
  const spawnLoc = selectedOrigin
    ? config.locations.find((l) => l.id === selectedOrigin.startLocationId)
    : undefined;
  const diffMods = getDifficultyModifiers(difficulty);

  const positives = config.talents.filter((t) => t.polarity === 'positive');
  const negatives = config.talents.filter((t) => t.polarity === 'negative');

  const togglePositive = (id: string) => {
    if (posTalents.includes(id)) {
      setPosTalents(posTalents.filter((x) => x !== id));
    } else if (posTalents.length < 2) {
      setPosTalents([...posTalents, id]);
    } else {
      setPosTalents([posTalents[1], id]);
    }
  };

  const canNextFromStep3 = posTalents.length === 2 && Boolean(negTalent);

  return (
    <div className="modal-backdrop">
      <div className="modal-box wizard-box">
        <div className="panel-heading">
          <span>《搞钱人生》 · 开局设置向导</span>
          <div style={{ display: 'flex', gap: 6 }}>
            {[1, 2, 3, 4].map((s) => (
              <span
                key={s}
                className={`phase-pill ${step === s ? 'active' : ''}`}
                style={{ padding: '2px 7px' }}
              >
                {s}/4
              </span>
            ))}
          </div>
        </div>

        <div className="wizard-body-scroll">
        {/* Step 1: 难度选择 */}
        {step === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--neon-cyan)' }}>
              第 1 步 / 共 4 步：选择都市生存难度
            </div>
            <div className="wizard-diff-grid">
              {(
                [
                  {
                    id: 'easy' as DifficultyLevel,
                    title: '简单 · 顺风局',
                    badge: '新手推荐',
                    cash: '初始资金 ×1.4',
                    heat: '警方热度增速 ×0.75',
                    stress: '压力增速 ×0.80',
                    desc: `容错更高，适合轻松探索 ${config.routes.length} 条致富路线与城市生活。`,
                  },
                  {
                    id: 'normal' as DifficultyLevel,
                    title: '普通 · 真实都市',
                    badge: '标准平衡',
                    cash: '初始资金 ×1.0',
                    heat: '警方热度增速 ×1.00',
                    stress: '压力增速 ×1.00',
                    desc: '原汁原味的都市博弈体验，在野心、法律与压力间走钢丝。',
                  },
                  {
                    id: 'hard' as DifficultyLevel,
                    title: '地狱 · 寸步难行',
                    badge: '硬核挑战',
                    cash: '初始资金 ×0.65',
                    heat: '警方热度增速 ×1.35',
                    stress: '压力增速 ×1.25',
                    desc: '启动钱少、警方眼线密、精神更易崩，每一步都得算到骨子里。',
                  },
                ]
              ).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className={`choice-card ${difficulty === d.id ? 'selected' : ''}`}
                  onClick={() => setDifficulty(d.id)}
                  style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: 15, color: 'var(--neon-amber)' }}>{d.title}</strong>
                    <span className="tag">{d.badge}</span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--neon-green)' }}>• {d.cash}</div>
                  <div style={{ fontSize: 12, color: 'var(--neon-magenta)' }}>• {d.heat}</div>
                  <div style={{ fontSize: 12, color: 'var(--neon-cyan)' }}>• {d.stress}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>
                    {d.desc}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Step 2: 选择人物出身 + 出生点预览 */}
        {step === 2 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--neon-cyan)' }}>
              第 2 步 / 共 4 步：选择开局人物出身
            </div>

            <div className="origin-grid">
              {config.origins.map((o) => {
                const cash = Math.round(o.startingCash * diffMods.startingCashMultiplier);
                const loc = config.locations.find((l) => l.id === o.startLocationId);
                return (
                  <button
                    key={o.id}
                    type="button"
                    className={`choice-card ${o.id === originId ? 'selected' : ''}`}
                    onClick={() => setOriginId(o.id)}
                  >
                    <div style={{ fontWeight: 700, color: 'var(--neon-amber)' }}>{o.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--neon-green)', marginTop: 3 }}>
                      启动资金 {formatMoney(cash)}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--neon-cyan)', marginTop: 2 }}>
                      出生：{loc?.mapId === 'living' ? '生活区' : '产业区'} · {loc?.name}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                      {o.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedOrigin && spawnLoc && (
              <div className="pixel-card wizard-origin-detail">
                <PixelArtBox
                  assetKey={selectedOrigin.portraitKey}
                  label={selectedOrigin.name}
                  badge={hasRasterPortrait(selectedOrigin.portraitKey) ? '高清立绘' : '像素立绘'}
                />

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12 }}>
                  <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--neon-amber)' }}>
                    {selectedOrigin.name} · {selectedOrigin.subtitle}
                  </div>
                  <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                    {selectedOrigin.description}
                  </p>
                  <div className="stat-grid">
                    <div className="stat-cell">
                      <div className="stat-label">开局现金</div>
                      <div className="stat-val" style={{ color: 'var(--neon-green)' }}>
                        {formatMoney(Math.round(selectedOrigin.startingCash * diffMods.startingCashMultiplier))}
                      </div>
                    </div>
                    <div className="stat-cell">
                      <div className="stat-label">智力 / 魅力 / 运气 / 体魄</div>
                      <div className="stat-val" style={{ fontSize: 12 }}>
                        {50 + (selectedOrigin.statsDelta.intelligence ?? 0)} / {50 + (selectedOrigin.statsDelta.charm ?? 0)} / {50 + (selectedOrigin.statsDelta.luck ?? 0)} / {10 + (selectedOrigin.statsDelta.physique ?? 0)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 出生点小地图预览 */}
                <div className="spawn-preview-box">
                  <div style={{ fontSize: 11, color: 'var(--neon-cyan)', marginBottom: 4 }}>
                    📍 出生点：{spawnLoc.mapId === 'living' ? '生活区' : '产业区'} · {spawnLoc.name}
                  </div>
                  <div className="spawn-minimap">
                    <img
                      src={
                        spawnLoc.mapId === 'living'
                          ? './assets/map/living_map.png'
                          : './assets/map/city_map.png'
                      }
                      alt="出生点预览"
                    />
                    <div
                      className="spawn-ping-dot"
                      style={{ left: `${spawnLoc.x}%`, top: `${spawnLoc.y}%` }}
                      title={spawnLoc.name}
                    >
                      <span>{spawnLoc.name}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Step 3: 选天赋词条 */}
        {step === 3 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--neon-cyan)' }}>
              第 3 步 / 共 4 步：选择开局天赋（2 正 1 负）
            </div>
            <div>
              <div style={{ marginBottom: 6, color: 'var(--neon-green)' }}>
                正面天赋（已选 {posTalents.length}/2）
              </div>
              <div className="talent-grid">
                {positives.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`choice-card ${posTalents.includes(t.id) ? 'selected' : ''}`}
                    onClick={() => togglePositive(t.id)}
                  >
                    <div style={{ fontWeight: 700, color: 'var(--neon-green)' }}>{t.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>
                      {t.description}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div style={{ marginBottom: 6, color: 'var(--neon-magenta)' }}>
                负面天赋（选 1 项）
              </div>
              <div className="talent-grid">
                {negatives.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`choice-card ${negTalent === t.id ? 'selected' : ''}`}
                    onClick={() => setNegTalent(t.id)}
                  >
                    <div style={{ fontWeight: 700, color: 'var(--neon-magenta)' }}>{t.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>
                      {t.description}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Step 4: 最终确认汇总 */}
        {step === 4 && selectedOrigin && spawnLoc && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--neon-amber)' }}>
              第 4 步 / 共 4 步：档案确认，准备入局！
            </div>
            <div className="pixel-card" style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
              <PixelArtBox
                assetKey={selectedOrigin.portraitKey}
                label={selectedOrigin.name}
                badge={diffMods.label}
                compact
              />
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
                <div>
                  难度：<strong style={{ color: 'var(--neon-amber)' }}>{diffMods.label}</strong>
                  <span style={{ marginLeft: 12 }}>
                    出身：<strong style={{ color: 'var(--neon-cyan)' }}>{selectedOrigin.name}</strong>
                  </span>
                </div>
                <div>
                  启动资金：<strong style={{ color: 'var(--neon-green)' }}>
                    {formatMoney(Math.round(selectedOrigin.startingCash * diffMods.startingCashMultiplier))}
                  </strong>
                  <span style={{ marginLeft: 12 }}>
                    出生位置：<strong>{spawnLoc.mapId === 'living' ? '生活区' : '产业区'} · {spawnLoc.name}</strong>
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <span>携带天赋：</span>
                  {[...posTalents, negTalent].map((tid) => {
                    const td = config.talents.find((x) => x.id === tid);
                    if (!td) return null;
                    return (
                      <span
                        key={tid}
                        className={`tag ${td.polarity === 'positive' ? 'legal' : 'illegal'}`}
                      >
                        {td.name}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        </div>

        <div className="wizard-footer">
          {step === 1 ? (
            <button type="button" className="pixel-btn" onClick={onBackToTitle}>
              ← 返回标题页
            </button>
          ) : (
            <button type="button" className="pixel-btn" onClick={() => setStep((step - 1) as 1 | 2 | 3)}>
              ← 上一步
            </button>
          )}

          {step < 4 ? (
            <button
              type="button"
              className="pixel-btn primary"
              disabled={step === 3 && !canNextFromStep3}
              onClick={() => setStep((step + 1) as 2 | 3 | 4)}
            >
              下一步 →
            </button>
          ) : (
            <button
              type="button"
              className="pixel-btn primary"
              onClick={() => onStartGame(originId, [...posTalents, negTalent], difficulty)}
            >
              ▶ 确认开局 · 18岁进城搞钱
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

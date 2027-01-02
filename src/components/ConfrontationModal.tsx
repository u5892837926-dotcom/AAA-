import { retryPortrait } from '../street/paperPortrait';
import React, { useState } from 'react';
import type { GameConfigBundle, GameState } from '../types/game';
import { pixelAudio } from '../engine/audio';
import {
  applyConfrontationChoice,
  type ConfrontationChoiceOption,
  type ConfrontationSession,
} from '../engine/confrontationEngine';
import { formatMoney } from '../engine/formatters';
import { getRngFromState } from '../engine/gameLoop';
import { resolvePortraitSrc } from './PixelArtBox';

interface ConfrontationModalProps {
  session: ConfrontationSession;
  state: GameState;
  config: GameConfigBundle;
  onSpendCash: (amount: number) => void;
  onUpdateSession: (nextSession: ConfrontationSession) => void;
  onFinalize: (finalSession: ConfrontationSession) => void;
}

export const ConfrontationModal: React.FC<ConfrontationModalProps> = ({
  session,
  state,
  config,
  onSpendCash,
  onUpdateSession,
  onFinalize,
}) => {
  const [portraitBroken, setPortraitBroken] = useState(false);

  const portraitSrc = resolvePortraitSrc('npcs', session.opponentNpc.portraitKey);
  const npcShortName = session.opponentNpc.name.split('（')[0];

  const handleChoose = (opt: ConfrontationChoiceOption) => {
    if (opt.disabledReason || session.status !== 'ongoing') return;
    pixelAudio.play('click');
    const res = applyConfrontationChoice(
      session,
      opt.tacticId,
      state,
      config,
      getRngFromState(state),
    );
    if (res.cashSpent > 0) {
      onSpendCash(res.cashSpent);
    }
    onUpdateSession(res.session);
  };

  return (
    <div className="confront-backdrop" role="dialog" aria-modal="true" aria-label="对峙盘问">
      <div className="confront-modal">
        <div className="confront-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="tag illegal">🚨 被抓对峙</span>
            <strong style={{ color: '#fef08a', fontSize: 16 }}>
              第 {session.round}/{session.maxRounds} 回合周旋
            </strong>
          </div>
          <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            失手认罚基准：{formatMoney(session.fineIfBusted)}
          </span>
        </div>

        {/* Dual Status Bars */}
        <div className="confront-bars-grid">
          <div className="confront-meter">
            <div className="confront-meter-head">
              <span>🔍 对方怀疑度</span>
              <strong style={{ color: session.suspicion >= 70 ? '#ef4444' : '#fbbf24' }}>
                {session.suspicion}%
              </strong>
            </div>
            <div className="vital-track" style={{ height: 12 }}>
              <div
                className="vital-fill"
                style={{
                  width: `${session.suspicion}%`,
                  background: session.suspicion >= 70 ? '#ef4444' : '#f59e0b',
                }}
              />
            </div>
          </div>

          <div className="confront-meter">
            <div className="confront-meter-head">
              <span>🏃 脱身把握</span>
              <strong style={{ color: '#4ade80' }}>{session.escapeProgress}%</strong>
            </div>
            <div className="vital-track" style={{ height: 12 }}>
              <div
                className="vital-fill"
                style={{
                  width: `${session.escapeProgress}%`,
                  background: 'linear-gradient(90deg, #22c55e, #38bdf8)',
                }}
              />
            </div>
          </div>
        </div>

        {/* NPC Speaker Box */}
        <div className="confront-speaker-row">
          <div className="confront-portrait-frame">
            {!portraitBroken && portraitSrc ? (
              <img
                src={portraitSrc}
                alt={npcShortName}
                className="confront-portrait-img"
                onError={e => {
                  if (!retryPortrait(e.currentTarget, session.opponentNpc.portraitKey)) setPortraitBroken(true);
                }}
              />
            ) : (
              <span style={{ fontSize: 36 }}>👮</span>
            )}
          </div>
          <div className="confront-speech-box">
            <div className="confront-npc-meta">
              <strong style={{ color: '#fbbf24', fontSize: 14 }}>{npcShortName}</strong>
              <span className="tag gray">{session.opponentRoleLabel}</span>
            </div>
            <p className="confront-quote">{session.speakerLine}</p>
            <div className="confront-note">{session.lastOutcomeNote}</div>
          </div>
        </div>

        {/* Choices or Settlement */}
        {session.status === 'ongoing' ? (
          <div className="confront-choices">
            {session.choices.map((opt) => (
              <button
                key={opt.tacticId}
                type="button"
                className={`confront-choice-btn ${
                  opt.tacticId === 'depression_cert'
                    ? 'special'
                    : opt.tacticId === 'bribe'
                      ? 'risky'
                      : ''
                }`}
                disabled={Boolean(opt.disabledReason)}
                onClick={() => handleChoose(opt)}
              >
                <div className="confront-choice-top">
                  <span className="confront-tag">{opt.tag}</span>
                  <span className="confront-hint">
                    {opt.disabledReason ?? opt.subHint}
                  </span>
                </div>
                <div className="confront-choice-label">{opt.label}</div>
              </button>
            ))}
          </div>
        ) : (
          <div
            className={`confront-outcome-card ${
              session.status === 'escaped' ? 'escaped' : 'busted'
            }`}
          >
            <strong style={{ fontSize: 16 }}>
              {session.status === 'escaped'
                ? '✅ 成功化险为夷 · 溜之大吉！'
                : '⛓️ 破绽太多 · 被按住认栽处罚！'}
            </strong>
            <p style={{ margin: '6px 0 10px', fontSize: 12.5 }}>
              {session.status === 'escaped'
                ? '你硬着头皮把破绽圆了过去，对方摆手放人（仅热度 +2）。'
                : `现场对质失败，将处以最高 ${formatMoney(session.fineIfBusted)} 罚款，热度 +12 且本季剩余行动力清零。`}
            </p>
            <button
              type="button"
              className={`pixel-btn ${session.status === 'escaped' ? 'primary' : 'danger'}`}
              onClick={() => {
                pixelAudio.play(session.status === 'escaped' ? 'coin' : 'click');
                onFinalize(session);
              }}
            >
              {session.status === 'escaped' ? '✔ 长舒一口气离开现场' : '认罚并承受后果'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

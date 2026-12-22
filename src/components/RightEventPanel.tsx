import React, { useEffect, useState } from 'react';
import type { GameConfigBundle, GameState } from '../types/game';
import { pixelAudio } from '../engine/audio';
import { checkChoiceRequirement, getChoiceSuccessRate } from '../engine/eventEngine';
import {
  getChoicePreviewBadges,
  isRareOrChainEvent,
  resolveEventPortrait,
} from '../engine/visualMeta';
import { PixelArtBox } from './PixelArtBox';

interface RightEventPanelProps {
  state: GameState;
  config: GameConfigBundle;
  defaultAutoAdvance: boolean;
  onSelectChoice: (choiceId: string) => void;
  onNextQuarter: (autoAdvanceNext: boolean) => void;
  onReopenSettlement?: () => void;
  onClose?: () => void;
}

export const RightEventPanel: React.FC<RightEventPanelProps> = ({
  state,
  config,
  defaultAutoAdvance,
  onSelectChoice,
  onNextQuarter,
  onReopenSettlement,
  onClose,
}) => {
  const currentEvent = state.currentEventId
    ? config.events.find((e) => e.id === state.currentEventId)
    : null;
  const resolvedNpc = currentEvent
    ? resolveEventPortrait(currentEvent, config)
    : null;
  const rareEvent = currentEvent ? isRareOrChainEvent(currentEvent) : false;

  const fullText = currentEvent?.description ?? '';
  const eventKey = `${state.turn}_${currentEvent?.id ?? ''}`;
  const [typedCount, setTypedCount] = useState(0);
  const [hoveredChoiceId, setHoveredChoiceId] = useState<string | null>(null);

  useEffect(() => {
    if (!currentEvent || state.phase !== 'event') return;
    setTypedCount(0);
    const timer = window.setInterval(() => {
      setTypedCount((prev) => {
        if (prev >= fullText.length) {
          window.clearInterval(timer);
          return prev;
        }
        return prev + 2;
      });
    }, 20);
    return () => window.clearInterval(timer);
  }, [eventKey, fullText.length, state.phase, currentEvent]);

  const shownDesc =
    typedCount >= fullText.length ? fullText : fullText.slice(0, typedCount);

  return (
    <aside className="pixel-panel event-right-drawer">
      <div className="panel-heading">
        <span>都市事件与见闻账本</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span>{state.phase === 'event' ? (rareEvent ? '★ 焦点事件' : '待抉择') : '动态'}</span>
          {onClose && state.phase !== 'event' && (
            <button
              type="button"
              className="pixel-btn"
              style={{ padding: '2px 7px', fontSize: 10 }}
              onClick={onClose}
            >
              ✕ 收起
            </button>
          )}
        </div>
      </div>

      {state.phase === 'event' && currentEvent && resolvedNpc && (
        <div
          className={`pixel-card event-card-stage ${rareEvent ? 'event-card-rare' : ''}`}
          style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          {rareEvent && (
            <div className="rare-event-banner">
              ★ 稀有 / 连锁关键事件 · 抉择将深远影响局势
            </div>
          )}

          <div className="event-card-split">
            <PixelArtBox
              assetKey={resolvedNpc.assetKey}
              label={resolvedNpc.label}
              badge={resolvedNpc.role}
              eventHero
              tone={
                rareEvent
                  ? currentEvent.category === 'police' || currentEvent.category === 'health'
                    ? 'magenta'
                    : 'amber'
                  : 'cyan'
              }
            />
            <div className="event-card-body">
              <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--neon-amber)', lineHeight: 1.35 }}>
                {currentEvent.title}
              </div>
              <div
                className="event-typewriter-text"
                onClick={() => setTypedCount(fullText.length)}
                title="点击立即显示全部事件描述"
              >
                {shownDesc}
                {typedCount < fullText.length && <span className="typewriter-caret">▌</span>}
              </div>
              {typedCount < fullText.length && (
                <button
                  type="button"
                  className="pixel-btn"
                  style={{ alignSelf: 'flex-end', padding: '2px 6px', fontSize: 10 }}
                  onClick={() => setTypedCount(fullText.length)}
                >
                  显示全文 ⏩
                </button>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {currentEvent.choices.map((ch) => {
              const req = checkChoiceRequirement(state, ch, config);
              const prob = getChoiceSuccessRate(state, ch, config);
              const badges = getChoicePreviewBadges(ch);
              const isHovered = hoveredChoiceId === ch.id;

              return (
                <button
                  key={ch.id}
                  className={`pixel-btn event-choice-btn ${isHovered ? 'hovered' : ''}`}
                  disabled={!req.ok}
                  onMouseEnter={() => {
                    setHoveredChoiceId(ch.id);
                    if (req.ok) pixelAudio.play('hover');
                  }}
                  onMouseLeave={() => setHoveredChoiceId((p) => (p === ch.id ? null : p))}
                  onClick={() => onSelectChoice(ch.id)}
                >
                  <div className="choice-top-row">
                    <span>
                      {ch.label}
                      {!req.ok && (
                        <span style={{ color: 'var(--neon-red)', marginLeft: 6 }}>
                          [{req.reason}]
                        </span>
                      )}
                    </span>
                    {prob !== null && (
                      <span style={{ color: 'var(--neon-cyan)', flexShrink: 0 }}>
                        {Math.round(prob * 100)}%
                      </span>
                    )}
                  </div>
                  {badges.length > 0 && (
                    <div className="choice-consequence-row">
                      {badges.map((b, i) => (
                        <span key={i} className={`conseq-pill ${b.tone}`}>
                          {b.text}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {state.phase === 'summary' && state.lastResolvedEvent && (
        <div
          className="pixel-card"
          style={{ borderColor: 'var(--neon-green)', display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <strong style={{ color: 'var(--neon-green)' }}>
              事件结果 · {state.lastResolvedEvent.title}
            </strong>
            {onReopenSettlement && (
              <button
                type="button"
                className="pixel-btn"
                style={{ padding: '2px 7px', fontSize: 10 }}
                onClick={onReopenSettlement}
              >
                📊 季结账单
              </button>
            )}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-primary)' }}>
            {state.lastResolvedEvent.summary}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              className={`pixel-btn ${defaultAutoAdvance ? '' : 'primary'}`}
              onClick={() => onNextQuarter(false)}
            >
              下一季（手动经营）
            </button>
            <button
              className={`pixel-btn ${defaultAutoAdvance ? 'primary' : 'auto'}`}
              onClick={() => onNextQuarter(true)}
            >
              ⚡ 下一季（自动推进至事件）
            </button>
          </div>
        </div>
      )}

      <div className="panel-heading" style={{ marginTop: 4 }}>
        <span>流水与见闻日志</span>
        <span>{state.logs.length} 条</span>
      </div>
      <div className="log-list" style={{ flex: 1, maxHeight: 'none' }}>
        {state.logs.map((entry) => (
          <div key={entry.id} className={`log-item ${entry.kind}`}>
            <span style={{ color: 'var(--text-muted)', marginRight: 6 }}>[{entry.ageLabel}]</span>
            <span>{entry.text}</span>
          </div>
        ))}
      </div>
    </aside>
  );
};

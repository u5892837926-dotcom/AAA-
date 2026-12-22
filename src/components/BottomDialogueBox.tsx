import React, { useEffect, useState } from 'react';
import type { GameConfigBundle, GameState } from '../types/game';
import { pixelAudio } from '../engine/audio';
import { getNpcDialogueState, getNpcFavorabilityTier } from '../engine/npcEngine';
import { PixelArtBox } from './PixelArtBox';

interface BottomDialogueBoxProps {
  npcId: string;
  state: GameState;
  config: GameConfigBundle;
  onInteract: (npcId: string, optionId: string) => string | void;
  onClose: () => void;
}

export const BottomDialogueBox: React.FC<BottomDialogueBoxProps> = ({
  npcId,
  state,
  config,
  onInteract,
  onClose,
}) => {
  const dlg = getNpcDialogueState(state, config, npcId);
  const [replyText, setReplyText] = useState<string | null>(null);
  const [typedLen, setTypedLen] = useState(0);

  const displayText = replyText ?? dlg?.greeting ?? '';

  useEffect(() => {
    setReplyText(null);
  }, [npcId]);

  useEffect(() => {
    setTypedLen(0);
    if (!displayText) return;
    const timer = window.setInterval(() => {
      setTypedLen((prev) => {
        if (prev >= displayText.length) {
          window.clearInterval(timer);
          return prev;
        }
        return prev + 2;
      });
    }, 18);
    return () => window.clearInterval(timer);
  }, [displayText]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        pixelAudio.play('click');
        onClose();
      } else if (e.key === ' ' && typedLen < displayText.length) {
        e.preventDefault();
        setTypedLen(displayText.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, typedLen, displayText.length]);

  if (!dlg) return null;

  const canDoOps = state.phase === 'business' || state.phase === 'action';
  const tier = getNpcFavorabilityTier(dlg.favorability);
  const tone =
    dlg.npc.faction === 'official'
      ? 'cyan'
      : dlg.npc.faction === 'underground'
        ? 'magenta'
        : 'amber';
  const shown =
    typedLen >= displayText.length ? displayText : displayText.slice(0, typedLen);

  return (
    <div className="rpg-bottom-dialogue-wrap" role="dialog" aria-label={`与 ${dlg.npc.name} 对话`}>
      <div className="rpg-gold-dialogue-box">
        <div className="rpg-dlg-portrait">
          <PixelArtBox
            assetKey={dlg.npc.portraitKey}
            label={dlg.npc.name.split('（')[0]}
            badge={dlg.npc.role}
            compact
            tone={tone}
          />
        </div>

        <div className="rpg-dlg-main">
          <div className="rpg-dlg-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 15, color: '#fef08a' }}>{dlg.npc.name}</strong>
              <span className="tag" style={{ borderColor: tier.color, color: tier.color }}>
                ♥ 好感度 {dlg.favorability}/100 · {tier.label}
              </span>
              {!canDoOps && (
                <span className="tag illegal">当前非经营/行动阶段</span>
              )}
            </div>
            <button
              type="button"
              className="pixel-btn"
              style={{ padding: '3px 8px', fontSize: 11 }}
              onClick={onClose}
            >
              ✕ 离开 (Esc)
            </button>
          </div>

          <div
            className="rpg-dlg-text"
            onClick={() => setTypedLen(displayText.length)}
            title="点击立即显示全文"
          >
            {shown}
            {typedLen < displayText.length && <span className="typewriter-caret">▌</span>}
          </div>

          <div className="rpg-dlg-options">
            {dlg.options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className="pixel-btn auto rpg-dlg-opt-btn"
                disabled={!canDoOps || Boolean(opt.disabledReason)}
                title={opt.disabledReason ?? opt.hint}
                onClick={() => {
                  const resMsg = onInteract(dlg.npc.id, opt.id);
                  if (typeof resMsg === 'string' && resMsg.length > 0) {
                    setReplyText(`「${resMsg}」—— ${dlg.npc.name.split('（')[0]}点头回应了你。`);
                  }
                }}
              >
                {opt.label}
                {opt.disabledReason ? ` [${opt.disabledReason}]` : ''}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

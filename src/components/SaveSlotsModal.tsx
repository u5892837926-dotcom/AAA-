import React from 'react';
import { formatMoney } from '../engine/formatters';
import { isDesktopRuntime, SAVE_SLOTS, type SaveSlot, type SaveSlotMeta } from '../engine/storage';

interface SaveSlotsModalProps {
  mode: 'save' | 'load';
  slotMetas: Record<SaveSlot, SaveSlotMeta | null>;
  savesDirPath?: string | null;
  onSelectSlot: (slot: SaveSlot) => void;
  onImportLegacy?: () => void;
  onClose: () => void;
}

const SLOT_LABELS: Record<SaveSlot, string> = {
  auto: '自动存档槽',
  slot1: '本地存档槽 1',
  slot2: '本地存档槽 2',
  slot3: '本地存档槽 3',
};

export const SaveSlotsModal: React.FC<SaveSlotsModalProps> = ({
  mode,
  slotMetas,
  savesDirPath,
  onSelectSlot,
  onImportLegacy,
  onClose,
}) => {
  const desktop = isDesktopRuntime();

  return (
    <div className="modal-backdrop">
      <div className="modal-box" style={{ maxWidth: 580 }}>
        <div className="panel-heading">
          <span>{mode === 'save' ? '💾 保存至本地存档槽' : '📂 选择存档继续游戏'}</span>
          <span className="tag">{desktop ? '本地文件 saves/' : '浏览器 localStorage'}</span>
        </div>

        {desktop && savesDirPath && (
          <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            存档目录：<code>{savesDirPath}</code>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {SAVE_SLOTS.map((slot) => {
            if (mode === 'save' && slot === 'auto') return null;
            const meta = slotMetas[slot];
            const disabled = mode === 'load' && !meta;
            return (
              <div
                key={slot}
                className="pixel-card"
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
              >
                <div>
                  <strong style={{ color: 'var(--neon-amber)' }}>{SLOT_LABELS[slot]}</strong>
                  {meta ? (
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
                      {meta.ageLabel} · 现金 {formatMoney(meta.cash)} · {new Date(meta.savedAt).toLocaleString('zh-CN')}
                    </div>
                  ) : (
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>空存档位</div>
                  )}
                </div>
                <button
                  className="pixel-btn primary"
                  disabled={disabled}
                  onClick={() => onSelectSlot(slot)}
                >
                  {mode === 'save' ? (meta ? '覆盖保存' : '保存至此') : '读取'}
                </button>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          {desktop && mode === 'load' && onImportLegacy ? (
            <button className="pixel-btn auto" onClick={onImportLegacy}>
              导入旧网页版存档
            </button>
          ) : (
            <span />
          )}
          <button className="pixel-btn" onClick={onClose}>
            取消
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { pixelAudio } from '../engine/audio';
import {
  GAME_VERSION,
  type AnimationSpeed,
  type DifficultyLevel,
  type GameSettings,
  type RenderMode,
} from '../engine/settings';

interface SettingsModalProps {
  settings: GameSettings;
  hasSave: boolean;
  onUpdateSettings: (next: GameSettings) => void;
  onClearSaves: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  hasSave,
  onUpdateSettings,
  onClearSaves,
  onClose,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);

  const setSpeed = (animationSpeed: AnimationSpeed) => {
    pixelAudio.play('click');
    onUpdateSettings({ ...settings, animationSpeed });
  };

  const setDifficulty = (difficulty: DifficultyLevel) => {
    pixelAudio.play('click');
    onUpdateSettings({ ...settings, difficulty });
  };

  const setRenderMode = (renderMode: RenderMode) => {
    pixelAudio.play('click');
    onUpdateSettings({ ...settings, renderMode });
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-box" style={{ maxWidth: 560 }}>
        <div className="panel-heading">
          <span>⚙ 系统设置 · 视效与音效</span>
          <span className="tag">{GAME_VERSION}</span>
        </div>

        <div className="pixel-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontWeight: 700, color: 'var(--neon-cyan)' }}>音频合成器（WebAudio 像素音）</div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <div>
              <div style={{ fontSize: 12 }}>像素交互音效</div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                按钮点击、金币到账、事件弹出、升级与警报声
              </div>
            </div>
            <button
              type="button"
              className={`pixel-btn ${settings.sfxEnabled ? 'primary' : ''}`}
              onClick={() => {
                const next = !settings.sfxEnabled;
                onUpdateSettings({ ...settings, sfxEnabled: next });
                if (next) pixelAudio.play('coin');
              }}
            >
              {settings.sfxEnabled ? '🔊 已开启' : '🔇 已关闭'}
            </button>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <div>
              <div style={{ fontSize: 12 }}>都市夜晚环境音</div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                低音量合成雨夜/远方车流霓虹底噪（随雨天自动变化）
              </div>
            </div>
            <button
              type="button"
              className={`pixel-btn ${settings.ambientEnabled ? 'primary' : ''}`}
              onClick={() => {
                pixelAudio.play('click');
                onUpdateSettings({ ...settings, ambientEnabled: !settings.ambientEnabled });
              }}
            >
              {settings.ambientEnabled ? '🌧️ 已开启' : '🔇 已关闭'}
            </button>
          </div>
        </div>

        <div className="pixel-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontWeight: 700, color: 'var(--neon-cyan)' }}>
            地图渲染视角（经典 2D / HD-2D 3D 实验）
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            默认采用经典 2D；开启 3D 视角后产业区启用倾斜俯视相机（左键拖拽旋转、滚轮缩放、R 复位），生活区与室内场景自动回退经典 2D，随时可一键切回
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {(
              [
                ['2d', '🗺️ 经典 2D（默认）'],
                ['3d', '🎥 3D 视角（P1 产业区）'],
              ] as Array<[RenderMode, string]>
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`pixel-btn ${settings.renderMode === val ? 'primary' : ''}`}
                onClick={() => setRenderMode(val)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="pixel-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontWeight: 700, color: 'var(--neon-cyan)' }}>动画速度（地图移动与弹窗）</div>
          <div style={{ display: 'flex', gap: 8 }}>
            {(
              [
                ['slow', '慢速 (0.85s)'],
                ['normal', '正常 (0.52s)'],
                ['fast', '极速 (0.16s)'],
              ] as Array<[AnimationSpeed, string]>
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`pixel-btn ${settings.animationSpeed === val ? 'primary' : ''}`}
                onClick={() => setSpeed(val)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="pixel-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div>
            <div style={{ fontWeight: 700, color: 'var(--neon-amber)' }}>默认自动推进模式</div>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
              开启后季结弹窗高亮默认直推下一季，适合稳定期快速过季
            </div>
          </div>
          <button
            type="button"
            className={`pixel-btn ${settings.autoAdvanceMode ? 'auto' : ''}`}
            onClick={() => {
              pixelAudio.play('click');
              onUpdateSettings({ ...settings, autoAdvanceMode: !settings.autoAdvanceMode });
            }}
          >
            {settings.autoAdvanceMode ? '已开启 ✓' : '已关闭'}
          </button>
        </div>

        <div className="pixel-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontWeight: 700, color: 'var(--neon-magenta)' }}>开局难度</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {(
              [
                ['easy', '简单（资金×1.4 · 热度×0.75）'],
                ['normal', '普通（标准数值）'],
                ['hard', '地狱（资金×0.65 · 热度×1.35）'],
              ] as Array<[DifficultyLevel, string]>
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`pixel-btn ${settings.difficulty === val ? 'primary' : ''}`}
                onClick={() => setDifficulty(val)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="pixel-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontWeight: 700, color: 'var(--neon-red)' }}>清除本地存档</div>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
              将永久删除本地保存的自动档与手动档
            </div>
          </div>
          {!confirmClear ? (
            <button
              type="button"
              className="pixel-btn danger"
              disabled={!hasSave}
              onClick={() => setConfirmClear(true)}
            >
              {hasSave ? '清除存档' : '暂无存档'}
            </button>
          ) : (
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="pixel-btn danger"
                onClick={() => {
                  pixelAudio.play('alert');
                  onClearSaves();
                  setConfirmClear(false);
                }}
              >
                确认永久清空！
              </button>
              <button
                type="button"
                className="pixel-btn"
                onClick={() => setConfirmClear(false)}
              >
                取消
              </button>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>版本号：{GAME_VERSION}</span>
          <button
            type="button"
            className="pixel-btn primary"
            onClick={() => {
              pixelAudio.play('click');
              onClose();
            }}
          >
            保存并返回
          </button>
        </div>
      </div>
    </div>
  );
};

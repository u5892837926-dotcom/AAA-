import React from 'react';
import { pixelAudio } from '../engine/audio';
import { formatMoney } from '../engine/formatters';
import { GAME_VERSION, type GameSettings } from '../engine/settings';
import { SAVE_SLOTS, type SaveSlot, type SaveSlotMeta } from '../engine/storage';

interface TitleScreenProps {
  settings: GameSettings;
  slotMetas: Record<SaveSlot, SaveSlotMeta | null>;
  eventCount?: number;
  routeCount?: number;
  onNewGame: () => void;
  onContinueGame: (slot: SaveSlot) => void;
  onOpenLoadModal: () => void;
  onOpenSettings: () => void;
  onToggleAudioQuick: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  settings,
  slotMetas,
  eventCount,
  routeCount,
  onNewGame,
  onContinueGame,
  onOpenLoadModal,
  onOpenSettings,
  onToggleAudioQuick,
}) => {
  const availableMetas = SAVE_SLOTS.map((s) => slotMetas[s]).filter(
    (m): m is SaveSlotMeta => Boolean(m),
  );
  availableMetas.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  const latestSave = availableMetas[0] ?? null;
  const hasSave = Boolean(latestSave);

  const diffLabel =
    settings.difficulty === 'easy'
      ? '简单'
      : settings.difficulty === 'hard'
        ? '地狱'
        : '普通';

  const audioOn = settings.sfxEnabled || settings.ambientEnabled;

  return (
    <div
      className="title-screen"
      onPointerDown={() => pixelAudio.unlock()}
    >
      <div
        className="title-bg-layer title-ken-burns"
        style={{ backgroundImage: 'url("./assets/map/diorama_business.png")' }}
      />
      <div className="title-neon-orbs" />
      <div className="title-scanlines" />
      <div className="title-vignette" />

      <div className="title-card chinese-parent-style">
        <div className="title-hero-column">
          <div className="title-portrait-stage">
            <div className="title-portrait-frame title-hero-float">
              <img
                src="./assets/portraits/protagonist/urban_village_youth.png"
                alt="城中村少年"
              />
              <div className="portrait-corner tl" />
              <div className="portrait-corner tr" />
            </div>
            <div className="title-hero-shadow" />
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span className="tag legal">{GAME_VERSION}</span>
            <span className="tag gray">
              {eventCount ? `${eventCount} 事件` : '双地图'}
              {routeCount ? ` · ${routeCount} 路线` : ''} · 双地图
            </span>
          </div>
        </div>

        <div className="title-menu-column">
          <div className="title-logo-kicker">
            <span className="kicker-dot" />
            URBAN HUSTLE SIMULATOR · 像素都市生存物语
          </div>

          <h1 className="title-logo-main" data-text="搞钱人生">
            搞钱人生
          </h1>

          <div className="title-slogan-pill">
            合法 · 灰色 · 非法 —— 条条大路通罗马
          </div>

          <p className="title-tagline">
            从城中村巷口到生活区霓虹夜市，168 个季度的城市财富与命运博弈。
            双地图闯荡、职业切换、背包理财、风口押注与风险抉择。
          </p>

          <div className="title-btn-group">
            <button
              type="button"
              className="pixel-btn primary title-main-btn title-parent-btn"
              onMouseEnter={() => pixelAudio.play('hover')}
              onClick={() => {
                pixelAudio.play('upgrade');
                onNewGame();
              }}
            >
              <span className="btn-ribbon">01</span>
              <span className="btn-label">▶ 新游戏（选难度 · 出身 · 天赋）</span>
              <span className="btn-arrow">→</span>
            </button>

            <button
              type="button"
              className="pixel-btn auto title-main-btn title-parent-btn"
              disabled={!hasSave}
              onMouseEnter={() => hasSave && pixelAudio.play('hover')}
              onClick={() => {
                if (latestSave) {
                  pixelAudio.play('coin');
                  onContinueGame(latestSave.slot);
                }
              }}
              title={hasSave ? '读取最近本地进度继续' : '暂无本地存档'}
            >
              <span className="btn-ribbon">02</span>
              <span className="btn-label">
                {hasSave
                  ? `⏯ 继续闯荡（${latestSave!.ageLabel} · ${formatMoney(latestSave!.cash)}）`
                  : '⏯ 继续闯荡（暂无本地存档）'}
              </span>
              <span className="btn-arrow">→</span>
            </button>

            <button
              type="button"
              className="pixel-btn title-main-btn title-parent-btn"
              disabled={!hasSave}
              onMouseEnter={() => hasSave && pixelAudio.play('hover')}
              onClick={() => {
                pixelAudio.play('click');
                onOpenLoadModal();
              }}
            >
              <span className="btn-ribbon">03</span>
              <span className="btn-label">📂 读取本地存档槽（共 {availableMetas.length} 个存档）</span>
              <span className="btn-arrow">→</span>
            </button>

            <button
              type="button"
              className="pixel-btn title-main-btn title-parent-btn"
              onMouseEnter={() => pixelAudio.play('hover')}
              onClick={() => {
                pixelAudio.play('click');
                window.location.assign('./render3d.html');
              }}
              title="进入 3D 夜市摆摊竖切片独立试玩"
            >
              <span className="btn-ribbon">04</span>
              <span className="btn-label">🎮 3D 竖切片试玩（夜市摆摊）</span>
              <span className="btn-arrow">→</span>
            </button>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="pixel-btn title-main-btn"
                style={{ flex: 1 }}
                onMouseEnter={() => pixelAudio.play('hover')}
                onClick={() => {
                  pixelAudio.play('click');
                  onOpenSettings();
                }}
              >
                ⚙ 系统设置（{diffLabel}）
              </button>
              <button
                type="button"
                className={`pixel-btn ${audioOn ? 'primary' : ''}`}
                style={{ padding: '10px 14px' }}
                onClick={() => {
                  pixelAudio.play('click');
                  onToggleAudioQuick();
                }}
                title="快速切换像素音效与夜晚环境音"
              >
                {audioOn ? '🔊 声音开' : '🔇 静音'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

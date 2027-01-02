import { TripCards } from './components/TripCards';
import { chapterSequence, playChapter } from './street/chapters';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CareerId, GameConfigBundle, GameState, MapId, SkillKey } from './types/game';
import { type AmbientZone, pixelAudio } from './engine/audio';
import { stepNextTimeSlot } from './engine/worldClock';
import { loadGameConfig, validateConfigIntegrity } from './engine/dataLoader';
import {
  advanceToEventPhase,
  createNewGame,
  getRngFromState,
  moveToLocation,
  proceedToActionPhase,
  startNextQuarter,
  switchActiveMap,
} from './engine/gameLoop';
import {
  acquireCompetitor,
  dismissBusinessStaff,
  hireBusinessStaff,
  liquidateBusiness,
  openBusinessBranch,
  startBusinessRoute,
  upgradeBusinessRoute,
} from './engine/districtBusiness';
import { performQuarterlyAction, type QuarterlyActionType } from './engine/actionEngine';
import { performPartTimeJob } from './engine/parttimeEngine';
import {
  collectStreetTrash,
  executeDeliveryWork,
  executeSecurityPatrol,
  executeThiefAction,
  getCareerState,
  switchActiveCareer,
  unlockCareer,
} from './engine/careerEngine';
import {
  createConfrontationSession,
  finalizeConfrontationOutcome,
  type ConfrontationSession,
} from './engine/confrontationEngine';
import {
  getCareerStageInfo,
  getLegalReputation,
  getLegalReputationTier,
  settleMinigameOutcome,
  validateMinigameLaunch,
  type MinigameLaunchSpec,
  type MinigameSettlementReport,
} from './engine/minigameEngine';
import {
  bankDeposit,
  bankRepayDebt,
  bankTakeLoan,
  bankWithdraw,
  buyShopItem,
  sellInventoryCategories,
  useInventoryItem,
} from './engine/inventoryEngine';
import { resolveEventChoice } from './engine/eventEngine';
import {
  buildUmbrellaProtection,
  launderFundsToLegalBusiness,
  recruitScapegoat,
  triggerRunAwayOverseas,
} from './engine/specialEngine';
import { executeNpcInteraction } from './engine/npcEngine';
import { formatMoney, getAgeAndQuarter, getHeatTier } from './engine/formatters';
import {
  loadSettings,
  saveSettings,
  type DifficultyLevel,
  type GameSettings,
} from './engine/settings';
import {
  clearAllSavesAsync,
  importWebLocalStorageToDesktop,
  isDesktopRuntime,
  listAllSaveMetas,
  loadGameAsync,
  saveGameAsync,
  type SaveSlot,
  type SaveSlotMeta,
} from './engine/storage';
import { getEffectiveStressModifiers } from './engine/stressEngine';
import {
  evaluateUnlockedMilestones,
  getWealthStage,
  isRainyQuarter,
  isRareOrChainEvent,
  type MilestoneDef,
} from './engine/visualMeta';
import { TitleScreen } from './components/TitleScreen';
import { SettingsModal } from './components/SettingsModal';
import { NewGameWizard } from './components/NewGameWizard';
import { CityMap } from './components/CityMap';
import { RightEventPanel } from './components/RightEventPanel';
import { SaveSlotsModal } from './components/SaveSlotsModal';
import { EndingScreen } from './components/EndingScreen';
import { SettlementOverlay } from './components/SettlementOverlay';
import { CharacterProfilePage, type ProfileTab } from './components/CharacterProfilePage';
import { MinigameOverlay } from './components/MinigameOverlay';
import { ConfrontationModal } from './components/ConfrontationModal';
import { ProtagonistSprite } from './components/MapIcons';
import { resolvePortraitSrc } from './components/PixelArtBox';

type ScreenView = 'title' | 'character_create' | 'playing';
type PlayingView = 'map' | 'profile';

const LOADING_TIPS = [
  '💡 暴雨夜外卖单价激增，切去「生活区」外卖站点跑单更容易爆单！',
  '💡 精神压力进入焦虑区（45+）会让收益打折，记得逛公园或去医院做心理疏导。',
  '💡 点击左上角主角头像或右下角「📋 档案」即可进入全屏五标签个人档案。',
  '💡 按 B 键直达随身背包与网银手机终端，随时查看当季风口！',
];

const AnimatedHudMoney: React.FC<{ value: number }> = ({ value }) => {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = value;
    prevRef.current = value;
    if (startVal === endVal) return;

    const startTime = performance.now();
    const duration = 380;
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(startVal + (endVal - startVal) * eased));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return <>{formatMoney(display)}</>;
};

export function App() {
  const [config, setConfig] = useState<GameConfigBundle | null>(null);
  const [configErrors, setConfigErrors] = useState<string[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [screen, setScreen] = useState<ScreenView>('title');
  const [playingView, setPlayingView] = useState<PlayingView>('map');
  const [profileTab, setProfileTab] = useState<ProfileTab>('overview');
  const [gameState, setGameState] = useState<GameState | null>(null);
  const streetTrip = new URLSearchParams(location.search).has('fromStreet');
  const [deferredEvent, setDeferredEvent] = useState('');
  const eventKey = gameState?.phase === 'event'
    ? [gameState.seed, gameState.turn, gameState.currentEventId].join('/') : '';
  const [showLogsDrawer, setShowLogsDrawer] = useState(false);
  const [focusLocationReq, setFocusLocationReq] = useState<{
    locationId: string;
    mapId: MapId;
    seq: number;
  } | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [showSettings, setShowSettings] = useState(false);
  const [saveModalMode, setSaveModalMode] = useState<'save' | 'load' | null>(null);
  const [savesDirPath, setSavesDirPath] = useState<string | null>(null);
  const [slotMetas, setSlotMetas] = useState<Record<SaveSlot, SaveSlotMeta | null>>({
    auto: null,
    slot1: null,
    slot2: null,
    slot3: null,
  });

  const [toast, setToast] = useState<string | null>(null);
  const [hudPopups, setHudPopups] = useState<Array<{ id: number; delta: number }>>([]);
  const [trophyToast, setTrophyToast] = useState<MilestoneDef | null>(null);
  const [dismissedSettlementTurn, setDismissedSettlementTurn] = useState<number | null>(null);
  const [activeMinigame, setActiveMinigame] = useState<{
    spec: MinigameLaunchSpec;
    report: MinigameSettlementReport | null;
  } | null>(null);
  const [activeConfrontation, setActiveConfrontation] = useState<ConfrontationSession | null>(null);
  const [ambientZone, setAmbientZone] = useState<AmbientZone>('traffic');
  const [tipIndex, setTipIndex] = useState(0);

  const seenMilestonesRef = useRef<{ seed: number; ids: Set<string> }>({
    seed: -1,
    ids: new Set(),
  });
  const prevHudCashRef = useRef<{ cash: number; seed: number }>({ cash: 0, seed: -1 });
  const popupSeqRef = useRef(0);

  const drawerVisible = showLogsDrawer || Boolean(eventKey && deferredEvent !== eventKey);
  function closeJournal() {
    setShowLogsDrawer(false);
    setDeferredEvent(eventKey);
  }
  useEffect(() => {
    setShowLogsDrawer(false);
    if (!eventKey) setDeferredEvent('');
  }, [gameState?.activeMapId, playingView, eventKey, screen]);
  useEffect(() => {
    if (!drawerVisible || screen !== 'playing') return;
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') closeJournal();
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [drawerVisible, eventKey, screen]);

  const refreshSaveMetas = useCallback(async () => {
    const metas = await listAllSaveMetas();
    setSlotMetas(metas);
  }, []);

  useEffect(() => {
    loadGameConfig()
      .then(async (bundle) => {
        const errs = validateConfigIntegrity(bundle);
        setConfigErrors(errs);
        if (streetTrip) {
          const saved = await loadGameAsync('auto', bundle);
          if (!saved || saved.phase === 'event' || saved.streetJournal?.report) {
            location.replace('./street.html');
            return;
          }
          setGameState(switchActiveMap(saved, 'business'));
          setScreen('playing');
        }
        setConfig(bundle);
      })
      .catch((err: unknown) => {
        setLoadError(err instanceof Error ? err.message : '加载配置失败');
      });

    void refreshSaveMetas();
    if (isDesktopRuntime()) {
      void window.desktopApi!.getSavesDir().then(setSavesDirPath).catch(() => {});
    }
  }, [refreshSaveMetas]);

  useEffect(() => {
    if (config) return;
    const t = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % LOADING_TIPS.length);
    }, 2200);
    return () => window.clearInterval(t);
  }, [config]);

  useEffect(() => {
    const rainy = gameState ? isRainyQuarter(gameState.seed, gameState.turn) : false;
    pixelAudio.setConfig({
      sfxEnabled: settings.sfxEnabled,
      ambientEnabled: settings.ambientEnabled,
      isRainy: rainy,
      zone: ambientZone,
    });
  }, [settings.sfxEnabled, settings.ambientEnabled, gameState, ambientZone]);

  // Passive gentle day/night clock tick while exploring the live city map
  useEffect(() => {
    if (screen !== 'playing' || playingView !== 'map' || !gameState) return;
    if (gameState.phase === 'event' || gameState.phase === 'ended') return;
    const t = window.setInterval(() => {
      if (document.querySelector('dialog.dq-chapter[open]')) return;
      setGameState((prev) =>
        prev
          ? {
              ...prev,
              clockMinutes: ((prev.clockMinutes ?? 510) + 15) % 1440,
            }
          : prev,
      );
    }, 24000);
    return () => window.clearInterval(t);
  }, [screen, playingView, gameState?.phase]);

  // Cash change float popup inside HUD
  useEffect(() => {
    if (!gameState) return;
    const prev = prevHudCashRef.current;
    prevHudCashRef.current = { cash: gameState.cash, seed: gameState.seed };
    if (prev.seed !== gameState.seed) return;
    const diff = gameState.cash - prev.cash;
    if (diff === 0) return;

    const id = ++popupSeqRef.current;
    setHudPopups((list) => [...list.slice(-3), { id, delta: diff }]);
    const timer = window.setTimeout(() => {
      setHudPopups((list) => list.filter((p) => p.id !== id));
    }, 1150);
    return () => window.clearTimeout(timer);
  }, [gameState]);

  // Global tactile click sound for pixel buttons & interactive cards
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      pixelAudio.unlock();
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('button:not(:disabled), .choice-card')) {
        pixelAudio.play('click');
      }
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => window.removeEventListener('pointerdown', onPointerDown, true);
  }, []);

  // 快捷键 B / I 打开档案-背包；C 切换人物档案
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (screen !== 'playing' || !gameState || activeMinigame || activeConfrontation) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'b' || e.key === 'B' || e.key === 'i' || e.key === 'I') {
        pixelAudio.play('click');
        if (playingView === 'profile' && profileTab === 'bag') {
          setPlayingView('map');
        } else {
          setProfileTab('bag');
          setPlayingView('profile');
        }
      } else if (e.key === 'c' || e.key === 'C') {
        pixelAudio.play('click');
        if (playingView === 'profile') {
          setPlayingView('map');
        } else {
          setProfileTab('overview');
          setPlayingView('profile');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, gameState, playingView, profileTab, activeMinigame, activeConfrontation]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const syncMilestonesAndAudio = (prev: GameState | null, next: GameState) => {
    if (seenMilestonesRef.current.seed !== next.seed) {
      seenMilestonesRef.current = {
        seed: next.seed,
        ids: new Set(evaluateUnlockedMilestones(next).map((m) => m.id)),
      };
    } else {
      const nowUnlocked = evaluateUnlockedMilestones(next);
      for (const m of nowUnlocked) {
        if (!seenMilestonesRef.current.ids.has(m.id)) {
          seenMilestonesRef.current.ids.add(m.id);
          setTrophyToast(m);
          pixelAudio.play('trophy');
          window.setTimeout(() => {
            setTrophyToast((cur) => (cur?.id === m.id ? null : cur));
          }, 4200);
          break;
        }
      }
    }

    if (!prev || prev.seed !== next.seed) return;

    if (next.phase === 'event' && next.currentEventId && next.currentEventId !== prev.currentEventId) {
      const evt = config?.events.find((e) => e.id === next.currentEventId);
      pixelAudio.play(evt && isRareOrChainEvent(evt) ? 'rare_event' : 'event');
    } else if (
      next.hospitalizedThisTurn ||
      (next.stats.stress >= 96 && prev.stats.stress < 96) ||
      (next.stats.heat >= 85 && prev.stats.heat < 85)
    ) {
      pixelAudio.play('alert');
    } else if (
      next.businesses.length > prev.businesses.length ||
      next.businesses.some(
        (b, i) =>
          prev.businesses[i] &&
          (b.level > prev.businesses[i].level || b.branches > prev.businesses[i].branches),
      )
    ) {
      pixelAudio.play('upgrade');
    } else if (next.cash > prev.cash) {
      pixelAudio.play('coin');
    } else if (next.cash < prev.cash) {
      pixelAudio.play('spend');
    }
  };

  const updateState = (next: GameState, toastMsg?: string) => {
    syncMilestonesAndAudio(gameState, next);
    if (gameState && config && gameState.seed === next.seed) {
      const pending = chapterSequence(gameState, next);
      const advance = () => {
        const chapter = pending.shift();
        if (chapter) playChapter(chapter, next, config, advance);
      };
      advance();
    }
    if (next.phase !== 'summary') {
      setDismissedSettlementTurn(null);
    }
    if (next.phase === 'event') {
      setPlayingView('map');
    }
    setGameState(next);
    const { label } = getAgeAndQuarter(next.turn, next.maxTurns);
    void saveGameAsync(next, 'auto', label).then(() => refreshSaveMetas());
    if (toastMsg) showToast(toastMsg);
  };

  const handleUpdateSettings = (next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const toggleAudioQuick = () => {
    const anyOn = settings.sfxEnabled || settings.ambientEnabled;
    const nextVal = !anyOn;
    handleUpdateSettings({
      ...settings,
      sfxEnabled: nextVal,
      ambientEnabled: nextVal,
    });
  };

  if (loadError) {
    return (
      <div className="app-shell" style={{ padding: 32 }}>
        <div className="pixel-panel">
          <h2 style={{ color: 'var(--neon-red)' }}>配置加载失败</h2>
          <p>{loadError}</p>
        </div>
      </div>
    );
  }

  if (!config) {
    return (
      <div className="app-shell loading-shell">
        <div className="pixel-panel loading-card">
          <div className="panel-heading">
            <span>《东桥街》 · 城市载入中</span>
            <span className="tag legal">LOADING</span>
          </div>
          <div className="loading-runner-stage">
            <div className="loading-runner-track">
              <div className="loading-runner-actor">
                <ProtagonistSprite originId="urban_village_youth" isMoving wealthTier={0} />
              </div>
            </div>
            <div className="loading-bar-track">
              <div className="loading-bar-fill" />
            </div>
          </div>
          <div className="loading-tip-box">{LOADING_TIPS[tipIndex]}</div>
        </div>
      </div>
    );
  }

  const hasAnySave = Object.values(slotMetas).some(Boolean);

  const handleStartGame = (
    originId: string,
    talentIds: string[],
    chosenDifficulty: DifficultyLevel,
  ) => {
    if (chosenDifficulty !== settings.difficulty) {
      handleUpdateSettings({ ...settings, difficulty: chosenDifficulty });
    }
    const fresh = createNewGame(config, originId, talentIds, chosenDifficulty);
    setDismissedSettlementTurn(null);
    setActiveMinigame(null);
    setActiveConfrontation(null);
    setPlayingView('map');
    setShowLogsDrawer(false);
    updateState(fresh, '新人生已开启，已自动存档');
    pixelAudio.play('upgrade');
    setScreen('playing');
  };

  const handleContinueSlot = async (slot: SaveSlot) => {
    const loaded = await loadGameAsync(slot, config);
    if (loaded) {
      seenMilestonesRef.current = {
        seed: loaded.seed,
        ids: new Set(evaluateUnlockedMilestones(loaded).map((m) => m.id)),
      };
      setDismissedSettlementTurn(loaded.phase === 'summary' ? loaded.turn : null);
      setActiveMinigame(null);
      setActiveConfrontation(null);
      setGameState(loaded);
      setPlayingView('map');
      setShowLogsDrawer(false);
      setSaveModalMode(null);
      setScreen('playing');
      showToast('已读取本地存档');
    }
  };

  const handleSaveToSlot = async (slot: SaveSlot) => {
    if (!gameState) return;
    const { label } = getAgeAndQuarter(gameState.turn, gameState.maxTurns);
    const ok = await saveGameAsync(gameState, slot, label);
    await refreshSaveMetas();
    setSaveModalMode(null);
    if (ok) pixelAudio.play('coin');
    showToast(ok ? `已保存至 ${slot}（${label}）` : '存档写入失败');
  };

  const handleReturnToTitle = async () => {
    if (gameState) {
      const { label } = getAgeAndQuarter(gameState.turn, gameState.maxTurns);
      await saveGameAsync(gameState, 'auto', label);
      await refreshSaveMetas();
    }
    setPlayingView('map');
    setShowLogsDrawer(false);
    setActiveMinigame(null);
    setActiveConfrontation(null);
    setScreen('title');
  };

  async function backToStreet() {
    if (!gameState || activeMinigame || activeConfrontation) return;
    const { label } = getAgeAndQuarter(gameState.turn, gameState.maxTurns);
    if (!await saveGameAsync(gameState, 'auto', label)) {
      showToast('保存失败，请重试');
      return;
    }
    location.replace('./street.html?skipMenu');
  }

  const audioOn = settings.sfxEnabled || settings.ambientEnabled;
  const showSettlementModal =
    screen === 'playing' &&
    Boolean(gameState) &&
    gameState!.phase === 'summary' &&
    Boolean(gameState!.lastResolvedEvent) &&
    dismissedSettlementTurn !== gameState!.turn;

  const hudAge = gameState ? getAgeAndQuarter(gameState.turn, gameState.maxTurns) : null;
  const hudStressStage = gameState ? getEffectiveStressModifiers(gameState, config) : null;
  const hudHeatTier = gameState ? getHeatTier(gameState.stats.heat) : null;
  const hudLegalRep = gameState ? getLegalReputation(gameState) : 15;
  const hudLegalRepTier = getLegalReputationTier(hudLegalRep);
  const hudOrigin = gameState ? config.origins.find((o) => o.id === gameState.originId) : null;
  const hudWealth = gameState ? getWealthStage(gameState) : null;
  const hudPortraitKey =
    hudWealth?.portraitOverride ?? hudOrigin?.portraitKey ?? 'portraits/protagonist/urban_village_youth';

  return (
    <div className={streetTrip?"app-shell street-trip":"app-shell"}>
      {screen === 'playing' && gameState && hudAge && hudStressStage && hudHeatTier && (
        streetTrip && playingView === 'map' ? (
          <header className="trip-head">
            <TripCards
              state={gameState}
              config={config}
              origin={hudOrigin?.name ?? '档案'}
              age={hudAge.label}
              stress={hudStressStage}
              reputation={{ label: hudLegalRep + '·' + hudLegalRepTier.label, hint: hudLegalRepTier.hint }}
              heat={hudHeatTier}
              onProfile={() => { setProfileTab('overview'); setPlayingView('profile'); }}
            >
              <AnimatedHudMoney value={gameState.cash} />
              {hudPopups.map(p => (
                <span key={p.id} className={`cash-float-delta ${p.delta > 0 ? 'pos' : 'neg'}`}>
                  {p.delta > 0 ? `+¥${p.delta.toLocaleString('zh-CN')}` : `-¥${Math.abs(p.delta).toLocaleString('zh-CN')}`}
                </span>
              ))}
            </TripCards>
            <div className="trip-tools">
              <button disabled={!!activeMinigame || !!activeConfrontation} onClick={backToStreet}>返回东桥街</button>
              <button onClick={toggleAudioQuick} title="一键开关音效与都市环境音">{audioOn ? '🔊' : '🔇'}</button>
            </div>
            {(configErrors.length > 0 || toast) && <span className="trip-message">{configErrors.length > 0 && '配置警告 '}{toast}</span>}
          </header>
        ) : (
        <header className="topbar">
          <div className="topbar-brand">
            <button
              className="pixel-btn"
              style={{ padding: '5px 8px' }}
              onClick={() => streetTrip ? void backToStreet() : void handleReturnToTitle()}
              title="保存并返回标题页"
            >
              {streetTrip ? '← 东桥街' : '← 标题'}
            </button>

            <button
              type="button"
              className={`pixel-btn hud-avatar-btn ${playingView === 'profile' ? 'primary' : ''}`}
              onClick={() => {
                if (playingView === 'profile') {
                  setPlayingView('map');
                } else {
                  setProfileTab('overview');
                  setPlayingView('profile');
                }
              }}
              title="点击切换「角色档案」视图 (快捷键 C)"
            >
              <img
                src={resolvePortraitSrc(hudPortraitKey, hudOrigin?.name ?? '主角', 'amber')}
                alt={hudOrigin?.name ?? '主角'}
                className="hud-avatar-thumb"
              />
              <div style={{ textAlign: 'left', lineHeight: 1.2 }}>
                <div style={{ fontSize: 12, color: 'var(--neon-amber)' }}>
                  {hudAge.label} <span style={{ color: 'var(--text-muted)', fontSize: 10 }}>({Math.min(gameState.turn, gameState.maxTurns)}/{gameState.maxTurns})</span>
                </div>
                <div style={{ fontSize: 10, color: 'var(--neon-cyan)' }}>
                  {playingView === 'profile' ? '🗺️ 点此回地图' : `👤 ${hudOrigin?.name ?? '档案'}`}
                </div>
              </div>
            </button>

            {configErrors.length > 0 && (
              <span className="tag illegal">配置警告 {configErrors.length}</span>
            )}
          </div>

          {/* 极简核心数值条：现金、压力、热度 */}
          <div className="hud-vitals-strip">
            <div className="hud-stat-chip" style={{ position: 'relative' }}>
              <span className="hud-chip-label">💰 现金</span>
              <strong style={{ color: gameState.cash >= 0 ? 'var(--neon-green)' : 'var(--neon-red)' }}>
                <AnimatedHudMoney value={gameState.cash} />
              </strong>
              {hudPopups.map((p) => (
                <span key={p.id} className={`cash-float-delta ${p.delta > 0 ? 'pos' : 'neg'}`}>
                  {p.delta > 0 ? `+¥${p.delta.toLocaleString('zh-CN')}` : `-¥${Math.abs(p.delta).toLocaleString('zh-CN')}`}
                </span>
              ))}
            </div>

            <div className="hud-stat-chip hud-stress-chip" title={hudStressStage.hint}>
              <span className="hud-chip-label">🧠 压力</span>
              <div className="vital-track hud-mini-stress">
                <div
                  className={`vital-fill ${
                    hudStressStage.id === 'anxious'
                      ? 'stress-bar-anxious'
                      : hudStressStage.id === 'depressed' || hudStressStage.id === 'breakdown'
                        ? 'stress-bar-depressed'
                        : ''
                  }`}
                  style={{
                    width: `${Math.round(gameState.stats.stress)}%`,
                    background: hudStressStage.colorToken,
                  }}
                />
              </div>
              <strong style={{ fontSize: 11, color: hudStressStage.colorToken }}>
                {gameState.stats.stress}·{hudStressStage.label}
              </strong>
            </div>

            <div className="hud-stat-chip" title={hudLegalRepTier.hint}>
              <span className="hud-chip-label">⭐ 口碑</span>
              <strong style={{ fontSize: 11, color: hudLegalRepTier.color }}>
                {hudLegalRep}·{hudLegalRepTier.label}
              </strong>
            </div>

            <div className="hud-stat-chip" title={hudHeatTier.hint}>
              <span className="hud-chip-label">🚨 热度</span>
              <strong
                style={{
                  fontSize: 11,
                  color:
                    hudHeatTier.tone === 'critical' || hudHeatTier.tone === 'danger'
                      ? 'var(--neon-red)'
                      : 'var(--neon-amber)',
                }}
              >
                {hudHeatTier.label}
              </strong>
            </div>
          </div>

          <div className="topbar-actions">
            {streetTrip && <button className="pixel-btn primary" disabled={!!activeMinigame || !!activeConfrontation}
              onClick={backToStreet}>返回东桥街</button>}
            {toast && <span className="topbar-toast">▶ {toast}</span>}
            <button
              className={`pixel-btn ${audioOn ? 'primary' : ''}`}
              onClick={toggleAudioQuick}
              title="一键开关音效与都市环境音"
            >
              {audioOn ? '🔊' : '🔇'}
            </button>
            {!streetTrip && <>
            <button className="pixel-btn" onClick={() => setSaveModalMode('save')}>
              💾 存档
            </button>
            <button className="pixel-btn" onClick={() => setSaveModalMode('load')}>
              📂 读档
            </button>
            <button className="pixel-btn" onClick={() => setShowSettings(true)}>
              ⚙ 设置
            </button>
            <button className="pixel-btn danger" onClick={() => setScreen('character_create')}>
              重开
            </button>
            </>}
          </div>
        </header>
        )
      )}

      {trophyToast && (
        <div className="milestone-trophy-toast" role="status">
          <div className="trophy-icon-box">{trophyToast.icon}</div>
          <div>
            <div className="trophy-kicker">★ 解锁都市成就</div>
            <div className="trophy-title">{trophyToast.title}</div>
            <div className="trophy-sub">{trophyToast.subtitle}</div>
          </div>
        </div>
      )}

      {screen === 'title' && (
        <TitleScreen
          settings={settings}
          slotMetas={slotMetas}
          eventCount={config.events.length}
          routeCount={config.routes.length}
          onNewGame={() => setScreen('character_create')}
          onContinueGame={(slot) => void handleContinueSlot(slot)}
          onOpenLoadModal={() => setSaveModalMode('load')}
          onOpenSettings={() => setShowSettings(true)}
          onToggleAudioQuick={toggleAudioQuick}
        />
      )}

      {screen === 'character_create' && (
        <NewGameWizard
          config={config}
          initialDifficulty={settings.difficulty}
          onStartGame={handleStartGame}
          onBackToTitle={() => setScreen('title')}
        />
      )}

      {screen === 'playing' && gameState && (
        <div className="playing-stage">
          {playingView === 'map' ? (
            <div className="fullscreen-map-enter">
              <CityMap
                state={gameState}
                config={config}
                animationSpeed={settings.animationSpeed}
                isMapActive={playingView === 'map' && !activeMinigame && !activeConfrontation}
                focusLocationRequest={focusLocationReq}
                onSwitchMap={(mapId: MapId) => {
                  closeJournal();
                  if (streetTrip && mapId==='living') void backToStreet();
                  else setGameState(switchActiveMap(gameState, mapId));
                }}
                onMoveToLocation={(locationId: string, mapId: MapId) => {
                  setGameState(moveToLocation(gameState, locationId, mapId));
                }}
                onStartRoute={(routeId) => {
                  const res = startBusinessRoute(gameState, config, routeId);
                  updateState(res.state, res.message);
                }}
                onUpgradeRoute={(instanceId, targetId) => {
                  const res = upgradeBusinessRoute(gameState, config, instanceId, targetId);
                  updateState(res.state, res.message);
                }}
                onOpenBranch={(instanceId) => {
                  const res = openBusinessBranch(gameState, config, instanceId);
                  updateState(res.state, res.message);
                }}
                onAcquireCompetitor={(instanceId) => {
                  const res = acquireCompetitor(gameState, config, instanceId);
                  updateState(res.state, res.message);
                }}
                onHireStaff={(instanceId, kind) => {
                  const res = hireBusinessStaff(
                    gameState,
                    config,
                    instanceId,
                    kind,
                    getRngFromState(gameState),
                  );
                  updateState(res.state, res.message);
                }}
                onDismissStaff={(instanceId) => {
                  const res = dismissBusinessStaff(gameState, instanceId);
                  updateState(res.state, res.message);
                }}
                onLiquidate={(instanceId) => {
                  const res = liquidateBusiness(gameState, instanceId);
                  updateState(res.state, res.message);
                }}
                onLaunder={(instanceId, amount) => {
                  const res = launderFundsToLegalBusiness(gameState, config, instanceId, amount);
                  updateState(res.state, res.message);
                }}
                onRecruitScapegoat={() => {
                  const res = recruitScapegoat(gameState);
                  updateState(res.state, res.message);
                }}
                onBuildUmbrella={() => {
                  const res = buildUmbrellaProtection(gameState);
                  updateState(res.state, res.message);
                }}
                onRunAway={() => {
                  const res = triggerRunAwayOverseas(gameState);
                  updateState(res.state, res.message);
                }}
                onProceedToAction={() => {
                  const next = proceedToActionPhase(
                    gameState,
                    config,
                    getRngFromState(gameState),
                  );
                  updateState(next);
                }}
                onPerformAction={(
                  action: QuarterlyActionType,
                  opts?: { skillId?: SkillKey; withProtection?: boolean },
                ) => {
                  const prepared =
                    gameState.phase === 'business'
                      ? proceedToActionPhase(gameState, config, getRngFromState(gameState))
                      : gameState;
                  if (prepared.stats.energy <= 0) {
                    updateState(prepared, '精神过劳卧床，本季跳过行动！');
                    return;
                  }
                  const res = performQuarterlyAction(
                    prepared,
                    config,
                    action,
                    getRngFromState(prepared),
                    opts,
                  );
                  updateState(res.state, res.message);
                  if (res.confrontationContext && res.state.phase !== 'ended') {
                    setActiveConfrontation(
                      createConfrontationSession(
                        res.state,
                        config,
                        res.confrontationContext,
                        getRngFromState(res.state),
                      ),
                    );
                  }
                }}
                onPerformPartTime={(jobId: string) => {
                  const res = performPartTimeJob(
                    gameState,
                    config,
                    jobId,
                    getRngFromState(gameState),
                  );
                  updateState(res.state, res.message);
                }}
                onFinishQuarterActions={() => {
                  const next = advanceToEventPhase(
                    gameState,
                    config,
                    getRngFromState(gameState),
                    { autoAdvance: false },
                  );
                  updateState(next);
                }}
                onAutoAdvance={() => {
                  const next = advanceToEventPhase(
                    gameState,
                    config,
                    getRngFromState(gameState),
                    { autoAdvance: true },
                  );
                  updateState(next, '已自动推进至本季事件');
                }}
                onNpcInteract={(npcId, optionId) => {
                  const res = executeNpcInteraction(
                    gameState,
                    config,
                    npcId,
                    optionId,
                    getRngFromState(gameState),
                  );
                  updateState(res.state, res.message);
                  return res.message;
                }}
                onSpendSprintStamina={() => {
                  setGameState((prev) =>
                    prev && prev.stats.stamina > 5
                      ? {
                          ...prev,
                          stats: {
                            ...prev.stats,
                            stamina: Math.max(5, prev.stats.stamina - 1),
                          },
                        }
                      : prev,
                  );
                }}
                onUnlockCareer={(careerId: CareerId, locationId: string) => {
                  const res = unlockCareer(gameState, config, careerId, locationId);
                  updateState(res.state, res.message);
                }}
                onSwitchCareer={(careerId: CareerId) => {
                  const res = switchActiveCareer(gameState, config, careerId);
                  updateState(res.state, res.message);
                }}
                onThiefWork={(locationId: string) => {
                  const res = executeThiefAction(
                    gameState,
                    config,
                    locationId,
                    getRngFromState(gameState),
                  );
                  updateState(res.state, res.message);
                }}
                onSecurityWork={(locationId: string) => {
                  const res = executeSecurityPatrol(
                    gameState,
                    config,
                    locationId,
                    getRngFromState(gameState),
                  );
                  updateState(res.state, res.message);
                }}
                onDeliveryWork={(targetZone) => {
                  const res = executeDeliveryWork(
                    gameState,
                    config,
                    targetZone,
                    getRngFromState(gameState),
                  );
                  updateState(res.state, res.message);
                }}
                onSellCategories={(mode) => {
                  const res = sellInventoryCategories(
                    gameState,
                    config,
                    mode === 'fence' ? ['loot', 'valuable'] : ['trash', 'valuable'],
                    mode,
                  );
                  updateState(res.state, res.message);
                }}
                onBuyItem={(itemId) => {
                  const res = buyShopItem(gameState, config, itemId);
                  updateState(res.state, res.message);
                }}
                onCollectTrash={(nodeId) => {
                  const res = collectStreetTrash(gameState, config, nodeId);
                  updateState(res.state, res.message);
                }}
                onOpenProfile={(tab = 'overview') => {
                  setProfileTab(tab);
                  setPlayingView('profile');
                }}
                onToggleLogsDrawer={streetTrip ? undefined : () => drawerVisible ? closeJournal() : setShowLogsDrawer(true)}
                onUpdateGameState={(next, msg) => updateState(next, msg)}
                onOpenBankModal={() => {
                  setProfileTab('overview');
                  setPlayingView('profile');
                }}
                onLaunchMinigame={(spec) => {
                  const chk = validateMinigameLaunch(gameState, config, spec);
                  if (!chk.ok) {
                    showToast(chk.reason ?? '条件不足');
                    return;
                  }
                  pixelAudio.play('click');
                  setActiveMinigame({ spec, report: null });
                }}
                onStepClock={() => {
                  setGameState((prev) =>
                    prev
                      ? {
                          ...prev,
                          clockMinutes: stepNextTimeSlot(prev.clockMinutes),
                        }
                      : prev,
                  );
                }}
                onZoneChange={(z) => setAmbientZone(z)}
                isRightOverlayOpen={drawerVisible}
              />

              {/* 地图上右侧滑入浮层：触发事件卡或用户手动展开日志 */}
              {eventKey && !drawerVisible && (
                <button className="pixel-btn" style={{position:'fixed',right:18,top:90,zIndex:40}}
                  onClick={() => setDeferredEvent('')}>继续抉择</button>
              )}
              {drawerVisible && (
                <RightEventPanel
                  state={gameState}
                  config={config}
                  defaultAutoAdvance={settings.autoAdvanceMode}
                  onSelectChoice={(choiceId) => {
                    const res = resolveEventChoice(
                      gameState,
                      config,
                      choiceId,
                      getRngFromState(gameState),
                    );
                    updateState(res.state, res.ok ? undefined : res.message);
                  }}
                  onNextQuarter={(autoAdvanceNext) => {
                    const next = startNextQuarter(
                      gameState,
                      config,
                      getRngFromState(gameState),
                      autoAdvanceNext,
                    );
                    updateState(next);
                  }}
                  onReopenSettlement={() => setDismissedSettlementTurn(null)}
                  onClose={closeJournal}
                />
              )}
            </div>
          ) : (
            <CharacterProfilePage
              state={gameState}
              config={config}
              initialTab={profileTab}
              onChangeTab={setProfileTab}
              onBackToMap={() => setPlayingView('map')}
              onFocusLocation={(locationId, mapId) => {
                const moved = moveToLocation(
                  switchActiveMap(gameState, mapId),
                  locationId,
                  mapId,
                );
                setGameState(moved);
                setPlayingView('map');
                setFocusLocationReq({ locationId, mapId, seq: Date.now() });
              }}
              onOpenBranch={(instanceId) => {
                const res = openBusinessBranch(gameState, config, instanceId);
                updateState(res.state, res.message);
              }}
              onAcquireCompetitor={(instanceId) => {
                const res = acquireCompetitor(gameState, config, instanceId);
                updateState(res.state, res.message);
              }}
              onHireStaff={(instanceId, kind) => {
                const res = hireBusinessStaff(
                  gameState,
                  config,
                  instanceId,
                  kind,
                  getRngFromState(gameState),
                );
                updateState(res.state, res.message);
              }}
              onDismissStaff={(instanceId) => {
                const res = dismissBusinessStaff(gameState, instanceId);
                updateState(res.state, res.message);
              }}
              onUpgradeRoute={(instanceId, targetId) => {
                const res = upgradeBusinessRoute(gameState, config, instanceId, targetId);
                updateState(res.state, res.message);
              }}
              onLiquidate={(instanceId) => {
                const res = liquidateBusiness(gameState, instanceId);
                updateState(res.state, res.message);
              }}
              onLaunder={(instanceId, amount) => {
                const res = launderFundsToLegalBusiness(gameState, config, instanceId, amount);
                updateState(res.state, res.message);
              }}
              onUseItem={(itemId) => {
                const res = useInventoryItem(gameState, config, itemId);
                updateState(res.state, res.message);
              }}
              onUpdatePhoneState={(nextState, toastMsg) => {
                updateState(nextState, toastMsg);
              }}
              onBankDeposit={(amt) => {
                const res = bankDeposit(gameState, amt);
                updateState(res.state, res.message);
              }}
              onBankWithdraw={(amt) => {
                const res = bankWithdraw(gameState, amt);
                updateState(res.state, res.message);
              }}
              onBankTakeLoan={(amt) => {
                const res = bankTakeLoan(gameState, amt);
                updateState(res.state, res.message);
              }}
              onBankRepayDebt={(amt) => {
                const res = bankRepayDebt(gameState, amt);
                updateState(res.state, res.message);
              }}
            />
          )}

          {showSettlementModal && gameState && (
            <SettlementOverlay
              state={gameState}
              defaultAutoAdvance={settings.autoAdvanceMode}
              onNextQuarter={(autoAdvanceNext) => {
                const next = startNextQuarter(
                  gameState,
                  config,
                  getRngFromState(gameState),
                  autoAdvanceNext,
                );
                updateState(next);
              }}
              onDismiss={() => setDismissedSettlementTurn(gameState.turn)}
            />
          )}

          {gameState.phase === 'ended' && (
            <EndingScreen
              state={gameState}
              config={config}
              onRestart={() => setScreen('character_create')}
              onBackToTitle={() => void handleReturnToTitle()}
            />
          )}

          {activeMinigame && (
            <MinigameOverlay
              launch={activeMinigame.spec}
              speedMultiplier={
                activeMinigame.spec.careerId
                  ? getCareerStageInfo(
                      getCareerState(gameState).careers[activeMinigame.spec.careerId],
                    ).speedBonus
                  : 1
              }
              report={activeMinigame.report}
              onCompletePlay={(outcome) => {
                const settled = settleMinigameOutcome(
                  gameState,
                  config,
                  activeMinigame.spec,
                  outcome,
                  getRngFromState(gameState),
                );
                updateState(settled.state, settled.message);
                if (settled.confrontationTrigger) {
                  setActiveMinigame(null);
                  setActiveConfrontation(
                    createConfrontationSession(
                      settled.state,
                      config,
                      settled.confrontationTrigger,
                      getRngFromState(settled.state),
                    ),
                  );
                } else {
                  setActiveMinigame({ ...activeMinigame, report: settled.report });
                }
              }}
              onCloseReport={() => setActiveMinigame(null)}
            />
          )}

          {activeConfrontation && (
            <ConfrontationModal
              session={activeConfrontation}
              state={gameState}
              config={config}
              onSpendCash={(amt) => {
                updateState({
                  ...gameState,
                  cash: Math.max(0, gameState.cash - amt),
                });
              }}
              onUpdateSession={(nextSession) => setActiveConfrontation(nextSession)}
              onFinalize={(finalSession) => {
                const fin = finalizeConfrontationOutcome(gameState, config, finalSession);
                updateState(fin.state, fin.message);
                setActiveConfrontation(null);
              }}
            />
          )}
        </div>
      )}

      {saveModalMode && (
        <SaveSlotsModal
          mode={saveModalMode}
          slotMetas={slotMetas}
          savesDirPath={savesDirPath}
          onSelectSlot={(slot) => {
            if (saveModalMode === 'save') void handleSaveToSlot(slot);
            else void handleContinueSlot(slot);
          }}
          onImportLegacy={() => {
            void importWebLocalStorageToDesktop().then(async (count) => {
              await refreshSaveMetas();
              showToast(count > 0 ? `成功导入 ${count} 个旧网页版存档` : '未发现可导入的网页版存档');
            });
          }}
          onClose={() => setSaveModalMode(null)}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          hasSave={hasAnySave}
          onUpdateSettings={handleUpdateSettings}
          onClearSaves={() => {
            void clearAllSavesAsync().then(async () => {
              setGameState(null);
              await refreshSaveMetas();
              showToast('已清空所有本地存档');
            });
          }}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}

export default App;

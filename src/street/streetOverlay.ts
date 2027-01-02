import { setPortrait } from './paperPortrait';
import { routeHint } from './routeHint';
import { energyGuidance } from '../engine/energyGuidance';
import { playChapter } from './chapters';
import { conversation } from './conversation';
import { backpack } from './backpack';
import { useInventoryItem } from '../engine/inventoryEngine';
import { STREET_RIDE, settleStreetRide } from '../engine/streetSession';
import {
  getCareerStageInfo,
  type MinigameSettlementReport,
  validateMinigameLaunch,
} from '../engine/minigameEngine';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { MinigameOverlay } from '../components/MinigameOverlay';
import type { GameConfigBundle, GameState } from '../types/game';
import { quarterlyLivingCost } from '../engine/businessEngine';
import { quarterlyRent } from '../engine/chenArcEngine';
import { formatMoney } from '../engine/formatters';
import { getCareerState } from '../engine/careerEngine';
import {
  DONGQIAO_SHOP_PROFILES,
  PERIOD_LABELS,
  STREET_SAVE_SLOT,
  advanceStreetQuarter,
  clockMinutesFromPeriod,
  executeStreetShopAction,
  getChenStreetActions,
  getStreetHudSummary,
  getStreetShopActions,
  cashRecoveryHint,
  periodFromClockMinutes,
  persistStreetState,
  resetStreetSession,
} from '../engine/streetSession';
import {
  DAY_ONE_FLAGS,
  DAY_ONE_GOALS,
  DAY_ONE_ORDER,
  completeDayOneGoal,
  dayOneStatus,
  markDayOneIntroSeen,
  shouldShowDayOneIntro,
} from '../engine/dayOneGoals';
import { DAY_ONE_COPY } from './introStory';
import { runNewGameFlow } from './newGameFlow';
import { pixelAudio, type AudioPeriod } from '../engine/audio';
import {

  confirmQuarterClock,
  getShopHours,
  pauseReasonFor,
  skyAt,
} from '../engine/cityClock';
import { isRainyQuarter } from '../engine/visualMeta';
import { acceptPhoneCommission, claimPhoneCommission } from '../engine/phoneEngine';
import {
  journal,
  recordChange,
  visitShop,
  readThread,
  acknowledgeReport,
} from '../engine/streetJournal';
import { goals, tracked, type Goal } from '../engine/streetGoals';
import {
  el,
  button,
  icon,
  applySettings,
  extractAudioPreferences,
  hasStoredSettings,
  loadSettings,
  mergeAudioPreferences,
  dateLabel,
  clockLabel,
  type Settings,
} from './controls';
import { renderPhone, type PhonePage } from './phone';
import { taskPanel, eventPanel, reportPanel } from './panels';
import {
  STREET_SHOP_CENTERS,
  type StreetRuntimeController,
  type StreetShopId,
  type StreetWorldSnapshot,
} from './streetBridge';

import {
  FURNITURE_CATALOG,
  FURNITURE_LABELS,
  HOME_COOK_FALLBACK_COST,
  HOME_MAX_COOKS,
  HOME_MAX_DESK_WORK,
  HOME_MAX_ENERGY_SLEEPS,
  HOME_MAX_SHOWERS,
  cookAtHome,
  ensureHomeState,
  getHomeAccessStatus,
  showerAtHome,
  sleepAtHome,
  studyAtHomeDesk,
  orderHomeFurniture,
  upgradeHomeFurniture,
  workAtHomeDesk,
} from '../engine/homeEngine';
import {
  KIOSK_SHELF_ITEM_IDS,
  NEIGHBOR_FOLLOWUP_COPY,
  NEIGHBOR_PROFILES,
} from '../data/neighbors';
import {
  canCollectMeiRadish,
  revisitMei,
  claimNeighborFollowup,
  ensureNeighborState,
  getActiveNeighborsAt,
  getNeighborCrossoverQuote,
  getNeighborDialogue,
  getNeighborFavorLabel,
  resolveNeighborEventChoice,
  talkToNeighbor,
} from '../engine/neighborEngine';
import { buyShopItem, getInventoryState } from '../engine/inventoryEngine';
import { getNpcFavorability } from '../engine/npcEngine';
import { ensureChenArc, getChenDialogue } from '../engine/chenArcEngine';
import type { HomeFurnitureCategory, NeighborId } from '../types/game';
import { travel, destination, shops, fare } from './sideState';
type DrawerMode =
  | { kind: 'none' }
  | { kind: 'shop' | 'talk'; shopId: StreetShopId }
  | { kind: 'home' }
  | { kind: 'landlord' }
  | { kind: 'neighbor'; neighborId: NeighborId }
  | { kind: 'phone' | 'tasks' | 'event' | 'report' }
  | { kind: 'career' | 'map' | 'bag' | 'log' }
  | { kind: 'menu' };

import {doorstep} from '../engine/doorstep';
export class StreetOverlay {
  private readonly root: HTMLElement;
  private readonly config: GameConfigBundle;
  private readonly controller: StreetRuntimeController;
  private state: GameState;
  private snapshot: StreetWorldSnapshot;
  private drawer: DrawerMode = { kind: 'none' };
  private saveStatusText = '已就绪';
  private toastTimer: number | null = null;
  private readonly hudBar: HTMLDivElement;
  private readonly hudAgeEl: HTMLSpanElement;
  private readonly hudPeriodEl: HTMLSpanElement;
  private readonly hudCashEl: HTMLSpanElement;
  private readonly cashFloatHost: HTMLDivElement;
  private readonly hudCareerLabelEl: HTMLSpanElement;
  private readonly hudCareerNameEl: HTMLSpanElement;
  private readonly hudApEl: HTMLSpanElement;
  private readonly hudStamEl: HTMLSpanElement;
  private readonly hudStamFillEl: HTMLDivElement;
  private readonly saveBadgeEl: HTMLSpanElement;
  private readonly dock: HTMLDivElement;
  private readonly promptBtn: HTMLButtonElement;
  private readonly hintEl: HTMLDivElement;
  private speech?: ReturnType<typeof conversation>;
  private readonly drawerEl: HTMLDivElement;
  private readonly toastEl: HTMLDivElement;
  private readonly unsubs: Array<() => void> = [];

  private readonly tracker = el('section', 'dq-tracker');
  private readonly overlay = el('div', 'dq-overlay off');
  private readonly panel = el('section', 'dq-panel');
  private readonly settings: Settings = loadSettings();
  private phonePage: PhonePage = { app: 'lock' };
  private tab = 0;
  private selectedGoal?: string;
  private collapsed = false;
  private pinned?: string;
  private focusNpc?: string;
  private saves: Promise<boolean> = Promise.resolve(true);
  private lastUnreadCount = 0;
  private goalCheckedUntil = 0;
  private lastCompletedGoals = 0;
  private clockIsPaused = false;
  private closeChapter?: () => void;
  private dayOneFeedback?: string;
  private dayOneOutro?: string;
  private dayOneLeaving = false;
  private readonly dayOneTimers: number[] = [];
  private clearDayOneTimers(): void {
    while (this.dayOneTimers.length) window.clearTimeout(this.dayOneTimers.pop()!);
  }
  /** 第一天目标完成反馈：面板顶部停留 2.5 秒；第三条 2 秒后换成收尾句，随后淡出。 */
  private showDayOneFeedback(text: string, finished: boolean, withSound = true): void {
    this.clearDayOneTimers();
    this.goalCheckedUntil = performance.now() + 1500;
    this.dayOneFeedback = text;
    this.dayOneOutro = undefined;
    this.dayOneLeaving = false;
    this.renderTracker();
    if (withSound) pixelAudio.play('task_complete');
    this.dayOneTimers.push(
      window.setTimeout(
        () => {
          this.dayOneFeedback = undefined;
          if (finished) {
            this.dayOneOutro = DAY_ONE_COPY.outro;
            this.dayOneLeaving = false;
            this.renderTracker();
            this.dayOneTimers.push(
              window.setTimeout(() => {
                this.dayOneLeaving = true;
                this.renderTracker();
              }, 2800),
            );
            this.dayOneTimers.push(
              window.setTimeout(() => {
                this.dayOneOutro = undefined;
                this.dayOneLeaving = false;
                this.renderTracker();
              }, 3500),
            );
          } else {
            this.renderTracker();
          }
        },
        finished ? DAY_ONE_COPY.outroDelayMs : DAY_ONE_COPY.feedbackMs,
      ),
    );
  }
  private syncClockPause(): void {
    const paused =
      pauseReasonFor({
        drawer: this.drawer.kind,
        phoneApp: this.phonePage.app,
        talking: this.controller.side?.talking() ?? false,
        mandatory: this.mandatory,
      }) !== null;
    this.clockIsPaused = paused;
    this.controller.setClockPaused?.(paused);
  }
  private syncAudioEnvironment(): void {
    pixelAudio.setEnvironment({
      scene: this.snapshot.inside ? 'interior' : 'street',
      period: Math.max(0, Math.min(3, Math.round(this.snapshot.period))) as AudioPeriod,
      rain: this.snapshot.rain,
    });
  }
  private get mandatory() {
    return !!this.state.streetJournal?.report || this.state.phase === 'event';
  }
  private get weather() {
    const sky = skyAt(this.snapshot.minute ?? this.state.clockMinutes ?? 510);
    return this.snapshot.rain ? '小雨' : sky.night > 0.5 ? '晴夜' : '晴';
  }
  private save() {
    const current = this.state;
    this.saveStatusText = '保存中';
    const write = () => persistStreetState(current);
    this.saves = this.saves.then(write, write);
    void this.saves.then((ok) => {
      if (this.state === current) {
        this.saveStatusText = ok ? '已存档' : '存档失败';
        this.renderHud();
      }
    });
    return this.saves;
  }
  private visit(id: StreetShopId) {
    const next = visitShop(this.state, id);
    if (next !== this.state) {
      this.state = next;
      void this.save();
      this.renderTracker();
    }
  }

  constructor(
    root: HTMLElement,
    config: GameConfigBundle,
    controller: StreetRuntimeController,
    initialState: GameState,
    loadedFromSave: boolean,
  ) {
    this.root = root;
    root.classList.toggle('side', !!controller.side);
    root.classList.toggle('sandbox', !!controller.sandbox);
    this.config = config;
    this.controller = controller;
    this.state = initialState;
    this.snapshot = controller.getSnapshot();
    this.saveStatusText = loadedFromSave ? '已读档' : '新存档';

    this.controller.setHudDelegated(true);
    if (this.controller.setTime) this.controller.setTime(this.state.clockMinutes ?? 510);
    else this.controller.setPeriod(periodFromClockMinutes(this.state.clockMinutes));
    this.controller.setRain(isRainyQuarter(this.state.seed, this.state.turn));
    this.snapshot = controller.getSnapshot();
    if (!hasStoredSettings() && initialState.audioPreferences) {
      Object.assign(this.settings, mergeAudioPreferences(this.settings, initialState.audioPreferences));
    }
    applySettings(this.root, this.settings);
    this.syncAudioEnvironment();
    pixelAudio.setTrack('street');
    this.lastUnreadCount = journal(this.state).letters.filter((m) => !m.read).length;
    this.lastCompletedGoals = goals(this.state, this.config).filter((g) => g.complete).length;
    const click = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, [role="button"]')) {
        pixelAudio.play('button');
      }
    };
    this.root.addEventListener('click', click);
    this.unsubs.push(() => this.root.removeEventListener('click', click));
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-modal', 'true');
    this.overlay.append(this.panel);
    this.overlay.onclick = (e) => {
      if (e.target === this.overlay && this.drawer.kind === 'bag') this.openDrawer({ kind: 'none' });
    };

    this.hudBar = el('div', 'dq-hud-bar');
    const segTime = el('div', 'dq-hud-seg');
    this.hudAgeEl = el('span', 'dq-hud-label');
    this.hudPeriodEl = el('span', 'dq-hud-value');
    segTime.append(this.hudAgeEl, this.hudPeriodEl);

    const segCash = el('div', 'dq-hud-seg dq-cash-wrap');
    this.hudCashEl = el('span', 'dq-hud-value gold');
    this.cashFloatHost = el('div', 'dq-cash-float-host');
    segCash.append(el('span', 'dq-hud-label', '现金'), this.hudCashEl, this.cashFloatHost);

    const segCareer = el('div', 'dq-hud-seg');
    this.hudCareerLabelEl = el('span', 'dq-hud-label');
    this.hudCareerNameEl = el('span', 'dq-hud-value');
    segCareer.append(this.hudCareerLabelEl, this.hudCareerNameEl);

    const segVitals = el('div', 'dq-hud-seg');
    const rowAp = el('div', 'dq-micro-row');
    this.hudApEl = el('span', 'dq-hud-label');
    rowAp.append(this.hudApEl);
    const stamTrack = el('div', 'dq-micro-track');
    this.hudStamFillEl = el('div', 'dq-micro-fill');
    stamTrack.append(this.hudStamFillEl);
    const rowStam = el('div', 'dq-micro-row');
    this.hudStamEl = el('span', 'dq-hud-label');
    rowStam.append(this.hudStamEl, stamTrack);
    segVitals.classList.add('paper-vitals');
    const portrait=el('img');
    portrait.src='./assets/sprites/hero/hero.png';
    const stressRow=el('div','dq-micro-row');
    stressRow.append(this.pressure);
    rowStam.replaceChildren(this.hudStamEl);
    segVitals.append(portrait,rowAp,rowStam,stressRow);
    segTime.classList.add('paper-clock');

    this.saveBadgeEl = el('span', 'dq-save-badge', this.saveStatusText);
    this.hudBar.append(
      segTime,
      el('div', 'dq-hud-sep'),
      segCash,
      el('div', 'dq-hud-sep'),
      segCareer,
      el('div', 'dq-hud-sep'),
      segVitals,
      this.saveBadgeEl,
    );

    this.dock = el('div', 'dq-dock');
    this.promptBtn = el('button', 'dq-prompt-pill dq-hidden');
    this.promptBtn.type = 'button';
    this.hintEl = el('div', 'dq-control-hint', 'WASD 移动　 E 互动　 T 任务　 P 手机　 J 职业　 M 结算');
    this.drawerEl = el('div', 'dq-drawer dq-hidden');
    this.toastEl = el('div', 'dq-toast dq-hidden');
    this.toastEl.setAttribute('role', 'status');

    this.root.replaceChildren(
      this.hudBar,
      this.tracker,
      this.overlay,
      this.dock,
      this.promptBtn,
      this.hintEl,
      this.drawerEl,
      this.toastEl,
    );

    this.promptBtn.addEventListener('click', () => this.triggerContextAction());

    this.unsubs.push(
      this.controller.onStateChange((snap) => {
        const walked = snap.zone !== this.snapshot.zone && !!snap.zone && !!this.snapshot.zone;
        const prevPeriod = this.snapshot.period;
        const routeChanged = this.snapshot.room !== snap.room || this.snapshot.zone !== snap.zone ||
          this.snapshot.entrance !== snap.entrance || this.snapshot.alleyPortal !== snap.alleyPortal ||
          this.snapshot.canExitResidential !== snap.canExitResidential ||
          this.snapshot.nearLandlordBoard !== snap.nearLandlordBoard ||
          STREET_SHOP_CENTERS.some(shop => this.snapshot.shopsOpen?.[shop.id] !== snap.shopsOpen?.[shop.id]);
        const envChanged =
          this.snapshot.inside !== snap.inside ||
          prevPeriod !== snap.period ||
          this.snapshot.rain !== snap.rain;
        if (!this.snapshot.inside && snap.inside && snap.room && snap.room !== 'home') {
          this.visit(snap.room);
        }
        this.snapshot = snap;
        if (envChanged) this.syncAudioEnvironment();
        if (routeChanged) this.renderTracker();
        if (snap.minute !== undefined) {
          if (!this.clockIsPaused && this.state.clockMinutes !== snap.minute)
            this.state = { ...this.state, clockMinutes: snap.minute };
        } else if (snap.period !== prevPeriod) {
          this.state = {
            ...this.state,
            clockMinutes: clockMinutesFromPeriod(snap.period),
          };
        }
        if (walked && snap.minute !== undefined) {
          this.state = { ...this.state, clockMinutes: (snap.minute + 10) % 1440 };
          this.syncTime();
          void this.save();
          this.showToast('步行穿过巷子 · 10 分钟');
        }
        const mBucket = Math.floor((snap.minute ?? this.state.clockMinutes ?? 510) / 10);
        if (envChanged || mBucket !== this.lastNeighborMinuteBucket) {
          this.syncHomeVisuals();
        }
        this.renderHud();
        this.renderPrompt();
      }),
    );

    this.unsubs.push(
      this.controller.onInteract((snap) => {
        if (snap.room === 'home' && snap.homeStation) {
          this.openDrawer({ kind: 'home' });
        } else if (snap.nearHomeDoor) {
          this.tryEnterHome();
        } else if (snap.nearLandlordBoard) {
          this.openDrawer({ kind: 'landlord' });
        } else if (snap.nearNeighborId) {
          this.openNeighbor(snap.nearNeighborId);
        } else if (snap.nearKiosk) {
          const m = snap.minute ?? this.state.clockMinutes ?? 510;
          if (m >= 390 && m < 1350) this.openNeighbor('neighbor_ma');
          else this.showToast('马叔小卖部已打烊 · 营业 06:30–22:30');
        } else if (snap.speakerShop) this.openDrawer({ kind: 'talk', shopId: snap.speakerShop });
        else if (snap.nearestShopId) {
          this.openDrawer({ kind: 'shop', shopId: snap.nearestShopId });
        }
      }),
    );

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || this.racing || document.querySelector('.dq-guide[open]')) return;
      if (this.mandatory || e.ctrlKey || e.metaKey || e.altKey) return;
      if (this.controller.side?.talking() || e.defaultPrevented) return;
      if (
        (this.drawer.kind === 'shop' || this.drawer.kind === 'talk') &&
        e.code === 'Space' &&
        !(e.target instanceof HTMLButtonElement)
      ) {
        e.preventDefault();
        this.speech?.section.querySelector('button')?.click();
        return;
      }
      const raw = e.key.toLowerCase();
      const key = this.controller.side
        ? ((
            { '1': 'p', '2': 't', '3': 'g', '4': 'b', '5': 'j', '6': 'm', '7': 'l' } as Record<
              string,
              string
            >
          )[raw] ?? raw)
        : raw;
      if (this.controller.side && ['g', 'b', 'l'].includes(key)) {
        const kind = key === 'g' ? 'map' : key === 'b' ? 'bag' : 'log';
        this.openDrawer(this.drawer.kind === kind ? { kind: 'none' } : { kind });
        return;
      }
      if (key === 'h' && this.controller.side && this.drawer.kind === 'none') {
        this.guide();
        return;
      }
      if (key === 't') {
        this.openDrawer(this.drawer.kind === 'tasks' ? { kind: 'none' } : { kind: 'tasks' });
        return;
      }
      if (key === 'escape' && this.drawer.kind !== 'none') {
        this.openDrawer({ kind: 'none' });
        return;
      }
      if (key === 'p') {
        this.openDrawer(this.drawer.kind === 'phone' ? { kind: 'none' } : { kind: 'phone' });
        return;
      }
      if (key === 'j') {
        this.openDrawer(this.drawer.kind === 'career' ? { kind: 'none' } : { kind: 'career' });
        return;
      }
      if (key === 'm') {
        this.openDrawer(this.drawer.kind === 'menu' ? { kind: 'none' } : { kind: 'menu' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    this.unsubs.push(() => window.removeEventListener('keydown', onKeyDown));

    if (this.state.streetJournal?.report) this.drawer = { kind: 'report' };
    else if (this.state.phase === 'event') this.drawer = { kind: 'event' };
    else if (this.state.phase === 'summary') {
      this.handleAdvanceQuarter();
      return;
    }
    this.renderAll();
    if (shouldShowDayOneIntro(this.state)) {
      // 进入游戏 1.5 秒后任务面板展开，出现第一天开场旁白（只出现一次）。
      this.dayOneTimers.push(
        window.setTimeout(() => {
          if (!shouldShowDayOneIntro(this.state)) return;
          this.state = markDayOneIntroSeen(this.state);
          void this.save();
          this.dayOneFeedback = DAY_ONE_COPY.intro;
          this.renderTracker();
          this.dayOneTimers.push(
            window.setTimeout(() => {
              this.dayOneFeedback = undefined;
              this.renderTracker();
            }, DAY_ONE_COPY.introMs),
          );
        }, DAY_ONE_COPY.introDelayMs),
      );
    }
    if (!loadedFromSave && this.controller.side && !this.mandatory) this.guide();
    this.syncHomeVisuals();
  }

  private neighborLineText = '';
  private lastNeighborMinuteBucket = -1;
  private syncHomeVisuals(): void {
    const home = ensureHomeState(this.state);
    const minute = this.snapshot.minute ?? this.state.clockMinutes ?? 510;
    const rain = this.snapshot.rain;
    this.lastNeighborMinuteBucket = Math.floor(minute / 10);
    this.controller.setHomeVisualState?.({
      renting: ensureChenArc(this.state).renting,
      bedLevel: home.bedLevel,
      deskLevel: home.deskLevel,
      applianceLevel: home.applianceLevel,
      activeNeighbors: getActiveNeighborsAt(minute, rain),
    });
  }

  private openNeighbor(neighborId: NeighborId): void {
    if (this.mandatory || this.controller.side?.talking()) return;
    const visit = neighborId === 'neighbor_mei' ? revisitMei(this.state) : undefined;
    if (visit?.greeting) {
      this.state = visit.state;
      void this.save();
    }
    this.neighborLineText = visit?.greeting ?? getNeighborDialogue(this.state, neighborId);
    this.openDrawer({ kind: 'neighbor', neighborId });
  }

  private tryEnterHome(): void {
    const access = getHomeAccessStatus(this.state);
    if (!access.allowed) {
      pixelAudio.play('alert');
      this.controller.showDoorNotice?.(access.notice);
      this.showToast(access.notice);
      return;
    }
    this.controller.enterHome?.();
    if (access.status === 'arrears_warning') {
      this.showToast(access.notice);
    }
  }

  destroy(): void {
    this.closeChapter?.();
    for (const u of this.unsubs) u();
    this.clearDayOneTimers();
    this.cashFloatHost.replaceChildren();
    this.controller.setClockPaused?.(false);
    this.controller.setHudDelegated(false);
    this.controller.setInputLocked(false);
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
  }

  private spawnCashFloat(delta: number): void {
    const floatEl = el(
      'span',
      `dq-cash-float ${delta > 0 ? 'pos' : 'neg'}`,
      `${delta > 0 ? '+' : ''}${formatMoney(delta)}`,
    );
    let removed = false;
    const cleanup = () => {
      if (removed) return;
      removed = true;
      window.clearTimeout(fallbackTimer);
      floatEl.remove();
    };
    const fallbackTimer = window.setTimeout(cleanup, 1400);
    floatEl.addEventListener('animationend', cleanup, { once: true });
    floatEl.prepend(icon('wallet'));
    this.cashFloatHost.append(floatEl);
  }

  private openDrawer(next: DrawerMode): void {
    if (this.mandatory || this.controller.side?.talking()) return;
    if (next.kind === 'shop' && this.state.phase === 'ended') {
      this.showToast('本轮已结束，按 M 管理存档');
      return;
    }
    if (next.kind === 'shop' && this.snapshot.shopsOpen?.[next.shopId] === false) {
      const hours = getShopHours(next.shopId);
      this.showToast(
        `${DONGQIAO_SHOP_PROFILES[next.shopId].name} 已打烊 · 营业 ${hours?.open ?? ''}–${hours?.close ?? ''}`,
      );
      return;
    }
    if (next.kind === 'shop' && this.drawer.kind !== 'shop') {
      pixelAudio.play('door');
      this.visit(next.shopId);
    } else if (next.kind === 'shop') {
      this.visit(next.shopId);
    }
    if (next.kind === 'phone' && this.drawer.kind !== 'phone') {
      pixelAudio.play('phone_open');
      this.phonePage = { app: 'lock' };
    } else if (next.kind === 'phone') {
      this.phonePage = { app: 'lock' };
    }
    // The café counter has a real conversation choice after the first shift.
    const atCounter = next.kind === 'shop' && next.shopId === 'camellia_cafe';
    if (!atCounter && (next.kind === 'talk' || next.kind === 'shop') && next.shopId) {
      const res = completeDayOneGoal(this.state, 'met');
      if (res.changed) {
        this.state = res.state;
        void this.save();
        this.showDayOneFeedback(res.feedback ?? '', !!res.finished);
      }
    }
    if (next.kind !== 'none') this.toastEl.classList.add('dq-hidden');
    this.speech = undefined;
    this.drawer = next;
    this.renderAll();
  }

  private renderTracker() {
    this.tracker.replaceChildren();
    const list = goals(this.state, this.config);
    const marked = list.find((t) => t.id === this.pinned && !t.complete);
    if (!marked) this.pinned = undefined;
    this.controller.markShop(marked?.place);
    const head = el('div', 'dq-track-head');
    const link = el('button');
    link.textContent = dayOneStatus(this.state).active ? DAY_ONE_COPY.title + '　T' : '当前目标　T';
    link.prepend(icon('tasks'));
    link.onclick = () => this.openDrawer({ kind: 'tasks' });
    const fold = button('', this.collapsed ? '＋' : '−', () => {
      this.collapsed = !this.collapsed;
      this.renderTracker();
    });
    fold.title = this.collapsed ? '展开目标' : '收起目标';
    fold.setAttribute('aria-expanded', String(!this.collapsed));
    head.append(link);
    if (this.controller.side && this.drawer.kind === 'none')
      head.append(button('', '指引 H', () => this.guide()));
    head.append(fold);
    this.tracker.append(head);
    if (performance.now() < this.goalCheckedUntil)
    {
      const mark = el('b', 'paper-check', '✓');
      head.prepend(mark);
      window.setTimeout(() => mark.remove(), 1500);
    }
    if (this.dayOneFeedback) this.tracker.append(el('div', 'dq-day1-feedback', this.dayOneFeedback));
    else if (this.dayOneOutro) {
      const outro = el('div', 'dq-day1-outro', this.dayOneOutro);
      if (this.dayOneLeaving) outro.classList.add('leaving');
      this.tracker.append(outro);
    }
    if (this.collapsed) return;
    const delivery = getCareerState(this.state).careers.delivery;
    const first =
      this.controller.side &&
      !this.pinned &&
      !this.focusNpc &&
      delivery.level <= 1 &&
      !delivery.xp &&
      list.some((t) => t.id === 'delivery');
    const selected = tracked(list, first ? 'delivery' : this.pinned, this.focusNpc);
    const lead = selected[0];
    if (!this.pinned && (lead?.id === 'rent_arrears' || lead?.id === 'dayu_invite' || lead?.id.startsWith('day1_')))
      this.controller.markShop(lead.place);
    else if (first) this.controller.markShop('nanfeng_florist');
    if (!selected.length) this.tracker.append(el('p', '', '本轮已结束 · M 查看存档'));
    for (const [i, t] of selected.entries()) {
      const row = button('dq-track-row', '', () => {
        this.tab = t.group;
        this.selectedGoal = t.id;
        this.openDrawer({ kind: 'tasks' });
      });
      row.append(
        icon(this.pinned === t.id ? 'pin' : i === 0 ? 'heart' : 'career'),
        el('span', '', t.title),
        el('small', '', routeHint(t, this.snapshot)),
        el('b', '', t.progress),
      );
      this.tracker.append(row);
    }
  }

  private mark(t: Goal) {
    this.pinned = t.id === this.pinned ? undefined : t.id;
    this.openDrawer({ kind: 'none' });
    this.showToast(
      this.pinned && t.place
        ? '已标记 · ' +
            (t.place === 'residential'
              ? '生活区（陈姐三栋楼）'
              : DONGQIAO_SHOP_PROFILES[t.place].name)
        : '已取消标记',
    );
  }

  private phone(page: PhonePage) {
    if (this.phonePage.app === 'lock' && page.app !== 'lock') {
      pixelAudio.play('phone_unlock');
    }
    if (page.app !== this.phonePage.app) pixelAudio.play('page');
    this.phonePage = page;
    if (page.app === 'messages' && page.id) {
      this.state = readThread(this.state, page.id);
      this.lastUnreadCount = journal(this.state).letters.filter((m) => !m.read).length;
      void this.save();
      this.renderDock();
    }
    this.renderDrawer();
  }

  private triggerContextAction(): void {
    if (this.snapshot.alleyPortal !== undefined) {
      this.controller.enterResidential?.();
      return;
    }
    if (this.snapshot.canExitResidential) {
      this.controller.leaveResidential?.();
      return;
    }
    if (this.snapshot.nearHomeDoor) {
      this.tryEnterHome();
      return;
    }
    if (this.snapshot.nearLandlordBoard) {
      this.openDrawer({ kind: 'landlord' });
      return;
    }
    if (this.snapshot.room === 'home' && this.snapshot.canExitCafe) {
      this.controller.leaveHome?.();
      return;
    }
    if (this.snapshot.room === 'home' && this.snapshot.homeStation) {
      this.openDrawer({ kind: 'home' });
      return;
    }
    if (this.snapshot.nearNeighborId) {
      this.openNeighbor(this.snapshot.nearNeighborId);
      return;
    }
    if (this.snapshot.nearKiosk) {
      const m = this.snapshot.minute ?? this.state.clockMinutes ?? 510;
      if (m >= 390 && m < 1350) this.openNeighbor('neighbor_ma');
      else this.showToast('马叔小卖部已打烊 · 营业 06:30–22:30');
      return;
    }
    if (this.snapshot.entrance || this.snapshot.canEnterCafe || this.snapshot.canExitCafe) {
      this.controller.toggleInsideCafe();
      return;
    }
    if (this.snapshot.speakerShop) this.openDrawer({ kind: 'talk', shopId: this.snapshot.speakerShop });
    else if (this.snapshot.nearestShopId) {
      this.openDrawer({ kind: 'shop', shopId: this.snapshot.nearestShopId });
    }
  }

  private showToast(text: string): void {
    this.toastEl.textContent = text.length > 44 ? text.slice(0, 42) + '…' : text;
    this.toastEl.classList.toggle(
      'dq-toast-side',
      this.drawer.kind === 'phone' || this.drawer.kind === 'tasks',
    );
    this.toastEl.classList.remove('dq-hidden');
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.add('dq-hidden');
    }, 3400);
  }

  private action(res: { ok: boolean; state: GameState; message: string }, label: string) {
    if (this.state.phase === 'ended') {
      this.showToast('本轮已结束');
      return;
    }
    if (!res.ok) {
      this.showToast(res.message);
      return;
    }
    const prevFav = this.state.npcFavorability ?? {};
    if (res.state.wangArc !== this.state.wangArc) this.focusNpc = 'auntie_wang';
    else if (res.state.liuArc !== this.state.liuArc) this.focusNpc = 'station_master_liu';
    const next =
      res.state.streetJournal !== this.state.streetJournal
        ? res.state
        : recordChange(this.state, res.state, label);
    const delta = next.cash - this.state.cash;
    const nextFav = next.npcFavorability ?? {};
    let favDelta = 0;
    for (const npcId of new Set([...Object.keys(prevFav), ...Object.keys(nextFav)])) {
      favDelta += (nextFav[npcId] ?? 0) - (prevFav[npcId] ?? 0);
    }
    const nextUnread = journal(next).letters.filter((m) => !m.read).length;
    const nextCompleted = goals(next, this.config).filter((g) => g.complete).length;
    const prevFlags = this.state.flags;
    const dayOneHit = DAY_ONE_ORDER.find(
      (k) => !prevFlags.includes(DAY_ONE_FLAGS[k]) && next.flags.includes(DAY_ONE_FLAGS[k]),
    );
    const dayOneFinished =
      !prevFlags.includes(DAY_ONE_FLAGS.done) && next.flags.includes(DAY_ONE_FLAGS.done);

    if (
      this.pinned === 'delivery' &&
      getCareerState(next).careers.delivery.xp !== getCareerState(this.state).careers.delivery.xp
    )
      this.pinned = undefined;
    this.state = next;
    if (delta > 0) {
      pixelAudio.play('cash');
      this.spawnCashFloat(delta);
    } else if (delta < 0) {
      pixelAudio.play('spend');
      this.spawnCashFloat(delta);
    }
    if (nextCompleted > this.lastCompletedGoals) {
      this.goalCheckedUntil = performance.now() + 1500;
      pixelAudio.play('task_complete');
    }
    if (favDelta > 0) {
      pixelAudio.play('relation_up');
    } else if (favDelta < 0) {
      pixelAudio.play('relation_down');
    }
    if (nextUnread > this.lastUnreadCount) {
      pixelAudio.play('phone_msg');
    }
    this.lastUnreadCount = nextUnread;
    this.lastCompletedGoals = nextCompleted;
    if (dayOneHit)
      this.showDayOneFeedback(
        dayOneHit === 'job' && next.dayuShift?.status === 'offered'
          ? '大宇留了个机会，回山茶咖啡吧台答复他。'
          : DAY_ONE_GOALS[dayOneHit].feedback,
        dayOneFinished, false);

    // Home visuals synchronously emit a snapshot. Publish the action time first.
    this.syncTime();
    this.syncHomeVisuals();
    void this.save();
    this.renderAll();
    const brief = res.message.split(/ ｜ | · (?:王婶|刘站长)加了/)[0];
    if (this.drawer.kind !== 'phone') this.showToast(brief);
  }

  private renderAll(): void {
    this.renderHud();
    this.renderTracker();
    this.renderDock();
    this.renderPrompt();
    this.renderDrawer();
  }

  private pressure = el('span','dq-hud-label');
  private renderHud(): void {
    const hud = getStreetHudSummary(this.state, this.config);
    const periodLabel = PERIOD_LABELS[periodFromClockMinutes(this.state.clockMinutes)];

    this.hudAgeEl.textContent = dateLabel(this.state.turn);
    this.hudPeriodEl.textContent = clockLabel(this.state.clockMinutes) + ' · ' + this.weather;
    this.hudAgeEl.textContent += ' · ' + periodLabel.split(' ')[0];
    this.hudCashEl.textContent = hud.cashText;
    this.hudCareerLabelEl.textContent = `职业 · Lv.${hud.careerLevel}`;
    this.hudCareerNameEl.textContent = hud.careerLabel;

    this.hudStamFillEl.style.width = `${Math.max(0, Math.min(100, (hud.stamina / Math.max(1, hud.staminaMax)) * 100))}%`;
    this.hudStamFillEl.style.background = hud.stamina < 30 ? '#e28466' : '#8ec49a';
    if (this.controller.side) {
      const hudSky = skyAt(this.state.clockMinutes ?? 510);
      this.hudPeriodEl.textContent = clockLabel(this.state.clockMinutes) + ' · ' + hudSky.phaseLabel;
      this.hudAgeEl.textContent =
        (this.state.playerName ? this.state.playerName + ' · ' : '') +
        dateLabel(this.state.turn) +
        '  /  ' +
        this.weather;
      this.hudCareerLabelEl.textContent = hud.careerLabel;
      this.hudCareerNameEl.textContent = 'Lv. ' + hud.careerLevel;
      this.hudPeriodEl.dataset.sky=this.snapshot.rain?'☂':this.snapshot.period===3?'☾':'☀';
    }
    const meter=(node:HTMLElement,label:string,value:number,max:number,high=false)=>{
      const fraction=value/Math.max(max,1);
      const display=label+' '+value+(label==='精力'?'/'+max:'');
      if(node.textContent!==display){
        node.textContent=display;
        if(!this.root.classList.contains('reduce')) node.animate([{transform:'translateY(-3px)'},{transform:'none'}],300);
      }
      node.style.setProperty('--pct',Math.min(100,fraction*100)+'%');
      node.classList.toggle('urgent',high?fraction>=.8:fraction<=.25);
    }
    meter(this.hudApEl,'精力',hud.energy,hud.energyMax);
    meter(this.hudStamEl,'体力',hud.stamina,hud.staminaMax);
    meter(this.pressure,'压力',this.state.stats.stress,100,true);
    this.saveBadgeEl.textContent = this.saveStatusText;
  }

  private renderDock(): void {
    this.dock.replaceChildren();
    const hasPhoneAlert =
      this.settings.notifications && journal(this.state).letters.some((m) => !m.read);
    const items = this.controller.side
      ? ([
          { kind: 'phone', key: '1', title: '手机 P' },
          { kind: 'tasks', key: '2', title: '任务 T' },
          { kind: 'map', key: '3', title: '地图 G' },
          { kind: 'bag', key: '4', title: '背包 B' },
          { kind: 'career', key: '5', title: '职业 J' },
          { kind: 'menu', key: '6', title: '结算 M' },
          { kind: 'log', key: '7', title: '对话记录 L' },
        ] as const)
      : ([
          { kind: 'tasks', key: 'T', title: '任务簿 (T)' },
          { kind: 'phone', key: 'P', title: hasPhoneAlert ? '手机有新消息 (P)' : '随身手机 (P)' },
          { kind: 'career', key: 'J', title: '职业与状态 (J)' },
          { kind: 'menu', key: 'M', title: '季度结算与存档 (M)' },
        ] as const);

    for (const item of items) {
      const btn = el('button', `dq-dock-btn ${this.drawer.kind === item.kind ? 'active' : ''}`);
      btn.type = 'button';
      btn.title = item.title;
      btn.append(icon(item.kind), el('span', 'dq-dock-key', item.key));
      if (item.kind === 'phone' && hasPhoneAlert) {
        btn.append(el('span', 'dq-dock-badge'));
      }
      btn.addEventListener('click', () => {
        this.openDrawer(this.drawer.kind === item.kind ? { kind: 'none' } : { kind: item.kind });
      });
      this.dock.append(btn);
    }
  }

  private renderPrompt(): void {
    if (this.controller.side && !this.controller.sandbox) return;
    if (this.drawer.kind !== 'none') {
      this.promptBtn.classList.add('dq-hidden');
      return;
    }

    let label: string | null = null;
    if (this.snapshot.alleyPortal !== undefined) {
      label = '进入生活区（陈姐三栋楼）';
    } else if (this.snapshot.canExitResidential) {
      label = '返回东桥街';
    } else if (this.snapshot.nearHomeDoor) {
      const access = getHomeAccessStatus(this.state);
      label = access.allowed ? '3号楼 · 进入出租屋（顶楼单间）'
        : access.status === 'arrears_locked' ? '3号楼 · 欠租锁门（去2号楼找陈姐）'
        : '3号楼 · 未解锁（去2号楼找陈姐）';
    } else if (this.snapshot.room === 'home' && this.snapshot.canExitCafe) {
      label = '走出出租屋';
    } else if (this.snapshot.room === 'home' && this.snapshot.homeStation) {
      const names = {
        bed: '床铺 · 睡觉与升级',
        desk: '书桌 · 学习与接单',
        kitchen: '小厨房 · 做饭',
        bathroom: '卫生间 · 洗澡',
        wardrobe: '衣柜 · 日记存档与家具',
      };
      label = names[this.snapshot.homeStation];
    } else if (this.snapshot.nearLandlordBoard) {
      label = '2号楼 · 找陈姐（租房与交租）';
    } else if (this.snapshot.nearNeighborName) {
      label = `与${this.snapshot.nearNeighborName}搭话`;
    } else if (this.snapshot.nearKiosk) {
      label = '马叔小卖部';
    } else if (this.snapshot.entrance) {
      label = '进入' + DONGQIAO_SHOP_PROFILES[this.snapshot.entrance].name;
    } else if (this.snapshot.canExitCafe) {
      const room = this.snapshot.room;
      label =
        room === 'home'
          ? '走出出租屋'
          : '走出' + DONGQIAO_SHOP_PROFILES[room ?? 'camellia_cafe'].name;
    } else if (this.snapshot.canEnterCafe) {
      label = '进入山茶咖啡';
    } else if (this.snapshot.nearCafeBar) {
      label =
        '与' + (STREET_SHOP_CENTERS.find((s) => s.id === this.snapshot.room)?.keeper ?? '大宇') + '交谈';
    } else if (this.snapshot.speakerShop) {
      label = '与街坊交谈';
    } else if (this.snapshot.nearestShopName) {
      const id = this.snapshot.nearestShopId;
      if (id && this.snapshot.shopsOpen?.[id] === false) {
        const hours = getShopHours(id);
        label = this.snapshot.nearestShopName + ' · 已打烊' + (hours ? '（' + hours.open + ' 开门）' : '');
      } else {
        const who =
          id === 'rihe_bakery' && this.state.wangArc?.metTurn
            ? ' · 王婶'
            : id === 'nanfeng_florist' && this.state.liuArc?.metTurn
              ? ' · 刘站长'
              : '';
        label = this.snapshot.nearestShopName + who + '　互动';
      }
    }

    if (!label) {
      this.promptBtn.classList.add('dq-hidden');
      return;
    }

    this.promptBtn.replaceChildren(el('span', 'dq-prompt-key', 'E'), el('span', undefined, label));
    this.promptBtn.classList.remove('dq-hidden');
  }

  private renderDrawer(): void {
    const kind = this.drawer.kind;
    const previous = this.root.dataset.openPanel;
    this.root.dataset.openPanel = kind;
    if (previous !== kind) {
      if (kind === 'report') window.setTimeout(() => {
        if (this.panel.isConnected && this.drawer.kind === 'report') pixelAudio.play('stamp');
      }, 335);
      if (['bag','tasks','event','menu','log','career'].includes(kind)) pixelAudio.play('page');
      if (kind === 'none' && previous && !this.drawerEl.classList.contains('dq-hidden')) {
        const ghost = this.drawerEl.cloneNode(true) as HTMLElement;
        ghost.inert = true;
        ghost.setAttribute('aria-hidden','true');
        ghost.style.pointerEvents = 'none';
        this.drawerEl.after(ghost);
        ghost.animate([{opacity:1},{opacity:0,translate:'0 12px'}],180).finished.finally(() => ghost.remove());
      }
    }
    const modal =
      kind === 'bag' || kind === 'phone' || kind === 'tasks' || kind === 'event' || kind === 'report';
    this.controller.setInputLocked(kind !== 'none');
    this.syncClockPause();
    const dialogue = kind === 'shop' || kind === 'talk';
    this.drawerEl.classList.toggle('conversation', dialogue);
    this.drawerEl.classList.toggle('brief-talk', kind === 'talk');
    if (dialogue) this.overlay.replaceChildren(this.drawerEl);
    else if (this.drawerEl.parentElement === this.overlay) {
      this.root.append(this.drawerEl);
      this.overlay.replaceChildren(this.panel);
    }
    this.overlay.classList.toggle('off', !(dialogue || modal));
    this.overlay.inert = !(dialogue || modal);
    for (const node of [this.dock, this.tracker, this.promptBtn]) node.inert = modal || dialogue;
    this.drawerEl.classList.toggle('dq-hidden', modal || kind === 'none');
    this.drawerEl.classList.toggle('travel-map', kind === 'map');
    this.drawerEl.replaceChildren();
    if (!modal) {
      if (this.drawer.kind === 'map' || this.drawer.kind === 'log') this.renderExtra(this.drawer.kind);
      else if (this.drawer.kind === 'home') this.renderHomeDrawer();
      else if (this.drawer.kind === 'landlord') this.renderLandlordDrawer();
      else if (this.drawer.kind === 'neighbor') this.renderNeighborDrawer(this.drawer.neighborId);
      else if (this.drawer.kind === 'shop' || this.drawer.kind === 'talk')
        this.renderShopDrawer(this.drawer.shopId);
      else if (kind === 'career') this.renderCareerDrawer();
      else if (kind === 'menu') this.renderMenuDrawer();
      return;
    }
    const close = () => this.openDrawer({ kind: 'none' });
    this.panel.className = 'dq-panel dq-' + kind;
    this.panel.replaceChildren();
    this.panel.setAttribute(
      'aria-label',
      { bag: '随身背包', phone: '随身手机', tasks: '任务簿', event: '季度事件', report: '季度结算' }[
        kind
      ],
    );
    if (kind === 'bag') {
      backpack(this.panel, this.state, this.config, close, (id, name) =>
        this.action(useInventoryItem(this.state, this.config, id), '使用' + name),
      );
    } else if (kind === 'tasks') {
      taskPanel(this.panel, goals(this.state, this.config), this.tab, this.pinned, {
        close,
        selected: this.selectedGoal,
        choose: (t) => {
          this.tab = t.group;
          this.selectedGoal = t.id;
        },
        mark: (t) => this.mark(t),
        order: (t) =>
          this.action(
            (t.commission === 'accept' ? acceptPhoneCommission : claimPhoneCommission)(
              this.state,
              this.config,
              t.id,
            ),
            t.title,
          ),
      });
    } else if (kind === 'phone') {
      renderPhone(this.panel, this.state, this.config, {
        page: this.phonePage,
        settings: this.settings,
        root: this.root,
        weather: this.weather,
        close,
        go: (p) => this.phone(p),
        act: (res, label) => this.action(res, label),
        onAudioChange: (s) => {
          this.state = {
            ...this.state,
            audioPreferences: extractAudioPreferences(s),
          };
          void this.save();
        },
      });
    } else if (kind === 'event') {
      const present = () => {
        this.closeChapter = undefined;
        this.overlay.classList.remove('off');
        eventPanel(this.panel, this.state, this.config, (id) => this.handleAdvanceQuarter(id));
      };
      if (previous !== 'event') {
        this.overlay.classList.add('off');
        this.closeChapter = playChapter('event', this.state, this.config, present);
      } else if (!this.closeChapter) present();
    } else if (kind === 'report') {
      reportPanel(this.panel, this.state, this.config, () => {
        // Keep the unacknowledged report in the save until the page has been turned.
        if (this.closeChapter) return;
        const ended = this.state.phase === 'ended';
        this.overlay.classList.add('off');
        this.closeChapter = playChapter(ended ? 'ending' : 'season', this.state, this.config, () => {
          this.closeChapter = undefined;
          this.state = acknowledgeReport(this.state);
          if (!ended) this.state = confirmQuarterClock(this.state, this.config.clock);
          this.syncTime();
          void this.save();
          this.openDrawer({ kind: ended ? 'menu' : 'none' });
        });
      });
    }
  }
  private syncTime() {
    const period = periodFromClockMinutes(this.state.clockMinutes);
    const time = this.state.clockMinutes ?? 510;
    if (this.controller.setTime) this.controller.setTime(time);
    else if (this.controller.side) this.controller.side.setTime(time);
    else this.controller.setPeriod(period);
    this.state = { ...this.state, clockMinutes: time };
    this.syncClockPause();
    this.controller.setRain(isRainyQuarter(this.state.seed, this.state.turn));
    this.snapshot = this.controller.getSnapshot();
    this.syncAudioEnvironment();
  }

  private createDrawerHeader(title: string, subtitle: string): HTMLDivElement {
    const head = el('div', 'dq-drawer-head');
    const info = el('div');
    info.append(el('h3', 'dq-drawer-title', title), el('div', 'dq-drawer-sub', subtitle));
    const closeBtn = el('button', 'dq-close-btn', '关闭 [Esc]');
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', () => this.openDrawer({ kind: 'none' }));
    head.append(info, closeBtn);
    return head;
  }

  private renderLandlordDrawer(): void {
    const access = getHomeAccessStatus(this.state);
    const statusMap = {
      unrented: '未租房',
      renting: '正常租住',
      arrears_warning: '欠租提醒',
      arrears_locked: '连欠锁门',
      evicted: '已退租',
    };
    const favor = getNpcFavorability(this.state, 'landlord');
    this.drawerEl.append(
      this.createDrawerHeader(
        `陈姐 · ${statusMap[access.status]}`,
        `2号楼招租处 · 好感 ${favor}`,
      ),
    );
    const body = el('div', 'dq-drawer-body');
    const headCard = el('div', 'dq-card');
    const row = el('div', 'dq-card-row');
    const portrait = el('img');
    setPortrait(portrait, 'portraits/npcs/landlord');
    portrait.alt = '陈姐';
    portrait.style.width = '52px';
    portrait.style.height = '52px';
    portrait.style.imageRendering = 'pixelated';
    const copyCol = el('div');
    copyCol.style.flex = '1';
    copyCol.append(
      el('strong', undefined, '陈姐（包租婆）'),
      el('div', 'dq-action-detail', access.notice),
    );
    row.style.gap = '10px';
    row.style.alignItems = 'center';
    row.append(portrait, copyCol);
    headCard.append(row);
    body.append(headCard);
    body.append(el('div', 'dq-quote', `「${getChenDialogue(this.state)}」`));

    const actions = getChenStreetActions(this.state, this.config);
    for (const act of actions) {
      const btn = el('button', 'dq-action-btn');
      btn.type = 'button';
      btn.disabled = act.disabled;
      const top = el('div', 'dq-action-top');
      top.append(el('strong', undefined, act.label));
      if (act.rewardTag) top.append(el('span', 'dq-tag sage', act.rewardTag));
      btn.append(top, el('div', 'dq-action-detail', act.detail));
      const tags = el('div', 'dq-tags');
      if (act.costTag) tags.append(el('span', 'dq-tag', act.costTag));
      if (act.disabledReason) tags.append(el('span', 'dq-tag terra', act.disabledReason));
      if (tags.childElementCount > 0) btn.append(tags);
      btn.addEventListener('click', () => {
        this.action(
          executeStreetShopAction(this.state, this.config, 'qinghe_store', act.id),
          act.label.replace(/^【.*?】/, ''),
        );
      });
      body.append(btn);
    }
    this.drawerEl.append(body);
  }

  private renderNeighborDrawer(neighborId: NeighborId): void {
    const profile = NEIGHBOR_PROFILES[neighborId];
    const ns = ensureNeighborState(this.state);
    const favor = getNpcFavorability(this.state, neighborId);
    const tierLabel = getNeighborFavorLabel(favor);
    const crossover = getNeighborCrossoverQuote(this.state, neighborId);

    this.drawerEl.append(
      this.createDrawerHeader(`${profile.name} · ${tierLabel} (${favor})`, `${profile.role} · ${profile.scheduleSummary}`),
    );
    const body = el('div', 'dq-drawer-body');
    const headCard = el('div', 'dq-card');
    const row = el('div', 'dq-card-row');
    const portrait = el('img');
    setPortrait(portrait, profile.portraitKey);
    portrait.alt = profile.name;
    portrait.style.width = '52px';
    portrait.style.height = '52px';
    portrait.style.imageRendering = 'pixelated';
    const copyCol = el('div');
    copyCol.style.flex = '1';
    copyCol.append(
      el('strong', undefined, `${profile.name}（${profile.age}岁）`),
      el('div', 'dq-action-detail', profile.bio),
    );
    row.style.gap = '10px';
    row.style.alignItems = 'center';
    row.append(portrait, copyCol);
    headCard.append(row);
    body.append(headCard);

    body.append(el('div', 'dq-quote', this.neighborLineText || getNeighborDialogue(this.state, neighborId)));
    body.append(
      button('dq-action-btn', `和${profile.name}搭句话（${ns.talkedTurn[neighborId] === this.state.turn ? '本季已聊过' : '本季首次好感 +2'}）`, () => {
        const res = talkToNeighbor(this.state, neighborId);
        this.neighborLineText = res.message.replace(/^[^：]+：/, '').replace(/（好感 \+2）$/, '');
        this.action(res, `和${profile.name}聊天`);
      }),
    );

    if (crossover) {
      const cCard = el('div', 'dq-card');
      cCard.append(
        el('strong', undefined, `${crossover.speaker}提起${profile.name}`),
        el('div', 'dq-action-detail', `「${crossover.line}」`),
      );
      body.append(cCard);
    }

    const followups = ns.pendingFollowups.filter((f) =>
      neighborId === 'neighbor_mei'
        ? (f === 'mei_radish' && canCollectMeiRadish(this.state)) || f === 'mei_mungbean'
        : neighborId === 'neighbor_ma'
          ? f === 'ma_repay_soy'
          : false,
    );
    if (followups.length > 0) {
      body.append(el('div', 'dq-drawer-sub', '邻里后续'));
      for (const fid of followups) {
        const fcopy = NEIGHBOR_FOLLOWUP_COPY[fid];
        const btn = el('button', 'dq-action-btn');
        btn.type = 'button';
        const top = el('div', 'dq-action-top');
        top.append(el('strong', undefined, fcopy.title), el('span', 'dq-tag gold', fcopy.buttonLabel));
        btn.append(top);
        if (fid === 'mei_radish') {
          btn.append(el('div', 'dq-action-detail', '酿造酱油 ×1 · 体力最多 +6 · 压力最多 -3。可留到下次见面再拿。'));
        }
        btn.addEventListener('click', () => {
          const claim = claimNeighborFollowup(this.state, this.config, fid);
          if (claim.ok && fid === 'mei_radish') this.neighborLineText = claim.message;
          this.action(claim, fcopy.title);
        });
        body.append(btn);
      }
    }

    const openEvents = profile.events.filter((ev) => !ns.eventsDone.includes(ev.id));
    if (openEvents.length > 0) {
      body.append(el('div', 'dq-drawer-sub', '邻里小事件'));
      for (const ev of openEvents) {
        const evCard = el('div', 'dq-card');
        evCard.append(el('strong', undefined, ev.title), el('div', 'dq-action-detail', ev.triggerText));
        if (ev.id === 'mei_borrow_soy') {
          evCard.append(el('div', 'dq-action-detail', '借给她后好感达到 30，下次在楼道口见面可收回礼。'));
        }
        for (const ch of ev.choices) {
          const btn = el('button', 'dq-action-btn');
          btn.type = 'button';
          btn.disabled =
            (!!ch.cashDelta && ch.cashDelta < 0 && this.state.cash < Math.abs(ch.cashDelta)) ||
            (!!ch.staminaDelta && ch.staminaDelta < 0 && this.state.stats.stamina < Math.abs(ch.staminaDelta));
          const tags: string[] = [];
          if (ch.cashDelta) tags.push(`现金 ${ch.cashDelta > 0 ? '+' : ''}¥${ch.cashDelta}`);
          if (ch.staminaDelta) tags.push(`体力 ${ch.staminaDelta}`);
          if (ch.stressDelta) tags.push(`压力 ${ch.stressDelta}`);
          tags.push(`好感 ${ch.favorDelta >= 0 ? '+' : ''}${ch.favorDelta}`);
          const top = el('div', 'dq-action-top');
          top.append(el('strong', undefined, ch.label), el('span', 'dq-tag sage', tags.join(' · ')));
          btn.append(top);
          btn.addEventListener('click', () => {
            const result = resolveNeighborEventChoice(this.state, this.config, neighborId, ev.id, ch.id);
            if (result.ok && ev.id === 'mei_borrow_soy') {
              this.neighborLineText = ch.resultText + (result.state.neighborState?.pendingFollowups.includes('mei_radish')
                ? ' 下回在楼道口碰见周姨，可以收下她的回礼。' : '');
            }
            this.action(result, ev.title);
          });
          evCard.append(btn);
        }
        body.append(evCard);
      }
    }

    if (neighborId === 'neighbor_ma') {
      body.append(el('div', 'dq-drawer-sub', '马叔小卖部货架'));
      for (const itemId of KIOSK_SHELF_ITEM_IDS) {
        const item = this.config.items.find((i) => i.id === itemId);
        if (!item) continue;
        const btn = el('button', 'dq-action-btn');
        btn.type = 'button';
        btn.disabled = this.state.cash < item.price;
        const top = el('div', 'dq-action-top');
        top.append(
          el('strong', undefined, `${item.icon} ${item.name}`),
          el('span', 'dq-tag gold', formatMoney(item.price)),
        );
        btn.append(top, el('div', 'dq-action-detail', item.description));
        btn.addEventListener('click', () => {
          this.action(buyShopItem(this.state, this.config, itemId), `小卖部购买${item.name}`);
        });
        body.append(btn);
      }
    }

    this.drawerEl.append(body);
  }

  private renderHomeDrawer(): void {
    const home = ensureHomeState(this.state);
    const access = getHomeAccessStatus(this.state);
    const groceryCount = getInventoryState(this.state).items
      .filter((s) => s.itemId === 'grocery_pack')
      .reduce((n, s) => n + s.quantity, 0);

    this.drawerEl.append(
      this.createDrawerHeader(
        '出租屋 · 顶楼单间',
        `床 Lv.${home.bedLevel} · 书桌 Lv.${home.deskLevel} · 家电 Lv.${home.applianceLevel}`,
      ),
    );
    const body = el('div', 'dq-drawer-body');
    if (access.status === 'arrears_warning') {
      body.append(el('div', 'dq-quote', access.notice));
    }

    const addHomeBtn = (label: string, detail: string, tag: string, onClick: () => void, disabled = false) => {
      const btn = el('button', 'dq-action-btn');
      btn.type = 'button';
      btn.disabled = disabled;
      const top = el('div', 'dq-action-top');
      top.append(el('strong', undefined, label), el('span', 'dq-tag sage', tag));
      btn.append(top, el('div', 'dq-action-detail', detail));
      btn.addEventListener('click', onClick);
      body.append(btn);
    };

    for(const id of new Set(this.state.doorstepParcels??[])){
      const count=this.state.doorstepParcels!.filter(x=>x===id).length;
      const name=this.config.items.find(i=>i.id===id)?.name??id;
      addHomeBtn('领取 '+name+' × '+count,'每次取一件，背包满时保留在门口','已付款',
        ()=>this.action(doorstep(this.state,this.config,id,true),'签收 '+name));
    }
    const bedSpec = FURNITURE_CATALOG.bed[home.bedLevel - 1];
    const deskSpec = FURNITURE_CATALOG.desk[home.deskLevel - 1];
    const appSpec = FURNITURE_CATALOG.appliance[home.applianceLevel - 1];

    addHomeBtn(
      `睡觉歇息（${home.sleepsThisTurn ?? 0}/${HOME_MAX_ENERGY_SLEEPS} 精力次）`,
      `当前床铺：${bedSpec.name} · 推进 8 小时（不跨季度）`,
      bedSpec.bonusText,
      () => this.action(sleepAtHome(this.state, this.config), '回屋睡觉'),
    );
    addHomeBtn(
      `小厨房做饭（${home.cookedThisTurn ?? 0}/${HOME_MAX_COOKS} 次）`,
      groceryCount > 0
        ? `消耗「买菜食材包」×1（库存 ${groceryCount}）· 省钱回状态 · 45 分钟`
        : `无食材包，临时买菜需 ¥${HOME_COOK_FALLBACK_COST} · 45 分钟`,
      appSpec.name,
      () => this.action(cookAtHome(this.state, this.config), '自己做饭'),
      (home.cookedThisTurn ?? 0) >= HOME_MAX_COOKS,
    );
    addHomeBtn(
      `卫生间洗澡（${home.showeredThisTurn ?? 0}/${HOME_MAX_SHOWERS} 次）`,
      `免费降压解乏 · 推进 25 分钟`,
      home.applianceLevel === 3 ? '压力 -24 · 体力 +12' : home.applianceLevel === 2 ? '压力 -16 · 体力 +8' : '压力 -10 · 体力 +4',
      () => this.action(showerAtHome(this.state, this.config), '洗个澡'),
      (home.showeredThisTurn ?? 0) >= HOME_MAX_SHOWERS,
    );
    addHomeBtn(
      '书桌自学 · 口才 +1',
      `当前书桌：${deskSpec.name} · 享居家折扣 · 2 小时`,
      '口才 +1',
      () => this.action(studyAtHomeDesk(this.state, this.config, 'eloquence'), '居家学习口才'),
      this.state.stats.energy < 1,
    );
    addHomeBtn(
      '书桌自学 · 财务 +1',
      `当前书桌：${deskSpec.name} · 享居家折扣 · 2 小时`,
      '财务 +1',
      () => this.action(studyAtHomeDesk(this.state, this.config, 'finance'), '居家学习财务'),
      this.state.stats.energy < 1,
    );
    addHomeBtn(
      `书桌远程接单（${home.deskWorkThisTurn ?? 0}/${HOME_MAX_DESK_WORK} 次）`,
      `-1 精力 · -10 体力 · 2.5 小时`,
      deskSpec.bonusText.split('·')[1]?.trim() ?? '远程收益',
      () => this.action(workAtHomeDesk(this.state, this.config), '远程接单'),
      this.state.stats.energy < 1 || (home.deskWorkThisTurn ?? 0) >= HOME_MAX_DESK_WORK,
    );
    addHomeBtn(
      '衣柜日记本 · 立即存档',
      '保存租约与家具进度。继续游戏从东桥街山茶咖啡门前出发。',
      this.saveStatusText,
      () => {
        void this.save().then((ok) => {
          this.saveStatusText = ok ? '已存档' : '存档失败';
          this.showToast(ok ? '已在出租屋日记本存档' : '存档失败');
          this.renderDrawer();
        });
      },
    );

    body.append(el('div', 'dq-drawer-sub', '网购家居 · 送达后摆放生效'));
    for (const cat of ['bed', 'desk', 'appliance'] as HomeFurnitureCategory[]) {
      const level = cat === 'bed' ? home.bedLevel : cat === 'desk' ? home.deskLevel : home.applianceLevel;
      const curSpec = FURNITURE_CATALOG[cat][level - 1];
      if (level >= 3) {
        addHomeBtn(
          `${FURNITURE_LABELS[cat]} Lv.3 · ${curSpec.name}`,
          `已达满级 · ${curSpec.bonusText}`,
          '满级',
          () => {},
          true,
        );
      } else {
        const nextSpec = FURNITURE_CATALOG[cat][level];
        const delivered = home.deliveries?.includes(cat);
        addHomeBtn(
          `${delivered ? "摆放" : "网购"}${FURNITURE_LABELS[cat]}至 Lv.${level + 1}「${nextSpec.name}」`,
          `${nextSpec.appearance} · ${nextSpec.bonusText}`,
          delivered ? "已付款" : formatMoney(nextSpec.cost),
          () => this.action(delivered ? upgradeHomeFurniture(this.state, this.config, cat) : orderHomeFurniture(this.state, cat), `${delivered ? "摆放" : "网购"}${FURNITURE_LABELS[cat]}`),
          !delivered && this.state.cash < nextSpec.cost,
        );
      }
    }

    this.drawerEl.append(body);
  }

  private renderShopDrawer(shopId: StreetShopId): void {
    const profile = DONGQIAO_SHOP_PROFILES[shopId];
    const actions = getStreetShopActions(this.state, this.config, shopId);
    this.drawerEl.append(
      this.createDrawerHeader(profile.name, `${profile.address} · ${profile.subtitle}`),
    );

    const body = el('div', 'dq-drawer-body');
    this.speech = conversation(
      this.state,
      this.config,
      shopId,
      this.speech?.position() ?? 0,
      this.controller.side?.history,
    );
    this.drawerEl.append(this.speech.section);
    if (this.drawer.kind === 'talk') return;

    const metaRow = el('div', 'dq-tags');
    metaRow.append(
      el('span', 'dq-tag gold', `现金 ${formatMoney(this.state.cash)}`),
      el(
        'span',
        'dq-tag',
        `精力 ${this.state.stats.energy}/${getStreetHudSummary(this.state, this.config).energyMax}`,
      ),
      el('span', 'dq-tag', `兼职 ${this.state.partTimeCountThisTurn ?? 0}/2`),
    );
    body.append(metaRow);
    const recovery = cashRecoveryHint(this.state, actions);
    if (recovery) body.append(el('div', 'dq-quote', recovery));
    const guide = energyGuidance(this.state, this.config);
    if (guide.shiftsFull) {
      body.append(el('div', 'dq-quote', '本季兼职已满 2/2 · 下季刷新。恢复精力后仍可做其他活动，不能再接兼职。'));
    }
    if (guide.exhausted) {
      const advice = el('div', 'dq-quote');
      advice.append(el('strong', '', '精力已用完 · 体力不能代替精力'));
      for (const item of guide.items) {
        const stress = item.effects?.stressDelta ?? 0;
        const effect = stress ? ` · 压力${stress > 0 ? '+' : ''}${stress}` : '';
        advice.append(button('dq-action-btn',
          `使用背包里的${item.name} · 精力+${item.effects?.energyDelta}${effect}`,
          () => this.action(useInventoryItem(this.state, this.config, item.id), '使用' + item.name)));
      }
      if (guide.sleeps) {
        const path = this.controller.side ? '关掉柜台，按 M 选「回屋睡一觉」' : '回出租屋到床边按 E 睡觉';
        advice.append(el('div', '', `${path}。本季还可睡觉回精 ${guide.sleeps} 次。`));
      }
      if (guide.coffee) {
        const here = shopId === 'camellia_cafe';
        advice.append(el('div', '', `${here ? '在下方' : '去山茶咖啡'}买杯冰美式（${formatMoney(guide.coffee.price)}），饮用后精力 +1。`));
        if (here) actions.sort((a, b) => Number(b.id === 'cafe_coffee') - Number(a.id === 'cafe_coffee'));
      }
      if (!guide.items.length && !guide.sleeps && !guide.coffee) {
        advice.append(el('div', '', '暂时没有可用的回精道具或睡眠次数。可先逛街，或手动结束本季。'));
      }
      body.append(advice);
    }
    const shift = this.state.dayuShift;
    if (shopId === 'camellia_cafe' && shift) {
      const slip = el('div', 'dq-quote');
      slip.append(
        el('strong', '', shift.status === 'offered' ? '大宇的邀约 · 两项选一，可稍后回复' :
          shift.status === 'lesson' ? '手冲课已完成 · 团单交给了别人' : '团单已交货 · 已含 ¥300 加班费'),
        el('div', '', '第 ' + shift.turn + ' 季 · ' + shift.receipt),
      );
      if (shift.followupReceipt)
        slip.append(el('div', '', '第 ' + (shift.turn + 1) + ' 季 · 回访完成 · ' + shift.followupReceipt));
      body.append(slip);
    }

    for (const act of actions) {
      const btn = el('button', 'dq-action-btn');
      btn.type = 'button';
      btn.disabled = act.disabled;

      const top = el('div', 'dq-action-top');
      top.append(el('strong', undefined, act.label));
      top.prepend(icon(act.kind === 'shop' ? 'bag' : act.kind === 'work' ? 'career' : 'messages'));
      if (act.rewardTag) {
        top.append(el('span', `dq-tag ${act.kind === 'work' ? 'sage' : 'gold'}`, act.rewardTag));
      }

      btn.append(top, el('div', 'dq-action-detail', act.detail));

      const tags = el('div', 'dq-tags');
      if (act.costTag) tags.append(el('span', 'dq-tag', act.costTag));
      if (act.disabledReason) tags.append(el('span', 'dq-tag terra', act.disabledReason));
      if (tags.childElementCount > 0) btn.append(tags);

      btn.addEventListener('click', () => {
        const res = executeStreetShopAction(this.state, this.config, shopId, act.id);
        this.action(res, act.label.replace(/^【.*?】/, ''));
      });
      if (act.id === 'florist_delivery_run') {
        body.append(
          button(
            'dq-action-btn',
            '电动车派送 · W / S 换道　空格冲刺　1 精力',
            () => this.ride(),
            act.disabled,
          ),
        );
        top.querySelector('strong')!.textContent = '鲜花急送 · 直接结算';
      }
      body.append(btn);
    }

    if (this.state.stats.energy <= 0) {
      const advanceBtn = el('button', 'dq-outline', '手动结束本季 · 查看事件与结算');
      advanceBtn.type = 'button';
      advanceBtn.addEventListener('click', () => this.requestQuarterEnd());
      body.append(advanceBtn);
    }

    this.drawerEl.append(body);
  }

  private renderExtra(kind: 'map' | 'log') {
    const side = this.controller.side!;
    const body = el('div', 'dq-drawer-body');
    this.drawerEl.append(
      this.createDrawerHeader(
        { map: '东桥街', log: '对话记录', bag: '随身背包' }[kind],
        kind === 'map'
          ? '到访后解锁　·　单程 ¥' + fare
          : kind === 'log'
            ? '最近对话　·　空格快进'
            : '随身物品',
      ),
      body,
    );
    if (kind === 'map') {
      const list = goals(this.state, this.config);
      const target = list.find(t => t.id === this.pinned && !t.complete) ?? tracked(list, undefined, this.focusNpc)[0];
      const at = this.snapshot;
      const current = at.room === 'home' ? '出租屋' : at.zone === 'residential' ? '生活区' :
        STREET_SHOP_CENTERS.find(shop => shop.id === at.room)?.name ?? '东桥街';
      const destinationId = target?.id === 'day1_met' ? undefined : target?.place;
      body.append(el('div', 'dq-quote', '当前 · ' + current +
        (target && destinationId ? '　下一步 · ' + routeHint(target, at) : '')));
      const grid = el('div', 'street-grid');
      for (const shop of this.controller.sandbox ? STREET_SHOP_CENTERS : shops) {
        const here = (this.snapshot.room ?? this.snapshot.nearestShopId) === shop.id;
        const reason = destination(this.state, shop.id);
        const b = button(
          [here ? 'here' : '', destinationId === shop.id ? 'route-target' : ''].join(' ').trim(),
          '',
          () => {
            const next = travel(this.state, shop.id);
            if (next === this.state) return;
            this.state = next;
            side.travel(shop.id);
            this.openDrawer({ kind: 'none' });
            void this.save();
            this.showToast(shop.name + '　−¥' + fare);
          },
          here || !!reason,
        );
        b.append(
          icon(
            destinationId === shop.id
              ? 'pin'
              : 'home',
          ),
          el('strong', '', shop.name),
          el('small', '', (destinationId === shop.id ? '目标 · ' : '') + (here ? '当前位置' : reason || '前往')),
        );
        grid.append(b);
      }
      body.append(grid);
      if (this.controller.enterResidential && this.controller.leaveResidential) {
        const inRes = this.snapshot.zone === 'residential';
        body.append(
          button(
            'dq-action-btn',
            inRes ? '返回东桥商业街（步行 10 分钟）' : '生活区 · 陈姐三栋楼（步行 10 分钟）',
            () => {
              if (inRes) this.controller.leaveResidential?.();
              else this.controller.enterResidential?.();
              this.openDrawer({ kind: 'none' });
            },
          ),
        );
      }
      body.append(this.districtButton());
      return;
    }
    if (kind === 'log') {
      for (const t of side.history.length ? side.history : ['暂无记录'])
        body.append(el('div', 'dq-card', t));
      return;
    }
  }

  private racing = false;
  private ride() {
    const launch = STREET_RIDE;
    const check = validateMinigameLaunch(this.state, this.config, launch);
    if (!check.ok) {
      this.showToast(check.reason ?? '暂不可接单');
      return;
    }
    if (this.racing) return;
    const host = el('div', 'dq-race');

    this.racing = true;
    document.body.append(host);
    this.root.inert = true;
    const mount = el('div');
    host.append(mount);
    const root = createRoot(mount);

    let settled = false;
    const close = () => {
      document.removeEventListener('keydown', escape, true);
      this.racing = false;
      this.root.inert = false;
      root.unmount();
      host.remove();
    };
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        close();
      }
    }
    host.append(button('dq-outline', 'Esc · 返回柜台', close));
    document.addEventListener('keydown', escape, true);
    const render = (report: MinigameSettlementReport | null) => {
      root.render(
        createElement(MinigameOverlay, {
          launch,
          report,
          speedMultiplier: getCareerStageInfo(getCareerState(this.state).careers.delivery).speedBonus,
          onCloseReport: close,
          onCompletePlay: (outcome) => {
            if (settled || !this.racing) return;
            settled = true;
            const res = settleStreetRide(this.state, this.config, outcome);
            this.action(res, '电动车派送');
            if (res.ok) render(res.report);
            else close();
          },
        }),
      );
    };
    render(null);
  }

  private guide() {
    const dialog = el('dialog', 'dq-guide');
    dialog.append(
      el('h2', '', '第一单 · 南风花房'),
      el(
        'p',
        '',
        this.controller.sandbox
          ? '沿人行道向左走两家店，按 E 进南风花房。沿中间通道向上走，再往左找刘站长按 E 接单。'
          : '沿街向左走两家店，到南风花房按 E 进店。向右走到柜台，再按 E。',
      ),
      el(
        'p',
        '',
        '交 300 元装备押金注册城市外卖员，选电动车派送。W / S 换道，空格冲刺。每单需要 1 点精力。',
      ),
      el(
        'p',
        '',
        this.controller.sandbox
          ? 'WASD 移动 · E 互动 · 3 地图 · 4 背包 · H 重看指引。'
          : '向左走到出口按 E 离店。3 地图 · 4 背包 · H 重看指引。',
      ),
      button('dq-outline', '跳过', () => dialog.close()),
      button('dq-primary-btn', '追踪第一单', () => {
        this.pinned = 'delivery';
        this.renderTracker();
        dialog.close();
      }),
    );
    document.body.append(dialog);
    this.controller.setInputLocked(true);
    dialog.addEventListener('close', () => {
      dialog.remove();
      this.controller.setInputLocked(this.drawer.kind !== 'none');
    });
    dialog.showModal();
  }
  private renderCareerDrawer(): void {
    const hud = getStreetHudSummary(this.state, this.config);
    const cs = getCareerState(this.state);
    this.drawerEl.append(
      this.createDrawerHeader('职业与状态', `${hud.ageLabel} · 当前：${hud.careerLabel}`),
    );

    const body = el('div', 'dq-drawer-body');
    const vitals = el('div', 'dq-tags');
    vitals.append(
      el('span', 'dq-tag gold', `现金 ${hud.cashText}`),
      el('span', 'dq-tag sage', `精力 ${hud.energy}/${hud.energyMax}`),
      el('span', 'dq-tag', `体力 ${hud.stamina}/${hud.staminaMax}`),
      el('span', 'dq-tag terra', `压力 ${hud.stress}`),
    );
    body.append(vitals);

    for (const def of this.config.careers) {
      const prog = cs.careers[def.id];
      if (!prog?.unlocked && def.id !== 'delivery' && def.id !== 'night_cook') continue;
      const card = el('div', 'dq-card');
      const row = el('div', 'dq-card-row');
      const statusLabel = prog?.unlocked
        ? cs.activeCareer === def.id
          ? `激活 · Lv.${prog.level}`
          : `已解锁 · Lv.${prog.level}`
        : '未解锁';
      row.append(
        el('strong', undefined, def.name),
        el('span', `dq-tag ${prog?.unlocked ? 'sage' : ''}`, statusLabel),
      );
      card.append(
        row,
        el(
          'div',
          'dq-action-detail',
          prog?.unlocked ? `熟练经验 ${prog.xp}/100 · ${def.subtitle}` : def.unlockHint,
        ),
      );
      body.append(card);
    }

    if (this.state.businesses.length > 0) {
      body.append(el('div', 'dq-drawer-sub', '名下产业'));
      for (const biz of this.state.businesses) {
        const bCard = el('div', 'dq-card');
        const bRow = el('div', 'dq-card-row');
        bRow.append(
          el('strong', undefined, biz.name),
          el('span', 'dq-tag gold', `估值 ${formatMoney(biz.valuation)}`),
        );
        bCard.append(
          bRow,
          el(
            'div',
            'dq-action-detail',
            `口碑 ${biz.wordOfMouth} · 上季营收 ${formatMoney(biz.lastQuarterRevenue)} · 净利 ${formatMoney(biz.lastQuarterNet)}`,
          ),
        );
        body.append(bCard);
      }
    }

    if (hud.recentLogs.length > 0) {
      body.append(el('div', 'dq-drawer-sub', '近期流水'));
      const logList = el('div', 'dq-log-list');
      for (const entry of hud.recentLogs) {
        logList.append(el('div', `dq-log-item ${entry.kind}`, `[${entry.ageLabel}] ${entry.text}`));
      }
      body.append(logList);
    }

    this.drawerEl.append(body);
  }

  private renderMenuDrawer(): void {
    const hud = getStreetHudSummary(this.state, this.config);
    this.drawerEl.append(
      this.createDrawerHeader('东桥街 · 存档与进度', `共享槽位：auto · ${this.saveStatusText}`),
    );

    const body = el('div', 'dq-drawer-body');
    body.append(
      el(
        'div',
        'dq-quote',
        (this.state.playerName ? this.state.playerName + ' · ' : '') +
          hud.ageLabel +
          '　现金 ' +
          hud.cashText +
          '　风口 · ' +
          hud.activeTrendText,
      ),
    );

    const living = quarterlyLivingCost(this.state, this.config);
    const rent = quarterlyRent(this.state);
    const income = this.state.partTimeIncomeThisTurn ?? 0;
    if (this.state.phase !== 'ended') {
      body.append(
        el('div', 'dq-quote', `本季兼职 ${this.state.partTimeCountThisTurn ?? 0}/2 · 已到账 ${formatMoney(income)}，季末不再发薪。`),
        el('div', 'dq-quote', `季末预计支出 · 生活费 ${formatMoney(living)} ＋ 房租 ${formatMoney(rent)}。仅扣这两项后余 ${formatMoney(this.state.cash - living - rent)}，未计事件和经营收支。`),
        el('div', 'dq-meta', '跨过午夜只改变城市时间。确认结束本季后才进入季度结算。'),
      );
    }

    const advanceBtn = el('button', 'dq-primary-btn', '结束本季 · 查看事件与结算');
    advanceBtn.type = 'button';
    advanceBtn.addEventListener('click', () => this.requestQuarterEnd());

    advanceBtn.disabled = this.state.phase === 'ended';
    const row = el('div', 'dq-btn-row');
    const saveBtn = el('button', 'dq-primary-btn', '立即保存');
    saveBtn.type = 'button';
    saveBtn.addEventListener('click', () => {
      void this.save().then((ok) => {
        this.saveStatusText = ok ? '已手动保存' : '保存失败';
        this.renderHud();
        this.renderDrawer();
        this.showToast(ok ? '已保存至共享存档槽' : '保存失败');
      });
    });

    const resetBtn = el('button', 'dq-danger-btn', '重开新档');
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', () => {
      if (!window.confirm('将覆盖当前自动存档并重新开始，确定吗？')) return;
      void this.saves
        .then(() => runNewGameFlow({ config: this.config }))
        .then((setup) => {
          if (!setup) return;
          return resetStreetSession(this.config, STREET_SAVE_SLOT, setup).then((fresh) => {
            this.clearDayOneTimers();
            this.dayOneFeedback = this.dayOneOutro = undefined;
            this.state = fresh;
            this.controller.side?.restart();
            this.cashFloatHost.replaceChildren();
            this.focusNpc = this.pinned = this.selectedGoal = undefined;
            this.syncTime();
            this.saveStatusText = '已重开';
            this.renderAll();
            this.showToast(`已重开新档 · 初始现金 ${formatMoney(fresh.cash)}`);
          });
        });
    });
    row.append(saveBtn, resetBtn);

    body.append(advanceBtn, row);
    if (this.controller.sandbox)
      body.append(el('div', 'dq-meta', '保存游戏进度。继续游戏从东桥街山茶咖啡门前出发，不保留站位。'));
    body.append(this.districtButton());

    if (this.controller.side)
      body.append(
        button('dq-action-btn', '回屋睡一觉 · 推进 8 小时（不跨季度）', () => {
          const access = getHomeAccessStatus(this.state);
          if (!access.allowed) {
            this.showToast(access.notice);
            return;
          }
          const res = sleepAtHome(this.state, this.config);
          this.action(res, '回屋睡觉');
        }),
        button('dq-action-btn', '保存并返回主菜单', async () => {
          if (await this.save()) location.replace('./street.html');
        }),
      );
    this.drawerEl.append(body);
  }

  private districtButton() {
    const go = button('dq-outline district-link', '产业区　·　经高架前往 →', async () => {
      go.disabled = true;
      if (await this.save().catch(() => false))
        location.replace(
          './index.html?fromStreet' + (new URLSearchParams(location.search).has('perf') ? '&perf' : ''),
        );
      else {
        go.disabled = false;
        this.showToast('保存失败，请重试');
      }
    });
    return go;
  }

  private requestQuarterEnd(): void {
    if (this.mandatory || this.state.phase === 'ended' || document.querySelector('.dq-guide[open]')) return;
    const s = this.state;
    const dialog = el('dialog', 'dq-guide');
    dialog.append(
      el('h2', '', '确定结束本季？'),
      el('p', '', `现金 ${formatMoney(s.cash)} · 精力 ${s.stats.energy} · 本季兼职 ${s.partTimeCountThisTurn ?? 0}/2`),
      el('p', '', `预计生活费 ${formatMoney(quarterlyLivingCost(s, this.config))}，房租 ${formatMoney(quarterlyRent(s))}。兼职已到账，事件和经营另计。`),
      el('p', '', '确认后开始扣费并自动保存，无法返回本季继续行动。'),
      button('dq-outline', '取消，继续本季', () => dialog.close()),
      button('dq-primary-btn', '确认结束本季', () => dialog.close('confirm')),
    );
    dialog.addEventListener('close', () => {
      dialog.remove();
      this.syncClockPause();
      if (dialog.returnValue === 'confirm') this.handleAdvanceQuarter();
    }, { once: true });
    document.body.append(dialog);
    this.clockIsPaused = true;
    this.controller.setClockPaused?.(true);
    dialog.showModal();
  }

  private handleAdvanceQuarter(choiceId?: string): void {
    const res = advanceStreetQuarter(this.state, this.config, choiceId);
    if (res.state === this.state) {
      this.showToast(res.summary);
      return;
    }
    this.state = res.state;
    const nextUnread = journal(this.state).letters.filter((m) => !m.read).length;
    if (nextUnread > this.lastUnreadCount) {
      pixelAudio.play('phone_msg');
    }
    this.lastUnreadCount = nextUnread;
    this.drawer = { kind: this.state.phase === 'event' ? 'event' : 'report' };
    this.toastEl.classList.add('dq-hidden');
    void this.save();
    this.renderAll();
    if (this.drawer.kind === 'event') this.syncTime();
  }
}

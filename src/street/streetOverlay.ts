import type { GameConfigBundle, GameState } from '../types/game';
import { formatMoney } from '../engine/formatters';
import { getCareerState } from '../engine/careerEngine';
import {
  DONGQIAO_SHOP_PROFILES,
  PERIOD_LABELS,
  advanceStreetQuarter,
  chooseStreetWangBranch,
  clearStreetWangUnread,
  clockMinutesFromPeriod,
  executeStreetShopAction,
  getStreetHudSummary,
  getStreetShopActions,
  getWangArcOverview,
  periodFromClockMinutes,
  persistStreetState,
  resetStreetSession,
  sendStreetWangGift,
} from '../engine/streetSession';
import { hasInventoryItem } from '../engine/inventoryEngine';
import { WANG_PARTNER_COST, WANG_POACH_COST } from '../engine/wangArcEngine';
import type {
  StreetRuntimeController,
  StreetShopId,
  StreetWorldSnapshot,
} from './streetBridge';

type DrawerMode =
  | { kind: 'none' }
  | { kind: 'shop'; shopId: StreetShopId }
  | { kind: 'phone' }
  | { kind: 'career' }
  | { kind: 'menu' };

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export class StreetOverlay {
  private readonly root: HTMLElement;
  private readonly config: GameConfigBundle;
  private readonly controller: StreetRuntimeController;
  private state: GameState;
  private snapshot: StreetWorldSnapshot;
  private drawer: DrawerMode = { kind: 'none' };
  private saveStatusText = '已就绪';
  private toastText: string | null = null;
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
  private readonly drawerEl: HTMLDivElement;
  private readonly toastEl: HTMLDivElement;
  private readonly unsubs: Array<() => void> = [];

  constructor(
    root: HTMLElement,
    config: GameConfigBundle,
    controller: StreetRuntimeController,
    initialState: GameState,
    loadedFromSave: boolean,
  ) {
    this.root = root;
    this.config = config;
    this.controller = controller;
    this.state = initialState;
    this.snapshot = controller.getSnapshot();
    this.saveStatusText = loadedFromSave ? '已读档' : '新存档';

    const initialPeriod = periodFromClockMinutes(initialState.clockMinutes);
    this.controller.setPeriod(initialPeriod);
    this.controller.setHudDelegated(true);
    this.snapshot = this.controller.getSnapshot();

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
    segVitals.append(rowAp, rowStam);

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
    this.hintEl = el(
      'div',
      'dq-control-hint',
      'WASD 移动 · E 进门/互动 · P 手机 · J 职业 · M 菜单 · 1–4 时段 · R 雨景',
    );
    this.drawerEl = el('div', 'dq-drawer dq-hidden');
    this.toastEl = el('div', 'dq-toast dq-hidden');

    this.root.replaceChildren(
      this.hudBar,
      this.dock,
      this.promptBtn,
      this.hintEl,
      this.drawerEl,
      this.toastEl,
    );

    this.promptBtn.addEventListener('click', () => this.triggerContextAction());

    this.unsubs.push(
      this.controller.onStateChange((snap) => {
        const prevPeriod = this.snapshot.period;
        this.snapshot = snap;
        if (snap.period !== prevPeriod) {
          this.state = {
            ...this.state,
            clockMinutes: clockMinutesFromPeriod(snap.period),
          };
        }
        this.renderHud();
        this.renderPrompt();
      }),
    );

    this.unsubs.push(
      this.controller.onInteract((snap) => {
        if (snap.nearestShopId) {
          this.openDrawer({ kind: 'shop', shopId: snap.nearestShopId });
        }
      }),
    );

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const key = e.key.toLowerCase();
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

    this.renderAll();
    if (loadedFromSave) {
      this.showToast(`已读取共享存档 · 现金 ${formatMoney(initialState.cash)}`);
    } else {
      this.showToast('已创建东桥街新存档 · 走近店铺按 E 互动');
    }
  }

  destroy(): void {
    for (const u of this.unsubs) u();
    this.cashFloatHost.replaceChildren();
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
    this.cashFloatHost.append(floatEl);
  }

  private openDrawer(next: DrawerMode): void {
    this.drawer = next;
    if (next.kind === 'phone' && this.state.wangArc?.unreadNotice) {
      this.state = clearStreetWangUnread(this.state);
      void persistStreetState(this.state);
    }
    this.controller.setInputLocked(next.kind !== 'none');
    this.renderDock();
    this.renderDrawer();
    this.renderPrompt();
  }

  private triggerContextAction(): void {
    if (this.snapshot.canEnterCafe || this.snapshot.canExitCafe) {
      this.controller.toggleInsideCafe();
      return;
    }
    if (this.snapshot.nearestShopId) {
      this.openDrawer({ kind: 'shop', shopId: this.snapshot.nearestShopId });
    }
  }

  private showToast(text: string): void {
    this.toastText = text;
    this.toastEl.textContent = text;
    this.toastEl.classList.remove('dq-hidden');
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.toastText = null;
      this.toastEl.classList.add('dq-hidden');
    }, 3400);
  }

  private applyNewState(nextState: GameState, toastMsg: string, cashDelta = 0): void {
    this.state = nextState;
    if (cashDelta !== 0) {
      this.spawnCashFloat(cashDelta);
    }
    this.saveStatusText = '保存中';
    this.renderAll();
    this.showToast(toastMsg);

    void persistStreetState(nextState).then((ok) => {
      this.saveStatusText = ok ? '已自动存档' : '存档失败';
      this.renderHud();
    });
  }

  private renderAll(): void {
    this.renderHud();
    this.renderDock();
    this.renderPrompt();
    this.renderDrawer();
    if (!this.toastText) {
      this.toastEl.classList.add('dq-hidden');
    }
  }

  private renderHud(): void {
    const hud = getStreetHudSummary(this.state, this.config);
    const periodLabel = PERIOD_LABELS[Math.max(0, Math.min(3, this.snapshot.period))];

    this.hudAgeEl.textContent = hud.ageLabel;
    this.hudPeriodEl.textContent = periodLabel;
    this.hudCashEl.textContent = hud.cashText;
    this.hudCareerLabelEl.textContent = `职业 · Lv.${hud.careerLevel}`;
    this.hudCareerNameEl.textContent = hud.careerLabel;
    this.hudApEl.textContent = `精力 ${hud.energy}/${hud.energyMax}`;
    this.hudStamEl.textContent = `体力 ${hud.stamina}`;
    this.hudStamFillEl.style.width = `${Math.max(0, Math.min(100, (hud.stamina / Math.max(1, hud.staminaMax)) * 100))}%`;
    this.hudStamFillEl.style.background = hud.stamina < 30 ? '#e28466' : '#8ec49a';
    this.saveBadgeEl.textContent = this.saveStatusText;
  }

  private renderDock(): void {
    this.dock.replaceChildren();
    const wangOverview = getWangArcOverview(this.state, this.config);
    const hasPhoneAlert =
      Boolean(wangOverview.unreadNotice) || wangOverview.stage === 'opportunity_ready';
    const items: Array<{ kind: 'phone' | 'career' | 'menu'; glyph: string; key: string; title: string }> = [
      { kind: 'phone', glyph: '📱', key: 'P', title: hasPhoneAlert ? '手机有新消息 (P)' : '手机与熟人 (P)' },
      { kind: 'career', glyph: '💼', key: 'J', title: '职业与状态 (J)' },
      { kind: 'menu', glyph: '☰', key: 'M', title: '存档与推进 (M)' },
    ];

    for (const item of items) {
      const btn = el('button', `dq-dock-btn ${this.drawer.kind === item.kind ? 'active' : ''}`);
      btn.type = 'button';
      btn.title = item.title;
      btn.append(
        el('span', 'dq-dock-glyph', item.glyph),
        el('span', 'dq-dock-key', item.key),
      );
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
    if (this.drawer.kind !== 'none') {
      this.promptBtn.classList.add('dq-hidden');
      return;
    }

    let label: string | null = null;
    if (this.snapshot.canExitCafe) {
      label = '走出山茶咖啡';
    } else if (this.snapshot.canEnterCafe) {
      label = '进入山茶咖啡';
    } else if (this.snapshot.nearCafeBar) {
      label = '与山茶咖啡吧台互动';
    } else if (this.snapshot.nearestShopName) {
      label = `与${this.snapshot.nearestShopName}互动`;
    }

    if (!label) {
      this.promptBtn.classList.add('dq-hidden');
      return;
    }

    this.promptBtn.replaceChildren(
      el('span', 'dq-prompt-key', 'E'),
      el('span', undefined, label),
    );
    this.promptBtn.classList.remove('dq-hidden');
  }

  private renderDrawer(): void {
    if (this.drawer.kind === 'none') {
      this.drawerEl.classList.add('dq-hidden');
      return;
    }

    this.drawerEl.classList.remove('dq-hidden');
    this.drawerEl.replaceChildren();

    if (this.drawer.kind === 'shop') {
      this.renderShopDrawer(this.drawer.shopId);
    } else if (this.drawer.kind === 'phone') {
      this.renderPhoneDrawer();
    } else if (this.drawer.kind === 'career') {
      this.renderCareerDrawer();
    } else if (this.drawer.kind === 'menu') {
      this.renderMenuDrawer();
    }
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

  private renderShopDrawer(shopId: StreetShopId): void {
    const profile = DONGQIAO_SHOP_PROFILES[shopId];
    const actions = getStreetShopActions(this.state, this.config, shopId);
    this.drawerEl.append(
      this.createDrawerHeader(profile.name, `${profile.address} · ${profile.subtitle}`),
    );

    const body = el('div', 'dq-drawer-body');
    body.append(el('div', 'dq-quote', profile.keeperNote));

    const metaRow = el('div', 'dq-tags');
    metaRow.append(
      el('span', 'dq-tag gold', `现金 ${formatMoney(this.state.cash)}`),
      el('span', 'dq-tag', `精力 ${this.state.stats.energy}/${this.state.stats.energyMax}`),
      el('span', 'dq-tag', `兼职 ${this.state.partTimeCountThisTurn ?? 0}/2`),
    );
    body.append(metaRow);

    for (const act of actions) {
      const btn = el('button', 'dq-action-btn');
      btn.type = 'button';
      btn.disabled = act.disabled;

      const top = el('div', 'dq-action-top');
      top.append(el('strong', undefined, act.label));
      if (act.rewardTag) {
        top.append(
          el('span', `dq-tag ${act.kind === 'work' ? 'sage' : 'gold'}`, act.rewardTag),
        );
      }

      btn.append(top, el('div', 'dq-action-detail', act.detail));

      const tags = el('div', 'dq-tags');
      if (act.costTag) tags.append(el('span', 'dq-tag', act.costTag));
      if (act.disabledReason) tags.append(el('span', 'dq-tag terra', act.disabledReason));
      if (tags.childElementCount > 0) btn.append(tags);

      btn.addEventListener('click', () => {
        const res = executeStreetShopAction(this.state, this.config, shopId, act.id);
        if (res.ok) {
          this.applyNewState(res.state, res.message, res.cashDelta);
        } else {
          this.showToast(res.message);
        }
      });
      body.append(btn);
    }

    if (this.state.stats.energy <= 0) {
      const advanceBtn = el('button', 'dq-primary-btn', '结束本季并推进到下一季');
      advanceBtn.type = 'button';
      advanceBtn.addEventListener('click', () => this.handleAdvanceQuarter());
      body.append(advanceBtn);
    }

    this.drawerEl.append(body);
  }

  private renderPhoneDrawer(): void {
    const hud = getStreetHudSummary(this.state, this.config);
    const wang = getWangArcOverview(this.state, this.config);
    this.drawerEl.append(this.createDrawerHeader('随身手机', `当季风口 · ${hud.activeTrendText}`));

    const body = el('div', 'dq-drawer-body');

    const wangCard = el('div', 'dq-card');
    const wangRow = el('div', 'dq-card-row');
    wangRow.append(
      el('strong', undefined, '王婶 · 夜市摊主前辈'),
      el(
        'span',
        `dq-tag ${wang.wangBlocked ? 'terra' : wang.stage === 'opportunity_ready' || wang.stage === 'resolved_partner' ? 'gold' : 'sage'}`,
        `${wang.npcStatusLabel} · ♥${wang.favorability}`,
      ),
    );
    wangCard.append(
      wangRow,
      el('div', 'dq-action-detail', `阶段：${wang.stageLabel}（${wang.favorLabel}）`),
      el('div', 'dq-action-detail', wang.unlockHint),
    );

    if (wang.activeEffects.length > 0) {
      const effTags = el('div', 'dq-tags');
      for (const eff of wang.activeEffects) {
        effTags.append(el('span', `dq-tag ${wang.wangBlocked ? 'terra' : 'sage'}`, eff));
      }
      wangCard.append(effTags);
    }

    if (wang.stage === 'acquainted') {
      const hasTea = hasInventoryItem(this.state, 'tea_gift_box');
      const giftBtn = el(
        'button',
        'dq-primary-btn',
        hasTea ? '🎁 送出茶叶礼盒（好感 +9）' : '🎁 发 ¥300 红包问候（好感 +5）',
      );
      giftBtn.type = 'button';
      giftBtn.disabled = !hasTea && this.state.cash < 300;
      giftBtn.addEventListener('click', () => {
        const res = sendStreetWangGift(this.state, this.config);
        if (res.ok) this.applyNewState(res.state, res.message, res.cashDelta);
        else this.showToast(res.message);
      });
      wangCard.append(giftBtn);
    } else if (wang.stage === 'opportunity_ready') {
      wangCard.append(
        el(
          'div',
          'dq-quote',
          '王婶发来语音：「这几季看你做事踏实。东桥街晚上空出个双拼档口，咱俩要不要搭个伙？怎么选都行，你给个准话。」',
        ),
      );
      const branches: Array<{
        id: 'partner' | 'decline' | 'poach';
        title: string;
        detail: string;
        cost: string;
        disabled: boolean;
      }> = [
        {
          id: 'partner',
          title: '合伙共营夜宵档口',
          detail: '每季自动结分红 + 日和面包联名备料+30% + 南风花房急送+25% + 半价暖胃面。',
          cost: `-¥${WANG_PARTNER_COST.toLocaleString('zh-CN')}`,
          disabled: this.state.cash < WANG_PARTNER_COST,
        },
        {
          id: 'decline',
          title: '体面婉拒，自立走正道',
          detail: '保留好关系，获赠手艺+1 + 东桥街零工永久+15% + 书局进修8折 + 下季引荐补贴。',
          cost: '免费',
          disabled: false,
        },
        {
          id: 'poach',
          title: '借熟客与货源自己单干',
          detail: '开出真实自营 stall_snack 夜市摊，但王婶永久拉黑、青禾商店临时加价15%（2季）。',
          cost: `-¥${WANG_POACH_COST.toLocaleString('zh-CN')}`,
          disabled: this.state.cash < WANG_POACH_COST,
        },
      ];
      for (const b of branches) {
        const bBtn = el('button', 'dq-action-btn');
        bBtn.type = 'button';
        bBtn.disabled = b.disabled;
        const bTop = el('div', 'dq-action-top');
        bTop.append(
          el('strong', undefined, b.title),
          el('span', `dq-tag ${b.id === 'poach' ? 'terra' : 'gold'}`, b.cost),
        );
        bBtn.append(bTop, el('div', 'dq-action-detail', b.detail));
        bBtn.addEventListener('click', () => {
          const res = chooseStreetWangBranch(this.state, this.config, b.id);
          if (res.ok) this.applyNewState(res.state, res.message, res.cashDelta);
          else this.showToast(res.message);
        });
        wangCard.append(bBtn);
      }
    } else if (wang.wangBlocked) {
      wangCard.append(
        el('div', 'dq-action-detail', '王婶已拉黑你的联系方式，送礼与问候均被退回。'),
      );
    }

    if (wang.memoryNotes.length > 0) {
      wangCard.append(el('div', 'dq-hud-label', '长期记忆'));
      const memList = el('div', 'dq-memory-list');
      for (const note of wang.memoryNotes.slice(0, 6)) {
        memList.append(el('div', 'dq-memory-item', note));
      }
      wangCard.append(memList);
    }
    body.append(wangCard);

    const dayuCard = el('div', 'dq-card');
    const row = el('div', 'dq-card-row');
    row.append(
      el('strong', undefined, '大宇 · 老同学'),
      el('span', 'dq-tag gold', `关系 ${hud.dayuFavor} · ${hud.dayuFavorLabel}`),
    );
    dayuCard.append(
      row,
      el('div', 'dq-action-detail', '大宇已接入共享好感度数据，后续可扩展独立手机长线。'),
    );
    body.append(dayuCard);

    const statusCard = el('div', 'dq-card');
    statusCard.append(
      el('strong', undefined, '随身包摘要'),
      el(
        'div',
        'dq-action-detail',
        `当前现金 ${hud.cashText} · 背包物品 ${this.state.inventoryState?.items.length ?? 0} 类`,
      ),
    );
    const invItems = this.state.inventoryState?.items ?? [];
    if (invItems.length > 0) {
      const tags = el('div', 'dq-tags');
      for (const slot of invItems.slice(0, 8)) {
        const def = this.config.items.find((i) => i.id === slot.itemId);
        tags.append(
          el('span', 'dq-tag', `${def?.name ?? slot.itemId} ×${slot.quantity}`),
        );
      }
      statusCard.append(tags);
    }
    body.append(statusCard);

    this.drawerEl.append(body);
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
        logList.append(
          el('div', `dq-log-item ${entry.kind}`, `[${entry.ageLabel}] ${entry.text}`),
        );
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
        `当前进度：${hud.ageLabel}，现金 ${hud.cashText}。东桥街与旧主游戏共用同一套 localStorage / Electron 存档格式。`,
      ),
    );

    const advanceBtn = el('button', 'dq-primary-btn', '结束本季并推进到下一季（补满精力）');
    advanceBtn.type = 'button';
    advanceBtn.addEventListener('click', () => this.handleAdvanceQuarter());

    const row = el('div', 'dq-btn-row');
    const saveBtn = el('button', 'dq-primary-btn', '立即保存');
    saveBtn.type = 'button';
    saveBtn.addEventListener('click', () => {
      void persistStreetState(this.state).then((ok) => {
        this.saveStatusText = ok ? '已手动保存' : '保存失败';
        this.renderHud();
        this.renderDrawer();
        this.showToast(ok ? '已保存至共享存档槽' : '保存失败');
      });
    });

    const resetBtn = el('button', 'dq-danger-btn', '重开新档');
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', () => {
      void resetStreetSession(this.config).then((fresh) => {
        this.state = fresh;
        this.cashFloatHost.replaceChildren();
        this.controller.setPeriod(periodFromClockMinutes(fresh.clockMinutes));
        this.saveStatusText = '已重开';
        this.renderAll();
        this.showToast(`已重开新档 · 初始现金 ${formatMoney(fresh.cash)}`);
      });
    });
    row.append(saveBtn, resetBtn);

    const legacyLink = el('button', 'dq-action-btn');
    legacyLink.type = 'button';
    legacyLink.append(
      el('strong', undefined, '打开旧版参考界面 (index.html)'),
      el('div', 'dq-action-detail', '仅用于功能回归对比，共用同一份存档数据。'),
    );
    legacyLink.addEventListener('click', () => {
      window.location.assign('./index.html');
    });

    body.append(advanceBtn, row, legacyLink);
    this.drawerEl.append(body);
  }

  private handleAdvanceQuarter(): void {
    const res = advanceStreetQuarter(this.state, this.config);
    const note = res.eventNote ? `${res.summary} ${res.eventNote}` : res.summary;
    this.applyNewState(res.state, note, res.cashDelta);
  }
}

import type { Goods, Stall, TrialState } from '../trial/types';
import {
  GOODS,
  GOODS_ORDER,
  STALLS,
  TRIAL_RULES,
  type CustomerFeedback,
  type TrialLedger,
} from '../trial/ledger';

import { TEX_BASE } from './textures';

const UI = `${TEX_BASE}/ui`;

/**
 * 极简 HUD：现金、时间、目标、附近提示；摆摊时才出库存/售价/顾客反馈。
 * 只读账本快照、只通过 dispatch / confirmRent 派发动作，不直接改现金。
 */
export class TrialHud {
  private cashEl: HTMLElement;
  private clockEl: HTMLElement;
  private objectiveEl: HTMLElement;
  private inventoryEl: HTMLElement;
  private invEls: Record<Goods, HTMLElement>;
  private stallEl: HTMLElement;
  private stallTitleEl: HTMLElement;
  private stallPricesEl: HTMLElement;
  private feedbackEl: HTMLElement;
  private hintEl: HTMLElement;
  private modalEl: HTMLElement;

  private modalMode: 'purchase' | 'stall' | null = null;
  private modalStall: Stall | null = null;
  private panelOpen = false;
  private pending: Record<Goods, number> = { drink: 0, snack: 0 };
  private notice = '';
  private error = '';
  private feedback: CustomerFeedback | null = null;
  private feedbackAt = 0;

  constructor(
    root: HTMLElement,
    private ledger: TrialLedger,
    private onPanelChange?: (open: boolean) => void,
  ) {
    root.innerHTML = `
      <div class="panel hud-cash">
        <span class="chip"><img class="ico" src="${UI}/cash.png" alt="" /><span class="money" data-cash>¥100</span></span>
        <span class="dot">·</span>
        <span class="chip"><img class="ico" src="${UI}/clock.png" alt="" /><span data-clock>22:10</span></span>
      </div>
      <div class="panel hud-inventory" data-inventory>
        <span class="chip"><img class="ico" src="${UI}/goods_drink.png" alt="" /><b data-inv="drink">0</b></span>
        <span class="chip"><img class="ico" src="${UI}/goods_snack.png" alt="" /><b data-inv="snack">0</b></span>
      </div>
      <div class="panel hud-objective">
        <img class="ico" src="${UI}/rent_key.png" alt="" /><span data-objective></span>
      </div>
      <div class="panel hud-stall hidden" data-stall>
        <div class="stall-head"><img class="ico" src="${UI}/stall_icon.png" alt="" /><span data-stall-title></span></div>
        <div class="stall-line" data-stall-prices></div>
        <div class="stall-line feedback" data-feedback></div>
      </div>
      <div class="panel hint"><img class="ico" src="${UI}/prompt_e.png" alt="" /><span data-hint></span></div>
      <div class="panel modal hidden" data-modal></div>
    `;

    const q = (sel: string): HTMLElement => {
      const el = root.querySelector(sel);
      if (!el) throw new Error(`HUD element missing: ${sel}`);
      return el as HTMLElement;
    };
    this.cashEl = q('[data-cash]');
    this.clockEl = q('[data-clock]');
    this.objectiveEl = q('[data-objective]');
    this.inventoryEl = q('[data-inventory]');
    this.invEls = { drink: q('[data-inv="drink"]'), snack: q('[data-inv="snack"]') };
    this.stallEl = q('[data-stall]');
    this.stallTitleEl = q('[data-stall-title]');
    this.stallPricesEl = q('[data-stall-prices]');
    this.feedbackEl = q('[data-feedback]');
    this.hintEl = q('[data-hint]');
    this.modalEl = q('[data-modal]');

    root.addEventListener('click', (event) => this.handleClick(event));
    window.addEventListener('keydown', (event) => {
      if (event.code === 'Escape' && this.panelOpen) {
        this.closePanel();
      }
    });
    this.update();
  }

  /** 每帧刷新只读快照；不重建弹窗 */
  update(): void {
    const state = this.ledger.getState();
    this.setText(this.cashEl, `¥${state.cash}`);
    this.setText(this.clockEl, formatClock(state.time));
    this.setText(this.objectiveEl, state.objective);
    this.setText(this.invEls.drink, String(state.inventory.drink));
    this.setText(this.invEls.snack, String(state.inventory.snack));
    this.inventoryEl.classList.toggle(
      'hidden',
      state.phase === 'home' && state.inventory.drink + state.inventory.snack === 0,
    );

    const stall = this.ledger.getStall();
    const selling = state.phase === 'selling' && stall !== null;
    this.stallEl.classList.toggle('hidden', !selling);
    if (selling && stall) {
      this.setText(this.stallTitleEl, `${STALLS[stall].label} · 摆摊中`);
      this.setText(
        this.stallPricesEl,
        `售价 饮料 ¥${state.prices.drink} / 小吃 ¥${state.prices.snack}　库存 ${state.inventory.drink} / ${state.inventory.snack}`,
      );
    }

    if (this.feedback && performance.now() - this.feedbackAt > 4500) this.feedback = null;
    this.setText(this.feedbackEl, this.feedback ? `顾客：${this.feedback.text}` : '');
  }

  setHint(text: string): void {
    this.setText(this.hintEl, text);
  }

  pushFeedback(fb: CustomerFeedback): void {
    this.feedback = fb;
    this.feedbackAt = performance.now();
    this.setText(this.feedbackEl, `顾客：${fb.text}`);
  }

  isPanelOpen(): boolean {
    return this.panelOpen;
  }

  openPurchase(): void {
    this.modalMode = 'purchase';
    this.modalStall = null;
    this.pending = { drink: 0, snack: 0 };
    this.notice = '';
    this.error = '';
    this.renderPanel();
    this.openPanel();
  }

  openStall(stall: Stall): void {
    this.modalMode = 'stall';
    this.modalStall = stall;
    this.notice = '';
    this.error = '';
    this.renderPanel();
    this.openPanel();
  }

  closePanel(): void {
    if (!this.panelOpen) return;
    this.panelOpen = false;
    this.modalMode = null;
    this.modalEl.classList.add('hidden');
    this.onPanelChange?.(false);
  }

  private openPanel(): void {
    if (this.panelOpen) return;
    this.panelOpen = true;
    this.modalEl.classList.remove('hidden');
    this.onPanelChange?.(true);
  }

  private setText(el: HTMLElement, text: string): void {
    if (el.textContent !== text) el.textContent = text;
  }

  private handleClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    const btn = target?.closest('button');
    if (!btn || btn.disabled) return;

    const stepGoods = btn.dataset.step as Goods | undefined;
    if (stepGoods) {
      const delta = Number(btn.dataset.delta);
      const next = this.pending[stepGoods] + delta;
      this.pending[stepGoods] = Math.max(0, Math.min(99, Number.isFinite(next) ? next : 0));
      this.error = '';
      this.notice = '';
      this.renderPanel();
      return;
    }

    const priceGoods = btn.dataset.price as Goods | undefined;
    if (priceGoods) {
      const state = this.ledger.getState();
      const delta = Number(btn.dataset.delta);
      const result = this.ledger.dispatch({
        type: 'setPrice',
        goods: priceGoods,
        price: state.prices[priceGoods] + delta,
      });
      this.error = result.ok ? '' : (result.error ?? '调价失败');
      this.notice = '';
      this.renderPanel();
      return;
    }

    switch (btn.dataset.action) {
      case 'close':
        this.closePanel();
        break;
      case 'buy': {
        const quantities = { ...this.pending };
        const result = this.ledger.dispatch({ type: 'purchase', quantities });
        if (result.ok) {
          this.pending = { drink: 0, snack: 0 };
          this.error = '';
          this.notice = `已进货：饮料 ×${quantities.drink}、小吃 ×${quantities.snack}`;
        } else {
          this.error = result.error ?? '进货失败';
          this.notice = '';
        }
        this.renderPanel();
        break;
      }
      case 'start': {
        if (!this.modalStall) break;
        const result = this.ledger.dispatch({ type: 'startSelling', stall: this.modalStall });
        if (result.ok) {
          this.closePanel();
        } else {
          this.error = result.error ?? '开始摆摊失败';
          this.notice = '';
          this.renderPanel();
        }
        break;
      }
      case 'close-stall': {
        const result = this.ledger.dispatch({ type: 'closeStall' });
        if (result.ok) {
          this.error = '';
          this.notice = '';
        } else {
          this.error = result.error ?? '收摊失败';
        }
        this.renderPanel();
        break;
      }
      case 'rent': {
        const result = this.ledger.confirmRent();
        this.error = result.ok ? '' : (result.error ?? '交租失败');
        this.notice = result.ok
          ? result.paid
            ? `已交房租 ¥${TRIAL_RULES.rentDue}，手上还剩 ¥${result.cash ?? 0}`
            : `手上有 ¥${result.cash ?? 0}，还差 ¥${result.shortfall ?? 0}`
          : '';
        this.renderPanel();
        break;
      }
      case 'restart':
        window.location.reload();
        break;
      default:
        break;
    }
  }

  private renderPanel(): void {
    const state = this.ledger.getState();
    if (this.modalMode === 'purchase') this.renderPurchase(state);
    else if (this.modalMode === 'stall' && this.modalStall) this.renderStall(state, this.modalStall);
  }

  private renderPurchase(state: TrialState): void {
    const rows = GOODS_ORDER.map((goods) => {
      const rule = GOODS[goods];
      return `
        <div class="row">
          <img class="ico" src="${UI}/${goods === 'drink' ? 'goods_drink' : 'goods_snack'}.png" alt="" />
          <span class="name">${rule.label}</span>
          <span class="cost">进价 ¥${rule.cost} · 库存 ${state.inventory[goods]}</span>
          <div class="stepper">
            <button data-step="${goods}" data-delta="-1">−</button>
            <b>${this.pending[goods]}</b>
            <button data-step="${goods}" data-delta="1">＋</button>
          </div>
        </div>`;
    }).join('');
    const total = this.pending.drink * GOODS.drink.cost + this.pending.snack * GOODS.snack.cost;
    this.modalEl.innerHTML = `
      <div class="modal-title">批发部 · 进货</div>
      ${rows}
      <div class="modal-line">现有现金 <b class="money">¥${state.cash}</b>　本次合计 <b class="money">¥${total}</b></div>
      <div class="modal-error">${this.error}</div>
      <div class="modal-note">${this.notice}</div>
      <div class="modal-actions">
        <button class="btn primary" data-action="buy" ${total === 0 || total > state.cash ? 'disabled' : ''}>确认进货</button>
        <button class="btn" data-action="close">关闭</button>
      </div>
      <p class="modal-tip">饮料进价 ¥${GOODS.drink.cost} / 建议售价 ¥${GOODS.drink.defaultPrice}；小吃进价 ¥${GOODS.snack.cost} / 建议售价 ¥${GOODS.snack.defaultPrice}。</p>
    `;
  }

  private renderStall(state: TrialState, stall: Stall): void {
    if (state.phase === 'finished') {
      this.renderFinished(state);
      return;
    }
    if (state.phase === 'settlement') {
      this.renderSettlement(state);
      return;
    }

    const name = STALLS[stall].label;
    const fee = TRIAL_RULES.stallFee[stall];
    const stock = state.inventory.drink + state.inventory.snack;
    const active = this.ledger.getStall();

    if (state.phase === 'selling') {
      const rows = GOODS_ORDER.map((goods) => {
        const rule = GOODS[goods];
        return `
          <div class="row">
            <img class="ico" src="${UI}/${goods === 'drink' ? 'goods_drink' : 'goods_snack'}.png" alt="" />
            <span class="name">${rule.label}</span>
            <span class="cost">进价 ¥${rule.cost} · 库存 ${state.inventory[goods]}</span>
            <div class="stepper">
              <button data-price="${goods}" data-delta="-1">−</button>
              <b>¥${state.prices[goods]}</b>
              <button data-price="${goods}" data-delta="1">＋</button>
            </div>
          </div>`;
      }).join('');
      this.modalEl.innerHTML = `
        <div class="modal-title">${active ? STALLS[active].label : name} · 摆摊中</div>
        ${rows}
        <div class="modal-line">摊位费已收 <b class="money">¥${TRIAL_RULES.stallFee[active ?? stall]}</b>　现金 <b class="money">¥${state.cash}</b></div>
        <div class="modal-error">${this.error}</div>
        <div class="modal-note">${this.notice}</div>
        <div class="modal-actions">
          <button class="btn primary" data-action="close-stall">收摊结算</button>
          <button class="btn" data-action="close">继续摆摊</button>
        </div>
        <p class="modal-tip">顾客会自动上门：标价越高单笔赚得越多，但愿意买的人越少。收摊后单独确认交租 ¥${TRIAL_RULES.rentDue}。</p>
      `;
      return;
    }

    const canStart = stock > 0 && state.cash >= fee;
    const reason = state.phase === 'home'
      ? '先去批发部进货'
      : stock === 0
        ? '摊上没货，先去批发部进货'
        : state.cash < fee
          ? `现金不足，${name}摊位费 ¥${fee}`
          : '';
    this.modalEl.innerHTML = `
      <div class="modal-title">${name}</div>
      <div class="modal-line">摊位费 <b class="money">¥${fee}</b>${fee === 0 ? '（免费，客流低）' : '（客流高）'}</div>
      <div class="modal-line">现有库存：饮料 ${state.inventory.drink} · 小吃 ${state.inventory.snack}</div>
      <div class="modal-line">建议售价：饮料 ¥${GOODS.drink.defaultPrice} · 小吃 ¥${GOODS.snack.defaultPrice}</div>
      <div class="modal-error">${this.error || reason}</div>
      <div class="modal-note">${this.notice}</div>
      <div class="modal-actions">
        <button class="btn primary" data-action="start" ${canStart ? '' : 'disabled'}>开始摆摊</button>
        <button class="btn" data-action="close">关闭</button>
      </div>
      <p class="modal-tip">夜市口摊位费 ¥${TRIAL_RULES.stallFee.market}，客流更高；巷口免费但人少。</p>
    `;
  }

  private renderSettlement(state: TrialState): void {
    const s = this.ledger.getSettlement();
    if (!s) return;
    const canPay = state.cash >= s.rentDue;
    this.modalEl.innerHTML = `
      <div class="modal-title">经营结算 · ${STALLS[s.stall].label}</div>
      <div class="stat"><span>营业额</span><b class="money">¥${s.revenue}</b></div>
      <div class="stat"><span>进货支出</span><b>−¥${s.purchaseCost}</b></div>
      <div class="stat"><span>摊位费</span><b>−¥${s.stallFee}</b></div>
      <div class="stat strong"><span>净赚</span><b class="${s.netProfit >= 0 ? 'money' : 'loss'}">${signedMoney(s.netProfit)}</b></div>
      <div class="stat"><span>成交</span><b>${s.transactions} 单</b></div>
      <div class="stat"><span>剩货（不算已赚）</span><b>饮料 ${s.remaining.drink} · 小吃 ${s.remaining.snack}</b></div>
      <div class="stat"><span>手上现金</span><b class="money">¥${s.cash}</b></div>
      <div class="stat"><span>房租</span><b class="money">¥${s.rentDue}</b></div>
      <div class="modal-error">${this.error}</div>
      <div class="modal-note">${this.notice}</div>
      <div class="modal-actions">
        <button class="btn primary" data-action="rent">${canPay ? `确认交租 ¥${s.rentDue}` : `结束试玩（还差 ¥${s.rentShortfall}）`}</button>
      </div>
      <p class="modal-tip">交租单独确认；不够也允许结束这晚。</p>
    `;
  }

  private renderFinished(state: TrialState): void {
    const s = this.ledger.getSettlement();
    const paid = s?.rentPaid ?? false;
    this.modalEl.innerHTML = `
      <div class="modal-title">第一晚结束</div>
      <div class="stat strong"><span>${paid ? '房租已交' : '房租还差'}</span><b class="${paid ? 'money' : 'loss'}">${
        paid ? `¥${s?.rentDue ?? TRIAL_RULES.rentDue}` : `¥${s?.rentShortfall ?? 0}`
      }</b></div>
      <div class="stat"><span>手上现金</span><b class="money">¥${state.cash}</b></div>
      ${s ? `<div class="stat"><span>营业额</span><b>¥${s.revenue}</b></div>
      <div class="stat"><span>净赚</span><b class="${s.netProfit >= 0 ? 'money' : 'loss'}">${signedMoney(s.netProfit)}</b></div>` : ''}
      <div class="modal-error">${this.error}</div>
      <div class="modal-note">${this.notice}</div>
      <div class="modal-actions">
        <button class="btn primary" data-action="restart">再来一晚</button>
      </div>
    `;
  }
}

/** 带符号金额：-¥24 / +¥12 */
export function signedMoney(amount: number): string {
  return `${amount >= 0 ? '+' : '-'}¥${Math.abs(amount)}`;
}

/** 22:10 开局；time 为游戏内经过的分钟数 */
export function formatClock(time: number): string {
  const total = 22 * 60 + 10 + Math.max(0, Math.floor(time));
  const day = 24 * 60;
  const m = ((total % day) + day) % day;
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

import { pixelAudio } from '../engine/audio';
import { applySettings, el, type Settings } from './controls';

export type MenuItemId = 'continue' | 'start' | 'settings' | 'quit';

export interface MenuItemView {
  id: MenuItemId;
  label: string;
  sublabel?: string;
  disabled: boolean;
}

export interface MenuModel {
  items: MenuItemView[];
  selectedIndex: number;
  hasSave: boolean;
}

export function createMenuModel(hasSave: boolean, saveSummary?: string): MenuModel {
  const items: MenuItemView[] = [
    {
      id: 'continue',
      label: '继续游戏',
      sublabel: hasSave ? saveSummary : '暂无存档',
      disabled: !hasSave,
    },
    {
      id: 'start',
      label: '开始游戏',
      sublabel: hasSave ? '覆盖当前自动存档' : '踏入东桥街',
      disabled: false,
    },
    {
      id: 'settings',
      label: '设置',
      disabled: false,
    },
    {
      id: 'quit',
      label: '退出游戏',
      disabled: false,
    },
  ];

  const defaultIndex = hasSave ? 0 : 1;
  return {
    items,
    selectedIndex: defaultIndex,
    hasSave,
  };
}

export function getSelectableMenuItems(model: MenuModel): MenuItemView[] {
  return model.items.filter((item) => !item.disabled);
}

export function moveMenuSelection(model: MenuModel, delta: 1 | -1): number {
  const len = model.items.length;
  if (len === 0) return 0;
  let idx = model.selectedIndex;
  for (let step = 0; step < len; step++) {
    idx = (idx + delta + len) % len;
    if (!model.items[idx].disabled) {
      return idx;
    }
  }
  return model.selectedIndex;
}

export interface StreetMainMenuOptions {
  root: HTMLElement;
  hasSave: boolean;
  saveSummary?: string;
  settings: Settings;
  onContinue: () => void;
  onStart: () => void;
  onSettingsChange?: (settings: Settings) => void;
}

export class StreetMainMenu {
  private readonly root: HTMLElement;
  private readonly container: HTMLDivElement;
  private readonly rail: HTMLDivElement;
  private readonly model: MenuModel;
  private readonly settings: Settings;
  private readonly opts: StreetMainMenuOptions;
  private view: 'main' | 'settings' = 'main';
  private feedbackText = '';
  private destroyed = false;
  private readonly onKeyDown: (e: KeyboardEvent) => void;

  constructor(opts: StreetMainMenuOptions) {
    this.root = opts.root;
    this.opts = opts;
    this.settings = opts.settings;
    this.model = createMenuModel(opts.hasSave, opts.saveSummary);

    this.container = el('div', 'dq-main-menu');
    this.rail = el('div', 'dq-menu-rail');
    this.container.append(this.rail);
    this.root.replaceChildren(this.container);

    this.onKeyDown = (e: KeyboardEvent) => this.handleKeyDown(e);
    window.addEventListener('keydown', this.onKeyDown);

    this.render();
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    window.removeEventListener('keydown', this.onKeyDown);
    this.container.remove();
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.destroyed || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();

    if (this.view === 'settings') {
      if (key === 'escape') {
        e.preventDefault();
        this.view = 'main';
        pixelAudio.play('button');
        this.render();
      }
      return;
    }

    if (key === 'arrowup' || key === 'w') {
      e.preventDefault();
      const next = moveMenuSelection(this.model, -1);
      if (next !== this.model.selectedIndex) {
        this.model.selectedIndex = next;
        pixelAudio.play('menu_hover');
        this.render();
      }
      return;
    }

    if (key === 'arrowdown' || key === 's') {
      e.preventDefault();
      const next = moveMenuSelection(this.model, 1);
      if (next !== this.model.selectedIndex) {
        this.model.selectedIndex = next;
        pixelAudio.play('menu_hover');
        this.render();
      }
      return;
    }

    if (key === 'enter' || key === ' ') {
      e.preventDefault();
      const selected = this.model.items[this.model.selectedIndex];
      if (selected && !selected.disabled) {
        this.activate(selected.id);
      }
    }
  }

  private activate(id: MenuItemId): void {
    pixelAudio.play('menu_confirm');
    if (id === 'continue') {
      if (!this.model.hasSave) return;
      this.opts.onContinue();
      return;
    }
    if (id === 'start') {
      this.opts.onStart();
      return;
    }
    if (id === 'settings') {
      this.view = 'settings';
      this.feedbackText = '';
      this.render();
      return;
    }
    if (id === 'quit') {
      if (typeof window !== 'undefined' && window.desktopApi?.quitApp) {
        void window.desktopApi.quitApp();
        return;
      }
      try {
        window.close();
      } catch {
        // ignore browser restriction
      }
      this.feedbackText = '浏览器标签页无法自动关闭，请直接关闭此窗口。';
      this.render();
    }
  }

  private renderTitle(): HTMLDivElement {
    const group = el('div', 'dq-menu-title-group');
    group.append(
      el('div', 'dq-menu-kicker', 'DONGQIAO STREET · 东桥街'),
      el('h1', 'dq-menu-title', '搞钱人生'),
      el('div', 'dq-menu-rule'),
    );
    return group;
  }

  private renderMainList(): HTMLDivElement {
    const list = el('div', 'dq-menu-list');
    list.setAttribute('role', 'menu');

    this.model.items.forEach((item, idx) => {
      const selected = idx === this.model.selectedIndex && !item.disabled;
      const btn = el('button', `dq-menu-item${selected ? ' selected' : ''}`);
      btn.type = 'button';
      btn.disabled = item.disabled;
      btn.dataset.menuId = item.id;
      btn.setAttribute('role', 'menuitem');
      btn.setAttribute('aria-current', selected ? 'true' : 'false');
      btn.textContent = item.label;

      if (item.sublabel) {
        btn.append(el('span', 'dq-menu-sub', item.sublabel));
      }

      btn.addEventListener('mouseenter', () => {
        if (item.disabled || this.model.selectedIndex === idx) return;
        this.model.selectedIndex = idx;
        pixelAudio.play('menu_hover');
        this.render();
      });

      btn.addEventListener('focus', () => {
        if (item.disabled || this.model.selectedIndex === idx) return;
        this.model.selectedIndex = idx;
        this.render();
      });

      btn.addEventListener('click', () => {
        if (item.disabled) return;
        this.model.selectedIndex = idx;
        this.activate(item.id);
      });

      list.append(btn);
    });

    return list;
  }

  private renderSettingsPanel(): HTMLDivElement {
    const wrap = el('div', 'dq-menu-settings');
    wrap.append(el('div', 'dq-menu-settings-head', '音频设置'));

    const channels = [
      { key: 'music', muteKey: 'musicMuted', label: '背景音乐' },
      { key: 'effects', muteKey: 'effectsMuted', label: '交互音效' },
      { key: 'ambient', muteKey: 'ambientMuted', label: '环境氛围' },
    ] as const;

    const persist = () => {
      applySettings(this.root, this.settings);
      this.opts.onSettingsChange?.(this.settings);
    };

    for (const ch of channels) {
      const row = el('div', 'dq-menu-audio-row');
      const top = el('div', 'dq-menu-audio-top');
      const valueEl = el('span', '');
      const refreshLabel = () => {
        valueEl.textContent = this.settings[ch.muteKey] ? '已静音' : `${this.settings[ch.key]}%`;
      };
      refreshLabel();
      top.append(el('span', '', ch.label), valueEl);

      const controls = el('div', 'dq-menu-audio-controls');
      const slider = el('input', 'dq-menu-slider');
      slider.type = 'range';
      slider.min = '0';
      slider.max = '100';
      slider.step = '5';
      slider.value = String(this.settings[ch.key]);
      slider.dataset.audioSlider = ch.key;
      slider.setAttribute('aria-label', ch.label);
      slider.addEventListener('input', () => {
        this.settings[ch.key] = Number(slider.value);
        if (this.settings[ch.key] > 0 && this.settings[ch.muteKey]) {
          this.settings[ch.muteKey] = false;
          muteBtn.classList.remove('muted');
          muteBtn.textContent = '静音';
        }
        refreshLabel();
        persist();
      });

      const muteBtn = el('button', `dq-menu-mute-btn${this.settings[ch.muteKey] ? ' muted' : ''}`);
      muteBtn.type = 'button';
      muteBtn.dataset.audioMute = ch.key;
      muteBtn.textContent = this.settings[ch.muteKey] ? '恢复' : '静音';
      muteBtn.addEventListener('click', () => {
        this.settings[ch.muteKey] = !this.settings[ch.muteKey];
        muteBtn.classList.toggle('muted', this.settings[ch.muteKey]);
        muteBtn.textContent = this.settings[ch.muteKey] ? '恢复' : '静音';
        refreshLabel();
        persist();
        pixelAudio.play('button');
      });

      controls.append(slider, muteBtn);
      row.append(top, controls);
      wrap.append(row);
    }

    wrap.append(
      el(
        'div',
        'dq-menu-note',
        '调节即时生效，自动保存在本地设置与游戏存档中。当前背景音乐为程序合成占位循环。',
      ),
    );

    const backBtn = el('button', 'dq-menu-item selected', '返回菜单');
    backBtn.type = 'button';
    backBtn.addEventListener('click', () => {
      this.view = 'main';
      pixelAudio.play('button');
      this.render();
    });
    wrap.append(backBtn);

    return wrap;
  }

  private render(): void {
    if (this.destroyed) return;
    this.rail.replaceChildren(
      this.renderTitle(),
      this.view === 'main' ? this.renderMainList() : this.renderSettingsPanel(),
    );
    if (this.feedbackText) {
      this.rail.append(el('div', 'dq-menu-feedback', this.feedbackText));
    }
    this.rail.append(
      el(
        'div',
        'dq-menu-footer',
        this.view === 'main' ? '↑ / ↓ 选择 · Enter 确认 · 鼠标悬停点击' : 'Esc 返回主菜单',
      ),
    );
  }
}

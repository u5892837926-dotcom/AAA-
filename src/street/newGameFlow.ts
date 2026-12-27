import type { GameConfigBundle } from '../types/game';
import { pixelAudio } from '../engine/audio';
import type { StreetNewGameSetup } from '../engine/streetSession';
import { el } from './controls';
import {
  CONFIRM_COPY,
  DEFAULT_NAMES,
  NAME_COPY,
  OPENING_CAPTION_DELAY_MS,
  OPENING_SHOTS,
  OPENING_SKIP_DELAY_MS,
  OPENING_SKIP_LABEL,
  OPENING_TOTAL_MS,
  ORIGIN_COPY,
  TALENT_COPY,
  validatePlayerName,
  type OpeningShot,
} from './introStory';

export interface NewGameFlowOptions {
  config: GameConfigBundle;
  /** 跳过开场 8 镜（?skipIntro 等调试入口）直接进入取名 */
  skipOpening?: boolean;
}

type FlowStep = 'opening' | 'name' | 'origin' | 'talent' | 'confirm';
const STEP_ORDER: FlowStep[] = ['name', 'origin', 'talent', 'confirm'];

const STROKE = 'fill="none" stroke="#f2ecdc" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"';

/** 黑底白描静帧：每镜一张极简线稿 */
const SHOT_ART: Record<OpeningShot['id'], string> = {
  depart: `<svg viewBox="0 0 320 180" ${STROKE}>
    <path d="M0 132 Q60 104 120 128 T240 122 T320 134"/>
    <path d="M150 180 L166 132 M196 180 L176 132"/>
    <path d="M176 132 L170 62 M162 62 H186 M162 62 Q170 52 186 62"/>
    <ellipse cx="176" cy="150" rx="34" ry="5" stroke-opacity=".45"/>
    <path d="M168 132 L128 176" stroke-opacity=".8"/>
    <path d="M150 96 Q110 82 78 100 L76 150 Q110 162 150 150 Z" stroke-opacity=".75"/>
    <path d="M196 132 L226 176" stroke-opacity=".8"/>
    <path d="M214 94 Q252 80 284 98 L286 148 Q252 160 214 148 Z" stroke-opacity=".55"/>
    <circle cx="286" cy="114" r="3" fill="#d9534a" stroke="none"/><circle cx="286" cy="126" r="3" fill="#d9534a" stroke="none"/>
    <path d="M296 118 Q306 112 316 116" stroke-opacity=".5"/>
  </svg>`,
  arrive: `<svg viewBox="0 0 320 180" ${STROKE}>
    <path d="M0 150 H320" stroke-opacity=".6"/>
    <rect x="176" y="86" width="104" height="48" rx="6"/>
    <path d="M184 96 H214 V114 H184 Z M222 96 H252 V114 H222 Z M262 96 H272 V114 H262 Z"/>
    <circle cx="198" cy="138" r="7"/><circle cx="260" cy="138" r="7"/>
    <path d="M280 120 Q300 118 314 128 M284 130 Q300 130 310 138" stroke-opacity=".55"/>
    <path d="M70 150 V60 H96 V150 M64 60 H102 M72 78 H94 M72 92 H94" />
    <text x="83" y="74" text-anchor="middle" font-size="10" fill="#f2ecdc" stroke="none">东桥</text>
    <path d="M112 150 V104 M104 104 H120 M112 104 L112 150" stroke-opacity=".85"/>
    <rect x="124" y="128" width="30" height="22" rx="2" stroke-opacity=".85"/>
    <path d="M124 136 H154 M128 128 V124 H150 V128" stroke-opacity=".85"/>
    <rect x="40" y="112" width="40" height="24" rx="2" stroke-opacity=".7"/>
    <path d="M46 118 H74 M46 124 H64 M46 130 H70" stroke-opacity=".5"/>
  </svg>`,
  pockets: `<svg viewBox="0 0 320 180" ${STROKE}>
    <path d="M120 52 Q128 96 160 112 Q192 96 200 52" />
    <path d="M112 54 L126 50 L124 84 L112 80 Z M208 54 L194 50 L196 84 L208 80 Z" stroke-opacity=".7"/>
    <circle cx="150" cy="118" r="7"/><circle cx="168" cy="124" r="6"/><circle cx="158" cy="134" r="5"/><circle cx="176" cy="112" r="5"/>
    <path d="M146 114 L152 118 M170 120 L166 126" stroke-opacity=".5"/>
    <path d="M52 40 Q96 70 90 132 Q86 160 60 172 M268 40 Q224 70 230 132 Q234 160 260 172" stroke-opacity=".45"/>
    <path d="M0 160 Q80 150 160 160 T320 158" stroke-opacity=".4"/>
    <path d="M226 58 L232 50 L238 58 M232 50 V66" stroke-opacity=".6"/>
  </svg>`,
  florist: `<svg viewBox="0 0 320 180" ${STROKE}>
    <rect x="60" y="40" width="130" height="110" stroke-opacity=".8"/>
    <path d="M60 40 H190 V76 H60 Z" fill="#f2ecdc" fill-opacity=".08"/>
    <path d="M60 76 H190 M60 84 H190 M60 92 H190 M60 100 H190 M60 108 H190 M60 116 H190 M60 124 H190 M60 132 H190 M60 140 H190" stroke-opacity=".35"/>
    <rect x="76" y="96" width="22" height="22" rx="2"/>
    <path d="M80 96 L84 70 L92 70 L96 96 M82 70 L78 56 M90 70 L96 54 M86 70 V50" stroke-opacity=".85"/>
    <circle cx="78" cy="54" r="4"/><circle cx="96" cy="52" r="4"/><circle cx="86" cy="48" r="4"/>
    <path d="M104 100 L120 100 L116 118 H108 Z"/>
    <path d="M214 150 V108 Q214 96 226 96 Q238 96 238 108 V150" />
    <circle cx="226" cy="84" r="9"/>
    <path d="M238 100 Q248 94 254 104" stroke-opacity=".8"/>
    <path d="M196 150 H270" />
    <circle cx="150" cy="160" r="2" fill="#f2ecdc" stroke="none"/><circle cx="164" cy="166" r="1.6" fill="#f2ecdc" stroke="none"/>
  </svg>`,
  cafe: `<svg viewBox="0 0 320 180" ${STROKE}>
    <rect x="52" y="34" width="130" height="104" rx="3"/>
    <rect x="64" y="46" width="106" height="80" rx="2" stroke-opacity=".8" fill="#ffcb58" fill-opacity=".12"/>
    <path d="M64 126 H170" stroke-opacity=".6"/>
    <path d="M92 126 V104 H126 V126 M100 104 V92 H118 V104" stroke-opacity=".85"/>
    <path d="M134 100 H146 V112 Q140 118 134 112 Z M146 104 Q152 104 152 108 Q152 112 146 112" stroke-opacity=".85"/>
    <path d="M138 94 Q134 88 138 82 M143 94 Q139 88 143 82" stroke-opacity=".7"/>
    <path d="M82 140 Q108 132 134 140" stroke-opacity=".5"/>
    <rect x="212" y="92" width="52" height="14" rx="2"/>
    <path d="M238 92 V80 M230 80 H246 M226 80 V70 H250 V80" />
    <path d="M212 150 H286 M222 150 V132 H276 V150" stroke-opacity=".7"/>
    <path d="M212 60 Q232 50 252 60 T292 60" stroke-opacity=".4"/>
  </svg>`,
  night_stall: `<svg viewBox="0 0 320 180" ${STROKE}>
    <path d="M0 152 H320" stroke-opacity=".6"/>
    <path d="M64 152 V54 M52 54 H76 M52 54 Q64 44 76 54" />
    <circle cx="64" cy="62" r="4" fill="#ffcb58" stroke="none"/>
    <path d="M64 70 L150 96 L150 142 L64 120 Z" stroke-opacity=".18" fill="#ffcb58" fill-opacity=".06"/>
    <rect x="150" y="104" width="104" height="34" rx="3"/>
    <circle cx="170" cy="146" r="8"/><circle cx="236" cy="146" r="8"/>
    <path d="M162 104 V92 H186 V104 M196 104 V94 H222 V104" stroke-opacity=".85"/>
    <path d="M160 84 Q166 74 172 84 M176 82 Q182 72 188 82 M164 70 Q172 58 180 70" stroke-opacity=".7"/>
    <path d="M236 104 L262 74 M240 100 L266 70 M244 104 L270 78" stroke-opacity=".85"/>
    <path d="M270 104 Q282 86 296 104" stroke-opacity=".6"/>
    <path d="M284 150 V128 Q284 120 292 120 Q300 120 300 128 V150" stroke-opacity=".8"/>
    <circle cx="292" cy="112" r="6" stroke-opacity=".8"/>
    <path d="M306 104 L312 96 M308 100 L314 104" stroke-opacity=".6"/>
  </svg>`,
  liu: `<svg viewBox="0 0 320 180" ${STROKE}>
    <path d="M0 152 H320" stroke-opacity=".6"/>
    <rect x="64" y="52" width="112" height="100" />
    <path d="M56 52 H184 L176 38 H64 Z" stroke-opacity=".8"/>
    <rect x="80" y="70" width="46" height="30" stroke-opacity=".85"/>
    <circle cx="103" cy="85" r="10"/><path d="M103 85 V78 M103 85 L110 88" stroke-opacity=".8"/>
    <path d="M140 70 H160 V140 H140 Z" stroke-opacity=".6"/>
    <path d="M186 152 V104 Q186 92 198 92 Q210 92 210 104 V152"/>
    <circle cx="198" cy="80" r="9"/>
    <path d="M210 108 H222 V118 H210 M222 110 Q228 110 228 114 Q228 118 222 118" stroke-opacity=".85"/>
    <path d="M214 104 Q210 98 214 92" stroke-opacity=".55"/>
    <path d="M188 124 H208 M188 130 H208" stroke-opacity=".45"/>
    <path d="M230 152 V96 H262 V152 M238 96 V88 H254 V96" stroke-opacity=".7"/>
  </svg>`,
  landing: '',
};

/**
 * 新游戏流程：黑屏 8 镜（可跳过）→ 取名 → 出身 → 天赋（2 正 1 负）→ 确认。
 * 挂到 document.body 上，z-index 高于街景与主菜单；结束后自行清理。
 */
export function runNewGameFlow(opts: NewGameFlowOptions): Promise<StreetNewGameSetup | null> {
  const { config } = opts;
  const positives = config.talents.filter((t) => t.polarity === 'positive');
  const negatives = config.talents.filter((t) => t.polarity === 'negative');

  const state: {
    step: FlowStep;
    playerName: string;
    originId?: string;
    positiveIds: string[];
    negativeId?: string;
  } = {
    step: opts.skipOpening ? 'name' : 'opening',
    playerName: '',
    positiveIds: [],
  };

  const container = el('div', 'dq-intro');
  container.setAttribute('role', 'dialog');
  container.setAttribute('aria-modal', 'true');
  container.setAttribute('aria-label', '新游戏开场');
  document.body.append(container);

  const timers: number[] = [];
  let settled = false;
  let resolveFlow: (v: StreetNewGameSetup | null) => void = () => {};
  const promise = new Promise<StreetNewGameSetup | null>((resolve) => {
    resolveFlow = resolve;
  });

  const clearTimers = () => {
    while (timers.length) window.clearTimeout(timers.pop()!);
  };

  const finish = (setup: StreetNewGameSetup | null) => {
    if (settled) return;
    settled = true;
    clearTimers();
    window.removeEventListener('keydown', onKeyDown);
    container.remove();
    resolveFlow(setup);
  };

  const clickSound = () => {
    try {
      pixelAudio.play('button');
    } catch {
      // 音频未解锁时忽略
    }
  };

  const goto = (step: FlowStep) => {
    state.step = step;
    render();
  };

  const back = () => {
    const idx = STEP_ORDER.indexOf(state.step as Exclude<FlowStep, 'opening'>);
    if (idx <= 0) return;
    goto(STEP_ORDER[idx - 1]);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (settled) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (state.step === 'opening') skipOpening();
      else back();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  /* ------------------------------ 开场 8 镜 ------------------------------ */

  const skipOpening = () => {
    if (state.step !== 'opening') return;
    clickSound();
    clearTimers();
    goto('name');
  };

  const renderOpening = () => {
    container.replaceChildren();
    const stage = el('div', 'dq-intro-stage');
    const art = el('div', 'dq-intro-art');
    const narration = el('p', 'dq-intro-narration');
    narration.setAttribute('aria-live', 'polite');
    const caption = el('p', 'dq-intro-caption');
    stage.append(art, narration, caption);
    const progress = el('div', 'dq-intro-progress');
    for (let i = 0; i < OPENING_SHOTS.length; i++) progress.append(el('i', 'dq-intro-dot'));
    const skip = el('button', 'dq-intro-skip dq-intro-skip-hidden', OPENING_SKIP_LABEL);
    skip.type = 'button';
    skip.addEventListener('click', skipOpening);
    container.append(stage, progress, skip);

    const dots = Array.from(progress.children) as HTMLElement[];
    const showShot = (shot: OpeningShot) => {
      dots.forEach((d, i) => d.classList.toggle('on', i <= shot.index - 1));
      art.innerHTML = SHOT_ART[shot.id];
      art.dataset.shot = shot.id;
      stage.dataset.shot = shot.id;
      narration.textContent = shot.narration;
      narration.style.animationDelay = `${shot.narrationAtMs}ms`;
      narration.style.animation = 'none';
      void narration.offsetWidth;
      narration.style.animation = '';
      narration.classList.toggle('dq-intro-caption-only', !shot.narration);
      if (shot.caption) {
        caption.textContent = shot.caption;
        caption.style.animationDelay = `${OPENING_CAPTION_DELAY_MS}ms`;
        caption.classList.add('show');
      } else {
        caption.classList.remove('show');
        caption.textContent = '';
      }
    };

    for (const shot of OPENING_SHOTS) {
      timers.push(window.setTimeout(() => showShot(shot), shot.fromMs));
    }
    timers.push(window.setTimeout(() => goto('name'), OPENING_TOTAL_MS));
    timers.push(
      window.setTimeout(() => skip.classList.remove('dq-intro-skip-hidden'), OPENING_SKIP_DELAY_MS),
    );
    showShot(OPENING_SHOTS[0]);
  };

  /* ------------------------------ 取名 ------------------------------ */

  const renderName = () => {
    container.replaceChildren();
    const panel = el('div', 'dq-intro-panel');
    const kicker = el('div', 'dq-intro-kicker', '第一步 · 名字');
    const prompt = el('h2', 'dq-intro-prompt', NAME_COPY.prompt);
    const input = el('input', 'dq-intro-input');
    input.type = 'text';
    input.placeholder = NAME_COPY.placeholder;
    input.maxLength = 16;
    input.value = state.playerName;
    input.setAttribute('aria-label', '你的名字');
    const hint = el('div', 'dq-intro-hint', NAME_COPY.defaultHint);
    const setHint = (text: string, bad = false) => {
      hint.textContent = text;
      hint.classList.toggle('bad', bad);
    };
    input.addEventListener('input', () => {
      state.playerName = input.value;
      setHint(NAME_COPY.defaultHint);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitName();
      }
    });

    const defaults = el('div', 'dq-intro-defaults');
    defaults.append(el('div', 'dq-intro-sub', NAME_COPY.defaultHint));
    const chips = el('div', 'dq-intro-chips');
    for (const opt of DEFAULT_NAMES) {
      const chip = el('button', 'dq-intro-chip');
      chip.type = 'button';
      chip.append(el('strong', '', opt.name), el('span', '', opt.reason));
      chip.addEventListener('click', () => {
        clickSound();
        state.playerName = opt.name;
        input.value = opt.name;
        setHint(`就叫「${opt.name}」。`);
      });
      chips.append(chip);
    }
    defaults.append(chips);

    const submitName = () => {
      const check = validatePlayerName(input.value);
      if (!check.ok) {
        setHint(check.error ?? NAME_COPY.emptyHint, true);
        input.focus();
        return;
      }
      clickSound();
      state.playerName = check.name;
      goto('origin');
    };

    const actions = el('div', 'dq-intro-actions');
    const next = el('button', 'dq-primary-btn', CONFIRM_COPY.nextButton);
    next.type = 'button';
    next.addEventListener('click', submitName);
    actions.append(next);

    panel.append(kicker, prompt, input, hint, defaults, actions);
    container.append(panel);
    input.focus();
  };

  /* ------------------------------ 出身 ------------------------------ */

  const renderOrigin = () => {
    container.replaceChildren();
    const panel = el('div', 'dq-intro-panel dq-intro-panel-wide');
    panel.append(
      el('div', 'dq-intro-kicker', '第二步 · 出身'),
      el('h2', 'dq-intro-prompt', ORIGIN_COPY.prompt),
    );
    const grid = el('div', 'dq-intro-grid');
    const preview = el('div', 'dq-intro-preview');
    const refreshPreview = () => {
      const origin = config.origins.find((o) => o.id === state.originId);
      preview.replaceChildren();
      if (!origin) {
        preview.append(el('span', 'dq-intro-sub', ORIGIN_COPY.previewHint));
        return;
      }
      const loc = config.locations.find((l) => l.id === origin.startLocationId);
      preview.append(
        el('strong', '', `起点：${loc?.name ?? origin.startLocationId ?? '东桥街'}`),
        el('span', '', ORIGIN_COPY.previewHint),
      );
    };
    for (const origin of config.origins) {
      const card = el('button', 'dq-intro-card');
      card.type = 'button';
      card.dataset.originId = origin.id;
      card.classList.toggle('selected', state.originId === origin.id);
      card.append(
        el('strong', '', origin.name),
        el('span', 'dq-intro-card-sub', origin.subtitle ?? ''),
        el('span', 'dq-intro-card-desc', origin.description ?? ''),
        el('span', 'dq-intro-card-meta', `起步现金 ¥${origin.startingCash.toLocaleString('zh-CN')}`),
      );
      card.addEventListener('click', () => {
        clickSound();
        state.originId = origin.id;
        for (const c of Array.from(grid.children)) c.classList.toggle('selected', c === card);
        refreshPreview();
        next.disabled = false;
      });
      grid.append(card);
    }
    refreshPreview();

    const actions = el('div', 'dq-intro-actions');
    const backBtn = el('button', 'dq-outline', '上一步');
    backBtn.type = 'button';
    backBtn.addEventListener('click', () => {
      clickSound();
      back();
    });
    const randomHint = el('span', 'dq-intro-sub', ORIGIN_COPY.randomHint);
    const randomBtn = el('button', 'dq-outline', CONFIRM_COPY.randomButton);
    randomBtn.type = 'button';
    randomBtn.addEventListener('click', () => {
      clickSound();
      const pick = config.origins[Math.floor(Math.random() * config.origins.length)];
      state.originId = pick.id;
      for (const c of Array.from(grid.children))
        c.classList.toggle('selected', (c as HTMLElement).dataset.originId === pick.id);
      refreshPreview();
      next.disabled = false;
    });
    const next = el('button', 'dq-primary-btn', CONFIRM_COPY.nextButton);
    next.type = 'button';
    next.disabled = !state.originId;
    next.addEventListener('click', () => {
      if (!state.originId) return;
      clickSound();
      goto('talent');
    });
    actions.append(backBtn, randomHint, randomBtn, next);

    panel.append(grid, preview, actions);
    container.append(panel);
  };

  /* ------------------------------ 天赋（2 正 1 负） ------------------------------ */

  const renderTalent = () => {
    container.replaceChildren();
    const panel = el('div', 'dq-intro-panel dq-intro-panel-wide');
    panel.append(
      el('div', 'dq-intro-kicker', '第三步 · 天赋'),
      el('h2', 'dq-intro-prompt', TALENT_COPY.prompt),
    );

    const positiveGrid = el('div', 'dq-intro-grid dq-intro-grid-talent');
    const negativeGrid = el('div', 'dq-intro-grid dq-intro-grid-talent');
    const counter = el('div', 'dq-intro-counter');
    const next = el('button', 'dq-primary-btn', CONFIRM_COPY.nextButton);
    next.type = 'button';

    const refresh = () => {
      for (const c of Array.from(positiveGrid.children)) {
        const id = (c as HTMLElement).dataset.talentId!;
        c.classList.toggle('selected', state.positiveIds.includes(id));
        (c as HTMLButtonElement).disabled =
          !state.positiveIds.includes(id) && state.positiveIds.length >= 2;
      }
      for (const c of Array.from(negativeGrid.children))
        c.classList.toggle('selected', (c as HTMLElement).dataset.talentId === state.negativeId);
      counter.textContent = `长处 ${state.positiveIds.length} / 2 · 短板 ${state.negativeId ? 1 : 0} / 1`;
      next.disabled = state.positiveIds.length !== 2 || !state.negativeId;
    };

    for (const t of positives) {
      const card = el('button', 'dq-intro-card dq-intro-card-compact');
      card.type = 'button';
      card.dataset.talentId = t.id;
      card.append(el('strong', '', t.name), el('span', 'dq-intro-card-desc', t.description ?? ''));
      card.addEventListener('click', () => {
        clickSound();
        if (state.positiveIds.includes(t.id))
          state.positiveIds = state.positiveIds.filter((x) => x !== t.id);
        else if (state.positiveIds.length < 2) state.positiveIds = [...state.positiveIds, t.id];
        refresh();
      });
      positiveGrid.append(card);
    }
    for (const t of negatives) {
      const card = el('button', 'dq-intro-card dq-intro-card-compact dq-intro-card-flaw');
      card.type = 'button';
      card.dataset.talentId = t.id;
      card.append(el('strong', '', t.name), el('span', 'dq-intro-card-desc', t.description ?? ''));
      card.addEventListener('click', () => {
        clickSound();
        state.negativeId = state.negativeId === t.id ? undefined : t.id;
        refresh();
      });
      negativeGrid.append(card);
    }

    const actions = el('div', 'dq-intro-actions');
    const backBtn = el('button', 'dq-outline', '上一步');
    backBtn.type = 'button';
    backBtn.addEventListener('click', () => {
      clickSound();
      back();
    });
    const randomBtn = el('button', 'dq-outline', CONFIRM_COPY.randomButton);
    randomBtn.type = 'button';
    randomBtn.addEventListener('click', () => {
      clickSound();
      const shuffled = [...positives].sort(() => Math.random() - 0.5).slice(0, 2);
      state.positiveIds = shuffled.map((t) => t.id);
      state.negativeId = negatives[Math.floor(Math.random() * negatives.length)]?.id;
      refresh();
    });
    next.addEventListener('click', () => {
      if (next.disabled) return;
      clickSound();
      goto('confirm');
    });
    actions.append(backBtn, randomBtn, next);

    panel.append(
      el('div', 'dq-intro-sub', TALENT_COPY.positiveSection),
      positiveGrid,
      el('div', 'dq-intro-sub', TALENT_COPY.flawHint),
      negativeGrid,
      counter,
      actions,
    );
    refresh();
    container.append(panel);
  };

  /* ------------------------------ 确认 ------------------------------ */

  const renderConfirm = () => {
    container.replaceChildren();
    const panel = el('div', 'dq-intro-panel');
    const origin = config.origins.find((o) => o.id === state.originId);
    const posNames = state.positiveIds
      .map((id) => config.talents.find((t) => t.id === id)?.name)
      .filter(Boolean);
    const negName = config.talents.find((t) => t.id === state.negativeId)?.name;
    const row = (label: string, value: string) => {
      const r = el('div', 'dq-intro-row');
      r.append(el('span', '', label), el('strong', '', value));
      return r;
    };
    panel.append(
      el('div', 'dq-intro-kicker', '第四步 · 确认'),
      el('h2', 'dq-intro-prompt', CONFIRM_COPY.prompt),
      row('名字', state.playerName),
      row('出身', origin ? `${origin.name} · ${origin.subtitle ?? ''}` : '—'),
      row('长处', posNames.join('、') || '—'),
      row('短板', negName ?? '—'),
      row('起步现金', origin ? `¥${origin.startingCash.toLocaleString('zh-CN')}` : '—'),
    );
    const actions = el('div', 'dq-intro-actions');
    const backBtn = el('button', 'dq-outline', CONFIRM_COPY.backButton);
    backBtn.type = 'button';
    backBtn.addEventListener('click', () => {
      clickSound();
      back();
    });
    const startBtn = el('button', 'dq-primary-btn', CONFIRM_COPY.confirmButton);
    startBtn.type = 'button';
    startBtn.addEventListener('click', () => {
      clickSound();
      finish({
        playerName: state.playerName,
        originId: state.originId,
        talentIds: [...state.positiveIds, ...(state.negativeId ? [state.negativeId] : [])],
        difficulty: 'normal',
      });
    });
    actions.append(backBtn, startBtn);
    panel.append(actions);
    container.append(panel);
    startBtn.focus();
  };

  const render = () => {
    if (state.step === 'opening') renderOpening();
    else if (state.step === 'name') renderName();
    else if (state.step === 'origin') renderOrigin();
    else if (state.step === 'talent') renderTalent();
    else renderConfirm();
  };

  render();
  return promise;
}

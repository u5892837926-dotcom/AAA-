import { openingArt } from './openingArt';
import type { Foley } from '../engine/openingSound';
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

const cues: Partial<Record<OpeningShot['id'], Foley>> = {
  arrive: 'station', florist: 'shutter', cafe: 'grinder', night_stall: 'fryer', liu: 'platform',
};

// Camera keys use percentages so cropping is independent of device density.
const moves: Record<OpeningShot['id'], [number, number, number]> = {
  depart: [2, -2, 1.12], arrive: [-3, 3, 1.08], pockets: [0, -1, 1.16],
  florist: [2, -2, 1.09], cafe: [-2, 1, 1.12], night_stall: [3, -3, 1.09],
  liu: [-1, 2, 1.13], landing: [0, 0, 1],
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

  const container = el('dialog', 'dq-intro');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches || !!document.querySelector('#street-ui.reduce');
  container.classList.toggle('still', reduced);
  container.setAttribute('role', 'dialog');
  container.setAttribute('aria-modal', 'true');
  container.setAttribute('aria-label', '新游戏开场');
  document.body.append(container);
  container.addEventListener('cancel', e => e.preventDefault());
  container.showModal();
  let skippable = false;
  let stopCue: (() => void) | undefined;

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
    stopCue?.();
    container.close();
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
    if (state.step === 'opening') {
      stopCue?.();
      stopCue = undefined;
      clearTimers();
    } else pixelAudio.play('page');
    container.classList.toggle('reverse', STEP_ORDER.indexOf(step) < STEP_ORDER.indexOf(state.step));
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
    e.stopPropagation();
    if (e.key === 'Escape' && !e.repeat) {
      e.preventDefault();
      if (state.step === 'opening') skipOpening();
      else back();
    }
  };
  container.addEventListener('keydown', onKeyDown);

  /* ------------------------------ 开场 8 镜 ------------------------------ */

  const skipOpening = () => {
    if (!skippable || state.step !== 'opening') return;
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
    skip.disabled = true;
    skip.addEventListener('click', skipOpening);
    container.append(stage, progress, skip);

    const dots = Array.from(progress.children) as HTMLElement[];
    const showShot = (shot: OpeningShot) => {
      dots.forEach((d, i) => d.classList.toggle('on', i <= shot.index - 1));
      stopCue?.();
      const cue = cues[shot.id];
      stopCue = cue ? pixelAudio.openingSound(cue) : undefined;
      art.innerHTML = openingArt(shot.id);
      art.setAttribute('role','img');
      art.setAttribute('aria-label',shot.scene);
      const duration = shot.toMs - shot.fromMs;
      const [start, end, zoom] = moves[shot.id];
      if (!reduced) art.firstElementChild?.animate([
        {transform: 'translateX(' + start + '%) scale(1.06)'},
        {transform: 'translateX(' + end + '%) scale(' + zoom + ')'},
      ], {duration, fill:'forwards', easing:'linear'});
      if (shot.transition === 'fade') stage.animate([{opacity:1},{opacity:0}],
        {delay:duration-650, duration:650});
      progress.hidden = !!shot.caption;
      skip.hidden = !!shot.caption;
      art.dataset.shot = shot.id;
      stage.dataset.shot = shot.id;
      narration.textContent = shot.narration;
      narration.style.animation = 'none';
      void narration.offsetWidth;
      narration.style.animation = '';
      narration.style.animationDelay = shot.narrationAtMs + 'ms';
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

    for (const shot of OPENING_SHOTS.slice(1)) {
      timers.push(window.setTimeout(() => showShot(shot), shot.fromMs));
    }
    timers.push(window.setTimeout(() => goto('name'), OPENING_TOTAL_MS));
    timers.push(
      window.setTimeout(() => {
        skippable = true;
        skip.disabled = false;
        skip.classList.remove('dq-intro-skip-hidden');
      }, OPENING_SKIP_DELAY_MS),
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
    container.dataset.step = state.step;
    if (state.step === 'opening') renderOpening();
    else if (state.step === 'name') renderName();
    else if (state.step === 'origin') renderOrigin();
    else if (state.step === 'talent') renderTalent();
    else renderConfirm();
  };

  render();
  return promise;
}

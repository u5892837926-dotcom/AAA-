import type { EndingDef, GameConfigBundle, GameState } from '../types/game';
import { getAgeAndQuarter } from '../engine/formatters';
import { pixelAudio } from '../engine/audio';
import { el, button } from './controls';
import './chapters.css';

type ChapterState = Pick<GameState, 'turn' | 'maxTurns' | 'endingId' | 'phase' | 'currentEventId'>;
type Story = Pick<GameConfigBundle, 'events' | 'endings'>;
export const seasons = ['春', '夏', '秋', '冬'] as const;

export function calendarPage(s: Pick<ChapterState, 'turn' | 'maxTurns'>) {
  const { age, quarter } = getAgeAndQuarter(s.turn, s.maxTurns);
  return { age, quarter, season: seasons[quarter - 1] };
}

export function endingLines(ending?: Pick<EndingDef, 'epilogue' | 'subtitle'>) {
  const sentences = ending?.epilogue.match(/[^。！？]+[。！？]?/gu)?.map(s => s.trim()).filter(Boolean) ?? [];
  const last = sentences.pop() || ending?.subtitle || '街灯亮了，这一程走到了尽头。';
  if (ending?.subtitle && ending.subtitle !== last) sentences.unshift(ending.subtitle);
  return { sentences, last };
}

function reducedMotion() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches || !!document.querySelector('#street-ui.reduce');
}

// The outgoing canvas remains visible while the scene changes synchronously underneath.
// A wipe never delays simulation or starts another game loop.
export function paperWipe(source: HTMLCanvasElement | null) {
  if (!source || !source.isConnected || !source.width || !source.height) return;
  const veil = el('div', 'dq-wipe');
  const frame = el('canvas');
  const rect = source.getBoundingClientRect();
  frame.width = source.width;
  frame.height = source.height;
  Object.assign(frame.style, {
    width: rect.width + 'px', height: rect.height + 'px',
    top: rect.top + 'px', left: rect.left + 'px',
  });
  frame.getContext('2d')?.drawImage(source, 0, 0);
  veil.setAttribute('aria-hidden', 'true');
  veil.append(frame);
  const still = reducedMotion();
  if (!still) veil.append(el('div','dq-wipe-paper'));
  document.querySelector('.dq-wipe')?.remove();
  document.body.append(veil);
  veil.animate([{opacity:1},{opacity:1,offset:.32},{opacity:0}],still ? 120 : 620)
    .finished.then(() => veil.remove(), () => veil.remove());
}

type ChapterKind = 'event' | 'season' | 'ending';

// A single advance in the district may roll the calendar AND land on a new event.
export function chapterSequence(prev: ChapterState, next: ChapterState): ChapterKind[] {
  if (prev.phase === 'ended') return [];
  if (next.phase === 'ended') return ['ending'];
  const result: ChapterKind[] = [];
  if (next.turn > prev.turn) result.push('season');
  if (next.phase === 'event' && (prev.phase !== 'event' || next.currentEventId !== prev.currentEventId || next.turn !== prev.turn))
    result.push('event');
  return result;
}

// showModal keeps the underlying HUD, event choices and world keys inaccessible.
// Only the event name card ends on a timer. It cannot choose an outcome.
export function playChapter(kind: ChapterKind, state: ChapterState, story: Story, done: () => void) {
  const stage = el('dialog','dq-chapter chapter-' + kind);
  const still = reducedMotion();
  stage.classList.toggle('still',still);
  stage.oncancel = e => e.preventDefault();
  stage.onkeydown = e => {
    e.stopPropagation();
    if (e.repeat) e.preventDefault();
  };
  const timers: number[] = [];
  const later = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms));
  const track = pixelAudio.getState().track;
  function dispose() {
    for (const timer of timers) clearTimeout(timer);
    if (kind === 'ending') pixelAudio.setTrack(track);
    stage.close();
    stage.remove();
  }
  function finish() {
    if (!stage.open) return;
    dispose();
    done();
  }

  const page = calendarPage(state);
  if (kind === 'season') {
    stage.dataset.season = page.season;
    stage.setAttribute('aria-label', '新季度');
    const leaf = el('article','dq-calendar');
    const binding = el('div','dq-binding','东 桥 街　 /　 季 历');
    const date = el('h2');
    date.append(el('span','',page.age + '岁 '),el('strong','','Q' + page.quarter));
    const mark = el('span','dq-season-mark',page.season);
    const print = el('div','dq-calendar-print');
    print.append(mark, date);
    const flip = el('div','dq-calendar-flip');
    flip.setAttribute('aria-hidden','true');
    const next = button('dq-chapter-next', '翻开新一季　→', finish);
    leaf.append(binding,print,flip,next);
    stage.append(el('div','dq-ribbon'),leaf);
    pixelAudio.play('page');
    later(still ? 0 : 590, () => pixelAudio.play('stamp'));
  } else if (kind === 'event') {
    const title = story.events.find(e => e.id === state.currentEventId)?.title ?? '街头来信';
    stage.setAttribute('aria-label',title);
    const card = el('article','dq-event-card');
    card.append(el('small','',page.age + ' 岁　·　' + page.season + ' 季'), el('h2','',title));
    stage.append(card);
    later(still ? 0 : 270, () => pixelAudio.play('stamp'));
    later(still ? 740 : 1680, finish);
  } else {
    const ending = story.endings.find(e => e.id === state.endingId);
    const { sentences, last } = endingLines(ending);
    const roll = el('article','dq-credits');
    stage.setAttribute('aria-label','结局');
    roll.append(el('small','', '东 桥 街　 /　 终 章'),el('h2','',ending?.title ?? '这一程'));
    pixelAudio.setTrack('menu');
    let delay = still ? 0 : 900;
    for (const sentence of [...sentences, last]) {
      const row = el('p','',sentence);
      row.style.animationDelay = delay + 'ms';
      roll.append(row);
      if (!still) delay += Math.max(1500,Array.from(sentence).length * 90);
    }
    roll.lastElementChild!.classList.add('dq-last-line');
    const next = button('dq-chapter-next','收起字幕　→',finish);
    next.hidden = true;
    roll.append(next);
    stage.append(roll);
    later(Math.max(delay - 1300, 1200), () => pixelAudio.setTrack('none'));
    later(Math.max(delay + 650, 2000), () => {
      next.hidden = false;
      next.focus({preventScroll:true});
    });
  }
  document.body.append(stage);
  stage.showModal();
  return dispose;
}

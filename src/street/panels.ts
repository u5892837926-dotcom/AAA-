import { rollCash } from '../components/settlement';
import type { GameState, GameConfigBundle } from '../types/game';
import { checkChoiceRequirement, getChoiceSuccessRate } from '../engine/eventEngine';
import { getNpcFavorability } from '../engine/npcEngine';
import { formatMoney } from '../engine/formatters';
import { groups, rentArrearsGoal, type Goal } from '../engine/streetGoals';
import { cashRecoveryHint, DONGQIAO_SHOP_PROFILES as shops } from '../engine/streetSession';
import { totals } from '../engine/streetJournal';
import { button, icon, el, dateLabel, signed } from './controls';

function heading(title: string, subtitle: string, close?: () => void) {
  const head = el('div', 'dq-panel-head'),
    copy = el('div');
  copy.append(el('small', '', subtitle), el('h2', '', title));
  head.append(copy);
  if (close) {
    const x = button('dq-icon', '', close);
    x.title = '关闭 (Esc)';
    x.append(icon('close'));
    head.append(x);
  }
  return head;
}
export function taskPanel(
  panel: HTMLElement,
  list: Goal[],
  tab: number,
  pin: string | undefined,
  actions: {
    close: () => void;
    selected?: string;
    choose: (t: Goal) => void;
    mark: (goal: Goal) => void;
    order: (goal: Goal) => void;
  },
) {
  panel.append(heading('任务簿', '东桥街    /    ' + groups[tab], actions.close));
  const columns = el('div', 'quest-columns'),
    left = el('div', 'dq-scroll dq-goals'),
    right = el('div', 'dq-scroll quest-info');
  panel.append(columns);
  columns.append(left, right);
  let active: HTMLElement | undefined;
  function select(t: Goal, row: HTMLElement) {
    panel.querySelector('.dq-panel-head small')!.textContent = '东桥街    /    ' + groups[t.group];
    actions.choose(t);
    right.scrollTop = 0;
    active?.classList.remove('chosen');
    active = row;
    row.classList.add('chosen');
    right.replaceChildren(
      el('small', '', groups[t.group]),
      el('h2', '', t.title),
      el('p', '', t.detail),
      el('h3', '', '当前目标'),
    );
    const line = el('div', 'quest-step', t.next);
    if (!t.steps) line.append(el('b', '', t.progress));
    right.append(line);
    const ratio = t.progress.replaceAll(',', '').match(/(\d+)\s*\/\s*[^\d]*(\d+)/);
    if (ratio && Number(ratio[2])) {
      const bar = el('progress');
      bar.max = Number(ratio[2]);
      bar.value = Number(ratio[1]);
      bar.setAttribute('aria-label', t.title);
      right.append(bar);
    }
    if (!panel.closest('.reduce')) right.animate([{opacity:0,translate:'-10px 0'}, {opacity:1,translate:'0 0'}],260);
    for (const step of t.steps ?? []) right.append(el('div', 'quest-step', '◇　' + step));
    if (t.reward) {
      const reward = el('div', 'reward', t.reward);
      reward.prepend(icon('wallet'));
      right.append(reward);
    }
    if (t.place && !t.complete) {
      const placeName = t.place === 'residential' ? '生活区（陈姐三栋楼）' : shops[t.place].name;
      const btn = button(
        'dq-outline',
        (pin === t.id ? '取消标记' : '标记') + '　' + placeName,
        () => actions.mark(t),
      );
      btn.prepend(icon('pin'));
      right.append(btn);
    }
    if (t.commission && t.commission !== 'active')
      right.append(
        button('dq-cta', t.commission === 'claim' ? '领取奖励' : '接取委托', () => actions.order(t)),
      );
  }
  groups.forEach((name, i) => {
    left.append(el('small', '', (i === 0 ? '主线' : '支线') + '　/　' + name));
    for (const t of list.filter((item) => item.group === i)) {
      const row = button(i ? 'sub' : 'main', t.title, () => select(t, row));
      if (t.place) row.append(icon(t.id === pin ? 'heart' : 'pin'));
      left.append(row);
      if (
        t.id === actions.selected ||
        (!active && i === tab && !list.some((g) => g.id === actions.selected))
      )
        select(t, row);
    }
  });
  if (!active) left.querySelector('button')?.click();
  left.querySelector('.chosen')?.scrollIntoView({ block: 'nearest' });
  if (!list.length) right.append(el('p', '', '本轮已结束'));
}

export function eventPanel(
  panel: HTMLElement,
  s: GameState,
  c: GameConfigBundle,
  choose: (id: string) => void,
) {
  const evt = c.events.find((e) => e.id === s.currentEventId);
  const body = el('div', 'dq-scroll dq-question');
  panel.append(heading(evt?.title ?? '事件已失效', dateLabel(s.turn) + '　/　请亲自决定'), body);
  if (evt) body.append(el('p', 'dq-story', evt.description));
  let committed = false;
  let available = false;
  for (const ch of evt?.choices ?? []) {
    const check = checkChoiceRequirement(s, ch, c);
    available ||= check.ok;
    const chance = getChoiceSuccessRate(s, ch, c);
    const hint = [
      ch.hint,
      chance != null ? '成功率 ' + Math.round(chance * 100) + '%' : '',
      check.reason,
    ]
      .filter(Boolean)
      .join(' · ');
    const option = button('dq-choice', ch.label, () => {
      if (committed) return;
      committed = true;
      const finish = () => { if (body.isConnected) choose(ch.id); };
      if (panel.closest('.reduce')) return finish();
      option.animate([{transform:'none'}, {transform:'translateY(-44px) scale(.8)', opacity:0}],
        {duration:250,fill:'forwards'}).finished.then(finish, finish);
    }, !check.ok);
    if (hint) option.append(el('small', '', hint));
    body.append(option);
  }
  if (!available)
    body.append(
      el('p', '', '当前条件无法执行以上选项。'),
      button('dq-cta', '本季暂不处理', () => choose('defer-unavailable')),
    );
}

export function reportPanel(panel: HTMLElement, s: GameState, c: GameConfigBundle, confirm: () => void) {
  const j = s.streetJournal!,
    r = j.report!,
    o = r.opening;
  const entries = j.entries.filter((e) => e.turn === o.turn);
  const v = totals(entries);
  const net = s.cash - o.cash;
  const body = el('div', 'dq-scroll dq-results');
  panel.append(heading('季度结算', dateLabel(o.turn) + '　/　东桥街'), body);
  const balance = el('div', 'dq-line dq-cash');
  const amount = el('div');
  const cash = el('strong');
  amount.append(el('small', '', '期末现金'), cash);
  const grade = el('div', 'quarter-grade');
  grade.append(el('em', '', net > 0 ? '盈' : net < 0 ? '亏' : '平'), el('small', '', '现金收支'));
  balance.append(grade);
  balance.append(amount, el('b', net > 0 ? 'gain' : net < 0 ? 'loss' : '', '本季净变化　' + signed(net)));
  body.append(balance);
  // Attach first so rollCash can detect the game’s reduced-motion ancestor.
  rollCash(cash, s.cash);
  const line = (name: string, value: string, cls = '') => {
    const row = el('div', 'dq-line', name);
    row.append(el('b', cls, value));
    body.append(row);
  };
  const columns = el('div', 'dq-totals');
  for (const [title, n] of [
    ['收入', v.income],
    ['支出', v.expense],
    ['其中分红与抽成', v.dividend],
  ] as const) {
    const cell = el('div');
    cell.append(el('small', '', title), el('b', title === '支出' ? 'loss' : 'gain', formatMoney(n)));
    columns.append(cell);
  }
  body.append(columns);
  if (s.phase !== 'ended') {
    const recovery = cashRecoveryHint(s);
    if (recovery) body.append(el('div', 'dq-quote', recovery));
    const debt = rentArrearsGoal(s);
    body.append(el('div', 'dq-quote',
      `${dateLabel(s.turn)} · 精力 ${s.stats.energy} · 兼职 ${s.partTimeCountThisTurn ?? 0}/2` +
      (debt ? `　${debt.progress}，去${debt.next}。 ${debt.detail}` : '　兼职次数已重置。')));
  }
  const breakdown = el('details', 'dq-memo');
  breakdown.append(el('summary', '', '展开本季收支明细'));
  for (const e of entries) breakdown.append(el('p', '', e.label + '　' + signed(e.amount)));
  if (entries.length) body.append(breakdown);
  body.append(el('h3', '', '健康与关系'));
  line(
    '体力与压力',
    '体力 ' +
      Math.round(o.stamina) +
      ' → ' +
      Math.round(s.stats.stamina) +
      '　压力 ' +
      Math.round(o.stress) +
      ' → ' +
      Math.round(s.stats.stress),
  );
  const changes = c.npcs.flatMap((n) => {
    const d = getNpcFavorability(s, n.id) - (o.favor[n.id] ?? 20);
    return d ? [n.name + ' ' + signed(d)] : [];
  });
  line('街坊好感', changes.join('　') || '暂无变化');
  for (const note of r.updates) body.append(el('p', '', note));
  const summary = el('details', 'dq-memo');
  summary.append(el('summary', '', r.event + '　·　' + r.decision), el('p', '', r.outcome));
  body.append(summary);
  if (s.phase === 'ended')
    body.append(el('p', '', c.endings.find((e) => e.id === s.endingId)?.title ?? '本轮人生已结束'));
  const foot = el('div', 'dq-confirm');
  foot.append(button('dq-cta', s.phase === 'ended' ? '确认结局' : '确认，进入下一季　→', confirm));
  panel.append(foot);
}

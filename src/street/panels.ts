import type { GameState, GameConfigBundle } from '../types/game';
import { checkChoiceRequirement, getChoiceSuccessRate } from '../engine/eventEngine';
import { getNpcFavorability } from '../engine/npcEngine';
import { formatMoney } from '../engine/formatters';
import { groups, type Goal } from '../engine/streetGoals';
import { DONGQIAO_SHOP_PROFILES as shops } from '../engine/streetSession';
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
    category: (n: number) => void;
    mark: (goal: Goal) => void;
    order: (goal: Goal) => void;
  },
) {
  const aside = el('aside', 'dq-side'),
    main = el('div', 'dq-pages');
  aside.append(el('small', '', '东桥街　/　生活手册'), el('h2', '', '任务簿'));
  const glyphs = ['heart', 'contacts', 'career', 'pin'] as const;
  groups.forEach((name, i) => {
    const item = button('dq-category' + (tab === i ? ' selected' : ''), '', () => actions.category(i));
    item.append(
      icon(glyphs[i]),
      el('span', '', name),
      el('small', '', String(list.filter((t) => t.group === i && !t.complete).length)),
    );
    aside.append(item);
  });
  aside.append(el('p', '', '随时换个方向，\n按自己的节奏生活。'));
  const category = list.filter((t) => t.group === tab);
  main.append(heading(groups[tab], dateLabelFromGroup(tab), actions.close));
  const body = el('div', 'dq-scroll dq-goals');
  if (!category.length) body.append(el('p', '', '这里的事都办完了。'));
  for (const t of category) {
    const card = el('article', 'dq-goal' + (pin === t.id ? ' pinned' : ''));
    const title = el('div', 'dq-line');
    title.append(el('h3', '', t.title), el('strong', '', t.progress));
    const footer = el('div', 'dq-foot');
    const place = el('span', 'dq-location', t.place ? shops[t.place].name : '季度菜单');
    place.prepend(icon('pin'));
    footer.append(place);
    if (t.reward) footer.append(el('small', '', t.reward));
    const controls = el('div', 'dq-actions');
    if (t.commission && t.commission !== 'active')
      controls.append(
        button('dq-cta', t.commission === 'accept' ? '接取委托' : '领取奖励', () => actions.order(t)),
      );
    if (t.place && !t.complete)
      controls.append(
        button('dq-outline', t.id === pin ? '取消标记' : '标记地点', () => actions.mark(t)),
      );
    footer.append(controls);
    card.append(
      title,
      el('p', '', t.detail),
      el('b', 'dq-next', (t.complete ? '✓  ' : '→  ') + t.next),
      footer,
    );
    body.append(card);
  }
  main.append(body);
  panel.append(aside, main);
}
function dateLabelFromGroup(tab: number) {
  return ['储蓄 · 生存 · 成长', '熟人 · 邀约 · 近况', '职业 · 零工 · 订单', '地点 · 生活事件'][tab];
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
    const option = button('dq-choice', ch.label, () => choose(ch.id), !check.ok);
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
  amount.append(el('small', '', '期末现金'), el('strong', '', formatMoney(s.cash)));
  balance.append(amount, el('b', '', '本季净变化　' + signed(net)));
  body.append(balance);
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
    cell.append(el('small', '', title), el('b', '', formatMoney(n)));
    columns.append(cell);
  }
  body.append(columns);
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
  body.append(el('h3', '', r.event), el('b', 'dq-next', r.decision), el('p', '', r.outcome));
  if (s.phase === 'ended')
    body.append(el('p', '', c.endings.find((e) => e.id === s.endingId)?.title ?? '本轮人生已结束'));
  const foot = el('div', 'dq-confirm');
  foot.append(button('dq-cta', s.phase === 'ended' ? '确认结局' : '确认，进入下一季　→', confirm));
  panel.append(foot);
}

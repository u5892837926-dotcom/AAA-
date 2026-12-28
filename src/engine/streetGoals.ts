import type { GameState, GameConfigBundle } from '../types/game';
import {
  getStreetShopActions,
  getChenStreetActions,
  dayuReturn,
  getWangArcOverview,
  getLiuArcOverview,
  DONGQIAO_SHOP_PROFILES as shops,
} from './streetSession';
import { ensurePhoneState, getCommissionProgress } from './phoneEngine';
import { DAY_ONE_GOALS, DAY_ONE_ORDER, dayOneStatus } from './dayOneGoals';
import { getCareerState } from './careerEngine';
import { journal } from './streetJournal';
import { formatMoney } from './formatters';
import type { StreetShopId } from '../street/streetBridge';
export const groups = ['人生目标', '人物故事', '工作委托', '城市探索'] as const;
export interface Goal {
  steps?: string[];
  group: number;
  id: string;
  title: string;
  detail: string;
  next: string;
  progress: string;
  place?: StreetShopId | 'residential';
  reward?: string;
  commission?: 'accept' | 'claim' | 'active';
  complete?: boolean;
  priority?: number;
}
export function rentArrearsGoal(s: GameState): Goal | undefined {
  const arc = s.chenArc;
  if (!arc?.renting || !arc.arrearsCount || s.phase === 'ended') return;
  const options = getChenStreetActions(s)
    .filter(a => a.id.startsWith('chen_arrears_') && !a.disabled)
    .map(a => a.label.replace('【欠租风波】', '') + (a.costTag ? ' ' + a.costTag : ''));
  return {
    id: 'rent_arrears', group: 0, priority: 45, place: 'residential',
    title: '找陈姐处理欠租', progress: `欠租 ${arc.arrearsCount} 期`,
    next: '生活区 2 号楼 · 按 E 找陈姐',
    detail: options.length ? '可以选择：' + options.join(' / ') : `先攒够 ${formatMoney(arc.rentMonthly)} 再找陈姐结清。`,
  };
}

export function goals(s: GameState, c: GameConfigBundle) {
  const list: Goal[] = [];
  if (s.phase === 'ended') return list;
  const debt = rentArrearsGoal(s);
  if (debt) list.push(debt);
  const { energy, stamina, stress } = s.stats;
  const cafe = 'camellia_cafe';
  const actions = (shop: StreetShopId) => getStreetShopActions(s, c, shop);
  const work = actions(cafe).find((a) => a.id === 'cafe_parttime')!;
  const cs = getCareerState(s);
  const delivery = cs.careers.delivery;
  const shifts = s.partTimeCountThisTurn ?? 0;
  const isTired = stamina < 30 || stress >= 75;
  const rest = actions(cafe).find((a) => a.id === 'cafe_rest')!;
  const wang = getWangArcOverview(s, c),
    liu = getLiuArcOverview(s, c);
  const noWork = energy <= 0;
  const reserve = [5000, 10000, 30000, 100000].find((n) => n > s.cash);
  // 新手第一天：找住处 → 找第一份活 → 认识第一个人，置顶常驻，三条完成后整条链清空。
  const dayOne = dayOneStatus(s);
  if (dayOne.active)
    for (const [i, key] of DAY_ONE_ORDER.entries()) {
      const copy = DAY_ONE_GOALS[key];
      const done = dayOne.completed[key];
      list.push({
        group: 0,
        id: copy.id,
        title: copy.title,
        detail: copy.detail,
        next: done ? '已完成' : copy.hint,
        progress: done ? copy.doneProgress : copy.todoProgress,
        place: copy.place,
        complete: done,
        priority: 40 - i,
      });
    }
  if (s.dayuShift?.status === 'offered')
    list.push({
      group: 0, id: 'dayu_invite', priority: 39.5, title: '大宇等你回话',
      detail: '团单多拿 ¥300，或免费学手冲。只能选一项，离开后可回来再答。',
      next: '山茶咖啡 · 到吧台按 E', place: cafe, progress: '二选一',
    });
  const visit = dayuReturn(s);
  if (visit?.ready)
    list.push({
      group: 1, id: 'dayu_return', priority: 35, title: visit.title,
      detail: visit.words + ' 本季结束前回到柜台，可自行决定是否接下。',
      next: '山茶咖啡 · 到吧台按 E', place: cafe, progress: '仅本季',
    });
  if (reserve)
    list.push({
      group: 0,
      id: 'reserve',
      title: '攒一笔备用金',
      detail: '给房租、生活费和意外开销留点余地。',
      next: '存下 ' + formatMoney(reserve),
      progress: formatMoney(s.cash) + ' / ' + formatMoney(reserve),
      place: cafe,
      priority: 2,
    });
  list.push({
    group: 0,
    id: 'rest',
    title: '照顾好自己',
    detail: '体力低或压力大时，到咖啡馆吧台休息。',
    next: isTired ? '到山茶咖啡歇口气' : '保持体力和低压力',
    progress: '体力 ' + Math.round(stamina) + ' · 压力 ' + Math.round(stress),
    place: cafe,
    reward: rest.rewardTag,
    priority: isTired && !rest.disabled ? 15 : 0,
    complete: !isTired,
  });
  if (s.skills.eloquence < 3)
    list.push({
      group: 0,
      id: 'learn',
      title: '练好口才',
      detail: '学习谈判技巧，为生意和交涉做准备。',
      next: '到东桥书局进修口才',
      progress: s.skills.eloquence + ' / 3 级',
      place: 'dongqiao_books',
      reward: actions('dongqiao_books').find((a) => a.id === 'books_study_eloquence')?.rewardTag,
    });
  for (const arc of [wang, liu]) {
    const w = arc === wang;
    const name = w ? '王婶' : '刘站长',
      home = w ? 'rihe_bakery' : 'nanfeng_florist';
    const met = arc.stage !== 'unmet',
      ready = arc.stage === 'opportunity_ready';
    const shift = arc.workShiftsCount,
      missing = shift < arc.requiredShifts;
    const action = actions(home).find((a) => a.id === (w ? 'wang_help_prep' : 'liu_route_drill'));
    const needsFavor = arc.favorability < arc.requiredFavor;
    const canMeet = !work.disabled;
    const hit = arc.branch;
    const help = met && needsFavor && action && !action.disabled;
    const workAtCafe = !met || (!hit && !ready && !help && missing && canMeet);
    const place = workAtCafe ? cafe : home;
    const next = hit
      ? arc.stageLabel
      : ready
        ? '回复' + name + '的邀约'
        : !met
          ? canMeet
            ? '去山茶咖啡吧台打零工'
            : '下季到山茶咖啡打零工'
          : help
            ? w
              ? '去日和面包帮王婶备料'
              : '去南风花房跟刘站长跑线'
            : workAtCafe
              ? '再到咖啡吧台打零工'
              : needsFavor
                ? '在联系人里问候' + name
                : missing
                  ? '下季再接零工'
                  : '按 M 结算，等' + name + '来信';
    const count = !met
      ? '0 / 1'
      : ready
        ? '待回复'
        : hit
          ? '已完成'
          : missing
            ? shift + ' / ' + arc.requiredShifts + ' 班'
            : arc.favorability + ' / ' + arc.requiredFavor + ' 好感';
    list.push({
      group: 1,
      id: arc.npcId,
      title: name + ' · ' + (w ? '夜宵档口' : '东桥外派站'),
      detail: w ? '帮王婶打理摊位，争取夜市合作。' : '跟刘站长熟悉路线，争取站点合作。',
      steps:
        met && !hit
          ? [
              '打工　' + shift + ' / ' + arc.requiredShifts,
              '好感　' + arc.favorability + ' / ' + arc.requiredFavor,
            ]
          : undefined,
      next,
      progress: count,
      place,
      reward: workAtCafe
        ? work.rewardTag
        : ready
          ? '选择后生效'
          : !hit && needsFavor && !action?.disabled
            ? action?.rewardTag
            : undefined,
      complete: !!hit,
      priority: hit ? 0 : ready ? 30 : !met ? 6 : missing || needsFavor ? 9 : 10,
    });
  }
  if (noWork)
    list.push({
      group: 0,
      id: 'next',
      title: '本季收尾',
      detail: '精力已用完。结算前可以先查看消息和委托。',
      next: '按 M 查看季度结算',
      progress: '精力 0 / ' + s.stats.energyMax,
      priority: 25,
    });
  list.push({
    group: 2,
    id: 'casual',
    title: '咖啡馆零工',
    detail: work.detail,
    next: work.disabled ? (work.disabledReason ?? '稍后再来') : work.label,
    progress: shifts + ' / 2 次',
    place: cafe,
    reward: work.rewardTag,
    complete: shifts >= 2,
    priority: work.disabled ? 0 : 3,
  });
  if (!liu.blocked)
    list.push({
      group: 2,
      id: 'delivery',
      title: '城市外卖员',
      detail: '从花房接单，积累职业经验。',
      next:
        cs.activeCareer === 'delivery'
          ? '派送一单鲜花'
          : delivery?.unlocked
            ? '切换为外卖员'
            : '到南风花房注册跑腿',
      progress: delivery?.unlocked ? 'Lv.' + delivery.level + ' · ' + delivery.xp + ' / 100' : '0 / 1',
      place: 'nanfeng_florist',
      reward: cs.activeCareer === 'delivery' ? '薪资与职业经验' : '解锁派单',
    });
  for (const item of ensurePhoneState(s, c).commissions) {
    if (item.channel !== 'hall' || item.status === 'claimed') continue;
    const p = getCommissionProgress(s, item),
      active = item.status === 'active';
    const place =
      item.metric === 'parttime_done'
        ? cafe
        : item.metric === 'actions_taken'
          ? 'dongqiao_books'
          : item.metric === 'business_count'
            ? 'rihe_bakery'
            : 'nanfeng_florist';
    list.push({
      id: item.id,
      group: 2,
      title: item.title,
      detail: item.description,
      next: !active
        ? '接取' + item.issuerName + '的委托'
        : p.completed
          ? '领取委托奖励'
          : '完成' + item.issuerName + '的委托',
      progress: p.label,
      place,
      reward: formatMoney(item.rewardCash) + (item.rewardRep ? ' · 声望 +' + item.rewardRep : ''),
      commission: !active ? 'accept' : p.completed ? 'claim' : 'active',
      priority: active ? (p.completed ? 20 : 4) : 0,
    });
  }
  const j = journal(s);
  const sites = Object.values(shops);
  const unseen = sites.find((shop) => !j.visited.includes(shop.id));
  if (unseen)
    list.push({
      group: 3,
      id: 'explore',
      title: '走遍东桥街',
      detail: '在门口按 E 进店或与店主互动，认识街坊。',
      next: '走访' + unseen.name,
      progress: j.visited.length + ' / ' + sites.length + ' 家',
      place: unseen.id,
      priority: 1,
    });
  list.push({
    group: 3,
    id: 'events',
    title: '街坊那些事',
    detail: '在季度末亲自决定生活事件的走向。',
    next: '本季结束时按 M 查看事件',
    progress: '已处理 ' + s.statsSummary.eventsResolved + ' 件',
  });
  return list;
}
export function tracked(list: Goal[], pinned?: string, focus?: string) {
  const available = list.filter((t) => !t.complete);
  const order = (g: Goal) => (g.priority ?? 0) + (g.id === focus ? 0.5 : 0);
  const top = (filter: (t: Goal) => boolean) =>
    available.filter(filter).sort((a, b) => order(b) - order(a))[0];
  const first = top((t) => t.group === 0);
  const second =
    available.find((t) => t.id === pinned && t !== first) ?? top((t) => t.group !== 0 && t !== first);
  return [first, second].filter((t): t is Goal => !!t);
}

import type { Goal } from '../engine/streetGoals';
import { STREET_SHOP_CENTERS, type StreetWorldSnapshot } from './streetBridge';

type Location = Pick<StreetWorldSnapshot, 'room' | 'zone' | 'alleyPortal' | 'canExitResidential' | 'nearLandlordBoard' | 'entrance' | 'shopsOpen'>;

export function routeHint(goal: Pick<Goal, 'id' | 'next' | 'place'>, at: Location): string {
  const { id, place, next } = goal;
  if (!place || id === 'day1_met') return next;
  if (at.room === 'home') return '先到下方门口按 E 出出租屋';
  if (place === 'residential') {
    if (at.zone === 'residential')
      return at.nearLandlordBoard ? '2 号楼 · 按 E 找陈姐' : '往上走到 2 号楼找陈姐';
    if (at.room) return '先从店门回东桥街，再进巷子';
    return at.alleyPortal !== undefined ? '按 E 进生活区 · 找陈姐' : '沿楼间巷子往上走 · E 进生活区';
  }
  const shop = STREET_SHOP_CENTERS.find(s => s.id === place);
  if (!shop) return next;
  if (at.zone === 'residential')
    return (at.canExitResidential ? '按 E 回东桥街' : '先到下方中央出口') + ' → ' + shop.name;
  if (at.room && at.room !== place) return '先出店回东桥街 → ' + shop.name;
  if (!at.room && at.shopsOpen?.[place] === false) return shop.name + '已打烊 · 营业后再来';
  if (at.entrance === place) return '按 E 进入' + shop.name;
  if (id === 'delivery')
    return (at.room === place ? '柜台 E · ' : '南风花房 · ') + next.replace('到南风花房', '');
  if (id === 'day1_job' && !at.room) return '山茶咖啡 · 按 E 进店';
  return next;
}

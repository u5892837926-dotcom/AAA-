import { expect, it } from 'vitest';
import { routeHint } from './routeHint';

const cafe = { id: 'day1_job', place: 'camellia_cafe', next: '吧台按 E 接零工' } as const;
const housing = { id: 'day1_lodging', place: 'residential', next: '找住处' } as const;

it('从巷口切换到陈姐门前，不把 0 号巷当成无入口', () => {
  expect(routeHint(housing, { alleyPortal: 0 })).toContain('按 E 进生活区');
  expect(routeHint(housing, { zone: 'residential' })).toContain('2 号楼');
  expect(routeHint(housing, { zone: 'residential', nearLandlordBoard: true })).toContain('按 E 找陈姐');
});
it('跨区先指向出口，进店后才提示柜台', () => {
  expect(routeHint(cafe, { zone: 'residential', room: 'home' })).toContain('出出租屋');
  expect(routeHint(cafe, { zone: 'residential' })).toContain('下方中央出口');
  expect(routeHint(cafe, { zone: 'residential', canExitResidential: true })).toContain('按 E 回东桥街');
  expect(routeHint(cafe, { entrance: cafe.place })).toContain('进入山茶咖啡');
  expect(routeHint(cafe, { room: cafe.place })).toBe(cafe.next);
});
it('花房和咖啡店按各自营业状态提示，保留任意街坊任务', () => {
  const at = { shopsOpen: { camellia_cafe: false, nanfeng_florist: true } };
  expect(routeHint(cafe, at)).toContain('打烊');
  expect(routeHint({ id: 'delivery', place: 'nanfeng_florist', next: '到南风花房注册跑腿' }, at)).toBe('南风花房 · 注册跑腿');
  expect(routeHint({ ...cafe, id: 'day1_met', next: '任意街坊' }, at)).toBe('任意街坊');
});

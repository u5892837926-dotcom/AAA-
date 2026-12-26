import type { GameState } from '../types/game';
import { journal, recordChange } from '../engine/streetJournal';
import { STREET_SHOP_CENTERS, type StreetShopId } from './streetBridge';
export const shops = STREET_SHOP_CENTERS.map((s) => ({ ...s, x: s.centerX * 2.5 }));
export const fare = 10;
export function destination(s: GameState, id: StreetShopId) {
  if (!shops.some((o) => o.id === id) || !journal(s).visited.includes(id)) return '未到访';
  if (s.phase === 'ended' || s.phase === 'event' || s.streetJournal?.report) return '暂不可用';
  return s.cash < fare ? '现金不足' : '';
}
export function travel(s: GameState, id: StreetShopId) {
  if (destination(s, id)) return s;
  return recordChange(
    s,
    { ...s, cash: s.cash - fare },
    '车费 · ' + shops.find((o) => o.id === id)!.name,
  );
}
export function stepSide(x: number, dir: number, dt: number, indoors: boolean) {
  const bound = indoors ? 480 : 2160;
  return Math.max(-bound, Math.min(bound, x + Math.sign(dir) * Math.min(dt, 0.05) * 380));
}
export function lines(note: string) {
  return note
    .replace(/[「」]/g, '')
    .split(/[，。！？；]/)
    .filter(Boolean);
}

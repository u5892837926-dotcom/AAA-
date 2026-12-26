import type { GameState } from '../types/game';
import { journal, recordChange } from '../engine/streetJournal';
import { STREET_SHOP_CENTERS, type StreetShopId } from './streetBridge';
export const shops = STREET_SHOP_CENTERS.slice(0,5).map((s) => ({ ...s, x: s.centerX * 2.5 }));
export const fare = 10;
export function destination(s: GameState, id: StreetShopId) {
  if (!STREET_SHOP_CENTERS.some((o) => o.id === id) || !journal(s).visited.includes(id)) return '未到访';
  if (s.phase === 'ended' || s.phase === 'event' || s.streetJournal?.report) return '暂不可用';
  return s.cash < fare ? '现金不足' : '';
}
export function travel(s: GameState, id: StreetShopId) {
  if (destination(s, id)) return s;
  return recordChange(
    s,
    { ...s, cash: s.cash - fare },
    '车费 · ' + STREET_SHOP_CENTERS.find((o) => o.id === id)!.name,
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

// Logical units at the foot of the shopfront. Hold the same scale on both lanes.
export const meters = (n: number) => (n * 222) / 1.7;
export const scaleSide = {
  hero: meters(1.7),
  door: 333,
  storey: meters(3.2),
  sign: meters(2.6),
  sedan: [meters(4.6), meters(1.45)],
  van: [meters(5), meters(2)],
  bike: [meters(1.8), meters(1.4)],
};
export const streetView = { top: -265, height: 1550, lanes: [996, 1230] };
export function trafficX(lane: number, slot: number, time: number) {
  const spacing = 1580;
  const phase = lane ? 530 : 390;
  return (
    ((((slot * spacing + phase + time * (lane ? 395 : -355)) % (spacing * 5)) + spacing * 5) %
      (spacing * 5)) -
    3950
  );
}

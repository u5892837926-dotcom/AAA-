// Street shop floor coordinates. Each route stays behind its own display
// and clear of the central entrance aisle and the counter on the left.
interface ShopLane {
  left: number; right: number; y: number;
  travel: number; dwell: number; sprite: number;
}
export const shopLanes: Partial<Record<number, ShopLane>> = {
  0: { left: 122, right: 252, y: 99, travel: 3.5, dwell: 1.7, sprite: 5 },
  4: { left: 118, right: 260, y: 116, travel: 3.2, dwell: 1.3, sprite: 6 },
  5: { left: 114, right: 249, y: 185, travel: 3.8, dwell: 1.5, sprite: 1 },
};

import { describe, expect, it } from 'vitest';
import {
  RESIDENTIAL_BOUNDS,
  RESIDENTIAL_BUILDINGS,
  RESIDENTIAL_HOME_DOOR,
  RESIDENTIAL_KIOSK,
  RESIDENTIAL_KIOSK_POS,
  RESIDENTIAL_LANDLORD_DOOR,
  RESIDENTIAL_PROP_BOXES,
  RESIDENTIAL_SOLIDS,
  RESIDENTIAL_SPAWN,
  alleyReturnPoint,
  isAtAlleyPortal,
  resolveResidentialProximity,
} from './residentialMotion';
import { moveActor, projectStep, streetLanes } from './streetMotion';

describe('生活区几何与巷口连通', () => {
  it('五条巷子尽头 (y <= -185) 触发生活区入口判定，未到尽头不触发', () => {
    for (const [idx, axis] of streetLanes.entries()) {
      const y = -205;
      const x = axis - 0.36 * y;
      expect(isAtAlleyPortal(x, y)).toBe(idx);
      const midY = -120;
      const midX = axis - 0.36 * midY;
      expect(isAtAlleyPortal(midX, midY)).toBeNull();
    }
    expect(isAtAlleyPortal(0, 128)).toBeNull();
  });

  it('返回巷口落点保持在巷子中轴线上且在可走区域内', () => {
    for (const [idx, axis] of streetLanes.entries()) {
      const pt = alleyReturnPoint(idx);
      expect(pt.y).toBe(-150);
      expect(projectStep(pt).x).toBeCloseTo(axis, 5);
    }
  });

  it('包含陈姐三栋楼、马叔小卖部及五处院落设施碰撞体', () => {
    expect(RESIDENTIAL_BUILDINGS).toHaveLength(3);
    expect(RESIDENTIAL_KIOSK.label).toBe('马叔小卖部');
    expect(RESIDENTIAL_PROP_BOXES.map((p) => p.label)).toEqual([
      '晾衣杆',
      '晾衣杆',
      '电动车棚',
      '老人下棋点',
      '垃圾分类站',
    ]);
    expect(RESIDENTIAL_SOLIDS).toHaveLength(5);
  });

  it('南口拱门、3号楼家门、2号楼招租牌、小卖部与邻里 NPC 交互热区精确', () => {
    expect(resolveResidentialProximity(0, 390).canExitToStreet).toBe(true);
    expect(resolveResidentialProximity(RESIDENTIAL_SPAWN.x, RESIDENTIAL_SPAWN.y).canExitToStreet).toBe(false);
    expect(resolveResidentialProximity(RESIDENTIAL_HOME_DOOR.x, RESIDENTIAL_HOME_DOOR.y).nearHomeDoor).toBe(true);
    expect(resolveResidentialProximity(RESIDENTIAL_LANDLORD_DOOR.x, RESIDENTIAL_LANDLORD_DOOR.y).nearLandlordBoard).toBe(true);
    expect(resolveResidentialProximity(RESIDENTIAL_KIOSK_POS.x, RESIDENTIAL_KIOSK_POS.y).nearKiosk).toBe(true);

    const neighbors = [
      { id: 'neighbor_qin' as const, name: '秦伯', x: -90, y: 235 },
      { id: 'neighbor_mei' as const, name: '梅姨', x: -160, y: 78 },
    ];
    expect(resolveResidentialProximity(-85, 220, neighbors).nearestNeighbor?.id).toBe('neighbor_qin');
    expect(resolveResidentialProximity(200, 220, neighbors).nearestNeighbor).toBeNull();
  });

  it('院落设施碰撞体阻挡穿模，边界正确夹紧', () => {
    const start = { x: -90, y: 345, facing: 'up' as const, stride: 0 };
    let cur = start;
    for (let i = 0; i < 12; i++) {
      cur = moveActor(cur, { x: 0, y: -1 }, 0.05, RESIDENTIAL_BOUNDS, RESIDENTIAL_SOLIDS);
    }
    const chess = RESIDENTIAL_SOLIDS.find((_, idx) => RESIDENTIAL_PROP_BOXES[idx].id === 'chess_corner')!;
    expect(cur.y).toBeGreaterThanOrEqual(chess.y1 - 1e-4);
  });
});

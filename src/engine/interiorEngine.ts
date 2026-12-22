import type {
  DayPhase,
  GameConfigBundle,
  GameState,
  InteriorDef,
  InteriorHotspotDef,
  LeisureActivityId,
  LocationDef,
  NpcDef,
} from '../types/game';
import { clamp, formatMoney, getAgeAndQuarter } from './formatters';
import { addItemToInventory } from './inventoryEngine';
import type { Point2D } from './roadGraph';
import type { Rng } from './rng';
import { applyStressDelta } from './stressEngine';
import { getTimeOfDayInfo, resolveScheduledLocationForNpc } from './worldClock';

export interface IndoorNpcEntity {
  npc: NpcDef;
  x: number;
  y: number;
  facing: 'left' | 'right' | 'down';
  spotLabel: string;
}

export type IndoorInteractable =
  | { kind: 'npc'; dist: number; x: number; y: number; indoorNpc: IndoorNpcEntity; prompt: string }
  | { kind: 'hotspot'; dist: number; x: number; y: number; hotspot: InteriorHotspotDef; prompt: string };

export interface IndoorSurpriseChoice {
  id: string;
  label: string;
  cashDelta?: number;
  stressDelta?: number;
  staminaDelta?: number;
  reputationDelta?: number;
  heatDelta?: number;
  intelligenceDelta?: number;
  summary: string;
}

export interface IndoorSurpriseEvent {
  id: string;
  locationId: string;
  title: string;
  description: string;
  choices: IndoorSurpriseChoice[];
}

function appendLog(
  state: GameState,
  kind: 'info' | 'income' | 'risk' | 'event' | 'ending',
  text: string,
): GameState {
  const { label } = getAgeAndQuarter(state.turn, state.maxTurns);
  return {
    ...state,
    logs: [
      {
        id: `log_${state.turn}_${state.logs.length}_${Math.random().toString(36).slice(2, 6)}`,
        turn: state.turn,
        ageLabel: label,
        phase: state.phase,
        kind,
        text,
      },
      ...state.logs,
    ].slice(0, 140),
  };
}

export function isInteriorPosWalkable(pt: Point2D, interior: InteriorDef): boolean {
  const [x, y] = pt;
  if (x < 5 || x > 95 || y < 24 || y > 94) return false;
  for (const f of interior.furniture) {
    if (f.solid === false) continue;
    if (x >= f.x1 - 1.6 && x <= f.x2 + 1.6 && y >= f.y1 - 1.6 && y <= f.y2 + 1.2) {
      return false;
    }
  }
  return true;
}

export function nudgeInteriorToWalkable(pt: Point2D, interior: InteriorDef): Point2D {
  const c: Point2D = [clamp(pt[0], 6, 94), clamp(pt[1], 25, 93)];
  if (isInteriorPosWalkable(c, interior)) return c;
  for (const r of [2.5, 5, 8, 12, 16]) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const cand: Point2D = [clamp(c[0] + Math.cos(a) * r, 6, 94), clamp(c[1] + Math.sin(a) * r, 25, 93)];
      if (isInteriorPosWalkable(cand, interior)) return cand;
    }
  }
  return interior.spawnPos;
}

export function slideMoveInteriorHero(
  cur: Point2D,
  dx: number,
  dy: number,
  interior: InteriorDef,
): Point2D {
  const full: Point2D = [cur[0] + dx, cur[1] + dy];
  if (isInteriorPosWalkable(full, interior)) return full;
  const xOnly: Point2D = [cur[0] + dx, cur[1]];
  if (dx !== 0 && isInteriorPosWalkable(xOnly, interior)) return xOnly;
  const yOnly: Point2D = [cur[0], cur[1] + dy];
  if (dy !== 0 && isInteriorPosWalkable(yOnly, interior)) return yOnly;
  return cur;
}

/**
 * Grid-based BFS indoor walk path around furniture obstacles.
 */
export function findInteriorPath(
  startRaw: Point2D,
  targetRaw: Point2D,
  interior: InteriorDef,
): Point2D[] {
  const start = nudgeInteriorToWalkable(startRaw, interior);
  const target = nudgeInteriorToWalkable(targetRaw, interior);

  // Direct unobstructed line fast path
  const dist = Math.hypot(target[0] - start[0], target[1] - start[1]);
  const steps = Math.max(2, Math.ceil(dist / 2.2));
  let clear = true;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const p: Point2D = [start[0] + (target[0] - start[0]) * t, start[1] + (target[1] - start[1]) * t];
    if (!isInteriorPosWalkable(p, interior)) {
      clear = false;
      break;
    }
  }
  if (clear) return [start, target];

  const COLS = 24;
  const ROWS = 20;
  const toGrid = (pt: Point2D): [number, number] => [
    clamp(Math.round(((pt[0] - 5) / 90) * (COLS - 1)), 0, COLS - 1),
    clamp(Math.round(((pt[1] - 24) / 70) * (ROWS - 1)), 0, ROWS - 1),
  ];
  const toWorld = (gx: number, gy: number): Point2D => [
    5 + (gx / (COLS - 1)) * 90,
    24 + (gy / (ROWS - 1)) * 70,
  ];

  const [sx, sy] = toGrid(start);
  const [tx, ty] = toGrid(target);
  const visited = new Set<string>([`${sx},${sy}`]);
  const parent = new Map<string, string>();
  const q: Array<[number, number]> = [[sx, sy]];
  const dirs: Array<[number, number]> = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1],
  ];

  let foundKey: string | null = null;
  while (q.length > 0) {
    const [cx, cy] = q.shift()!;
    const cKey = `${cx},${cy}`;
    if (cx === tx && cy === ty) {
      foundKey = cKey;
      break;
    }
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) continue;
      const nKey = `${nx},${ny}`;
      if (visited.has(nKey)) continue;
      const wp = toWorld(nx, ny);
      if (nx !== tx || ny !== ty) {
        if (!isInteriorPosWalkable(wp, interior)) continue;
      }
      visited.add(nKey);
      parent.set(nKey, cKey);
      q.push([nx, ny]);
    }
  }

  if (!foundKey) return [start, target];
  const pts: Point2D[] = [];
  let cur: string | undefined = foundKey;
  while (cur && cur !== `${sx},${sy}`) {
    const [gx, gy] = cur.split(',').map(Number);
    pts.unshift(toWorld(gx, gy));
    cur = parent.get(cur);
  }
  return [start, ...pts.slice(0, -1), target];
}

export function getInteriorNpcPlacements(
  interior: InteriorDef,
  location: LocationDef,
  config: GameConfigBundle,
  clockMinutes?: number,
): IndoorNpcEntity[] {
  const phase: DayPhase = getTimeOfDayInfo(clockMinutes).phase;
  const sameMapLocs = config.locations.filter((l) => l.mapId === location.mapId);
  const activeNpcs = config.npcs.filter((npc) => {
    const target = resolveScheduledLocationForNpc(npc, location.mapId, phase, sameMapLocs);
    return target?.id === location.id;
  });

  const matchingSlots = interior.npcSlots.filter(
    (s) => !s.phases || s.phases.length === 0 || s.phases.includes(phase),
  );
  const slots = matchingSlots.length > 0 ? matchingSlots : interior.npcSlots;

  const placed: IndoorNpcEntity[] = [];
  for (let i = 0; i < activeNpcs.length; i++) {
    const npc = activeNpcs[i];
    const baseSlot = slots[i % Math.max(1, slots.length)] ?? {
      x: 50,
      y: 44,
      facing: 'down' as const,
      spotLabel: '室内接待区',
    };
    const extraTier = Math.floor(i / Math.max(1, slots.length));
    const offsetX = extraTier === 0 ? 0 : (extraTier % 2 === 1 ? -10 : 10) * Math.ceil(extraTier / 2);
    const pt = nudgeInteriorToWalkable([baseSlot.x + offsetX, baseSlot.y], interior);
    placed.push({
      npc,
      x: pt[0],
      y: pt[1],
      facing: baseSlot.facing ?? 'down',
      spotLabel: baseSlot.spotLabel,
    });
  }
  return placed;
}

export function findNearestInteriorInteractable(
  heroPt: Point2D,
  interior: InteriorDef,
  npcs: IndoorNpcEntity[],
): IndoorInteractable | null {
  const cands: IndoorInteractable[] = [];
  for (const n of npcs) {
    const d = Math.hypot(heroPt[0] - n.x, heroPt[1] - n.y);
    if (d <= 9.0) {
      cands.push({
        kind: 'npc',
        dist: d - 0.6,
        x: n.x,
        y: n.y,
        indoorNpc: n,
        prompt: `按 E 与「${n.npc.name.split('（')[0]}」交谈`,
      });
    }
  }
  for (const h of interior.hotspots) {
    const d = Math.hypot(heroPt[0] - h.x, heroPt[1] - h.y);
    if (d <= (h.kind === 'exit' ? 10.5 : 9.6)) {
      cands.push({
        kind: 'hotspot',
        dist: h.kind === 'exit' ? d + 0.5 : d,
        x: h.x,
        y: h.y,
        hotspot: h,
        prompt: `按 E ${h.label}`,
      });
    }
  }
  if (cands.length === 0) return null;
  cands.sort((a, b) => a.dist - b.dist);
  return cands[0];
}

export function executeInteriorLeisure(
  state: GameState,
  config: GameConfigBundle,
  leisureId: LeisureActivityId,
  locationId: string,
  rng: Rng,
): { ok: boolean; message: string; state: GameState } {
  if (state.phase !== 'business' && state.phase !== 'action') {
    return { ok: false, message: '仅可在经营或行动阶段游玩休闲设施', state };
  }
  const key = `${locationId}:${leisureId}`;
  if ((state.leisureVisitedTurns?.[key] ?? -1) === state.turn) {
    return { ok: false, message: '本季已体验过该休闲项目，改季再来吧', state };
  }

  let next: GameState = {
    ...state,
    leisureVisitedTurns: { ...(state.leisureVisitedTurns ?? {}), [key]: state.turn },
  };

  switch (leisureId) {
    case 'jukebox': {
      if (next.cash < 100) return { ok: false, message: '点歌需要 ¥100', state };
      next = { ...next, cash: next.cash - 100 };
      next = applyStressDelta(next, config, -10);
      next = appendLog(next, 'info', '在酒吧霓虹点唱机投币听了首复古老歌（-¥100），压力 -10。');
      return { ok: true, message: '旋律解压，压力 -10', state: next };
    }
    case 'coffee_sip': {
      if (next.cash < 120) return { ok: false, message: '手冲饮品需要 ¥120', state };
      next = {
        ...next,
        cash: next.cash - 120,
        stats: {
          ...next.stats,
          stamina: clamp(next.stats.stamina + 10, 0, next.stats.staminaMax),
        },
      };
      next = applyStressDelta(next, config, -4);
      next = appendLog(next, 'info', '买了杯提神饮品慢慢小憩（-¥120），体力 +10、压力 -4。');
      return { ok: true, message: '饮品续航：体力 +10，压力 -4', state: next };
    }
    case 'mahjong': {
      const roll = rng.next();
      const delta = roll < 0.48 ? 320 : roll < 0.8 ? 120 : -150;
      if (next.cash + delta < 0) return { ok: false, message: '兜里现金不够上桌茶水钱', state };
      next = { ...next, cash: next.cash + delta };
      next = applyStressDelta(next, config, -8);
      const txt = delta >= 0 ? `凑了桌街坊麻将小胡两把（+${formatMoney(delta)}），压力 -8` : `街坊麻将放了小炮（${formatMoney(delta)}），但心情畅快压力 -8`;
      next = appendLog(next, delta >= 0 ? 'income' : 'info', `${txt}。`);
      return { ok: true, message: txt, state: next };
    }
    case 'fishing': {
      const roll = rng.next();
      next = applyStressDelta(next, config, -9);
      if (roll < 0.25 && config.items.some((i) => i.id === 'loot_watch')) {
        next = addItemToInventory(next, config, 'loot_watch', 1).state;
        next = appendLog(next, 'income', '湖边垂钓居然挂上一只防水老机械表（已入背包），压力 -9！');
        return { ok: true, message: '神钓爆护：捡到老机械表 ×1，压力 -9', state: next };
      }
      const cashGain = roll < 0.7 ? 180 : 0;
      next = { ...next, cash: next.cash + cashGain };
      const msg = cashGain > 0 ? `临岸甩竿钓上两尾肥鱼转手卖给路人 +¥180，压力 -9` : `湖边发呆吹风一下午没上鱼但心态大好，压力 -9`;
      next = appendLog(next, cashGain > 0 ? 'income' : 'info', `${msg}。`);
      return { ok: true, message: msg, state: next };
    }
    case 'chess': {
      next = {
        ...next,
        stats: {
          ...next.stats,
          intelligence: clamp(next.stats.intelligence + 1, 0, 100),
        },
      };
      next = applyStressDelta(next, config, -7);
      next = appendLog(next, 'info', '在大爷石桌前杀了盘残局，智力 +1、压力 -7。');
      return { ok: true, message: '棋局开窍：智力 +1，压力 -7', state: next };
    }
    case 'dumpster': {
      const roll = rng.next();
      if (roll < 0.45 && config.items.some((i) => i.id === 'trash_metal')) {
        next = addItemToInventory(next, config, 'trash_metal', 1).state;
        next = appendLog(next, 'info', '在垃圾桶/旧货堆翻出成色不错的废铜铁件（已收入背包）。');
        return { ok: true, message: '淘到可用「废铁废铜」×1', state: next };
      }
      const found = roll < 0.8 ? 160 : 40;
      next = { ...next, cash: next.cash + found };
      next = appendLog(next, 'income', `在角落废品堆翻出顾客遗落的零钞与瓶子变现 +¥${found}！`);
      return { ok: true, message: `意外拾荒变现 +¥${found}`, state: next };
    }
    case 'workout_free': {
      if (next.stats.stamina < 6) return { ok: false, message: '体力不足 6 点，先歇歇吧', state };
      next = {
        ...next,
        stats: {
          ...next.stats,
          stamina: next.stats.stamina - 6,
          physique: clamp(next.stats.physique + 1, 0, 100),
        },
      };
      next = applyStressDelta(next, config, -6);
      next = appendLog(next, 'info', '在体育场免费器械区硬核加练（-6 体力），体魄 +1、压力 -6。');
      return { ok: true, message: '加练生效：体魄 +1，压力 -6', state: next };
    }
    case 'square_dance': {
      next = {
        ...next,
        stats: {
          ...next.stats,
          stamina: clamp(next.stats.stamina + 4, 0, next.stats.staminaMax),
        },
      };
      next = applyStressDelta(next, config, -8);
      next = appendLog(next, 'info', '跟着广场舞阿姨们蹦了两曲神曲，体力 +4、压力 -8！');
      return { ok: true, message: '活力满满：体力 +4，压力 -8', state: next };
    }
  }
}

export function rollIndoorSurpriseEvent(
  state: GameState,
  location: LocationDef,
  rng: Rng,
): IndoorSurpriseEvent | null {
  if (state.phase !== 'business' && state.phase !== 'action') return null;
  if ((state.interiorEventTurns?.[location.id] ?? -1) === state.turn) return null;
  if (rng.next() > 0.28) return null;

  const pool: IndoorSurpriseEvent[] = [
    {
      id: `indoor_vip_${location.id}`,
      locationId: location.id,
      title: '🎩 室内偶遇 · 神秘豪客打赏',
      description: `刚迈进「${location.name}」，一位谈吐阔绰的客人正寻人帮忙照看摊位/跑个腿，你正好撞上。`,
      choices: [
        {
          id: 'accept_tip',
          label: '顺手搭把手接过谢礼（+¥480，声望 +1）',
          cashDelta: 480,
          reputationDelta: 1,
          summary: '举手之劳换来爽快打赏 +¥480，口碑微涨！',
        },
        {
          id: 'polite_nod',
          label: '微笑婉拒（压力 -3，不惹因果）',
          stressDelta: -3,
          summary: '佛系礼让保持好心情，压力 -3。',
        },
      ],
    },
    {
      id: `indoor_complaint_${location.id}`,
      locationId: location.id,
      title: '📢 室内突发 · 客人争执与临时招工',
      description: `「${location.name}」前台正被一位急躁的顾客抱怨排队太慢，老板正急着拉个机灵人帮忙安抚兼顶班。`,
      choices: [
        {
          id: 'help_calm',
          label: '帮忙打圆场兼顶十分钟（+¥280，体力 -3，声望 +2）',
          cashDelta: 280,
          staminaDelta: -3,
          reputationDelta: 2,
          summary: '三言两语哄笑双方，老板塞来 ¥280 红包并称赞你靠谱！',
        },
        {
          id: 'watch_fun',
          label: '站门口吃瓜看戏（智力 +1）',
          intelligenceDelta: 1,
          summary: '冷静旁观学到一招危机公关话术，智力 +1。',
        },
      ],
    },
    {
      id: `indoor_check_${location.id}`,
      locationId: location.id,
      title: '🚨 室内风声 · 突击抽查耳报',
      description: `墙角两个熟客压低嗓门正聊着今晚街区哪片抓得紧、哪个行当正好在查账。`,
      choices: [
        {
          id: 'treat_drink',
          label: '花 ¥120 顺两瓶水套清全盘风声（热度 -4）',
          cashDelta: -120,
          heatDelta: -4,
          summary: '提前打点避开雷区，街面热度悄悄降下 4 点！',
        },
        {
          id: 'ignore',
          label: '装作路过不去凑热闹（压力 -2）',
          stressDelta: -2,
          summary: '眼不见心不烦，压力 -2。',
        },
      ],
    },
  ];

  return pool[Math.floor(rng.next() * pool.length)];
}

export function resolveIndoorSurpriseChoice(
  state: GameState,
  config: GameConfigBundle,
  event: IndoorSurpriseEvent,
  choice: IndoorSurpriseChoice,
): { state: GameState; message: string } {
  let next: GameState = {
    ...state,
    interiorEventTurns: {
      ...(state.interiorEventTurns ?? {}),
      [event.locationId]: state.turn,
    },
    cash: Math.max(0, state.cash + (choice.cashDelta ?? 0)),
    stats: {
      ...state.stats,
      stamina: clamp(state.stats.stamina + (choice.staminaDelta ?? 0), 0, state.stats.staminaMax),
      reputation: clamp(state.stats.reputation + (choice.reputationDelta ?? 0), -100, 100),
      heat: clamp(state.stats.heat + (choice.heatDelta ?? 0), 0, 100),
      intelligence: clamp(state.stats.intelligence + (choice.intelligenceDelta ?? 0), 0, 100),
    },
  };
  if (choice.stressDelta) {
    next = applyStressDelta(next, config, choice.stressDelta);
  }
  next = appendLog(next, (choice.cashDelta ?? 0) > 0 ? 'income' : 'info', `【${event.title}】${choice.summary}`);
  return { state: next, message: choice.summary };
}

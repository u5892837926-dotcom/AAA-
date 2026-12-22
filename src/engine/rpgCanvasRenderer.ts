import type { DayPhase, MapId, RoadNetworkDef, TrashNode } from '../types/game';
import {
  bakeDioramaGround,
  DIORAMA_BUILDINGS,
  DIORAMA_PROPS,
  drawDioramaBuilding,
  drawDioramaProp,
} from './dioramaBuildings';
import { getPerspectiveDepthScale, projectWorldPoint } from './perspective';
import {
  getVehicleRenderCoords,
  getWalkerRenderCoords,
  type AmbientVehicleState,
  type AmbientWalkerState,
  type Point2D,
} from './roadGraph';
import type { HeroFacingDir, NearbyInteractable, WorldNpcEntity } from './rpgWorld';

export interface RpgRenderFrameInput {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  camTx: number;
  camTy: number;
  scale: number;
  timeSec: number;
  mapId: MapId;
  quarter: number;
  dayPhase: DayPhase;
  rainy: boolean;
  roadNet?: RoadNetworkDef;
  vehicles: AmbientVehicleState[];
  walkers: AmbientWalkerState[];
  policeCar: AmbientVehicleState | null;
  showPolicePatrol: boolean;
  parkedCopPoint: Point2D | null;
  worldNpcs: WorldNpcEntity[];
  trashNodes: TrashNode[];
  hero: {
    x: number;
    y: number;
    facing: HeroFacingDir;
    isMoving: boolean;
    sprinting: boolean;
    wealthTier: 0 | 1 | 2 | 3;
    accentColor: string;
    originId?: string;
  };
  walkPathPoints: Point2D[];
  walkDestPoint: Point2D | null;
  thiefZones: Array<{ x: number; y: number; alert: number }>;
  nearby: NearbyInteractable | null;
  streetLamps: Array<{ x: number; y: number }>;
  locationOpenMap: Map<string, boolean>;
  locationTrendSet: Set<string>;
  locationBizStars: Map<string, number>;
}

const groundCache: {
  key: string;
  canvas: HTMLCanvasElement | null;
} = { key: '', canvas: null };

let blurBufferA: HTMLCanvasElement | null = null;
let blurBufferB: HTMLCanvasElement | null = null;

const standeeCache = new Map<string, HTMLCanvasElement>();

const rasterImageCache = new Map<string, { img: HTMLImageElement; failed: boolean }>();

const WALKER_SPRITE_VARIANTS = [
  'commuter',
  'student',
  'auntie',
  'elder',
  'office_lady',
  'student_amber',
  'commuter_teal',
  'auntie_navy',
];

export function getRasterImage(src: string): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  let entry = rasterImageCache.get(src);
  if (!entry) {
    const img = new Image();
    entry = { img, failed: false };
    img.onerror = () => {
      if (entry) entry.failed = true;
    };
    img.src = src;
    rasterImageCache.set(src, entry);
  }
  if (entry.failed || !entry.img.complete || entry.img.naturalWidth <= 0) {
    return null;
  }
  return entry.img;
}

function getStandeeSprite(opts: {
  shirt: string;
  coat: string;
  trim: string;
  wealthTier: 0 | 1 | 2 | 3;
  isNpc: boolean;
  hatKind?: 'none' | 'cap' | 'helmet' | 'hood';
}): HTMLCanvasElement {
  const key = `${opts.coat}|${opts.shirt}|${opts.trim}|${opts.wealthTier}|${opts.isNpc ? 1 : 0}|${opts.hatKind ?? 'none'}`;
  const cached = standeeCache.get(key);
  if (cached) return cached;

  // Render crisp 16x22 logical pixel front-facing cutout onto 18x24 with 1px dark paper-standee ink border
  const w = 18;
  const h = 24;
  const raw = document.createElement('canvas');
  raw.width = w;
  raw.height = h;
  const rctx = raw.getContext('2d')!;

  const p = (x: number, y: number, pw: number, ph: number, col: string) => {
    rctx.fillStyle = col;
    rctx.fillRect(x, y, pw, ph);
  };

  // Shoes & Legs (front-facing standing pose)
  p(6, 17, 2, 4, '#1e293b');
  p(10, 17, 2, 4, '#1e293b');
  p(5, 21, 3, 2, '#090d16');
  p(10, 21, 3, 2, '#090d16');

  // Arms
  p(4, 11, 2, 5, opts.coat);
  p(12, 11, 2, 5, opts.coat);
  p(4, 15, 2, 1, '#e5b893');
  p(12, 15, 2, 1, '#e5b893');

  // Torso coat / trench
  const torsoH = opts.wealthTier === 3 ? 8 : 6;
  p(6, 11, 6, torsoH, opts.coat);

  // Inner outfit detail by wealth tier
  if (opts.wealthTier === 0 && !opts.isNpc) {
    // Stall apron + cap trim
    p(7, 12, 4, 5, '#fef08a');
    p(7, 11, 1, 1, '#f59e0b');
    p(10, 11, 1, 1, '#f59e0b');
  } else if (opts.wealthTier === 2) {
    // White shirt + tie
    p(8, 11, 2, 5, '#f8fafc');
    p(8, 12, 1, 4, opts.trim);
  } else if (opts.wealthTier === 3) {
    // Tycoon crimson shirt + gold lapel trim
    p(8, 11, 2, 5, '#7f1d1d');
    p(6, 11, 1, 7, '#fbbf24');
    p(11, 11, 1, 7, '#fbbf24');
  } else {
    p(8, 11, 2, 5, opts.shirt);
  }

  // Subtle top shoulder paper-standee rim highlight
  p(6, 11, 6, 1, 'rgba(255,255,255,0.28)');

  // Head + front-facing eyes (NEVER overhead dot!)
  p(6, 5, 6, 5, '#e5b893');
  p(6, 9, 6, 1, '#c99770'); // chin shadow
  p(7, 7, 1, 2, '#0f172a'); // left eye
  p(10, 7, 1, 2, '#0f172a'); // right eye

  // Hair / Cap / Helmet
  p(5, 3, 8, 3, '#171923');
  p(5, 5, 1, 2, '#171923');
  p(12, 5, 1, 2, '#171923');
  if (opts.hatKind === 'cap' || (!opts.isNpc && opts.wealthTier === 0)) {
    p(5, 2, 8, 2, opts.trim);
    p(6, 2, 6, 1, 'rgba(255,255,255,0.3)');
  } else if (opts.hatKind === 'helmet') {
    p(5, 2, 8, 2, '#facc15');
  } else {
    p(6, 3, 6, 1, 'rgba(255,255,255,0.22)');
  }

  // Generate 1px dark silhouette ink outline + subtle warm standee sheen around opaque pixels
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const octx = out.getContext('2d')!;
  const imgData = rctx.getImageData(0, 0, w, h);
  const src = imgData.data;

  const isOpaque = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    return src[(y * w + x) * 4 + 3] > 20;
  };

  octx.fillStyle = '#070a12';
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (isOpaque(x, y)) continue;
      if (isOpaque(x - 1, y) || isOpaque(x + 1, y) || isOpaque(x, y - 1) || isOpaque(x, y + 1)) {
        octx.fillRect(x, y, 1, 1);
      }
    }
  }
  octx.drawImage(raw, 0, 0);

  standeeCache.set(key, out);
  return out;
}

/**
 * Draws a front-facing 2D "paper-standee" pixel character anchored at its feet (px, py).
 * Always faces the camera (only horizontally flips left/right; depth scale handles north/south distance).
 */
function drawPaperStandeePerson(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  opts: {
    scalePx: number;
    shirt: string;
    coat: string;
    trim: string;
    facing: HeroFacingDir;
    walkPhase: number;
    isMoving: boolean;
    wealthTier?: 0 | 1 | 2 | 3;
    isNpc?: boolean;
    hatKind?: 'none' | 'cap' | 'helmet' | 'hood';
    highlightColor?: string;
    spritePath?: string;
  },
) {
  const u = opts.scalePx;
  const targetH = 12.6 * u;

  // Soft diorama drop shadow under feet anchor
  ctx.fillStyle = 'rgba(4, 6, 12, 0.72)';
  ctx.beginPath();
  ctx.ellipse(px, py + 0.5 * u, 4.1 * u, 1.35 * u, 0, 0, Math.PI * 2);
  ctx.fill();

  if (opts.highlightColor) {
    ctx.strokeStyle = opts.highlightColor;
    ctx.lineWidth = Math.max(1.3, u * 0.52);
    ctx.beginPath();
    ctx.ellipse(px, py + 0.5 * u, 5.2 * u, 1.8 * u, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const hop = opts.isMoving ? Math.abs(Math.sin(opts.walkPhase)) * -1.45 * u : 0;
  const tilt = opts.isMoving
    ? Math.sin(opts.walkPhase) * 0.06
    : Math.sin(opts.walkPhase * 0.35) * 0.014;
  const flipX = opts.facing === 'left' ? -1 : 1;

  const rasterSprite = opts.spritePath ? getRasterImage(opts.spritePath) : null;
  if (rasterSprite) {
    const targetW = targetH * (rasterSprite.naturalWidth / Math.max(1, rasterSprite.naturalHeight));
    ctx.save();
    ctx.translate(px, py + hop);
    ctx.rotate(tilt);
    ctx.scale(flipX, 1);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(rasterSprite, -targetW * 0.5, -targetH, targetW, targetH);
    ctx.restore();
    return;
  }

  const targetW = targetH * (18 / 24);
  const sprite = getStandeeSprite({
    shirt: opts.shirt,
    coat: opts.coat,
    trim: opts.trim,
    wealthTier: opts.wealthTier ?? 1,
    isNpc: Boolean(opts.isNpc),
    hatKind: opts.hatKind,
  });

  ctx.save();
  ctx.translate(px, py + hop);
  ctx.rotate(tilt);
  ctx.scale(flipX, 1);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, -targetW * 0.5, -targetH, targetW, targetH);
  ctx.restore();
}

function drawSideProfileVehicle(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  opts: {
    bw: number;
    bh: number;
    kind: 'sedan' | 'van' | 'scooter' | 'police';
    color: string;
    facingLeft: boolean;
    lightsOn: boolean;
    timeSec: number;
  },
) {
  const { bw, bh, kind, color, facingLeft, lightsOn, timeSec } = opts;

  ctx.save();
  ctx.translate(px, py);
  if (facingLeft) {
    ctx.scale(-1, 1);
  }

  // Contact shadow
  ctx.fillStyle = 'rgba(4, 6, 12, 0.65)';
  ctx.beginPath();
  ctx.ellipse(0, 1, bw * 0.52, bh * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();

  // Headlight beam cone (pointing right before flip)
  if (lightsOn) {
    const hGrad = ctx.createLinearGradient(bw * 0.45, -bh * 0.4, bw * 0.45 + 22, -bh * 0.4);
    hGrad.addColorStop(0, 'rgba(254, 240, 138, 0.62)');
    hGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = hGrad;
    ctx.beginPath();
    ctx.moveTo(bw * 0.42, -bh * 0.55);
    ctx.lineTo(bw * 0.42 + 22, -bh * 1.1);
    ctx.lineTo(bw * 0.42 + 22, 0);
    ctx.lineTo(bw * 0.42, -bh * 0.15);
    ctx.closePath();
    ctx.fill();
  }

  const spriteKey = kind === 'scooter' ? 'ebike' : kind;
  const vehImg = getRasterImage(`./assets/sprites/vehicles/${spriteKey}.png`);
  if (vehImg) {
    const drawH = (kind === 'van' ? bh * 1.85 : kind === 'scooter' ? bh * 1.75 : bh * 1.55);
    const drawW = drawH * (vehImg.naturalWidth / Math.max(1, vehImg.naturalHeight));
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(vehImg, -drawW * 0.5, -drawH, drawW, drawH);
    if (kind === 'police') {
      const flashRed = Math.floor(timeSec * 6) % 2 === 0;
      ctx.fillStyle = flashRed ? 'rgba(239, 68, 68, 0.55)' : 'rgba(56, 189, 248, 0.55)';
      ctx.beginPath();
      ctx.arc(0, -drawH * 0.92, drawH * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (kind === 'scooter') {
    // Delivery e-bike scooter silhouette
    ctx.fillStyle = '#090d16';
    ctx.fillRect(-bw * 0.42, -bh * 0.45, bw * 0.24, bh * 0.45);
    ctx.fillRect(bw * 0.16, -bh * 0.45, bw * 0.24, bh * 0.45);
    ctx.fillStyle = color;
    ctx.fillRect(-bw * 0.36, -bh * 0.9, bw * 0.72, bh * 0.52);
    // Insulated delivery food box
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-bw * 0.4, -bh * 1.45, bw * 0.36, bh * 0.55);
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 1;
    ctx.strokeRect(-bw * 0.4, -bh * 1.45, bw * 0.36, bh * 0.55);
  } else {
    // Car/Van/Police body
    const bodyH = kind === 'van' ? bh * 1.08 : bh * 0.88;
    const cabinH = kind === 'van' ? bh * 0.62 : bh * 0.54;
    ctx.fillStyle = kind === 'police' ? '#e2e8f0' : color;
    ctx.fillRect(-bw * 0.5, -bodyH - bh * 0.2, bw, bodyH);
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(-bw * 0.5, -bodyH - bh * 0.2, bw, bodyH);

    // Cabin / roof
    const cabX = kind === 'van' ? -bw * 0.42 : -bw * 0.28;
    const cabW = kind === 'van' ? bw * 0.74 : bw * 0.54;
    ctx.fillStyle = kind === 'police' ? '#1e293b' : color;
    ctx.fillRect(cabX, -bodyH - cabinH - bh * 0.18, cabW, cabinH);
    ctx.strokeRect(cabX, -bodyH - cabinH - bh * 0.18, cabW, cabinH);

    // Side windows
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(cabX + cabW * 0.15, -bodyH - cabinH - bh * 0.08, cabW * 0.7, cabinH * 0.72);

    // Police livery stripe & strobe
    if (kind === 'police') {
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(-bw * 0.25, -bodyH * 0.72 - bh * 0.2, bw * 0.5, bodyH * 0.42);
      const flashRed = Math.floor(timeSec * 6) % 2 === 0;
      ctx.fillStyle = flashRed ? '#ef4444' : '#38bdf8';
      ctx.fillRect(-bw * 0.1, -bodyH - cabinH - bh * 0.44, bw * 0.12, bh * 0.26);
      ctx.fillStyle = flashRed ? '#38bdf8' : '#ef4444';
      ctx.fillRect(bw * 0.02, -bodyH - cabinH - bh * 0.44, bw * 0.12, bh * 0.26);
    }

    // Taillight & Wheels
    ctx.fillStyle = '#ff3e8a';
    ctx.fillRect(-bw * 0.52, -bodyH * 0.72, 2, bodyH * 0.4);
    ctx.fillStyle = '#090d16';
    ctx.fillRect(-bw * 0.36, -bh * 0.38, bw * 0.2, bh * 0.42);
    ctx.fillRect(bw * 0.16, -bh * 0.38, bw * 0.2, bh * 0.42);
  }

  ctx.restore();
}

export function renderRpgWorld(input: RpgRenderFrameInput): void {
  const {
    ctx,
    width,
    height,
    camTx,
    camTy,
    scale,
    timeSec,
    mapId,
    dayPhase,
    rainy,
    roadNet,
    vehicles,
    walkers,
    policeCar,
    showPolicePatrol,
    parkedCopPoint,
    worldNpcs,
    trashNodes,
    hero,
    walkPathPoints,
    walkDestPoint,
    thiefZones,
    nearby,
    streetLamps,
    locationOpenMap,
    locationTrendSet,
    locationBizStars,
  } = input;

  const mapBackdropSrc =
    mapId === 'living' ? './assets/map/diorama_living.png' : './assets/map/diorama_business.png';
  const backdropImg = getRasterImage(mapBackdropSrc);
  const hasRasterDiorama = Boolean(backdropImg);

  const gKey = `${mapId}_v6_${hasRasterDiorama ? 1 : 0}_${Math.round(width)}x${Math.round(height)}`;
  if (!groundCache.canvas || groundCache.key !== gKey) {
    groundCache.canvas = bakeDioramaGround(mapId, width, height, roadNet, backdropImg);
    groundCache.key = gKey;
  }

  ctx.save();
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#070910';
  ctx.fillRect(0, 0, width, height);

  ctx.translate(camTx, camTy);
  ctx.scale(scale, scale);

  const toScr = (wx: number, wy: number): [number, number] => {
    const p = projectWorldPoint(wx, wy);
    return [(p[0] / 100) * width, (p[1] / 100) * height];
  };
  const baseUnit = Math.max(2.1, width / 360);

  // 1. Baked HD-2D Oblique Ground, Distant Skyline, Harbor Quays, Lawns & Perspective Roads
  if (groundCache.canvas) {
    ctx.drawImage(groundCache.canvas, 0, 0, width, height);
  }

  // Animated water shimmer ripples (projected cleanly into bay / park pond)
  ctx.fillStyle = 'rgba(125, 211, 252, 0.28)';
  if (mapId === 'business') {
    for (let i = 0; i < 7; i++) {
      const [rx, ry] = toScr(4 + ((i * 3.8 + timeSec * 1.1) % 24), 3 + (i % 4) * 2.4);
      ctx.fillRect(rx, ry, 12, 1.8);
    }
  } else {
    for (let i = 0; i < 4; i++) {
      const [rx, ry] = toScr(45 + ((i * 2.5 + timeSec * 0.9) % 8), 18.5 + (i % 3) * 1.8);
      ctx.fillRect(rx, ry, 9, 1.8);
    }
  }

  // Wet puddle reflections when rainy
  const buildings = DIORAMA_BUILDINGS[mapId] ?? [];
  if (rainy) {
    for (const b of buildings) {
      if (locationOpenMap.get(b.locationId) === false) continue;
      const [cx, ry] = toScr((b.x1 + b.x2) * 0.5, Math.min(99, b.y2 + 2.2));
      const dScale = getPerspectiveDepthScale(b.y2);
      const puddleGrad = ctx.createRadialGradient(cx, ry, 2, cx, ry, 24 * dScale);
      puddleGrad.addColorStop(0, `${b.neonColor}48`);
      puddleGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = puddleGrad;
      ctx.beginPath();
      ctx.ellipse(cx, ry, 26 * dScale, 6 * dScale, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. Thief stealth zones & ground-click breadcrumb path
  for (const tz of thiefZones) {
    const [tx, ty] = toScr(tz.x, tz.y);
    const dScale = getPerspectiveDepthScale(tz.y);
    const pulse = 0.55 + Math.sin(timeSec * 4) * 0.3;
    ctx.strokeStyle =
      tz.alert >= 50
        ? `rgba(244, 63, 94, ${pulse.toFixed(2)})`
        : `rgba(192, 132, 252, ${pulse.toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.ellipse(tx, ty, 34 * dScale, 16 * dScale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (walkPathPoints.length >= 2 && walkDestPoint) {
    ctx.save();
    ctx.strokeStyle = 'rgba(42, 232, 220, 0.8)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([6, 6]);
    ctx.lineDashOffset = -timeSec * 26;
    ctx.beginPath();
    const p0 = toScr(walkPathPoints[0][0], walkPathPoints[0][1]);
    ctx.moveTo(p0[0], p0[1]);
    for (let i = 1; i < walkPathPoints.length; i++) {
      const pi = toScr(walkPathPoints[i][0], walkPathPoints[i][1]);
      ctx.lineTo(pi[0], pi[1]);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    const [rx, ry] = toScr(walkDestPoint[0], walkDestPoint[1]);
    const dScale = getPerspectiveDepthScale(walkDestPoint[1]);
    const ringR = (7 + Math.sin(timeSec * 6) * 2.5) * dScale;
    ctx.strokeStyle = '#2ae8dc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(rx, ry, ringR * 1.35, ringR * 0.65, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Unified Y-Sort Pass (2.5D Buildings + Trees + Lamps + Side Vehicles + Walkers + NPCs + Trash + Paper-Standee Hero)
  interface DrawItem {
    y: number;
    draw: () => void;
  }
  const drawables: DrawItem[] = [];

  for (const b of buildings) {
    const [, byPx] = toScr((b.x1 + b.x2) * 0.5, b.yAnchor);
    drawables.push({
      y: byPx,
      draw: () => {
        drawDioramaBuilding(ctx, b, {
          width,
          height,
          dayPhase,
          isOpen: locationOpenMap.get(b.locationId) ?? true,
          heroPos: { x: hero.x, y: hero.y },
          bizStars: locationBizStars.get(b.locationId) ?? 0,
          hasTrend: locationTrendSet.has(b.locationId),
          timeSec,
          hasRasterDiorama,
        });
      },
    });
  }

  for (const prop of DIORAMA_PROPS[mapId] ?? []) {
    const [, pyPx] = toScr(prop.x, prop.y);
    drawables.push({
      y: pyPx,
      draw: () => {
        drawDioramaProp(ctx, prop, {
          width,
          height,
          dayPhase,
          heroPos: { x: hero.x, y: hero.y },
          timeSec,
          hasRasterDiorama,
        });
      },
    });
  }

  // Side-profile traffic vehicles sorted inside Y-Sort so foreground buildings properly occlude rear streets!
  if (roadNet) {
    for (let idx = 0; idx < vehicles.length; idx++) {
      const v = vehicles[idx];
      const { x, y, angleDeg } = getVehicleRenderCoords(v, roadNet);
      const [vx, vy] = toScr(x, y);
      const dScale = getPerspectiveDepthScale(y);
      const rad = (angleDeg * Math.PI) / 180;
      const facingLeft = Math.cos(rad) < 0;
      const kind: 'sedan' | 'van' | 'scooter' =
        v.kind === 'van' ? 'van' : idx % 3 === 0 ? 'scooter' : 'sedan';
      const bw =
        (kind === 'van' ? 5.6 : kind === 'scooter' ? 3.8 : 4.65) * baseUnit * dScale;
      const bh = 2.4 * baseUnit * dScale;

      drawables.push({
        y: vy,
        draw: () => {
          drawSideProfileVehicle(ctx, vx, vy, {
            bw,
            bh,
            kind,
            color: v.color,
            facingLeft,
            lightsOn: dayPhase !== 'day',
            timeSec,
          });
        },
      });
    }

    if (showPolicePatrol && policeCar) {
      const pc = getVehicleRenderCoords(policeCar, roadNet);
      const [px, py] = toScr(pc.x, pc.y);
      const dScale = getPerspectiveDepthScale(pc.y);
      const rad = (pc.angleDeg * Math.PI) / 180;
      drawables.push({
        y: py,
        draw: () => {
          drawSideProfileVehicle(ctx, px, py, {
            bw: 5.55 * baseUnit * dScale,
            bh: 2.85 * baseUnit * dScale,
            kind: 'police',
            color: '#e2e8f0',
            facingLeft: Math.cos(rad) < 0,
            lightsOn: true,
            timeSec,
          });
        },
      });
    }
  }

  if (parkedCopPoint) {
    const [cx, cy] = toScr(parkedCopPoint[0], parkedCopPoint[1] + 5.2);
    const dScale = getPerspectiveDepthScale(parkedCopPoint[1] + 5.2);
    drawables.push({
      y: cy,
      draw: () => {
        drawSideProfileVehicle(ctx, cx, cy, {
          bw: 5.55 * baseUnit * dScale,
          bh: 2.85 * baseUnit * dScale,
          kind: 'police',
          color: '#e2e8f0',
          facingLeft: false,
          lightsOn: true,
          timeSec,
        });
      },
    });
  }

  // Background pedestrian paper standees (0.42 factor)
  if (roadNet) {
    for (let idx = 0; idx < walkers.length; idx++) {
      const w = walkers[idx];
      const wc = getWalkerRenderCoords(w, roadNet);
      const [wx, wy] = toScr(wc.x, wc.y);
      const dScale = getPerspectiveDepthScale(wc.y);
      const walkerVariant = WALKER_SPRITE_VARIANTS[idx % WALKER_SPRITE_VARIANTS.length];
      drawables.push({
        y: wy,
        draw: () => {
          drawPaperStandeePerson(ctx, wx, wy, {
            scalePx: baseUnit * 0.42 * dScale,
            shirt: w.color,
            coat: w.color,
            trim: '#f8fafc',
            facing: wc.facingLeft ? 'left' : 'right',
            walkPhase: timeSec * 10 + w.progress,
            isMoving: w.pauseTimer <= 0,
            wealthTier: 1,
            isNpc: true,
            spritePath: `./assets/sprites/walkers/${walkerVariant}.png`,
          });
        },
      });
    }
  }

  for (const node of trashNodes) {
    const [nx, ny] = toScr(node.x, node.y);
    const dScale = getPerspectiveDepthScale(node.y);
    const isNear = nearby?.kind === 'trash' && nearby.trash.id === node.id;
    drawables.push({
      y: ny,
      draw: () => {
        const pulseR = ((isNear ? 10 : 7.5) + Math.sin(timeSec * 5) * 1.8) * dScale;
        ctx.fillStyle = isNear ? 'rgba(74, 222, 128, 0.36)' : 'rgba(74, 222, 128, 0.2)';
        ctx.beginPath();
        ctx.ellipse(nx, ny, pulseR, pulseR * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#14532d';
        ctx.fillRect(nx - 5 * dScale, ny - 7 * dScale, 10 * dScale, 8 * dScale);
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(nx - 5 * dScale, ny - 7 * dScale, 10 * dScale, 8 * dScale);
        ctx.fillStyle = '#dcfce7';
        ctx.font = 'bold 9px "Fusion Pixel 12px", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(node.label, nx, ny - 10 * dScale);
      },
    });
  }

  // Named NPC paper standees (0.55 factor)
  for (const wn of worldNpcs) {
    const [nx, ny] = toScr(wn.x, wn.y);
    const dScale = getPerspectiveDepthScale(wn.y);
    const npcU = baseUnit * 0.55 * dScale;
    const isNear = nearby?.kind === 'npc' && nearby.worldNpc.npc.id === wn.npc.id;
    const hatKind: 'none' | 'cap' | 'helmet' =
      wn.npc.id === 'district_cop' || wn.npc.id === 'captain_ma'
        ? 'cap'
        : wn.npc.id === 'station_master_liu' || wn.npc.id === 'director_zheng'
          ? 'helmet'
          : 'none';

    drawables.push({
      y: ny,
      draw: () => {
        drawPaperStandeePerson(ctx, nx, ny, {
          scalePx: npcU,
          shirt: wn.shirtColor,
          coat: wn.shirtColor,
          trim: wn.accentColor,
          facing: 'down',
          walkPhase: timeSec * 2 + nx * 0.1,
          isMoving: false,
          wealthTier: 1,
          isNpc: true,
          hatKind,
          highlightColor: isNear ? '#fbbf24' : undefined,
          spritePath: `./assets/sprites/npcs/${wn.npc.id}.png`,
        });
        const shortName = wn.npc.name.split('（')[0];
        ctx.font = 'bold 9px "Fusion Pixel 12px", sans-serif';
        const tw = ctx.measureText(shortName).width + 8;
        const nameY = ny - 13.6 * npcU - 12;
        ctx.fillStyle = isNear ? 'rgba(69, 26, 3, 0.94)' : 'rgba(11, 15, 26, 0.88)';
        ctx.fillRect(nx - tw / 2, nameY, tw, 12);
        ctx.strokeStyle = isNear ? '#fbbf24' : wn.accentColor;
        ctx.lineWidth = 1.1;
        ctx.strokeRect(nx - tw / 2, nameY, tw, 12);
        ctx.fillStyle = isNear ? '#fef08a' : '#f1f5f9';
        ctx.textAlign = 'center';
        ctx.fillText(shortName, nx, nameY + 9.5);
      },
    });
  }

  // Hero paper standee (0.62 factor — always front-facing, horizontally flipped left/right)
  const [hx, hy] = toScr(hero.x, hero.y);
  const heroDepth = getPerspectiveDepthScale(hero.y);
  const heroU = baseUnit * 0.62 * heroDepth;
  drawables.push({
    y: hy,
    draw: () => {
      if (hero.isMoving) {
        const puffCount = hero.sprinting ? 3 : 1;
        for (let i = 0; i < puffCount; i++) {
          const offset = ((timeSec * 16 + i * 4) % 8) * 0.7;
          const dirX = hero.facing === 'left' ? 1 : hero.facing === 'right' ? -1 : 0;
          const dirY = hero.facing === 'up' ? 1 : hero.facing === 'down' ? -1 : 0;
          ctx.fillStyle = hero.sprinting ? 'rgba(255, 183, 3, 0.45)' : 'rgba(226, 232, 240, 0.35)';
          ctx.fillRect(hx + dirX * offset - 1.5, hy + dirY * offset * 0.4 - 1.5, 2.5, 2.5);
        }
      }

      if (hero.wealthTier === 3) {
        const auraR = 11 * heroDepth + Math.sin(timeSec * 4) * 1.5;
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(hx, hy, auraR, auraR * 0.4, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      const coatColor =
        hero.wealthTier === 3
          ? '#111827'
          : hero.wealthTier === 2
            ? '#1e293b'
            : hero.wealthTier === 1
              ? hero.accentColor
              : '#334155';

      const heroSpriteId =
        hero.wealthTier === 3
          ? 'tycoon'
          : hero.wealthTier === 2
            ? 'entrepreneur'
            : hero.originId || 'urban_village_youth';

      drawPaperStandeePerson(ctx, hx, hy, {
        scalePx: heroU,
        shirt: hero.wealthTier >= 2 ? '#f8fafc' : '#1e2538',
        coat: coatColor,
        trim: hero.wealthTier === 3 ? '#fbbf24' : hero.wealthTier === 2 ? '#ef4444' : hero.accentColor,
        facing: hero.facing,
        walkPhase: hero.isMoving ? timeSec * (hero.sprinting ? 18 : 11.5) : timeSec * 2.2,
        isMoving: hero.isMoving,
        wealthTier: hero.wealthTier,
        highlightColor: hero.sprinting ? '#fbbf24' : '#2ae8dc',
        spritePath: `./assets/sprites/hero/${heroSpriteId}.png`,
      });
    },
  });

  drawables.sort((a, b) => a.y - b.y);
  for (const item of drawables) {
    item.draw();
  }

  // 4. Day/Night Grading Pass + Enhanced Warm Sunset Dusk & Night Additive Bloom
  if (dayPhase === 'night') {
    ctx.fillStyle = 'rgba(8, 12, 34, 0.42)';
    ctx.fillRect(0, 0, width, height);
  } else if (dayPhase === 'dusk') {
    const duskGrad = ctx.createLinearGradient(0, 0, width * 0.7, height);
    duskGrad.addColorStop(0, 'rgba(251, 146, 60, 0.22)');
    duskGrad.addColorStop(0.55, 'rgba(244, 114, 182, 0.14)');
    duskGrad.addColorStop(1, 'rgba(88, 28, 135, 0.2)');
    ctx.fillStyle = duskGrad;
    ctx.fillRect(0, 0, width, height);
  } else if (dayPhase === 'dawn') {
    const dawnGrad = ctx.createLinearGradient(0, 0, 0, height);
    dawnGrad.addColorStop(0, 'rgba(56, 189, 248, 0.12)');
    dawnGrad.addColorStop(1, 'rgba(253, 186, 116, 0.1)');
    ctx.fillStyle = dawnGrad;
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.fillStyle = 'rgba(254, 249, 195, 0.04)';
    ctx.fillRect(0, 0, width, height);
  }

  // Additive HD-2D Bloom (pronounced warm amber golden bloom at Dusk AND vivid neon+warm at Night)
  const bloomIntensity =
    dayPhase === 'night' ? 1.06 : dayPhase === 'dusk' ? 0.94 : dayPhase === 'dawn' ? 0.46 : 0.24;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const lampPulse = 0.88 + Math.sin(timeSec * 2.4) * 0.12;
  for (const lamp of streetLamps) {
    const [lx, ly] = toScr(lamp.x, lamp.y);
    const dScale = getPerspectiveDepthScale(lamp.y);
    const rad = (dayPhase === 'dusk' ? 74 : 62) * lampPulse * dScale;
    const grad = ctx.createRadialGradient(lx, ly - 10 * dScale, 2, lx, ly - 10 * dScale, rad);
    const c1 = dayPhase === 'dusk' ? '255, 196, 98' : '255, 214, 118';
    const c2 = dayPhase === 'dusk' ? '249, 115, 22' : '251, 146, 60';
    grad.addColorStop(0, `rgba(${c1}, ${(0.42 * bloomIntensity).toFixed(3)})`);
    grad.addColorStop(0.45, `rgba(${c2}, ${(0.18 * bloomIntensity).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(lx, ly - 10 * dScale, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const b of buildings) {
    if (locationOpenMap.get(b.locationId) === false) continue;
    const [bx, by] = toScr((b.x1 + b.x2) * 0.5, b.y2);
    const dScale = getPerspectiveDepthScale(b.y2);
    const rad = Math.max(42, ((b.x2 - b.x1) / 100) * width * 0.52) * dScale;
    const grad = ctx.createRadialGradient(bx, by - 8 * dScale, 3, bx, by - 8 * dScale, rad);
    const aHex = Math.round(Math.min(0.42, 0.28 * bloomIntensity) * 255)
      .toString(16)
      .padStart(2, '0');
    grad.addColorStop(0, `${b.neonColor}${aHex}`);
    if (dayPhase === 'dusk') {
      grad.addColorStop(0.55, 'rgba(251, 146, 60, 0.14)');
    }
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(bx, by - 8 * dScale, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Drifting Dawn / Rain Mist wisps
  if (rainy || dayPhase === 'dawn') {
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const mx = ((timeSec * (14 + i * 3) + i * 240) % (width + 240)) - 120;
      const my = ((i * 127 + 60) % (height * 0.85)) + 30;
      const mist = ctx.createRadialGradient(mx, my, 10, mx, my, 130);
      mist.addColorStop(0, rainy ? 'rgba(186, 230, 253, 0.08)' : 'rgba(224, 242, 254, 0.06)');
      mist.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = mist;
      ctx.fillRect(mx - 130, my - 55, 260, 110);
    }
    ctx.restore();
  }

  ctx.restore();

  // 5. Out-of-focus Foreground Lens Framing Trees/Lanterns + Rain + Strong Tilt-Shift Bokeh DoF
  drawForegroundCanopyFraming(ctx, width, height, dayPhase, timeSec);

  if (rainy) {
    ctx.save();
    ctx.strokeStyle = 'rgba(147, 217, 255, 0.36)';
    ctx.lineWidth = 1.25;
    const count = 68;
    const shift = (timeSec * 440) % height;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const rx = ((i * 97 + timeSec * 130) % (width + 80)) - 40;
      const ry = ((i * 73 + shift) % (height + 60)) - 30;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 9, ry + 26);
    }
    ctx.stroke();
    ctx.restore();
  }

  applyTiltShiftDoF(ctx, width, height);
}

/**
 * Foreground lens-edge canopy clusters & warm bokeh orbs sitting closer to the camera,
 * blurred smoothly by applyTiltShiftDoF right afterwards.
 */
function drawForegroundCanopyFraming(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  dayPhase: DayPhase,
  timeSec: number,
): void {
  const sway = Math.sin(timeSec * 1.4) * 3;
  const leafDark = dayPhase === 'night' ? '#0a2216' : '#14532d';
  const leafLite = dayPhase === 'dusk' ? '#854d0e' : dayPhase === 'night' ? '#166534' : '#22c55e';

  ctx.save();
  ctx.globalAlpha = 0.72;
  const corners: Array<{ x: number; y: number; r: number }> = [
    { x: width * 0.02 + sway, y: height * 0.99, r: 44 },
    { x: width * 0.07 + sway * 0.6, y: height * 1.01, r: 34 },
    { x: width * 0.98 - sway, y: height * 0.99, r: 46 },
    { x: width * 0.93 - sway * 0.6, y: height * 1.01, r: 34 },
  ];
  for (const c of corners) {
    ctx.fillStyle = leafDark;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = leafLite;
    ctx.beginPath();
    ctx.arc(c.x - 6, c.y - 10, c.r * 0.62, 0, Math.PI * 2);
    ctx.fill();
  }

  if (dayPhase === 'dusk' || dayPhase === 'night') {
    ctx.fillStyle = dayPhase === 'dusk' ? 'rgba(255, 196, 86, 0.22)' : 'rgba(253, 224, 71, 0.18)';
    ctx.beginPath();
    ctx.arc(width * 0.15, height * 0.95, 22, 0, Math.PI * 2);
    ctx.arc(width * 0.85, height * 0.94, 24, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Dual-scale miniature tilt-shift blur bands (far north top 18% & foreground bottom 20%)
 * leaving central ~62% gameplay plane crisp.
 */
function applyTiltShiftDoF(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): void {
  const bwA = Math.max(64, Math.floor(width * 0.22));
  const bhA = Math.max(36, Math.floor(height * 0.22));
  const bwB = Math.max(36, Math.floor(width * 0.11));
  const bhB = Math.max(20, Math.floor(height * 0.11));

  if (!blurBufferA) blurBufferA = document.createElement('canvas');
  if (!blurBufferB) blurBufferB = document.createElement('canvas');
  if (blurBufferA.width !== bwA || blurBufferA.height !== bhA) {
    blurBufferA.width = bwA;
    blurBufferA.height = bhA;
  }
  if (blurBufferB.width !== bwB || blurBufferB.height !== bhB) {
    blurBufferB.width = bwB;
    blurBufferB.height = bhB;
  }

  const bCtxA = blurBufferA.getContext('2d');
  const bCtxB = blurBufferB.getContext('2d');
  if (!bCtxA || !bCtxB) return;

  bCtxA.clearRect(0, 0, bwA, bhA);
  bCtxA.drawImage(ctx.canvas, 0, 0, ctx.canvas.width, ctx.canvas.height, 0, 0, bwA, bhA);
  bCtxB.clearRect(0, 0, bwB, bhB);
  bCtxB.drawImage(blurBufferA, 0, 0, bwA, bhA, 0, 0, bwB, bhB);

  const topFar = Math.round(height * 0.18);
  const topInner = Math.round(height * 0.10);
  const botFarStart = Math.round(height * 0.81);
  const botInnerStart = Math.round(height * 0.89);

  ctx.save();
  ctx.imageSmoothingEnabled = true;

  // Soft outer transition blur
  ctx.globalAlpha = 0.42;
  ctx.drawImage(blurBufferA, 0, 0, bwA, Math.max(1, Math.round(bhA * 0.18)), 0, 0, width, topFar);
  ctx.drawImage(
    blurBufferA,
    0,
    Math.max(0, Math.round(bhA * 0.81)),
    bwA,
    Math.max(1, bhA - Math.round(bhA * 0.81)),
    0,
    botFarStart,
    width,
    height - botFarStart,
  );

  // Deeper miniature bokeh at extreme top/bottom frame borders
  ctx.globalAlpha = 0.56;
  ctx.drawImage(blurBufferB, 0, 0, bwB, Math.max(1, Math.round(bhB * 0.11)), 0, 0, width, topInner);
  ctx.drawImage(
    blurBufferB,
    0,
    Math.max(0, Math.round(bhB * 0.88)),
    bwB,
    Math.max(1, bhB - Math.round(bhB * 0.88)),
    0,
    botInnerStart,
    width,
    height - botInnerStart,
  );

  // Subtle miniature camera lens vignette
  ctx.globalAlpha = 1;
  const topGrad = ctx.createLinearGradient(0, 0, 0, topFar * 1.15);
  topGrad.addColorStop(0, 'rgba(6, 9, 18, 0.38)');
  topGrad.addColorStop(1, 'rgba(6, 9, 18, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, width, topFar * 1.15);

  const botGrad = ctx.createLinearGradient(0, botFarStart * 0.96, 0, height);
  botGrad.addColorStop(0, 'rgba(6, 9, 18, 0)');
  botGrad.addColorStop(1, 'rgba(6, 9, 18, 0.46)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, botFarStart * 0.96, width, height - botFarStart * 0.96);

  ctx.restore();
}

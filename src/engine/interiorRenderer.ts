import type { DayPhase, InteriorDef, InteriorFurnitureSpec } from '../types/game';
import type { IndoorInteractable, IndoorNpcEntity } from './interiorEngine';
import type { Point2D } from './roadGraph';
import { getRasterImage } from './rpgCanvasRenderer';
import type { HeroFacingDir } from './rpgWorld';

export interface InteriorRenderInput {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  timeSec: number;
  dayPhase: DayPhase;
  interior: InteriorDef;
  hero: {
    x: number;
    y: number;
    facing: HeroFacingDir;
    isMoving: boolean;
    wealthTier: 0 | 1 | 2 | 3;
    originId: string;
    accentColor: string;
  };
  npcs: IndoorNpcEntity[];
  nearest: IndoorInteractable | null;
  walkPath: Point2D[];
  walkDest: Point2D | null;
}

function drawFurniturePiece(
  ctx: CanvasRenderingContext2D,
  f: InteriorFurnitureSpec,
  width: number,
  height: number,
  heroPx: { x: number; y: number },
  timeSec: number,
) {
  const x1 = (f.x1 / 100) * width;
  const x2 = (f.x2 / 100) * width;
  const y1 = (f.y1 / 100) * height;
  const y2 = (f.y2 / 100) * height;
  const w = Math.max(16, x2 - x1);
  const footH = Math.max(10, y2 - y1);
  const hPct = f.heightPct ?? 10;
  const extH = (hPct / 100) * height;
  const topY = y1 - extH * 0.45;
  const frontTopY = y2 - extH * 0.65;

  const isOccluding =
    heroPx.y < y2 - 2 &&
    heroPx.y >= topY - 10 &&
    heroPx.x >= x1 - 6 &&
    heroPx.x <= x2 + 6 &&
    f.kind !== 'pond' &&
    f.kind !== 'track';

  ctx.save();
  if (isOccluding) ctx.globalAlpha = 0.48;

  if (f.kind === 'pond') {
    const cx = (x1 + x2) * 0.5;
    const cy = (y1 + y2) * 0.5;
    ctx.fillStyle = '#0c4a6e';
    ctx.beginPath();
    ctx.ellipse(cx, cy, w * 0.5, footH * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = f.accent ?? '#7dd3fc';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = 'rgba(186, 230, 253, 0.35)';
    ctx.fillRect(cx - 18 + Math.sin(timeSec * 2) * 8, cy - 4, 24, 2);
    ctx.fillRect(cx + 4 - Math.sin(timeSec * 1.7) * 6, cy + 8, 18, 2);
    ctx.restore();
    return;
  }

  if (f.kind === 'track') {
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(x1, y1, w, footH);
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
    ctx.lineWidth = 1.5;
    for (let i = 1; i <= 3; i++) {
      const ly = y1 + (footH * i) / 4;
      ctx.beginPath();
      ctx.moveTo(x1 + 4, ly);
      ctx.lineTo(x2 - 4, ly);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // Contact shadow
  ctx.fillStyle = 'rgba(4, 6, 14, 0.52)';
  ctx.fillRect(x1 + 3, y2 - 2, w + 4, 7);

  if (f.kind === 'fountain') {
    const cx = (x1 + x2) * 0.5;
    const cy = (y1 + y2) * 0.5;
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.ellipse(cx, cy, w * 0.5, footH * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 3, w * 0.4, footH * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    const jet = 8 + Math.sin(timeSec * 6) * 3;
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(cx - 2, cy - 10 - jet, 4, jet + 6);
    ctx.restore();
    return;
  }

  // Front vertical body
  ctx.fillStyle = f.color;
  ctx.fillRect(x1, frontTopY, w, y2 - frontTopY);
  // Dark bottom bevel & outline
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(x1, y2 - 4, w, 4);
  ctx.strokeStyle = '#070a12';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(x1, frontTopY, w, y2 - frontTopY);

  // Top flat tabletop / shelf roof plane
  ctx.fillStyle = f.color;
  ctx.fillRect(x1, topY, w, Math.max(8, frontTopY - topY));
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x1, topY, w, Math.max(8, frontTopY - topY));
  ctx.strokeStyle = f.accent ?? '#94a3b8';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(x1, topY, w, Math.max(8, frontTopY - topY));

  // Signature prop details
  if (f.kind === 'mahjong') {
    ctx.fillStyle = '#166534';
    ctx.fillRect(x1 + 5, topY + 4, w - 10, Math.max(6, frontTopY - topY - 8));
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x1 + w * 0.35, topY + 6, w * 0.3, 3);
    ctx.fillRect(x1 + w * 0.35, frontTopY - 7, w * 0.3, 3);
  } else if (f.kind === 'chess') {
    ctx.fillStyle = '#d97706';
    ctx.fillRect(x1 + w * 0.3, topY + 4, w * 0.4, Math.max(6, frontTopY - topY - 8));
    ctx.fillStyle = '#090d16';
    ctx.fillRect(x1 + w * 0.38, topY + 6, 4, 4);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(x1 + w * 0.56, topY + 6, 4, 4);
  } else if (f.kind === 'shelves' || f.kind === 'counter') {
    for (let px = x1 + 6; px < x2 - 8; px += 14) {
      ctx.fillStyle = f.accent ?? '#fbbf24';
      ctx.fillRect(px, topY + 3, 7, 5);
    }
  } else if (f.kind === 'atm' || f.kind === 'machine' || f.kind === 'arcade') {
    ctx.fillStyle = Math.floor(timeSec * 3) % 2 === 0 ? '#2ae8dc' : '#38bdf8';
    ctx.fillRect(x1 + 6, topY + 4, w - 12, Math.max(8, (frontTopY - topY) * 0.6));
  } else if (f.kind === 'prison_bars') {
    ctx.fillStyle = '#94a3b8';
    for (let bx = x1 + 6; bx < x2 - 4; bx += 9) {
      ctx.fillRect(bx, topY, 3, y2 - topY);
    }
  } else if (f.kind === 'jukebox') {
    ctx.fillStyle = Math.floor(timeSec * 4) % 2 === 0 ? '#ff3e8a' : '#fbbf24';
    ctx.fillRect(x1 + w * 0.25, topY + 3, w * 0.5, 6);
  }

  if (f.label) {
    ctx.font = 'bold 9px "Fusion Pixel 12px", sans-serif';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(f.label).width + 8;
    ctx.fillStyle = 'rgba(9, 13, 24, 0.85)';
    ctx.fillRect((x1 + x2 - tw) * 0.5, topY - 12, tw, 12);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(f.label, (x1 + x2) * 0.5, topY - 3);
  }

  ctx.restore();
}

export function renderInteriorScene(input: InteriorRenderInput): void {
  const {
    ctx,
    width,
    height,
    timeSec,
    dayPhase,
    interior,
    hero,
    npcs,
    nearest,
    walkPath,
    walkDest,
  } = input;

  const toX = (px: number) => (px / 100) * width;
  const toY = (py: number) => (py / 100) * height;
  const wallBottomY = toY(20);

  ctx.clearRect(0, 0, width, height);

  // 1. Back Wall & Ambient Lighting
  ctx.fillStyle = interior.wallColor;
  ctx.fillRect(0, 0, width, wallBottomY);

  if (interior.isOutdoorPark) {
    const sky = ctx.createLinearGradient(0, 0, 0, wallBottomY);
    sky.addColorStop(0, dayPhase === 'night' ? '#070b18' : dayPhase === 'dusk' ? '#4c1d45' : '#1e3a5f');
    sky.addColorStop(1, interior.wallColor);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, wallBottomY);
  } else {
    // Wall windows showing outdoor dayPhase sky glow + indoor neon strip
    for (const wxPct of [20, 50, 80]) {
      const wx = toX(wxPct);
      ctx.fillStyle = dayPhase === 'day' ? '#38bdf8' : dayPhase === 'dusk' ? '#fb923c' : '#0f172a';
      ctx.fillRect(wx - 34, toY(4), 68, toY(11));
      ctx.strokeStyle = interior.trimColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(wx - 34, toY(4), 68, toY(11));
    }
    ctx.fillStyle = interior.trimColor;
    ctx.fillRect(0, wallBottomY - 4, width, 4);
  }

  // 2. Perspective Tiled Floor
  ctx.fillStyle = interior.floorColor;
  ctx.fillRect(0, wallBottomY, width, height - wallBottomY);

  ctx.strokeStyle = interior.floorTileColor;
  ctx.lineWidth = 1.4;
  for (let i = -8; i <= 18; i++) {
    const topX = width * 0.5 + (i - 5) * (width * 0.065);
    const botX = width * 0.5 + (i - 5) * (width * 0.105);
    ctx.beginPath();
    ctx.moveTo(topX, wallBottomY);
    ctx.lineTo(botX, height);
    ctx.stroke();
  }
  for (let py = 28; py < 100; py += 9) {
    ctx.beginPath();
    ctx.moveTo(0, toY(py));
    ctx.lineTo(width, toY(py));
    ctx.stroke();
  }

  // Warm ambient floor glow pool
  const ambGrad = ctx.createRadialGradient(width * 0.5, height * 0.55, 16, width * 0.5, height * 0.55, width * 0.48);
  ambGrad.addColorStop(0, `${interior.ambientGlow}22`);
  ambGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = ambGrad;
  ctx.fillRect(0, wallBottomY, width, height - wallBottomY);

  // 3. Entrance / Exit Threshold Mat
  const doorX = toX(interior.doorPos[0]);
  const doorY = toY(interior.doorPos[1]);
  ctx.fillStyle = 'rgba(251, 191, 36, 0.28)';
  ctx.fillRect(doorX - 36, doorY - 12, 72, 22);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2;
  ctx.strokeRect(doorX - 36, doorY - 12, 72, 22);

  // Click-to-walk breadcrumb
  if (walkPath.length >= 2 && walkDest) {
    ctx.save();
    ctx.strokeStyle = 'rgba(42, 232, 220, 0.78)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([6, 5]);
    ctx.lineDashOffset = -timeSec * 24;
    ctx.beginPath();
    ctx.moveTo(toX(walkPath[0][0]), toY(walkPath[0][1]));
    for (let i = 1; i < walkPath.length; i++) {
      ctx.lineTo(toX(walkPath[i][0]), toY(walkPath[i][1]));
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#2ae8dc';
    ctx.beginPath();
    ctx.ellipse(toX(walkDest[0]), toY(walkDest[1]), 12, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 4. Hotspot Ground Markers (glowing interactive rings on the floor)
  for (const h of interior.hotspots) {
    const hx = toX(h.x);
    const hy = toY(h.y);
    const isNear = nearest?.kind === 'hotspot' && nearest.hotspot.id === h.id;
    const pulse = 12 + Math.sin(timeSec * 4.5) * 2;
    ctx.fillStyle =
      h.kind === 'exit'
        ? 'rgba(251, 191, 36, 0.25)'
        : h.kind === 'work'
          ? 'rgba(255, 62, 138, 0.26)'
          : h.kind === 'leisure'
            ? 'rgba(74, 222, 128, 0.25)'
            : 'rgba(42, 232, 220, 0.24)';
    ctx.beginPath();
    ctx.ellipse(hx, hy, pulse * 1.15, pulse * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isNear ? '#fef08a' : interior.trimColor;
    ctx.lineWidth = isNear ? 2.2 : 1.3;
    ctx.stroke();
  }

  // 5. Y-Sorted Furniture + Scheduled NPC Standees + Hero Standee
  const heroPx = { x: toX(hero.x), y: toY(hero.y) };
  const drawables: Array<{ y: number; draw: () => void }> = [];

  for (const f of interior.furniture) {
    drawables.push({
      y: toY(f.y2),
      draw: () => drawFurniturePiece(ctx, f, width, height, heroPx, timeSec),
    });
  }

  const spriteH = Math.max(40, height * 0.115);

  const drawStandee = (
    px: number,
    py: number,
    src: string,
    facingLeft: boolean,
    moving: boolean,
    phase: number,
    ringColor?: string,
    badgeLabel?: string,
    highlighted?: boolean,
  ) => {
    const img = getRasterImage(src);
    ctx.fillStyle = 'rgba(4, 6, 12, 0.62)';
    ctx.beginPath();
    ctx.ellipse(px, py + 2, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (ringColor) {
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(px, py + 2, 17, 6.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    const hop = moving ? Math.abs(Math.sin(phase)) * -4 : 0;
    const tilt = moving ? Math.sin(phase) * 0.055 : Math.sin(phase * 0.4) * 0.012;
    ctx.save();
    ctx.translate(px, py + hop);
    ctx.rotate(tilt);
    if (facingLeft) ctx.scale(-1, 1);

    if (img) {
      const w = spriteH * (img.naturalWidth / Math.max(1, img.naturalHeight));
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, -w * 0.5, -spriteH, w, spriteH);
    } else {
      ctx.fillStyle = hero.accentColor;
      ctx.fillRect(-10, -spriteH, 20, spriteH);
    }
    ctx.restore();

    if (badgeLabel) {
      ctx.font = 'bold 10px "Fusion Pixel 12px", sans-serif';
      const tw = ctx.measureText(badgeLabel).width + 10;
      const ny = py - spriteH - 16;
      ctx.fillStyle = highlighted ? 'rgba(69, 26, 3, 0.94)' : 'rgba(11, 15, 26, 0.9)';
      ctx.fillRect(px - tw * 0.5, ny, tw, 14);
      ctx.strokeStyle = highlighted ? '#fbbf24' : '#2ae8dc';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(px - tw * 0.5, ny, tw, 14);
      ctx.fillStyle = highlighted ? '#fef08a' : '#f1f5f9';
      ctx.textAlign = 'center';
      ctx.fillText(badgeLabel, px, ny + 10.5);
    }
  };

  for (const n of npcs) {
    const nx = toX(n.x);
    const ny = toY(n.y);
    const isNear = nearest?.kind === 'npc' && nearest.indoorNpc.npc.id === n.npc.id;
    drawables.push({
      y: ny,
      draw: () =>
        drawStandee(
          nx,
          ny,
          `./assets/sprites/npcs/${n.npc.id}.png`,
          n.facing === 'left',
          false,
          timeSec * 2 + nx * 0.05,
          isNear ? '#fbbf24' : undefined,
          n.npc.name.split('（')[0],
          isNear,
        ),
    });
  }

  const heroKey =
    hero.wealthTier === 3 ? 'tycoon' : hero.wealthTier === 2 ? 'entrepreneur' : hero.originId || 'urban_village_youth';
  drawables.push({
    y: heroPx.y,
    draw: () =>
      drawStandee(
        heroPx.x,
        heroPx.y,
        `./assets/sprites/hero/${heroKey}.png`,
        hero.facing === 'left',
        hero.isMoving,
        hero.isMoving ? timeSec * 12 : timeSec * 2,
        '#2ae8dc',
      ),
  });

  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();

  // Gentle room atmospheric edge vignette
  const vig = ctx.createRadialGradient(width * 0.5, height * 0.5, width * 0.25, width * 0.5, height * 0.5, width * 0.65);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(4,6,14,0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);
}

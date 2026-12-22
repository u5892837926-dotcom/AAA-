import React from 'react';
import type { LocationDef, MapId } from '../types/game';
import type { WorldNpcEntity } from '../engine/rpgWorld';
import type { TimeOfDayInfo } from '../engine/worldClock';

interface MinimapClockWidgetProps {
  activeMapId: MapId;
  timeInfo: TimeOfDayInfo;
  rainy: boolean;
  heroPos: { x: number; y: number };
  locations: LocationDef[];
  worldNpcs: WorldNpcEntity[];
  trendLocationIds: Set<string>;
  openMap: Map<string, boolean>;
  hiddenByDrawer: boolean;
  onStepClock: () => void;
  onSelectLocation: (loc: LocationDef) => void;
}

export const MinimapClockWidget: React.FC<MinimapClockWidgetProps> = ({
  activeMapId,
  timeInfo,
  rainy,
  heroPos,
  locations,
  worldNpcs,
  trendLocationIds,
  openMap,
  hiddenByDrawer,
  onStepClock,
  onSelectLocation,
}) => {
  if (hiddenByDrawer) return null;

  const minimapImg =
    activeMapId === 'living'
      ? './assets/map/minimap_living.png'
      : './assets/map/minimap_business.png';

  const handleMinimapClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    const clickY = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
    let best: LocationDef | null = null;
    let bestD = Infinity;
    for (const loc of locations) {
      const d = Math.hypot(loc.x - clickX, loc.y - clickY);
      if (d < bestD) {
        bestD = d;
        best = loc;
      }
    }
    if (best) onSelectLocation(best);
  };

  return (
    <aside className="rpg-minimap-widget" aria-label="城市小地图与昼夜时钟">
      <div className="rpg-clock-header">
        <div className="rpg-clock-readout">
          <span className="clock-icon">{timeInfo.icon}</span>
          <div>
            <div className="clock-phase-line">
              <strong>{timeInfo.phaseLabel}</strong> · {timeInfo.hhmm}
            </div>
            <div className="clock-sub-line">
              {rainy ? '🌧️ 阵雨湿滑' : '✨ 城市微风'} · {activeMapId === 'business' ? '产业区' : '生活区'}
            </div>
          </div>
        </div>
        <button
          type="button"
          className="pixel-btn rpg-clock-step-btn"
          onClick={onStepClock}
          title="推进昼夜时段（清晨 → 正午 → 黄昏 → 深夜，不消耗回合）"
        >
          ⏩ 时辰
        </button>
      </div>

      <div
        className={`rpg-minimap-radar phase-${timeInfo.phase}`}
        onClick={handleMinimapClick}
        title="点击小地图快速前往对应区域（保留原版平面手绘底图作雷达视图）"
      >
        <img src={minimapImg} alt="区域小地图" className="minimap-base-img" draggable={false} />
        <div className="minimap-time-tint" />

        {locations.map((loc) => {
          const isTrend = trendLocationIds.has(loc.id);
          const isOpen = openMap.get(loc.id) ?? true;
          return (
            <span
              key={loc.id}
              className={`minimap-loc-dot ${isTrend ? 'trending' : ''} ${!isOpen ? 'closed' : ''}`}
              style={{ left: `${loc.x}%`, top: `${loc.y}%` }}
              title={`${loc.name}${!isOpen ? '（深夜打烊）' : ''}`}
            />
          );
        })}

        {worldNpcs.map((wn) => (
          <span
            key={wn.npc.id}
            className="minimap-npc-dot"
            style={{ left: `${wn.x}%`, top: `${wn.y}%`, background: wn.accentColor }}
            title={`${wn.npc.name.split('（')[0]} 当前位置`}
          />
        ))}

        <span
          className="minimap-hero-cursor"
          style={{ left: `${heroPos.x}%`, top: `${heroPos.y}%` }}
          title="主角当前坐标"
        />
      </div>
    </aside>
  );
};

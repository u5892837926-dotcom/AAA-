import React from 'react';
import type { LocationIconType, RouteCategory } from '../types/game';

const ORIGIN_ACCENT_COLORS: Record<string, string> = {
  urban_village_youth: '#2ae8dc',
  small_town_grind: '#38bdf8',
  demolition_heir: '#ffb703',
  rich_second_gen: '#ff3e8a',
  migrant_worker: '#fb923c',
  night_market_heir: '#f59e0b',
  scrapyard_heir: '#4ade80',
  short_drama_extra: '#c084fc',
  compound_insider: '#60a5fa',
  mcn_reject: '#ec4899',
  housekeeper_son: '#14b8a6',
  thief_apprentice: '#a855f7',
  gambling_runner: '#ef4444',
  counterfeit_apprentice: '#818cf8',
  dock_smuggler_son: '#06b6d4',
  blackhat_script_kid: '#22c55e',
};

export function getOriginAccentColor(originId: string): string {
  return ORIGIN_ACCENT_COLORS[originId] ?? '#2ae8dc';
}

export type HeroFacing = 'down' | 'up' | 'left' | 'right';

export const ProtagonistSprite: React.FC<{
  originId: string;
  isMoving: boolean;
  wealthTier?: 0 | 1 | 2 | 3;
  facing?: HeroFacing;
}> = ({ originId, isMoving, wealthTier = 0, facing = 'down' }) => {
  const originAccent = getOriginAccentColor(originId);

  // Dress stage: 0 = 摆摊围裙, 1 = 休闲装, 2 = 商务西装, 3 = 大佬风衣
  const coatColor =
    wealthTier === 3
      ? '#111827'
      : wealthTier === 2
        ? '#1e293b'
        : wealthTier === 1
          ? originAccent
          : '#334155';
  const trimColor =
    wealthTier === 3 ? '#fbbf24' : wealthTier === 2 ? '#ef4444' : originAccent;
  const isUp = facing === 'up';
  const isSide = facing === 'left' || facing === 'right';
  const flipX = facing === 'left' ? -1 : 1;

  return (
    <div
      className={`map-hero-sprite ${isMoving ? 'walking dashing' : ''} tier-${wealthTier} facing-${facing}`}
      title="主角当前位置"
    >
      {isMoving && (
        <div className="hero-dust-trail">
          <span className="dust-dot d1" />
          <span className="dust-dot d2" />
        </div>
      )}
      <svg
        viewBox="0 0 26 30"
        width="36"
        height="42"
        shapeRendering="crispEdges"
        style={isSide ? { transform: `scaleX(${flipX})` } : undefined}
      >
        {/* Ground shadow */}
        <ellipse cx="13" cy="27" rx="8" ry="2" fill="rgba(0,0,0,0.72)" />
        {/* Big Boss golden aura rim for tier 3 */}
        {wealthTier === 3 && (
          <rect x="4" y="1" width="18" height="25" fill="none" stroke="#fbbf24" strokeWidth="0.6" opacity="0.45" />
        )}
        {/* Cap for stall tier 0 */}
        {wealthTier === 0 && <rect x="7" y="1" width="12" height="2" fill={originAccent} />}
        {/* Hair */}
        <rect x="8" y="3" width="10" height={isUp ? '9' : '4'} fill="#151822" />
        {/* Face (hidden when facing up, shifted eye when side) */}
        {!isUp && (
          <>
            <rect x="9" y="7" width="8" height="6" fill="#e5b893" />
            {isSide ? (
              <>
                <rect x="13" y="9" width="2" height="2" fill="#111520" />
                <rect x="15" y="11" width="2" height="1" fill="#c6936c" />
              </>
            ) : (
              <>
                <rect x="10" y="9" width="2" height="2" fill="#111520" />
                <rect x="14" y="9" width="2" height="2" fill="#111520" />
              </>
            )}
          </>
        )}

        {/* Torso / Coat by wealth tier */}
        <rect x="7" y="13" width="12" height="8" fill={coatColor} />
        {wealthTier === 0 && (
          <>
            {/* Stall apron */}
            <rect x="9" y="14" width="8" height="8" fill="#fef08a" />
            <rect x="10" y="13" width="2" height="2" fill="#f59e0b" />
            <rect x="14" y="13" width="2" height="2" fill="#f59e0b" />
          </>
        )}
        {wealthTier === 1 && (
          <>
            {/* Street casual hoodie */}
            <rect x="10" y="13" width="6" height="8" fill="#1e2538" />
            <rect x="7" y="13" width="1" height="8" fill="#ffffff" opacity="0.45" />
          </>
        )}
        {wealthTier === 2 && (
          <>
            {/* Business suit & tie */}
            <rect x="10" y="13" width="6" height="8" fill="#f1f5f9" />
            <rect x="12" y="14" width="2" height="6" fill={trimColor} />
          </>
        )}
        {wealthTier === 3 && (
          <>
            {/* Tycoon long trench coat & gold collar */}
            <rect x="6" y="13" width="14" height="11" fill="#0f172a" />
            <rect x="11" y="13" width="4" height="8" fill="#7f1d1d" />
            <rect x="12" y="14" width="2" height="6" fill="#fbbf24" />
            <rect x="6" y="13" width="1" height="11" fill="#fbbf24" opacity="0.65" />
          </>
        )}

        {/* Animated Frame A legs/arms */}
        <g className="hero-frame-a">
          <rect x="5" y="14" width="2" height="5" fill={coatColor} />
          <rect x="19" y="14" width="2" height="5" fill={coatColor} />
          <rect x="8" y="21" width="4" height="5" fill="#1b2234" />
          <rect x="14" y="21" width="4" height="5" fill="#1b2234" />
        </g>

        {/* Animated Frame B walking stride */}
        <g className="hero-frame-b">
          <rect x="5" y="13" width="2" height="5" fill={coatColor} />
          <rect x="19" y="15" width="2" height="5" fill={coatColor} />
          <rect x="7" y="21" width="4" height="5" fill="#1b2234" />
          <rect x="15" y="20" width="4" height="5" fill="#0f172a" />
        </g>
      </svg>
      <span className="hero-pin-label">
        {wealthTier === 3 ? '👑 大佬' : wealthTier === 2 ? '💼 老板' : '我'}
      </span>
    </div>
  );
};

export const AmbientWalkerSprite: React.FC<{ color: string }> = ({ color }) => (
  <svg viewBox="0 0 12 16" width="14" height="18" shapeRendering="crispEdges">
    <ellipse cx="6" cy="14" rx="4" ry="1.2" fill="rgba(0,0,0,0.65)" />
    <rect x="4" y="2" width="4" height="3" fill="#111827" />
    <rect x="4" y="5" width="4" height="3" fill="#e5b893" />
    <rect x="3" y="8" width="6" height="4" fill={color} />
    <rect x="3" y="12" width="2" height="2" fill="#1e293b" />
    <rect x="7" y="12" width="2" height="2" fill="#1e293b" />
  </svg>
);

export const BusinessBuildingSprite: React.FC<{
  tier: 1 | 2 | 3;
  level: number;
  branches: number;
  category: RouteCategory;
  name: string;
}> = ({ tier, level, branches, category, name }) => {
  const effectiveTier =
    tier === 3 || level >= 3 || branches >= 4 ? 3 : tier === 2 || branches >= 2 ? 2 : 1;
  const accent =
    category === 'legal' ? '#4ade80' : category === 'gray' ? '#ffb703' : '#ff3e8a';

  if (effectiveTier === 1) {
    return (
      <svg viewBox="0 0 20 20" width="20" height="20" shapeRendering="crispEdges">
        <title>{`${name}（基础摊点 Lv.${level}）`}</title>
        <rect x="2" y="3" width="16" height="4" fill={accent} />
        <rect x="3" y="7" width="14" height="6" fill="#283552" />
        <rect x="4" y="8" width="5" height="3" fill="#fef08a" />
        <rect x="4" y="13" width="3" height="3" fill="#0f172a" />
        <rect x="13" y="13" width="3" height="3" fill="#0f172a" />
      </svg>
    );
  }

  if (effectiveTier === 2) {
    return (
      <svg viewBox="0 0 24 24" width="24" height="24" shapeRendering="crispEdges">
        <title>{`${name}（霓虹门店 Lv.${level}）`}</title>
        <rect x="3" y="4" width="18" height="16" fill="#1e293b" />
        <rect x="2" y="6" width="20" height="3" fill={accent} />
        <rect x="5" y="11" width="5" height="5" fill="#38bdf8" />
        <rect x="13" y="11" width="6" height="9" fill="#0f172a" />
        <rect x="14" y="12" width="4" height="4" fill="#fef08a" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 26 28" width="26" height="28" shapeRendering="crispEdges">
      <title>{`${name}（旗舰大楼 Lv.${level}）`}</title>
      <rect x="5" y="2" width="16" height="24" fill="#172036" />
      <rect x="7" y="0" width="12" height="2" fill={accent} />
      <rect x="4" y="5" width="18" height="2" fill={accent} />
      <rect x="7" y="9" width="4" height="3" fill="#2ae8dc" />
      <rect x="15" y="9" width="4" height="3" fill="#2ae8dc" />
      <rect x="7" y="14" width="4" height="3" fill="#fef08a" />
      <rect x="15" y="14" width="4" height="3" fill="#2ae8dc" />
      <rect x="10" y="20" width="6" height="6" fill="#ff3e8a" />
    </svg>
  );
};

export const PoliceCarSprite: React.FC<{ alertLabel?: string }> = ({ alertLabel }) => (
  <div className="police-cruiser-icon" title={alertLabel ?? '警方巡逻中'}>
    <svg viewBox="0 0 24 16" width="26" height="18" shapeRendering="crispEdges">
      <rect x="3" y="5" width="18" height="7" fill="#e2e8f0" />
      <rect x="6" y="2" width="12" height="4" fill="#1e293b" />
      <rect x="9" y="0" width="3" height="2" fill="#ff3b3b" className="siren-red" />
      <rect x="12" y="0" width="3" height="2" fill="#38bdf8" className="siren-blue" />
      <rect x="1" y="8" width="22" height="3" fill="#1d4ed8" />
      <rect x="5" y="12" width="4" height="3" fill="#090d16" />
      <rect x="15" y="12" width="4" height="3" fill="#090d16" />
    </svg>
  </div>
);

export const DistrictBadgeIcon: React.FC<{
  type: LocationIconType;
  heatLevel?: number;
}> = ({ type, heatLevel = 0 }) => {
  const policeColor =
    heatLevel >= 60 ? '#ff3b3b' : heatLevel >= 40 ? '#ffb703' : '#38bdf8';

  switch (type) {
    case 'police':
      return (
        <svg viewBox="0 0 16 16" width="16" height="16" shapeRendering="crispEdges">
          <rect x="2" y="3" width="12" height="11" fill="#1e293b" />
          <rect x="5" y="1" width="6" height="3" fill={policeColor} />
          <rect x="6" y="6" width="4" height="4" fill={policeColor} />
        </svg>
      );
    case 'hospital':
      return (
        <svg viewBox="0 0 16 16" width="16" height="16" shapeRendering="crispEdges">
          <rect x="2" y="2" width="12" height="12" fill="#e2e8f0" />
          <rect x="7" y="4" width="2" height="8" fill="#ef4444" />
          <rect x="4" y="7" width="8" height="2" fill="#ef4444" />
        </svg>
      );
    case 'cbd':
      return (
        <svg viewBox="0 0 16 16" width="16" height="16" shapeRendering="crispEdges">
          <rect x="4" y="1" width="8" height="14" fill="#0f172a" />
          <rect x="5" y="3" width="2" height="2" fill="#2ae8dc" />
          <rect x="9" y="3" width="2" height="2" fill="#2ae8dc" />
          <rect x="5" y="7" width="2" height="2" fill="#ff3e8a" />
          <rect x="9" y="7" width="2" height="2" fill="#2ae8dc" />
        </svg>
      );
    case 'night_market':
      return (
        <svg viewBox="0 0 16 16" width="16" height="16" shapeRendering="crispEdges">
          <rect x="2" y="4" width="12" height="3" fill="#ff3e8a" />
          <rect x="3" y="7" width="3" height="5" fill="#ffb703" />
          <rect x="10" y="7" width="3" height="5" fill="#ffb703" />
        </svg>
      );
    case 'urban_village':
      return (
        <svg viewBox="0 0 16 16" width="16" height="16" shapeRendering="crispEdges">
          <rect x="2" y="4" width="5" height="10" fill="#334155" />
          <rect x="8" y="2" width="6" height="12" fill="#475569" />
          <rect x="3" y="6" width="2" height="2" fill="#ffb703" />
          <rect x="10" y="5" width="2" height="2" fill="#2ae8dc" />
        </svg>
      );
    case 'commercial':
      return (
        <svg viewBox="0 0 16 16" width="16" height="16" shapeRendering="crispEdges">
          <rect x="2" y="3" width="12" height="11" fill="#312e81" />
          <rect x="2" y="3" width="12" height="3" fill="#ff3e8a" />
          <rect x="4" y="8" width="8" height="4" fill="#2ae8dc" />
        </svg>
      );
    case 'dock':
      return (
        <svg viewBox="0 0 16 16" width="16" height="16" shapeRendering="crispEdges">
          <rect x="1" y="11" width="14" height="4" fill="#0369a1" />
          <rect x="3" y="6" width="8" height="5" fill="#f97316" />
          <rect x="11" y="2" width="2" height="9" fill="#94a3b8" />
        </svg>
      );
    case 'park':
      return (
        <svg viewBox="0 0 16 16" width="16" height="16" shapeRendering="crispEdges">
          <rect x="2" y="11" width="12" height="3" fill="#15803d" />
          <rect x="5" y="4" width="6" height="6" fill="#4ade80" />
          <rect x="7" y="9" width="2" height="3" fill="#92400e" />
        </svg>
      );
    case 'stadium':
      return (
        <svg viewBox="0 0 16 16" width="16" height="16" shapeRendering="crispEdges">
          <rect x="2" y="3" width="12" height="10" fill="#dc2626" />
          <rect x="4" y="5" width="8" height="6" fill="#22c55e" />
          <rect x="7" y="5" width="2" height="6" fill="#ffffff" />
        </svg>
      );
    case 'bar':
      return (
        <svg viewBox="0 0 16 16" width="16" height="16" shapeRendering="crispEdges">
          <rect x="3" y="3" width="10" height="2" fill="#2ae8dc" />
          <rect x="4" y="5" width="8" height="3" fill="#ff3e8a" />
          <rect x="7" y="8" width="2" height="4" fill="#e2e8f0" />
          <rect x="5" y="12" width="6" height="2" fill="#e2e8f0" />
        </svg>
      );
    case 'club':
      return (
        <svg viewBox="0 0 16 16" width="16" height="16" shapeRendering="crispEdges">
          <rect x="2" y="3" width="12" height="11" fill="#4c1d95" />
          <rect x="2" y="3" width="12" height="3" fill="#f472b6" />
          <rect x="5" y="8" width="6" height="3" fill="#ffb703" />
        </svg>
      );
    case 'upscale_res':
      return (
        <svg viewBox="0 0 16 16" width="16" height="16" shapeRendering="crispEdges">
          <rect x="3" y="2" width="10" height="12" fill="#1e3a8a" />
          <rect x="4" y="4" width="3" height="2" fill="#fde047" />
          <rect x="9" y="4" width="3" height="2" fill="#fde047" />
          <rect x="4" y="8" width="3" height="2" fill="#38bdf8" />
          <rect x="9" y="8" width="3" height="2" fill="#38bdf8" />
        </svg>
      );
    case 'low_res':
      return (
        <svg viewBox="0 0 16 16" width="16" height="16" shapeRendering="crispEdges">
          <rect x="2" y="4" width="12" height="10" fill="#78350f" />
          <rect x="4" y="6" width="2" height="2" fill="#fef08a" />
          <rect x="10" y="6" width="2" height="2" fill="#fef08a" />
          <rect x="6" y="10" width="4" height="4" fill="#451a03" />
        </svg>
      );
    case 'delivery_hub':
      return (
        <svg viewBox="0 0 16 16" width="16" height="16" shapeRendering="crispEdges">
          <rect x="2" y="4" width="12" height="8" fill="#0284c7" />
          <rect x="4" y="6" width="8" height="4" fill="#facc15" />
          <rect x="3" y="12" width="3" height="2" fill="#0f172a" />
          <rect x="10" y="12" width="3" height="2" fill="#0f172a" />
        </svg>
      );
    case 'waste_yard':
      return (
        <svg viewBox="0 0 16 16" width="16" height="16" shapeRendering="crispEdges">
          <rect x="2" y="8" width="12" height="6" fill="#57534e" />
          <rect x="4" y="5" width="4" height="4" fill="#84cc16" />
          <rect x="8" y="4" width="4" height="5" fill="#d97706" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 16 16" width="16" height="16" shapeRendering="crispEdges">
          <rect x="2" y="3" width="12" height="10" fill="#1e293b" />
          <rect x="4" y="5" width="3" height="3" fill="#2ae8dc" />
          <rect x="9" y="5" width="3" height="3" fill="#ffb703" />
        </svg>
      );
  }
};

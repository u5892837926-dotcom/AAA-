import { paperWipe } from '../street/chapters';
import {hdInput,viewPose,vehicleBlocks,removeShear,livingInput} from '../engine/viewMotion';
import '../styles/district.css';
import { TripShortcut } from './TripShortcut';
import {stepUmbrella} from '../engine/umbrella';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CareerId,
  GameConfigBundle,
  GameState,
  InteriorHotspotDef,
  LeisureActivityId,
  LocationDef,
  MapId,
  QuarterlyActionType,
  SkillKey,
} from '../types/game';
import { type AmbientZone, pixelAudio } from '../engine/audio';
import { getCareerState } from '../engine/careerEngine';
import { clamp, formatMoney, getAgeAndQuarter } from '../engine/formatters';
import { getRngFromState } from '../engine/gameLoop';
import { executeInteriorLeisure } from '../engine/interiorEngine';
import type { MinigameLaunchSpec } from '../engine/minigameEngine';
import {
  buildAdjacency,
  createAmbientTraffic,
  distPct,
  findNearestNode,
  findShortestNodePath,
  samplePolylineAtDist,
  stepAmbientTraffic,
  type AmbientVehicleState,
  type AmbientWalkerState,
  type Point2D,
} from '../engine/roadGraph';
import {movingVehicles,atShopfronts,businessStreets,projectHD,unprojectHD} from '../engine/districtLayout';
import {renderDistrict} from '../engine/districtRenderer';
import { renderRpgWorld } from '../engine/rpgCanvasRenderer';
import { projectWorldPoint, unprojectScreenPoint } from '../engine/perspective';
import {
  buildMapNpcEntities,
  computeCameraTransform,
  findNearestInteractable,
  findRpgGroundPath,
  getLocationStandPoint,
  trySlideMoveHero,
  type HeroFacingDir,
  type NearbyInteractable,
} from '../engine/rpgWorld';
import { type AnimationSpeed } from '../engine/settings';
import { getEffectiveEnergyMax } from '../engine/stressEngine';
import { getWealthStage, isRainyQuarter } from '../engine/visualMeta';
import {
  getAmbientZoneForPoint,
  getLocationOpenStatus,
  getTimeOfDayInfo,
} from '../engine/worldClock';
import { BottomDialogueBox } from './BottomDialogueBox';
import { InteriorScene } from './InteriorScene';
import { LocationPanel } from './LocationPanel';
import {
  BusinessBuildingSprite,
  DistrictBadgeIcon,
  getOriginAccentColor,
  PoliceCarSprite,
} from './MapIcons';
import { MinimapClockWidget } from './MinimapClockWidget';

interface CityMapProps {
  state: GameState;
  config: GameConfigBundle;
  animationSpeed: AnimationSpeed;
  isMapActive: boolean;
  isRightOverlayOpen?: boolean;
  onSwitchMap: (mapId: MapId) => void;
  onMoveToLocation: (locationId: string, mapId: MapId) => void;
  onStartRoute: (routeId: string) => void;
  onUpgradeRoute: (instanceId: string, targetRouteId: string) => void;
  onOpenBranch: (instanceId: string) => void;
  onAcquireCompetitor: (instanceId: string) => void;
  onHireStaff: (instanceId: string, kind: 'normal' | 'elite') => void;
  onDismissStaff: (instanceId: string) => void;
  onLiquidate: (instanceId: string) => void;
  onLaunder: (instanceId: string, amount: number) => void;
  onRecruitScapegoat: () => void;
  onBuildUmbrella: () => void;
  onRunAway: () => void;
  onProceedToAction: () => void;
  onPerformAction: (
    action: QuarterlyActionType,
    opts?: { skillId?: SkillKey; withProtection?: boolean },
  ) => void;
  onPerformPartTime: (jobId: string) => void;
  onFinishQuarterActions: () => void;
  onAutoAdvance: () => void;
  onNpcInteract: (npcId: string, optionId: string) => string | void;
  onSpendSprintStamina?: () => void;
  onStepClock?: () => void;
  onZoneChange?: (zone: AmbientZone) => void;
  onUnlockCareer: (careerId: CareerId, locationId: string) => void;
  onSwitchCareer: (careerId: CareerId) => void;
  onThiefWork: (locationId: string) => void;
  onSecurityWork: (locationId: string) => void;
  onDeliveryWork: (targetZone: 'low_residence' | 'upscale_residence') => void;
  onSellCategories: (mode: 'fence' | 'waste') => void;
  onBuyItem: (itemId: string) => void;
  onCollectTrash: (nodeId: string) => void;
  onOpenProfile: (tab?: 'overview' | 'skills' | 'businesses' | 'bag' | 'career') => void;
  onToggleLogsDrawer?: () => void;
  onUpdateGameState?: (next: GameState, toastMsg?: string) => void;
  onOpenBankModal?: () => void;
  onLaunchMinigame?: (spec: MinigameLaunchSpec) => void;
  focusLocationRequest?: { locationId: string; mapId: MapId; seq: number } | null;
}

const SEASON_THEMES: Record<number, { name: string; className: string }> = {
  1: { name: '春·微风霓虹', className: 'season-q1' },
  2: { name: '夏·炽热霓虹', className: 'season-q2' },
  3: { name: '秋·琥珀街景', className: 'season-q3' },
  4: { name: '冬·冷冽街巷', className: 'season-q4' },
};

const STREET_LAMPS_BY_MAP: Record<MapId, Array<{ x: number; y: number }>> = {
  business: [
    { x: 34, y: 42.5 },
    { x: 68, y: 42.5 },
    { x: 34, y: 73.5 },
    { x: 68, y: 73.5 },
    { x: 51, y: 39.5 },
  ],
  living: [
    { x: 34, y: 22 },
    { x: 19.5, y: 69 },
    { x: 41, y: 83 },
    { x: 70, y: 64.5 },
    { x: 74.5, y: 49 },
  ],
};

function interactableKey(n: NearbyInteractable | null): string {
  if (!n) return '';
  if (n.kind === 'trash') return `trash:${n.trash.id}`;
  if (n.kind === 'npc') return `npc:${n.worldNpc.npc.id}`;
  if (n.kind === 'portal') return `portal:${n.targetMap}`;
  return `loc:${n.location.id}`;
}

export const CityMap: React.FC<CityMapProps> = ({
  state,
  config,
  animationSpeed,
  isMapActive,
  isRightOverlayOpen = false,
  onSwitchMap,
  onMoveToLocation,
  onStartRoute,
  onUpgradeRoute,
  onOpenBranch,
  onAcquireCompetitor,
  onHireStaff,
  onDismissStaff,
  onLiquidate,
  onLaunder,
  onRecruitScapegoat,
  onBuildUmbrella,
  onRunAway,
  onProceedToAction,
  onPerformAction,
  onPerformPartTime,
  onFinishQuarterActions,
  onAutoAdvance,
  onNpcInteract,
  onSpendSprintStamina,
  onStepClock,
  onZoneChange,
  onUnlockCareer,
  onSwitchCareer,
  onThiefWork,
  onSecurityWork,
  onDeliveryWork,
  onSellCategories,
  onBuyItem,
  onCollectTrash,
  onOpenProfile,
  onToggleLogsDrawer,
  onUpdateGameState,
  onOpenBankModal,
  onLaunchMinigame,
  focusLocationRequest,
}) => {
  const effectiveEnergyMax = getEffectiveEnergyMax(state, config);
  const origin = config.origins.find((o) => o.id === state.originId);
  const cs = getCareerState(state);
  const wealthStage = getWealthStage(state);
  const heroAccentColor = getOriginAccentColor(state.originId);
  const timeInfo = getTimeOfDayInfo(state.clockMinutes);

  const activeMapId: MapId = state.activeMapId ?? origin?.startMapId ?? 'business';
  const district = activeMapId==='business' && !!config.roads?.business;
  const roads=useMemo(()=>config.roads?.business?{...config.roads,business:businessStreets(config.roads.business)}:config.roads,[config.roads]);
  const roadNet = roads?.[activeMapId];
  const marker=(x:number,y:number)=>district?projectHD(x,y):projectWorldPoint(x,y);
  const unit=district?'px':'%';
  const mapLocations = useMemo(
    () => config.locations.filter((l) => l.mapId === activeMapId).map(loc=>{
      if(!district)return loc;
      const [x,y]=getLocationStandPoint(loc,roadNet);
      return {...loc,x,y};
    }),
    [config.locations, activeMapId,district,roadNet],
  );
  const worldNpcs = useMemo(
    () => {
      const entities=buildMapNpcEntities(activeMapId,config,roadNet,timeInfo.phase);
      return district&&roadNet?atShopfronts(entities,mapLocations,roadNet):entities;
    },
    [activeMapId,config,roadNet,timeInfo.phase,mapLocations,district],
  );

  const rememberedLocId =
    state.mapLocations?.[activeMapId] ??
    state.currentLocationId ??
    mapLocations[0]?.id ??
    'urban_village';
  const currentLocation =
    mapLocations.find((l) => l.id === rememberedLocId) ?? mapLocations[0];

  const [isMoving, setIsMoving] = useState(false);
  const [enteredLocId, setEnteredLocId] = useState<string | null>(null);
  const [openLocId, setOpenLocId] = useState<string | null>(null);
  const [openNpcId, setOpenNpcId] = useState<string | null>(null);
  const [hoveredLocId, setHoveredLocId] = useState<string | null>(null);
  const pendingCrossEnterLocIdRef = useRef<string | null>(null);
  const [zoom, setZoom] = useState<number>(1.0);
  const [nearby, setNearby] = useState<NearbyInteractable | null>(null);
  const [heroHudLocName, setHeroHudLocName] = useState<string>(currentLocation?.name ?? '');
  const [minimapHeroPos, setMinimapHeroPos] = useState<{ x: number; y: number }>(() => {
    const p = currentLocation
      ? getLocationStandPoint(currentLocation, roadNet)
      : ([50, 50] as Point2D);
    return { x: p[0], y: p[1] };
  });

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const umbrellaRef=useRef(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);

  const initialStand = currentLocation
    ? getLocationStandPoint(currentLocation, roadNet)
    : ([50, 50] as Point2D);
  const gait = useRef(0);
  const heroPosRef = useRef<{
    x: number;
    y: number;
    facing: HeroFacingDir;
    sprinting: boolean;
  }>({
    x: initialStand[0],
    y: initialStand[1],
    facing: 'down',
    sprinting: false,
  });

  const cameraRef = useRef<{ tx: number; ty: number; scale: number; initialized: boolean }>({
    tx: 0,
    ty: 0,
    scale: 1,
    initialized: false,
  });

  const keysRef = useRef<Set<string>>(new Set());
  const sprintAccumRef = useRef<number>(0);
  const hudSyncAccumRef = useRef<number>(0);
  const lastZoneRef = useRef<AmbientZone>('traffic');
  const nearbyKeyRef = useRef<string>('');
  const lastSyncMapRef = useRef<MapId>(activeMapId);
  const lastSyncSeedRef = useRef<number>(state.seed);
  const onSpendSprintRef = useRef(onSpendSprintStamina);
  onSpendSprintRef.current = onSpendSprintStamina;
  const onZoneChangeRef = useRef(onZoneChange);
  onZoneChangeRef.current = onZoneChange;

  const trafficRef = useRef<{
    mapId: MapId;
    vehicles: AmbientVehicleState[];
    walkers: AmbientWalkerState[];
    police: AmbientVehicleState | null;
  }>({
    mapId: activeMapId,
    vehicles: [],
    walkers: [],
    police: null,
  });

  const heroWalkRef = useRef<{
    active: boolean;
    points: Point2D[];
    totalDist: number;
    elapsedMs: number;
    durationMs: number;
    destPoint: Point2D | null;
    targetLoc: LocationDef | null;
    targetNpcId: string | null;
  }>({
    active: false,
    points: [],
    totalDist: 0,
    elapsedMs: 0,
    durationMs: 0,
    destPoint: null,
    targetLoc: null,
    targetNpcId: null,
  });

  // Snap hero to entrance when active map or game seed changes
  useEffect(() => {
    const mapChanged = lastSyncMapRef.current !== activeMapId;
    const seedChanged = lastSyncSeedRef.current !== state.seed;
    lastSyncMapRef.current = activeMapId;
    lastSyncSeedRef.current = state.seed;

    if (mapChanged || seedChanged) {
      const stand = currentLocation
        ? getLocationStandPoint(currentLocation, roadNet)
        : ([50, 50] as Point2D);
      heroPosRef.current = { x: stand[0], y: stand[1], facing: 'down', sprinting: false };
      setMinimapHeroPos({ x: stand[0], y: stand[1] });
      heroWalkRef.current.active = false;
      heroWalkRef.current.destPoint = null;
      cameraRef.current.initialized = false;
      keysRef.current.clear();
      setHoveredLocId(null);
      setNearby(null);
      setIsMoving(false);
      setOpenNpcId(null);
      setOpenLocId(null);
      setHeroHudLocName(currentLocation?.name ?? '');
      if (pendingCrossEnterLocIdRef.current) {
        const enterId = pendingCrossEnterLocIdRef.current;
        pendingCrossEnterLocIdRef.current = null;
        if (config.interiors?.some((r) => r.id === enterId)) {
          paperWipe(canvasRef.current);
          setEnteredLocId(enterId);
        } else {
          setEnteredLocId(null);
          setOpenLocId(enterId);
        }
      } else {
        setEnteredLocId(null);
      }
    }

    if (!roadNet) {
      trafficRef.current = { mapId: activeMapId, vehicles: [], walkers: [], police: null };
      return;
    }

    if (trafficRef.current.mapId !== activeMapId || trafficRef.current.vehicles.length === 0) {
      const { vehicles, walkers } = createAmbientTraffic(roadNet,district?12:8,district?19:10);
      const firstEdge = roadNet.carEdges[0];
      const police: AmbientVehicleState | null =
        firstEdge && roadNet.carNodes[firstEdge[0]] && roadNet.carNodes[firstEdge[1]]
          ? {
              id: 'police_patrol',
              fromId: firstEdge[0],
              toId: firstEdge[1],
              progress: 0,
              segLen: Math.max(
                1,
                distPct(roadNet.carNodes[firstEdge[0]], roadNet.carNodes[firstEdge[1]]),
              ),
              speed: 10.5,
              kind: 'police',
              color: '#1d4ed8',
            }
          : null;
      trafficRef.current = { mapId: activeMapId, vehicles, walkers, police };
    }
  }, [activeMapId, state.seed, roadNet, currentLocation]);

  useEffect(() => {
    if (!focusLocationRequest) return;
    const loc = config.locations.find((l) => l.id === focusLocationRequest.locationId);
    if (loc) {
      const stand = getLocationStandPoint(loc, roads?.[loc.mapId]);
      heroPosRef.current = { x: stand[0], y: stand[1], facing: 'down', sprinting: false };
      setMinimapHeroPos({ x: stand[0], y: stand[1] });
      heroWalkRef.current.active = false;
      heroWalkRef.current.destPoint = null;
      cameraRef.current.initialized = false;
      setEnteredLocId(null);
      setOpenNpcId(null);
      setOpenLocId(loc.id);
      setHeroHudLocName(loc.name);
    }
  }, [focusLocationRequest, config.locations, config.roads]);

  const ageInfo = getAgeAndQuarter(state.turn, state.maxTurns);
  const season = SEASON_THEMES[ageInfo.quarter] ?? SEASON_THEMES[1];
  const rainy = isRainyQuarter(state.seed, state.turn);
  const deliverySurge = rainy && cs.activeCareer === 'delivery';

  const activeTrends = state.activeTrends
    .map((at) => ({
      def: config.trends.find((t) => t.id === at.trendId),
      rem: at.remainingQuarters,
    }))
    .filter((x) => x.def);

  const getLocationTrends = useCallback(
    (loc: LocationDef): string[] => {
      const locRoutes = config.routes.filter((r) => loc.routeIds.includes(r.id));
      const names: string[] = [];
      for (const tr of activeTrends) {
        if (!tr.def) continue;
        if (locRoutes.some((r) => tr.def!.tags.some((t) => r.trendTags.includes(t)))) {
          names.push(tr.def.name);
        }
      }
      return names;
    },
    [config.routes, activeTrends],
  );

  const routePrimaryLocation = useMemo(() => {
    const map = new Map<string, string>();
    for (const loc of config.locations) {
      for (const rId of loc.routeIds) {
        if (!map.has(rId)) map.set(rId, loc.id);
      }
    }
    return map;
  }, [config.locations]);

  const locationOpenMap = useMemo(() => {
    const m = new Map<string, boolean>();
    for (const loc of mapLocations) {
      m.set(loc.id, getLocationOpenStatus(loc, state.clockMinutes).open);
    }
    return m;
  }, [mapLocations, state.clockMinutes]);

  const locationTrendSet = useMemo(() => {
    const s = new Set<string>();
    for (const loc of mapLocations) {
      if (getLocationTrends(loc).length > 0) s.add(loc.id);
    }
    return s;
  }, [mapLocations, getLocationTrends]);

  const locationBizStars = useMemo(() => {
    const m = new Map<string, number>();
    for (const b of state.businesses) {
      const locId = routePrimaryLocation.get(b.routeId);
      if (locId) {
        m.set(locId, Math.max(m.get(locId) ?? 0, b.level));
      }
    }
    return m;
  }, [state.businesses, routePrimaryLocation]);

  const highRiskBiz =
    state.businesses.find((b) => b.category === 'illegal') ??
    state.businesses.find((b) => b.category === 'gray') ??
    state.businesses[0];
  const policeParkedLocId =
    state.stats.heat >= 60 && highRiskBiz
      ? routePrimaryLocation.get(highRiskBiz.routeId) ?? null
      : null;

  const parkedCopPoint = useMemo((): Point2D | null => {
    if (!policeParkedLocId) return null;
    const loc = mapLocations.find((l) => l.id === policeParkedLocId);
    return loc ? getLocationStandPoint(loc, roadNet) : null;
  }, [policeParkedLocId, mapLocations, roadNet]);

  const thiefZones = useMemo(() => {
    if (cs.activeCareer !== 'thief') return [];
    const targetIds = ['upscale_residence', 'commercial_street', 'low_residence', 'urban_village'];
    return mapLocations
      .filter((l) => targetIds.includes(l.id))
      .map((l) => ({
        x: l.x,
        y: l.y,
        alert: cs.theftAlertByZone[l.id] ?? 0,
      }));
  }, [cs.activeCareer, cs.theftAlertByZone, mapLocations]);

  const visibleTrashNodes = useMemo(
    () =>
      cs.activeCareer === 'cleaner'
        ? (state.streetTrashNodes ?? []).filter((n) => n.mapId === activeMapId)
        : [],
    [cs.activeCareer, state.streetTrashNodes, activeMapId],
  );

  const enterLocationBuilding = useCallback(
    (loc: LocationDef) => {
      pixelAudio.play('click');
      setOpenNpcId(null);
      onMoveToLocation(loc.id, loc.mapId);
      setHeroHudLocName(loc.name);
      if (config.interiors?.some((r) => r.id === loc.id)) {
        keysRef.current.clear();
        heroWalkRef.current.active = false;
        heroWalkRef.current.destPoint = null;
        setIsMoving(false);
        setOpenLocId(null);
        paperWipe(canvasRef.current);
        setEnteredLocId(loc.id);
      } else {
        setOpenLocId((prev) => (prev === loc.id ? null : loc.id));
      }
    },
    [config.interiors, onMoveToLocation],
  );
  const enterLocRef = useRef(enterLocationBuilding);
  enterLocRef.current = enterLocationBuilding;

  const triggerNearbyInteraction = useCallback(
    (target: NearbyInteractable | null) => {
      if (!target) return;
      if (target.kind === 'trash') {
        pixelAudio.play('coin');
        onCollectTrash(target.trash.id);
        return;
      }
      if (target.kind === 'npc') {
        pixelAudio.play('click');
        setOpenLocId(null);
        setOpenNpcId(target.worldNpc.npc.id);
        return;
      }
      if (target.kind === 'portal') {
        pixelAudio.play('move');
        setOpenLocId(null);
        setOpenNpcId(null);
        setEnteredLocId(null);
        onSwitchMap(target.targetMap);
        return;
      }
      if (target.kind === 'location') {
        enterLocationBuilding(target.location);
      }
    },
    [onCollectTrash, onSwitchMap, enterLocationBuilding],
  );

  useEffect(() => {
    const dismiss = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !isMapActive) return;
      keysRef.current.clear();
      setOpenLocId(null);
      setOpenNpcId(null);
      heroWalkRef.current.active=false;
      heroWalkRef.current.destPoint=null;
    };
    window.addEventListener('keydown',dismiss);
    return () => window.removeEventListener('keydown',dismiss);
  }, [isMapActive]);

  // Keyboard listener for WASD / Arrow movement, Shift sprint, and E interact
  useEffect(() => {
    if (!isMapActive || enteredLocId || state.phase === 'event' || state.phase === 'ended') {
      keysRef.current.clear();
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      const k = e.key.toLowerCase();
      if (
        ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)
      ) {
        if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
          e.preventDefault();
        }
        keysRef.current.add(k);
        if (k !== 'shift') {
          heroWalkRef.current.active = false;
          heroWalkRef.current.destPoint = null;
          setOpenNpcId(null);
        }
      } else if (k === 'e' && !openNpcId) {
        e.preventDefault();
        const latestNear = findNearestInteractable(
          [heroPosRef.current.x, heroPosRef.current.y],
          activeMapId,
          mapLocations,
          worldNpcs,
          visibleTrashNodes,
          cs.activeCareer === 'cleaner',
          roadNet,
        );
        triggerNearbyInteraction(latestNear);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };

    const onBlur = () => {
      keysRef.current.clear();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    isMapActive,
    enteredLocId,
    state.phase,
    openNpcId,
    activeMapId,
    mapLocations,
    worldNpcs,
    visibleTrashNodes,
    cs.activeCareer,
    roadNet,
    triggerNearbyInteraction,
  ]);

  const speedScale =
    animationSpeed === 'fast' ? 1.5 : animationSpeed === 'slow' ? 0.72 : 1.0;

  const worldStateRef = useRef({
    rainy,
    quarter: ageInfo.quarter,
    dayPhase: timeInfo.phase,
    heat: state.stats.heat,
    stamina: state.stats.stamina,
    wealthTier: wealthStage.tier,
    heroAccentColor,
    heroOriginId: state.originId,
    parkedCopPoint,
    worldNpcs,
    visibleTrashNodes,
    canCollectTrash: cs.activeCareer === 'cleaner',
    thiefZones,
    zoom,
    mapLocations,
    locationOpenMap,
    locationTrendSet,
    locationBizStars,
  });
  worldStateRef.current = {
    rainy,
    quarter: ageInfo.quarter,
    dayPhase: timeInfo.phase,
    heat: state.stats.heat,
    stamina: state.stats.stamina,
    wealthTier: wealthStage.tier,
    heroAccentColor,
    heroOriginId: state.originId,
    parkedCopPoint,
    worldNpcs,
    visibleTrashNodes,
    canCollectTrash: cs.activeCareer === 'cleaner',
    thiefZones,
    zoom,
    mapLocations,
    locationOpenMap,
    locationTrendSet,
    locationBizStars,
  };

  // Main 60fps HD-2D Diorama Canvas + Camera + Physics + Zone Audio loop
  useEffect(() => {
    if (enteredLocId || !district) umbrellaRef.current=0;
    if (!isMapActive || enteredLocId) return;

    let rafId = 0;
    let lastTime = performance.now();
    let wasHeroMoving = false;
    const carAdj = roadNet ? buildAdjacency(roadNet.carEdges) : new Map<string, string[]>();

    const frame = (now: number) => {
      if (document.hidden) {
        lastTime = now;
        rafId = requestAnimationFrame(frame);
        return;
      }

      const dtSec = Math.min(0.06, Math.max(0.001, (now - lastTime) / 1000));
      const timeSec = now / 1000;
      lastTime = now;

      const ws = worldStateRef.current;
      const umbrella=umbrellaRef.current=district?stepUmbrella(umbrellaRef.current,ws.rainy,dtSec):0;
      const posing=umbrella>0 && umbrella<1;

      // 1. Road vehicles & sidewalk walkers
      const tr = trafficRef.current;
      if (roadNet && tr.mapId === activeMapId) {
        const advancing=district?movingVehicles(roadNet,tr.vehicles,tr.walkers,heroPosRef.current):tr.vehicles;
        stepAmbientTraffic(roadNet, advancing, posing?[]:tr.walkers, dtSec, district?speedScale*.7:speedScale);
        if (tr.police && ws.heat >= 40) {
          tr.police.progress += tr.police.speed * speedScale * dtSec;
          if (tr.police.progress >= tr.police.segLen) {
            const overshoot = tr.police.progress - tr.police.segLen;
            const opts = carAdj.get(tr.police.toId) ?? [];
            const fwd = opts.filter((n) => n !== tr.police!.fromId);
            const pool = fwd.length > 0 ? fwd : opts;
            const nextId = pool[Math.floor(Math.random() * pool.length)] ?? tr.police.fromId;
            tr.police.fromId = tr.police.toId;
            tr.police.toId = nextId;
            const a = roadNet.carNodes[tr.police.fromId];
            const b = roadNet.carNodes[tr.police.toId];
            tr.police.segLen = a && b ? Math.max(1, distPct(a, b)) : 12;
            tr.police.progress = Math.min(tr.police.segLen * 0.85, overshoot);
          }
        }
      }

      // 2. Hero manual WASD/Arrows or click auto-walk
      const keys = keysRef.current;
      let moveX = 0;
      let moveY = 0;
      if (keys.has('w') || keys.has('arrowup')) moveY -= 1;
      if (keys.has('s') || keys.has('arrowdown')) moveY += 1;
      if (keys.has('a') || keys.has('arrowleft')) moveX -= 1;
      if (keys.has('d') || keys.has('arrowright')) moveX += 1;

      const hasKeyInput = moveX !== 0 || moveY !== 0;
      const origin:Point2D=[heroPosRef.current.x,heroPosRef.current.y];
      const ratio=(viewportRef.current?.clientWidth||1)/(viewportRef.current?.clientHeight||1);
      const pixel=(x:number,y:number):Point2D=>{
        const [u,v]=marker(x,y);
        return district?[u,v]:[u*ratio,v];
      };
      const startPixel = pixel(...origin);
      const blocked=(to:Point2D)=>district && roadNet && vehicleBlocks(roadNet,tr.vehicles,origin,to);

      let heroMovingNow = false;
      let sprintingNow = false;

      if (hasKeyInput&&!posing) {
        const mag = Math.hypot(moveX, moveY) || 1;
        const nx = moveX / mag;
        const ny = moveY / mag;
        sprintingNow = keys.has('shift') && ws.stamina > 5;
        const walkSpeedPct = (district?5.4:13.5) * (sprintingNow ? 1.65 : 1) * speedScale;
        const [dx,dy] = district ? hdInput(moveX,moveY,walkSpeedPct*dtSec) :
          livingInput(...origin,nx,ny,walkSpeedPct*dtSec,ratio);
        const slid = trySlideMoveHero(
          [heroPosRef.current.x, heroPosRef.current.y],
          dx, dy,
          roadNet,
        );
        const nextPt=blocked(slid)?origin:removeShear(origin,slid,moveX===0);
        heroPosRef.current.x = nextPt[0];
        heroPosRef.current.y = nextPt[1];
        if (sprintingNow && (nextPt[0]!==origin[0] || nextPt[1]!==origin[1])) {
          sprintAccumRef.current += dtSec;
          if (sprintAccumRef.current >= 2.4) {
            sprintAccumRef.current = 0;
            onSpendSprintRef.current?.();
          }
        }
      } else if (heroWalkRef.current.active&&!posing) {
        const hw = heroWalkRef.current;

        hw.elapsedMs += dtSec * 1000;
        const t = Math.min(1, hw.elapsedMs / Math.max(1, hw.durationMs));
        const pos = samplePolylineAtDist(hw.points, hw.totalDist * t);
        if (blocked([pos.x,pos.y])) {
          // Do not push into a yielding vehicle or leave auto-walk deadlocked.
          hw.active=false;
          hw.destPoint=null;
        } else {
          heroPosRef.current.x = pos.x;
          heroPosRef.current.y = pos.y;
          if (t >= 1) {
            const arrivedLoc = hw.targetLoc;
            const arrivedNpc = hw.targetNpcId;
            hw.active = false;
            hw.destPoint = null;
            heroMovingNow = false;
            if (arrivedNpc) {
              pixelAudio.play('click');
              setOpenLocId(null);
              setOpenNpcId(arrivedNpc);
            } else if (arrivedLoc) {
              enterLocRef.current(arrivedLoc);
            }
          }
        }
      }
      heroPosRef.current.sprinting = sprintingNow;
      const pose=viewPose(startPixel,pixel(heroPosRef.current.x,heroPosRef.current.y),heroPosRef.current.facing,gait.current);
      heroPosRef.current.facing=pose.facing;
      gait.current=pose.stride;
      heroMovingNow=pose.moving;
      if (canvasRef.current && location.search.includes('perf')) {
        canvasRef.current.dataset.pose=JSON.stringify({point:pixel(heroPosRef.current.x,heroPosRef.current.y),...pose});
      }
      if (heroMovingNow !== wasHeroMoving) {
        wasHeroMoving = heroMovingNow;
        setIsMoving(heroMovingNow);
      }

      // Periodic minimap dot & regional ambient sound zone sync (~4 Hz max)
      hudSyncAccumRef.current += dtSec;
      if (hudSyncAccumRef.current >= 0.25) {
        hudSyncAccumRef.current = 0;
        const zoneNow = getAmbientZoneForPoint(
          activeMapId,
          heroPosRef.current.x,
          heroPosRef.current.y,
          ws.mapLocations,
        );
        if (zoneNow !== lastZoneRef.current) {
          lastZoneRef.current = zoneNow;
          onZoneChangeRef.current?.(zoneNow);
        }
        setMinimapHeroPos((prev) =>
          Math.hypot(prev.x - heroPosRef.current.x, prev.y - heroPosRef.current.y) > 0.6
            ? { x: heroPosRef.current.x, y: heroPosRef.current.y }
            : prev,
        );
      }

      // 3. Nearest interactable
      const nearNow = findNearestInteractable(
        [heroPosRef.current.x, heroPosRef.current.y],
        activeMapId,
        ws.mapLocations,
        ws.worldNpcs,
        ws.visibleTrashNodes,
        ws.canCollectTrash,
        roadNet,
      );
      const nearKey = interactableKey(nearNow);
      if (nearKey !== nearbyKeyRef.current) {
        nearbyKeyRef.current = nearKey;
        setNearby(nearNow);
        if (nearNow?.kind === 'location') {
          setHeroHudLocName(nearNow.location.name);
        }
      }

      // 4. Camera follow & HiDPI HD-2D Canvas render
      const vp = viewportRef.current;
      const canvas = canvasRef.current;
      if (vp && canvas) {
        const W = vp.clientWidth;
        const H = vp.clientHeight;
        if (W > 0 && H > 0) {
          const dpr = district?1:Math.min(2, window.devicePixelRatio || 1);
          const targetPxW = Math.round(W * dpr);
          const targetPxH = Math.round(H * dpr);
          if (canvas.width !== targetPxW || canvas.height !== targetPxH) {
            canvas.width = targetPxW;
            canvas.height = targetPxH;
          }

          const heroProj = marker(heroPosRef.current.x, heroPosRef.current.y);
          const targetCam = district?{tx:W*.5-heroProj[0],ty:H*.53-heroProj[1],scale:1}:computeCameraTransform(
            W,
            H,
            heroProj,
            ws.zoom,
          );
          if (!cameraRef.current.initialized) {
            cameraRef.current = {
              tx: targetCam.tx,
              ty: targetCam.ty,
              scale: targetCam.scale,
              initialized: true,
            };
          } else {
            const blend = 1 - Math.exp(-10 * dtSec);
            cameraRef.current.tx += (targetCam.tx - cameraRef.current.tx) * blend;
            cameraRef.current.ty += (targetCam.ty - cameraRef.current.ty) * blend;
            cameraRef.current.scale += (targetCam.scale - cameraRef.current.scale) * blend;
          }

          if (overlayRef.current) {
            overlayRef.current.style.transform = `translate3d(${cameraRef.current.tx.toFixed(2)}px, ${cameraRef.current.ty.toFixed(2)}px, 0) scale(${cameraRef.current.scale.toFixed(4)})`;
          }

          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            const render=district?renderDistrict:renderRpgWorld;
            render({
              ctx,
              width: W,
              height: H,
              camTx: cameraRef.current.tx,
              camTy: cameraRef.current.ty,
              scale: cameraRef.current.scale,
              timeSec,
              mapId: activeMapId,
              quarter: ws.quarter,
              dayPhase: ws.dayPhase,
              rainy: ws.rainy,
              roadNet,
              vehicles: tr.vehicles,
              walkers: tr.walkers,
              policeCar: tr.police,
              showPolicePatrol: ws.heat >= 40,
              parkedCopPoint: ws.parkedCopPoint,
              worldNpcs: ws.worldNpcs,
              trashNodes: ws.visibleTrashNodes,
              hero: {
                x: heroPosRef.current.x,
                y: heroPosRef.current.y,
                facing: heroPosRef.current.facing,
                isMoving: heroMovingNow,
                stride: gait.current,
                sprinting: sprintingNow,
                wealthTier: ws.wealthTier,
                accentColor: ws.heroAccentColor,
                originId: ws.heroOriginId,
              },
              walkPathPoints: heroWalkRef.current.active ? heroWalkRef.current.points : [],
              walkDestPoint: heroWalkRef.current.active ? heroWalkRef.current.destPoint : null,
              thiefZones: ws.thiefZones,
              nearby: nearNow,
              streetLamps: STREET_LAMPS_BY_MAP[activeMapId],
              locationOpenMap: ws.locationOpenMap,
              locationTrendSet: ws.locationTrendSet,
              locationBizStars: ws.locationBizStars,
            },umbrella);
          }
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [isMapActive, enteredLocId, activeMapId, roadNet, speedScale]);

  const startAutoWalkTo = (
    targetPt: Point2D,
    opts: { targetLoc?: LocationDef | null; targetNpcId?: string | null },
  ) => {
    const startPt: Point2D = [heroPosRef.current.x, heroPosRef.current.y];
    const path = findRpgGroundPath(roadNet, startPt, targetPt);

    let points = path.points;
    let totalDist = path.totalDist;
    if (opts.targetLoc && roadNet) {
      const sGate = findNearestNode(startPt, roadNet.walkNodes);
      const eGate =
        roadNet.locationNodeMap[opts.targetLoc.id] ??
        findNearestNode(targetPt, roadNet.walkNodes);
      if (sGate && eGate) {
        const nodeIds = findShortestNodePath(
          roadNet.walkNodes,
          roadNet.walkEdges,
          sGate,
          eGate,
        );
        const built: Point2D[] = [startPt];
        for (const id of nodeIds) {
          const c = roadNet.walkNodes[id];
          if (c) built.push([c[0], c[1]]);
        }
        built.push(targetPt);
        points = built;
        totalDist = 0;
        for (let i = 1; i < points.length; i++) {
          totalDist += distPct(points[i - 1], points[i]);
        }
      }
    }

    const msPerUnit = district && !opts.targetLoc ? 115/speedScale :
      animationSpeed === 'fast' ? 8 : animationSpeed === 'slow' ? 28 : 16;
    const durationMs = Math.max(180, Math.round(totalDist * msPerUnit));
    heroWalkRef.current = {
      active: true,
      points,
      totalDist,
      elapsedMs: 0,
      durationMs,
      destPoint: targetPt,
      targetLoc: opts.targetLoc ?? null,
      targetNpcId: opts.targetNpcId ?? null,
    };
    setOpenLocId(null);
    setOpenNpcId(null);
    setIsMoving(true);
    pixelAudio.play('move');
  };

  const handleLocationClick = (loc: LocationDef) => {
    if (loc.mapId !== activeMapId) {
      setOpenLocId(null);
      setOpenNpcId(null);
      pixelAudio.play('move');
      pendingCrossEnterLocIdRef.current = loc.id;
      onSwitchMap(loc.mapId);
      onMoveToLocation(loc.id, loc.mapId);
      return;
    }

    const stand = getLocationStandPoint(loc, roadNet);
    const dGate = distPct([heroPosRef.current.x, heroPosRef.current.y], stand);
    const dBody = distPct([heroPosRef.current.x, heroPosRef.current.y], [loc.x, loc.y]);

    if (district ? dGate<=3.4 : dGate <= 6.5 || dBody <= 9.2) {
      enterLocationBuilding(loc);
      return;
    }

    onMoveToLocation(loc.id, loc.mapId);
    startAutoWalkTo(stand, { targetLoc: loc });
  };

  const handleViewportClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (state.phase === 'event' || state.phase === 'ended') return;
    const el = e.target as HTMLElement | null;
    if (
      el?.closest(
        '.map-hotspot, .map-edge-arrow, .map-trash-node, .rpg-npc-hitbox, .rpg-e-bubble',
      )
    ) {
      return;
    }
    const vp = viewportRef.current;
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;
    const cam = cameraRef.current;
    const worldX = (localX - cam.tx) / Math.max(0.5, cam.scale);
    const worldY = (localY - cam.ty) / Math.max(0.5, cam.scale);
    const screenPctX = clamp((worldX / Math.max(1, rect.width)) * 100, 0, 100);
    const screenPctY = clamp((worldY / Math.max(1, rect.height)) * 100, 0, 100);
    const [pctX, pctY] = district?unprojectHD(worldX,worldY):unprojectScreenPoint(screenPctX, screenPctY);

    const clickedNpc = worldNpcs.find((w) => distPct([pctX, pctY], [w.x, w.y]) <= (district?.72:4.2));
    if (clickedNpc) {
      const distHeroToNpc = distPct(
        [heroPosRef.current.x, heroPosRef.current.y],
        [clickedNpc.x, clickedNpc.y],
      );
      if (distHeroToNpc <= (district?2.7:5.5)) {
        pixelAudio.play('click');
        setOpenLocId(null);
        setOpenNpcId(clickedNpc.npc.id);
      } else {
        startAutoWalkTo([clickedNpc.x, clickedNpc.y], { targetNpcId: clickedNpc.npc.id });
      }
      return;
    }

    startAutoWalkTo([pctX, pctY], {});
  };

  const handleViewportWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (district||e.ctrlKey) return;
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    setZoom((prev) => Number(clamp(prev + delta, 0.75, 1.5).toFixed(2)));
  };

  const handleMapArrowClick = (targetMap: MapId) => {
    if (targetMap === activeMapId) return;
    heroWalkRef.current.active = false;
    setEnteredLocId(null);
    setOpenLocId(null);
    setOpenNpcId(null);
    setZoom(1.0);
    pixelAudio.play('click');
    onSwitchMap(targetMap);
  };

  const handleExitInterior = useCallback(
    (loc: LocationDef | null) => {
      paperWipe(document.querySelector<HTMLCanvasElement>('.city-map-frame canvas'));
      pixelAudio.play('move');
      setEnteredLocId(null);
      setOpenLocId(null);
      setOpenNpcId(null);
      if (loc) {
        const stand = getLocationStandPoint(loc, roads?.[loc.mapId]);
        heroPosRef.current = { x: stand[0], y: stand[1], facing: 'down', sprinting: false };
        setMinimapHeroPos({ x: stand[0], y: stand[1] });
        cameraRef.current.initialized = false;
        setHeroHudLocName(loc.name);
      }
    },
    [roads],
  );

  const handleRunLeisure = useCallback(
    (leisureId: LeisureActivityId, locationId: string): string => {
      const res = executeInteriorLeisure(
        state,
        config,
        leisureId,
        locationId,
        getRngFromState(state),
      );
      if (res.ok && onUpdateGameState) {
        onUpdateGameState(res.state, res.message);
      }
      return res.message;
    },
    [state, config, onUpdateGameState],
  );

  const handleRunWorkHotspot = useCallback(
    (hotspot: InteriorHotspotDef) => {
      const targetLocId = enteredLocId ?? currentLocation?.id ?? 'urban_village';
      if (hotspot.minigameId && onLaunchMinigame) {
        onLaunchMinigame({
          minigameId: hotspot.minigameId,
          locationId: targetLocId,
          careerId: hotspot.careerId,
          partTimeId: hotspot.partTimeId,
          deliveryZone: hotspot.deliveryZone,
        });
        return;
      }
      if (hotspot.partTimeId) {
        onPerformPartTime(hotspot.partTimeId);
        return;
      }
      if (hotspot.careerId === 'thief') {
        onThiefWork(targetLocId);
        return;
      }
      if (hotspot.careerId === 'security') {
        onSecurityWork(targetLocId);
        return;
      }
      if (hotspot.careerId === 'delivery') {
        onDeliveryWork(hotspot.deliveryZone ?? 'low_residence');
        return;
      }
      if (hotspot.careerId === 'cleaner') {
        onSellCategories('waste');
      }
    },
    [
      enteredLocId,
      currentLocation,
      onLaunchMinigame,
      onPerformPartTime,
      onThiefWork,
      onSecurityWork,
      onDeliveryWork,
      onSellCategories,
    ],
  );

  const phaseIndex =
    state.phase === 'business' ? 1 : state.phase === 'action' ? 2 : state.phase === 'event' ? 3 : 4;

  const enteredLocation = enteredLocId
    ? config.locations.find((l) => l.id === enteredLocId) ?? null
    : null;
  const enteredInterior = enteredLocId
    ? config.interiors?.find((r) => r.id === enteredLocId) ?? null
    : null;

  const openedLocation = openLocId
    ? config.locations.find((l) => l.id === openLocId) ?? null
    : null;

  // Determine featured Location Info Card at top-left (hovered > nearby > current)
  const infoFocusLoc: LocationDef | undefined =
    (hoveredLocId ? mapLocations.find((l) => l.id === hoveredLocId) : undefined) ??
    (nearby?.kind === 'location' ? nearby.location : undefined) ??
    currentLocation;

  const infoFocusOpen = infoFocusLoc
    ? getLocationOpenStatus(infoFocusLoc, state.clockMinutes)
    : null;
  const infoFocusNpcs = infoFocusLoc
    ? worldNpcs
        .filter((w) => w.locationId === infoFocusLoc.id)
        .map((w) => w.npc.name.split('（')[0])
    : [];
  const infoFocusVitality = infoFocusLoc
    ? clamp(
        (infoFocusOpen?.open ? 62 : 18) +
          (locationTrendSet.has(infoFocusLoc.id) ? 30 : 0) +
          (locationBizStars.get(infoFocusLoc.id) ?? 0) * 6,
        10,
        100,
      )
    : 50;
  const infoFocusRisk = infoFocusLoc
    ? clamp(
        (cs.theftAlertByZone[infoFocusLoc.id] ?? 0) + Math.round(state.stats.heat * 0.45),
        8,
        100,
      )
    : 15;

  // The street prompt belongs to the viewport, outside the transformed world layer.
  const tripDock = district && new URLSearchParams(window.location.search).has('fromStreet');
  const districtStatus = district && !enteredLocId && (
    <aside className="district-status">
      {['经营', '行动', '事件', '季结'][phaseIndex - 1]}　·　精力 {state.stats.energy}/{effectiveEnergyMax}
      {activeTrends.length > 0 && (
        <span>{activeTrends.map(({ def, rem }) => def?.name + ' · ' + rem + '季').join('　')}</span>
      )}
    </aside>
  );
  let interaction = null;
  if (nearby && !openNpcId && state.phase !== 'event') {
    const point = tripDock ? null : marker(nearby.x, nearby.y);
    interaction = (
      <button
        type="button"
        className="rpg-e-bubble"
        style={point ? { left: `${point[0]}${unit}`, top: `${point[1]}${unit}` } : undefined}
        onClick={(e) => {
          e.stopPropagation();
          triggerNearbyInteraction(nearby);
        }}
      >
        <span className="e-key-cap">E</span>
        <span>{nearby.prompt.replace(/^按\s*E\s*/, '')}</span>
      </button>
    );
  }

  return (
    <main className={`fullscreen-map-shell ${district?"district-hd":""}`}>
      {!tripDock && districtStatus}
      {/* 精简浮动顶部状态条 */}
      <div className="map-top-pills">
        <div className="phase-steps">
          <span className={`phase-pill ${phaseIndex === 1 ? 'active' : ''}`}>1.经营</span>
          <span className={`phase-pill ${phaseIndex === 2 ? 'active' : ''}`}>
            2.行动 ({state.stats.energy}/{effectiveEnergyMax}AP)
          </span>
          <span className={`phase-pill ${phaseIndex === 3 ? 'active' : ''}`}>3.事件</span>
          <span className={`phase-pill ${phaseIndex === 4 ? 'active' : ''}`}>4.季结</span>
          <span className="phase-pill" style={{ borderColor: 'var(--neon-cyan)', color: 'var(--neon-cyan)' }}>
            {activeMapId === 'business' ? '🗺️ 产业区 HD-2D' : '🏡 生活区 HD-2D'}
          </span>
          <span className="phase-pill" style={{ borderColor: 'var(--border-highlight)', color: 'var(--text-secondary)' }}>
            {rainy ? `🌧️ 雨夜 · ${season.name}` : season.name}
          </span>
          {rainy && (
            <span
              className="phase-pill rain-surge-pill"
              title="暴雨夜点外卖激增（外卖 +18%），露天小摊客流微减"
            >
              ⚡ 雨夜外卖爆单{deliverySurge ? '（+18% 加成中!）' : ''} / 露天摊受阻
            </span>
          )}
        </div>

        {activeTrends.length > 0 && (
          <div className="trend-chip">
            {activeTrends.map(({ def, rem }) => (
              <span key={def!.id}>
                🔥 风口：<strong>{def!.name}</strong>（余 {rem} 季 · ×{def!.revenueMultiplier}）
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 全屏 HD-2D 微缩景观 Canvas + DOM 同步映射视口 / 或 2.5D 建筑室内探索 */}
      <div className={`city-map-frame fullscreen-frame ${season.className} ${rainy ? 'weather-rainy' : ''}`}>
        {enteredInterior && enteredLocation ? (
          <InteriorScene
            interior={enteredInterior}
            location={enteredLocation}
            state={state}
            config={config}
            isModalOpen={!isMapActive || Boolean(openedLocation)}
            terminalOpen={openedLocation?.id === enteredLocation.id}
            terminalKeyEnabled={isMapActive && !isRightOverlayOpen && !openNpcId && (!openedLocation || openedLocation.id === enteredLocation.id)}
            onExit={() => handleExitInterior(enteredLocation)}
            onOpenTerminalPanel={() =>
              setOpenLocId((prev) => (prev === enteredLocation.id ? null : enteredLocation.id))
            }
            onOpenBank={() => {
              if (onOpenBankModal) onOpenBankModal();
              else setOpenLocId(enteredLocation.id);
            }}
            onNpcInteract={onNpcInteract}
            onPerformAction={onPerformAction}
            onRunWorkHotspot={handleRunWorkHotspot}
            onRunLeisure={handleRunLeisure}
            onResolveSurpriseState={(nextS, msg) => onUpdateGameState?.(nextS, msg)}
            onBuyItem={onBuyItem}
            onOpenProfile={onOpenProfile}
            onToggleLogsDrawer={onToggleLogsDrawer}
            onProceedToAction={onProceedToAction}
            onFinishQuarterActions={onFinishQuarterActions}
            onAutoAdvance={onAutoAdvance}
          />
        ) : (
          <>
            {/* 像素跨区路牌按钮 */}
        {activeMapId === 'living' && (
          <button
            type="button"
            className="map-edge-arrow map-roadsign left"
            onClick={() => handleMapArrowClick('business')}
            title="沿高架切换至产业区地图"
          >
            <span className="roadsign-dir">◀</span>
            <span className="roadsign-text">产业区</span>
          </button>
        )}
        {activeMapId === 'business' && (
          <button
            type="button"
            className="map-edge-arrow map-roadsign right"
            onClick={() => handleMapArrowClick('living')}
            title="沿天桥切换至生活区地图"
          >
            <span className="roadsign-dir">▶</span>
            <span className="roadsign-text">生活区</span>
          </button>
        )}

        {/* 左上角复古金边地点信息牌 */}
        {infoFocusLoc && infoFocusOpen && !openedLocation && (
          <div className="rpg-loc-info-card">
            <div className="loc-info-head">
              <strong style={{ color: '#fef08a', fontSize: 13 }}>📍 {infoFocusLoc.name}</strong>
              <span className={`tag ${infoFocusOpen.open ? 'legal' : 'illegal'}`}>
                {infoFocusOpen.badgeText}
              </span>
            </div>
            <div className="loc-info-sub">{infoFocusLoc.subtitle}</div>
            <div className="loc-info-bars">
              <div className="loc-info-bar-row">
                <span>客流人气</span>
                <div className="vital-track" style={{ flex: 1, height: 7 }}>
                  <div className="vital-fill" style={{ width: `${infoFocusVitality}%`, background: '#4ade80' }} />
                </div>
              </div>
              <div className="loc-info-bar-row">
                <span>街面警戒</span>
                <div className="vital-track" style={{ flex: 1, height: 7 }}>
                  <div
                    className="vital-fill"
                    style={{
                      width: `${infoFocusRisk}%`,
                      background: infoFocusRisk >= 55 ? '#ef4444' : '#f59e0b',
                    }}
                  />
                </div>
              </div>
            </div>
            {infoFocusNpcs.length > 0 && (
              <div className="loc-info-npcs">
                当前在场：{infoFocusNpcs.join('、')}
              </div>
            )}
          </div>
        )}

        {/* 右上角小地图（保留旧平面像素底图）+ 游戏昼夜时钟 */}
        <MinimapClockWidget
          activeMapId={activeMapId}
          streetNet={district?roadNet:undefined}
          timeInfo={timeInfo}
          rainy={rainy}
          heroPos={minimapHeroPos}
          locations={mapLocations}
          worldNpcs={worldNpcs}
          trendLocationIds={locationTrendSet}
          openMap={locationOpenMap}
          hiddenByDrawer={Boolean(openedLocation) || isRightOverlayOpen}
          onStepClock={() => onStepClock?.()}
          onSelectLocation={handleLocationClick}
        />

        <div
          ref={viewportRef}
          className="city-map-viewport fullscreen-viewport"
          onClick={handleViewportClick}
          onWheel={handleViewportWheel}
        >
          {/* Layer 1: HD-2D 2.5D Diorama Canvas */}
          <canvas ref={canvasRef} className="rpg-world-canvas" />

          {/* Layer 2: Synchronized 60fps DOM Interactive Hotspots & Proximity Bubble */}
          <div ref={overlayRef} className="rpg-world-overlay">
            {visibleTrashNodes.map((node) => {
              const [px, py] = marker(node.x,node.y);
              return (
              <button
                key={node.id}
                type="button"
                className="map-trash-node"
                style={{ left: `${px}${unit}`, top: `${py}${unit}`, opacity: 0.01, width: 28, height: 24 }}
                onClick={(e) => {
                  e.stopPropagation();
                  const dist = distPct([heroPosRef.current.x, heroPosRef.current.y], [node.x, node.y]);
                  if (dist <= 6.2) {
                    onCollectTrash(node.id);
                  } else {
                    startAutoWalkTo([node.x, node.y], {});
                  }
                }}
                title={`点击走近拾取：${node.label}`}
              />
              );
            })}

            {worldNpcs.map((wn) => {
              const [px, py] = marker(wn.x,wn.y);
              return (
              <button
                key={wn.npc.id}
                type="button"
                className="rpg-npc-hitbox"
                style={{ left: `${px}${unit}`, top: `${py}${unit}` }}
                title={`点击前往与「${wn.npc.name}」交谈`}
                onClick={(e) => {
                  e.stopPropagation();
                  const d = distPct([heroPosRef.current.x, heroPosRef.current.y], [wn.x, wn.y]);
                  if (d <= 5.5) {
                    pixelAudio.play('click');
                    setOpenLocId(null);
                    setOpenNpcId(wn.npc.id);
                  } else {
                    startAutoWalkTo([wn.x, wn.y], { targetNpcId: wn.npc.id });
                  }
                }}
              />
              );
            })}

            {mapLocations.map((loc) => {
              const [locProjX, locProjY] = marker(loc.x,loc.y);
              const trendNames = getLocationTrends(loc);
              const hasTrend = trendNames.length > 0;
              const isOpenNow = locationOpenMap.get(loc.id) ?? true;
              const isNearThis =
                (nearby?.kind === 'location' && nearby.location.id === loc.id) ||
                loc.id === openLocId;
              const isHovered = hoveredLocId === loc.id;
              const localBusinesses = state.businesses.filter(
                (b) => routePrimaryLocation.get(b.routeId) === loc.id,
              );
              const localNetSum = localBusinesses.reduce((s, b) => s + b.lastQuarterNet, 0);
              const isDeliveryRainSurge = rainy && loc.id === 'delivery_hub';
              const isStallRainDrag = rainy && (loc.id === 'night_market' || loc.id === 'urban_village');
              const isPoliceAlert =
                (loc.id === 'police_station' && state.stats.heat >= 40) ||
                (loc.id === 'dock_suburb' && state.stats.heat >= 55);
              const isDangerAlert =
                (loc.id === 'police_station' && state.stats.heat >= 60) ||
                policeParkedLocId === loc.id;

              return (
                <button
                  key={loc.id}
                  aria-label={loc.name}
                  title={district?loc.name+' · '+(isOpenNow?'营业中':'已打烊'):undefined}
                  type="button"
                  className={`map-hotspot ${isNearThis ? 'current' : ''} ${hasTrend ? 'trending' : ''} ${isPoliceAlert ? 'heat-warn' : ''} ${isDangerAlert ? 'heat-danger' : ''} ${isDeliveryRainSurge ? 'rain-hot' : ''} ${!isOpenNow ? 'closed-night' : ''}`}
                  style={{ left: `${locProjX}${unit}`, top: `${locProjY}${unit}` }}
                  onMouseEnter={() => {
                    setHoveredLocId(loc.id);
                    pixelAudio.play('hover');
                  }}
                  onMouseLeave={() => setHoveredLocId((prev) => (prev === loc.id ? null : prev))}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleLocationClick(loc);
                  }}
                >
                  {hasTrend && <span className="trend-gold-ring" />}

                  {isDeliveryRainSurge && (
                    <span className="hotspot-rain-badge">🌧️ 爆单!</span>
                  )}
                  {!isDeliveryRainSurge && isStallRainDrag && (
                    <span className="hotspot-rain-badge warn">🌧️ 客少</span>
                  )}

                  <div className="hotspot-header">
                    <DistrictBadgeIcon
                      type={loc.iconType}
                      heatLevel={loc.id === 'police_station' ? state.stats.heat : 0}
                    />
                    <span className="hotspot-name">{loc.name}</span>
                    {!isOpenNow && <span title="深夜已闭店">🌙</span>}
                    {hasTrend && (
                      <span className="hotspot-trend-badge" title={`风口：${trendNames.join(' / ')}`}>
                        🔥
                      </span>
                    )}
                  </div>

                  {localBusinesses.length > 0 && (
                    <div className="hotspot-biz-wrap">
                      <div className="hotspot-buildings">
                        {localBusinesses.slice(0, 3).map((biz) => {
                          const def = config.routes.find((r) => r.id === biz.routeId);
                          return (
                            <div key={biz.instanceId} className="hotspot-biz-item">
                              <BusinessBuildingSprite
                                tier={def?.tier ?? 1}
                                level={biz.level}
                                branches={biz.branches}
                                category={biz.category}
                                name={biz.name}
                              />
                              <span className="biz-star-badge">
                                {'★'.repeat(Math.min(3, biz.level))}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                      <span
                        className={`biz-profit-chip ${localNetSum >= 0 ? 'pos' : 'neg'}`}
                        title="本地产业上季累计净收益"
                      >
                        {localNetSum >= 0 ? '+' : ''}
                        {formatMoney(localNetSum)}
                      </span>
                    </div>
                  )}

                  {policeParkedLocId === loc.id && (
                    <div className="hotspot-parked-cop">
                      <PoliceCarSprite alertLabel="警方已盯梢此产业门口！" />
                    </div>
                  )}

                  {isHovered && <span className="sr-only">{loc.subtitle}</span>}
                </button>
              );
            })}

            {!tripDock && interaction}
          </div>
          {tripDock && interaction}
        </div>
          </>
        )}

        {/* 右侧滑入：地点操作抽屉 */}
        {openedLocation && (
          <div className="map-right-drawer location-drawer">
            <LocationPanel
              location={openedLocation}
              state={state}
              config={config}
              hasTrendHere={getLocationTrends(openedLocation).length > 0}
              trendNamesHere={getLocationTrends(openedLocation)}
              onClose={() => setOpenLocId(null)}
              onStartRoute={onStartRoute}
              onUpgradeRoute={onUpgradeRoute}
              onOpenBranch={onOpenBranch}
              onAcquireCompetitor={onAcquireCompetitor}
              onHireStaff={onHireStaff}
              onDismissStaff={onDismissStaff}
              onLiquidate={onLiquidate}
              onLaunder={onLaunder}
              onRecruitScapegoat={onRecruitScapegoat}
              onBuildUmbrella={onBuildUmbrella}
              onRunAway={onRunAway}
              onPerformAction={onPerformAction}
              onPerformPartTime={onPerformPartTime}
              onNpcInteract={onNpcInteract}
              onUnlockCareer={onUnlockCareer}
              onSwitchCareer={onSwitchCareer}
              onThiefWork={onThiefWork}
              onSecurityWork={onSecurityWork}
              onDeliveryWork={onDeliveryWork}
              onSellCategories={onSellCategories}
              onBuyItem={onBuyItem}
              onLaunchMinigame={onLaunchMinigame}
            />
          </div>
        )}

        {/* 底部金边 NPC RPG 对话框 */}
        {openNpcId && (
          <BottomDialogueBox
            npcId={openNpcId}
            state={state}
            config={config}
            onInteract={onNpcInteract}
            onClose={() => setOpenNpcId(null)}
          />
        )}
      </div>

      {/* 左下角操作提示、位置、缩放 + 右下角浮动按钮组 */}
      <div className="map-hud-bottom">
        <div className="map-footer-mini">
          {tripDock && districtStatus}
          {enteredInterior && enteredLocation ? (
            <>
              <span>
                🏠 <strong style={{ color: '#fef08a' }}>{enteredInterior.name}（室内场景）</strong>
              </span>
              <span style={{ color: 'var(--text-muted)' }}>
                WASD/点击地板行走 · E 交互 · Esc 走出建筑
              </span>
              <button
                className="pixel-btn cyan"
                style={{ padding: '4px 8px', fontSize: 11 }}
                onClick={() =>
                  setOpenLocId((prev) =>
                    prev === enteredLocation.id ? null : enteredLocation.id,
                  )
                }
              >
                💼 打开总台「{enteredLocation.name}」
              </button>
              <button
                className="pixel-btn amber"
                style={{ padding: '4px 8px', fontSize: 11 }}
                onClick={() => handleExitInterior(enteredLocation)}
              >
                🚪 走出建筑
              </button>
            </>
          ) : (
            <>
              <span>
                📍 <strong style={{ color: 'var(--neon-cyan)' }}>{activeMapId === 'business' ? '产业区' : '生活区'} · {heroHudLocName || currentLocation.name}</strong>
                {isMoving ? '（步行中...）' : ''}
              </span>
              <span style={{ color: 'var(--text-muted)' }}>
                WASD / 点击行走 · E 互动{!district && ' · 滚轮缩放'}
              </span>
              <button
                className="pixel-btn"
                style={{ padding: '4px 7px', fontSize: 11 }}
                onClick={() => handleMapArrowClick(activeMapId === 'business' ? 'living' : 'business')}
              >
                ⇄ {activeMapId === 'business' ? '生活区' : '产业区'}
              </button>
              {!district && [0.75, 1.0, 1.25, 1.5].map((z) => (
                <button
                  key={z}
                  className={`pixel-btn ${Math.abs(zoom - z) < 0.06 ? 'primary' : ''}`}
                  style={{ padding: '4px 5px', fontSize: 11 }}
                  onClick={() => setZoom(z)}
                  title="地图缩放倍数 (0.75x ~ 1.5x)"
                >
                  {z}x
                </button>
              ))}
              {config.interiors?.some((r) => r.id === currentLocation.id) && (
                <button
                  className="pixel-btn cyan"
                  style={{ padding: '4px 7px', fontSize: 11 }}
                  onClick={() => enterLocationBuilding(currentLocation)}
                >
                  🚪 进店
                </button>
              )}
              <button
                className="pixel-btn primary"
                style={{ padding: '4px 7px', fontSize: 11 }}
                onClick={() => setOpenLocId(currentLocation.id)}
              >
                总台「{currentLocation.name}」
              </button>
            </>
          )}
          {onToggleLogsDrawer && (
            <button
              className="pixel-btn"
              style={{ padding: '4px 8px', fontSize: 11 }}
              onClick={onToggleLogsDrawer}
            >
              📜 日志 ({state.logs.length})
            </button>
          )}
        </div>

        {/* 右下角核心操作按钮组 */}
        <div className="map-fab-dock">
          {state.phase === 'business' && (
            <button className="pixel-btn primary" onClick={onProceedToAction}>
              {tripDock ? <TripShortcut kind="act" /> : '进入行动 →'}
            </button>
          )}
          {state.phase === 'action' && (
            <button className="pixel-btn primary" onClick={onFinishQuarterActions}>
              {tripDock ? <TripShortcut kind="finish" /> : '结束本季 →'}
            </button>
          )}
          {(state.phase === 'business' || state.phase === 'action') && (
            <button
              className="pixel-btn auto"
              onClick={() => {
                setOpenLocId(null);
                setOpenNpcId(null);
                onAutoAdvance();
              }}
            >
              {tripDock ? <TripShortcut kind="auto" /> : '⚡ 自动推进'}
            </button>
          )}
          <button className="pixel-btn primary" onClick={() => onOpenProfile('bag')}>
            {tripDock ? <TripShortcut kind="bag" /> : '🎒 背包 (B)'}
          </button>
          <button className="pixel-btn auto" onClick={() => onOpenProfile('overview')}>
            {tripDock ? <TripShortcut kind="profile" /> : '📋 档案 (C)'}
          </button>
        </div>
      </div>
    </main>
  );
};

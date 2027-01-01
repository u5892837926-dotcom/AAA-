import { canToggleDesk } from './interiorDesk';
import '../styles/paperRoom.css';
import { getLocationOpenStatus } from '../engine/worldClock';
import { BarSign } from './BarSign';
import {hdInput,viewPose,removeShear} from '../engine/viewMotion';
import { advanceWalk } from '../engine/rooms/ambientWalk';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  GameConfigBundle,
  GameState,
  InteriorDef,
  InteriorHotspotDef,
  LeisureActivityId,
  LocationDef,
  QuarterlyActionType,
} from '../types/game';
import { pixelAudio } from '../engine/audio';
import { skyAt } from '../engine/cityClock';
import { formatMoney } from '../engine/formatters';
import { getRngFromState } from '../engine/gameLoop';
import {
  findInteriorPath,
  findNearestInteriorInteractable,
  getInteriorNpcPlacements,
  resolveIndoorSurpriseChoice,
  rollIndoorSurpriseEvent,
  slideMoveInteriorHero,
  type IndoorInteractable,
  type IndoorSurpriseChoice,
  type IndoorSurpriseEvent,
} from '../engine/interiorEngine';
import { renderInteriorScene } from '../engine/interiorRenderer';
import { distPct, samplePolylineAtDist, type Point2D } from '../engine/roadGraph';
import {sampleRooms,projectHD,unprojectHD,roomGrid} from '../engine/districtLayout';
import {isSandboxRoom,renderDistrictRoom,roomCamera} from '../engine/districtRooms';
import {
  projectSandboxRoom,
  sandboxRoomCamera,
  sandboxRoomInput,
  sandboxRoomScale,
  unprojectSandboxRoom,
} from '../engine/rooms/roomPrimitives';
import { getStreetHudSummary } from '../engine/streetSession';
import { clockLabel, dateLabel } from '../street/controls';
import { getWealthStage,isRainyQuarter } from '../engine/visualMeta';
import { getOriginAccentColor } from './MapIcons';
import { BottomDialogueBox } from './BottomDialogueBox';

interface InteriorSceneProps {
  interior: InteriorDef;
  location: LocationDef;
  state: GameState;
  config: GameConfigBundle;
  isModalOpen?: boolean;
  terminalOpen: boolean;
  terminalKeyEnabled: boolean;
  onExit: () => void;
  onOpenTerminalPanel: () => void;
  onOpenBank: () => void;
  onNpcInteract: (npcId: string, optionId: string) => string | void;
  onPerformAction: (
    action: QuarterlyActionType,
    opts?: { skillId?: undefined; withProtection?: boolean },
  ) => void;
  onRunWorkHotspot: (hotspot: InteriorHotspotDef) => void;
  onRunLeisure: (leisureId: LeisureActivityId, locationId: string) => string;
  onResolveSurpriseState: (nextState: GameState, toastMsg: string) => void;
  onBuyItem: (itemId: string) => void;
  onOpenProfile?: (tab?: 'overview' | 'skills' | 'businesses' | 'bag' | 'career') => void;
  onToggleLogsDrawer?: () => void;
  onProceedToAction?: () => void;
  onFinishQuarterActions?: () => void;
  onAutoAdvance?: () => void;
}

// Check before mounting the room so a closed door never runs arrival events or hotspots.
export const InteriorScene: React.FC<InteriorSceneProps> = (props) => {
  if (props.location.id === 'bar') {
    const status = getLocationOpenStatus(props.location, props.state.clockMinutes);
    if (!status.open) {
      return (
        <div className="interior-scene-shell paper-room">
          <BarSign hours={status.hint} onClose={props.onExit} paused={props.isModalOpen} />
        </div>
      );
    }
  }
  return <OpenInterior {...props} />;
};

const OpenInterior: React.FC<InteriorSceneProps> = ({
  interior,
  location,
  state,
  config,
  isModalOpen = false,
  terminalOpen,
  terminalKeyEnabled,
  onExit,
  onOpenTerminalPanel,
  onOpenBank,
  onNpcInteract,
  onPerformAction,
  onRunWorkHotspot,
  onRunLeisure,
  onResolveSurpriseState,
  onBuyItem,
  onOpenProfile,
  onToggleLogsDrawer,
  onProceedToAction,
  onFinishQuarterActions,
  onAutoAdvance,
}) => {
  const wealthStage = getWealthStage(state);
  const heroAccentColor = getOriginAccentColor(state.originId);

  const indoorNpcs = useMemo(
    () => getInteriorNpcPlacements(interior, location, config, state.clockMinutes),
    [interior, location, config, state.clockMinutes],
  );

  const shopItems = useMemo(() => {
    const locSpecific = config.items.filter((i) => i.shopLocations?.includes(location.id));
    if (locSpecific.length > 0) return locSpecific;
    return config.items.filter((i) => i.category === 'consumable').slice(0, 6);
  }, [config.items, location.id]);

  const [openNpcId, setOpenNpcId] = useState<string | null>(null);
  const [showShopModal, setShowShopModal] = useState(false);
  const [surpriseEvent, setSurpriseEvent] = useState<IndoorSurpriseEvent | null>(null);
  const [roomNotice, setRoomNotice] = useState<string | null>(null);
  const [nearest, setNearest] = useState<IndoorInteractable | null>(null);
  const [viewportSize, setViewportSize] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1440,
    height: typeof window !== 'undefined' ? window.innerHeight : 900,
  }));

  const hd = sampleRooms.has(interior.id);
  const sandboxRoom = isSandboxRoom(interior.id);
  const overlay=useRef<HTMLDivElement>(null);
  const camera=useRef<{tx:number;ty:number}|null>(null);
  const rainRef=useRef(false);
  rainRef.current=isRainyQuarter(state.seed,state.turn);
  const liveScale = sandboxRoomScale(viewportSize.width, viewportSize.height);
  const marker=(x:number,y:number)=>{
    if (sandboxRoom) {
      const [u,v]=projectSandboxRoom(x,y,liveScale);
      return {left:u,top:v};
    }
    const [u,v]=projectHD(x,y,roomGrid);
    return hd?{left:u,top:v}:{left:x+'%',top:y+'%'};
  };
  const hud = useMemo(() => getStreetHudSummary(state, config), [state, config]);
  const sky = useMemo(() => skyAt(state.clockMinutes ?? 540), [state.clockMinutes]);
  const weatherLabel = rainRef.current ? '小雨' : sky.night > 0.5 ? '晴夜' : '晴';
  const skyGlyph = rainRef.current ? '☂' : sky.night > 0.5 ? '☾' : '☀';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const gait = useRef(0);
  const heroRef = useRef<{ x: number; y: number; facing: 'down' | 'up' | 'left' | 'right' }>({
    x: interior.spawnPos[0],
    y: interior.spawnPos[1],
    facing: 'up',
  });
  const walkRef = useRef<{
    active: boolean;
    points: Point2D[];
    totalDist: number;
    elapsedMs: number;
    durationMs: number;
    dest: Point2D | null;
    pendingHotspot: InteriorHotspotDef | null;
    pendingNpcId: string | null;
  }>({
    active: false,
    points: [],
    totalDist: 0,
    elapsedMs: 0,
    durationMs: 0,
    dest: null,
    pendingHotspot: null,
    pendingNpcId: null,
  });

  // The movement listener pauses while the desk is open. T must still close it.
  useEffect(() => {
    if (!terminalKeyEnabled || openNpcId || showShopModal || surpriseEvent) return;
    const toggle = (e: KeyboardEvent) => {
      const target = e.target;
      const editing = target instanceof HTMLElement &&
        (target.isContentEditable || target.matches('input, textarea, select'));
      if (!canToggleDesk(e, editing) || document.querySelector('[role="dialog"], [aria-modal="true"], .modal-backdrop')) return;
      e.preventDefault();
      onOpenTerminalPanel();
    };
    window.addEventListener('keydown', toggle);
    return () => window.removeEventListener('keydown', toggle);
  }, [terminalKeyEnabled, openNpcId, showShopModal, surpriseEvent, onOpenTerminalPanel]);

  const pauseWalk = Boolean(isModalOpen || openNpcId || showShopModal || surpriseEvent);
  const ambient = useRef({ room: interior.id, elapsed: 0 });
  const latestRef = useRef({
    pauseWalk,
    interior,
    indoorNpcs,
    dayPhase: (state.clockMinutes ?? 540) >= 1170 || (state.clockMinutes ?? 540) < 330 ? 'night' : 'day',
    clockMinutes: state.clockMinutes ?? 540,
    wealthTier: wealthStage.tier,
    originId: state.originId,
    heroAccentColor,
    nearest,
  });
  const mins = state.clockMinutes ?? 540;
  const derivedPhase =
    mins >= 330 && mins < 570
      ? 'dawn'
      : mins >= 570 && mins < 990
        ? 'day'
        : mins >= 990 && mins < 1170
          ? 'dusk'
          : 'night';
  latestRef.current = {
    pauseWalk,
    interior,
    indoorNpcs,
    dayPhase: derivedPhase,
    clockMinutes: mins,
    wealthTier: wealthStage.tier,
    originId: state.originId,
    heroAccentColor,
    nearest,
  };

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const syncSize = () => {
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      if (w > 0 && h > 0) {
        setViewportSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
      }
    };
    syncSize();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', syncSize);
      return () => window.removeEventListener('resize', syncSize);
    }
    const ro = new ResizeObserver(syncSize);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  // Trigger optional indoor surprise encounter on entry (max once per turn/venue)
  useEffect(() => {
    heroRef.current = {
      x: interior.spawnPos[0],
      y: interior.spawnPos[1],
      facing: 'up',
    };
    walkRef.current.active = false;
    camera.current = null;
    setOpenNpcId(null);
    setShowShopModal(false);
    const rolled = rollIndoorSurpriseEvent(state, location, getRngFromState(state));
    setSurpriseEvent(rolled);
  }, [interior.id]);

  const showRoomNotice = useCallback((msg: string) => {
    setRoomNotice(msg);
    window.setTimeout(() => {
      setRoomNotice((cur) => (cur === msg ? null : cur));
    }, 3400);
  }, []);

  const activateHotspot = useCallback(
    (h: InteriorHotspotDef) => {
      pixelAudio.play('click');
      if (h.kind === 'exit') {
        onExit();
        return;
      }
      if (h.kind === 'terminal') {
        onOpenTerminalPanel();
        return;
      }
      if (h.kind === 'shop') {
        setShowShopModal(true);
        return;
      }
      if (h.openBank) {
        onOpenBank();
        return;
      }
      if (h.kind === 'leisure' && h.leisureId) {
        const msg = onRunLeisure(h.leisureId, location.id);
        showRoomNotice(msg);
        return;
      }
      if (h.kind === 'service' && h.actionId) {
        onPerformAction(h.actionId);
        return;
      }
      if (h.kind === 'work') {
        onRunWorkHotspot(h);
      }
    },
    [
      onExit,
      onOpenTerminalPanel,
      onOpenBank,
      onRunLeisure,
      location.id,
      onPerformAction,
      onRunWorkHotspot,
      showRoomNotice,
    ],
  );

  const startWalk = useCallback(
    (
      dest: Point2D,
      opts?: { hotspot?: InteriorHotspotDef; npcId?: string },
    ) => {
      const start: Point2D = [heroRef.current.x, heroRef.current.y];
      const pts = findInteriorPath(start, dest, interior);
      let totalDist = 0;
      for (let i = 1; i < pts.length; i++) {
        totalDist += distPct(pts[i - 1], pts[i]);
      }
      walkRef.current = {
        active: totalDist > 0.4,
        points: pts,
        totalDist,
        elapsedMs: 0,
        durationMs: Math.max(120, Math.round(totalDist * 14)),
        dest,
        pendingHotspot: opts?.hotspot ?? null,
        pendingNpcId: opts?.npcId ?? null,
      };
      if (totalDist <= 0.4) {
        if (opts?.npcId) setOpenNpcId(opts.npcId);
        else if (opts?.hotspot) activateHotspot(opts.hotspot);
      }
    },
    [interior, activateHotspot],
  );

  // Keyboard listener (WASD / Arrows / E / Esc)
  useEffect(() => {
    if (isModalOpen) {
      keysRef.current.clear();
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
        keysRef.current.add(k);
        walkRef.current.active = false;
        setOpenNpcId(null);
      } else if (k === 'e' && !openNpcId && !showShopModal && !surpriseEvent) {
        e.preventDefault();
        const curNear = findNearestInteriorInteractable(
          [heroRef.current.x, heroRef.current.y],
          interior,
          indoorNpcs,
        );
        if (!curNear) return;
        if (curNear.kind === 'npc') {
          pixelAudio.play('click');
          setOpenNpcId(curNear.indoorNpc.npc.id);
        } else {
          activateHotspot(curNear.hotspot);
        }
      } else if (k === 'escape') {
        if (surpriseEvent) {
          setSurpriseEvent(null);
        } else if (showShopModal) {
          setShowShopModal(false);
        } else if (openNpcId) {
          setOpenNpcId(null);
        } else {
          onExit();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [isModalOpen, interior, indoorNpcs, openNpcId, showShopModal, surpriseEvent, activateHotspot, onExit]);

  // 60fps Room Loop
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let nearKey = '';

    const tick = (now: number) => {
      const delta = (now - last) / 1000;
      const dt = Math.min(0.05, delta);
      const walk = ambient.current;
      if (walk.room !== latestRef.current.interior.id) {
        walk.room = latestRef.current.interior.id;
        walk.elapsed = 0;
      }
      walk.elapsed = advanceWalk(walk.elapsed, delta, latestRef.current.pauseWalk || document.hidden);
      last = now;
      const lr = latestRef.current;

      let kx = 0;
      let ky = 0;
      const keys = keysRef.current;
      if (keys.has('a') || keys.has('arrowleft')) kx -= 1;
      if (keys.has('d') || keys.has('arrowright')) kx += 1;
      if (keys.has('w') || keys.has('arrowup')) ky -= 1;
      if (keys.has('s') || keys.has('arrowdown')) ky += 1;

      const roomPoint = (x: number, y: number): [number, number] =>
        sandboxRoom
          ? projectSandboxRoom(x, y, sandboxRoomScale(wrapRef.current?.clientWidth || 1440, wrapRef.current?.clientHeight || 900))
          : hd
            ? projectHD(x, y, roomGrid)
            : [x, y];
      const startPixel = roomPoint(heroRef.current.x, heroRef.current.y);
      let moving = false;
      if (kx !== 0 || ky !== 0) {
        const len = Math.hypot(kx, ky);
        const speed = 34 * dt;
        const [dx, dy] = sandboxRoom
          ? sandboxRoomInput(kx, ky, speed)
          : hd
            ? hdInput(kx, ky, speed, roomGrid)
            : [(kx / len) * speed, (ky / len) * speed];
        const slid = slideMoveInteriorHero(
          [heroRef.current.x, heroRef.current.y],
          dx, dy,
          lr.interior,
        );
        const nextPt=removeShear([heroRef.current.x,heroRef.current.y],slid,kx===0);
        heroRef.current.x = nextPt[0];
        heroRef.current.y = nextPt[1];
      } else if (walkRef.current.active) {
        const w = walkRef.current;
        w.elapsedMs += dt * 1000;
        const t = Math.min(1, w.elapsedMs / Math.max(1, w.durationMs));
        const pos = samplePolylineAtDist(w.points, w.totalDist * t);
        heroRef.current.x = pos.x;
        heroRef.current.y = pos.y;
        if (t >= 1) {
          const hs = w.pendingHotspot;
          const npcId = w.pendingNpcId;
          w.active = false;
          w.dest = null;
          w.pendingHotspot = null;
          w.pendingNpcId = null;
          if (npcId) {
            pixelAudio.play('click');
            setOpenNpcId(npcId);
          } else if (hs) {
            activateHotspot(hs);
          }
        }
      }

      const pose=viewPose(startPixel,roomPoint(heroRef.current.x,heroRef.current.y),heroRef.current.facing,gait.current);
      heroRef.current.facing=pose.facing;
      gait.current=pose.stride;
      moving=pose.moving;
      const nearNow = findNearestInteriorInteractable(
        [heroRef.current.x, heroRef.current.y],
        lr.interior,
        lr.indoorNpcs,
      );
      const nk = nearNow
        ? nearNow.kind === 'npc'
          ? `npc:${nearNow.indoorNpc.npc.id}`
          : `hs:${nearNow.hotspot.id}`
        : '';
      if (nk !== nearKey) {
        nearKey = nk;
        setNearest(nearNow);
      }

      const canvas = canvasRef.current;
      const wrap = wrapRef.current;
      if (canvas && wrap) {
        const W = wrap.clientWidth;
        const H = wrap.clientHeight;
        if (W > 0 && H > 0) {
          const dpr = hd?1:Math.min(2, window.devicePixelRatio || 1);
          if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
            canvas.width = Math.round(W * dpr);
            canvas.height = Math.round(H * dpr);
          }
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            const render:typeof renderInteriorScene=(input)=>{
              if(!hd)return renderInteriorScene(input);
              const target = sandboxRoom
                ? sandboxRoomCamera(W, H, input.hero.x, input.hero.y)
                : roomCamera(W, H, input.hero.x, input.hero.y);
              const cam=camera.current??=target;
              const blend=1-Math.exp(-10*dt);
              cam.tx+=(target.tx-cam.tx)*blend;cam.ty+=(target.ty-cam.ty)*blend;
              if(overlay.current)overlay.current.style.transform=`translate3d(${cam.tx}px,${cam.ty}px,0)`;
              renderDistrictRoom(input,cam.tx,cam.ty,rainRef.current);
            };
            render({
              ctx,
              width: W,
              height: H,
              timeSec: now / 1000,
              ambientSeconds: walk.elapsed,
              dayPhase: lr.dayPhase as 'dawn' | 'day' | 'dusk' | 'night',
              clockMinutes: lr.clockMinutes,
              interior: lr.interior,
              hero: {
                x: heroRef.current.x,
                y: heroRef.current.y,
                facing: heroRef.current.facing,
                isMoving: moving,
                stride: gait.current,
                wealthTier: lr.wealthTier,
                originId: lr.originId,
                accentColor: lr.heroAccentColor,
              },
              npcs: lr.indoorNpcs,
              nearest: nearNow,
              walkPath: walkRef.current.active ? walkRef.current.points : [],
              walkDest: walkRef.current.active ? walkRef.current.dest : null,
            });
          }
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [activateHotspot, hd, sandboxRoom]);

  const handleFloorClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = e.target as HTMLElement | null;
    if (el?.closest('.interior-hotspot-pill, .interior-npc-btn, .rpg-e-bubble')) return;
    const wrap = wrapRef.current;
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    const py = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
    const cam = camera.current;
    if (sandboxRoom && cam) {
      const clickScale = sandboxRoomScale(rect.width, rect.height);
      startWalk(unprojectSandboxRoom(e.clientX - rect.left - cam.tx, e.clientY - rect.top - cam.ty, clickScale));
    } else if (hd && cam) {
      startWalk(unprojectHD(e.clientX - rect.left - cam.tx, e.clientY - rect.top - cam.ty, roomGrid));
    } else {
      startWalk([px, py]);
    }
  };

  return (
    <div
      className={
        sandboxRoom
          ? 'interior-scene-shell hd-room paper-room'
          : hd
            ? 'interior-scene-shell hd-room'
            : 'interior-scene-shell'
      }
    >
      <div className="interior-top-bar">
        <div className="interior-title-group">
          <span className="tag legal">室内探索</span>
          <strong style={{ color: '#fef08a', fontSize: 15 }}>{interior.name}</strong>
          <span style={{ color: 'var(--text-secondary)', fontSize: 11 }}>{location.subtitle}</span>
        </div>
        <div className="interior-actions-group">
          <button
            type="button"
            className="pixel-btn cyan"
            onClick={onOpenTerminalPanel}
          >
            💼 业务与产业总台
          </button>
          <button
            type="button"
            className="pixel-btn amber"
            onClick={onExit}
          >
            🚪 走出建筑 (Esc)
          </button>
        </div>
      </div>

      {roomNotice && (
        <div className="interior-notice-banner">{roomNotice}</div>
      )}

      <div ref={wrapRef} className="interior-viewport" onClick={handleFloorClick}>
        <canvas ref={canvasRef} className="interior-canvas" />

        {/* Clickable DOM overlay for indoor NPCs & Signature Hotspots */}
        <div ref={overlay} className="interior-dom-overlay">
          {indoorNpcs.map((n) => (
            <button
              key={n.npc.id}
              type="button"
              className="interior-npc-btn"
              style={marker(n.x,n.y)}
              title={`走近与 ${n.npc.name} 交谈`}
              onClick={(e) => {
                e.stopPropagation();
                if (Math.hypot(heroRef.current.x - n.x, heroRef.current.y - n.y) <= 10.5) {
                  setOpenNpcId(n.npc.id);
                } else {
                  startWalk([n.x, Math.min(93, n.y + 4)], { npcId: n.npc.id });
                }
              }}
            />
          ))}

          {interior.hotspots.map((h) => {
            const isNear = nearest?.kind === 'hotspot' && nearest.hotspot.id === h.id;
            return (
              <button
                key={h.id}
                type="button"
                className={`interior-hotspot-pill kind-${h.kind} ${isNear ? 'near' : ''}`}
                style={marker(h.x,h.y)}
                title={h.hint}
                aria-label={h.label}
                onClick={(e) => {
                  e.stopPropagation();
                  if (Math.hypot(heroRef.current.x - h.x, heroRef.current.y - h.y) <= 11) {
                    activateHotspot(h);
                  } else {
                    startWalk([h.x, h.y], { hotspot: h });
                  }
                }}
              >
                <span>{h.icon}</span>
                <span>{h.label}</span>
              </button>
            );
          })}

          {nearest && !openNpcId && (
            <button
              type="button"
              className="rpg-e-bubble"
              style={marker(nearest.x,nearest.y)}
              onClick={(e) => {
                e.stopPropagation();
                if (nearest.kind === 'npc') setOpenNpcId(nearest.indoorNpc.npc.id);
                else activateHotspot(nearest.hotspot);
              }}
            >
              <span className="e-key-cap">E</span>
              <span>{nearest.prompt.replace(/^按\s*E\s*/, '')}</span>
            </button>
          )}
        </div>

        {/* Indoor Shop Modal */}
        {showShopModal && !isModalOpen && (
          <div className="interior-shop-modal" onClick={(e) => e.stopPropagation()}>
            <div className="interior-modal-head">
              <strong>🛒 {location.name} · 柜台采购</strong>
              <button type="button" className="pixel-btn" onClick={() => setShowShopModal(false)}>
                ✕ 关闭
              </button>
            </div>
            <div className="interior-shop-grid">
              {shopItems.map((item) => (
                <div key={item.id} className="interior-shop-card">
                  <div>
                    <div style={{ fontWeight: 700, color: '#fef08a' }}>
                      {item.icon} {item.name}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                      {item.description}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="pixel-btn amber"
                    disabled={state.cash < item.price}
                    onClick={() => {
                      pixelAudio.play('coin');
                      onBuyItem(item.id);
                      showRoomNotice(`已购入「${item.name}」`);
                    }}
                  >
                    购买 {formatMoney(item.price)}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Indoor Random Surprise Encounter */}
        {surpriseEvent && !isModalOpen && (
          <div className="interior-surprise-modal" onClick={(e) => e.stopPropagation()}>
            <div className="interior-modal-head">
              <strong>{surpriseEvent.title}</strong>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span className="tag gray">室内奇遇</span>
                <button
                  type="button"
                  className="pixel-btn"
                  style={{ padding: '2px 7px', fontSize: 11 }}
                  onClick={() => setSurpriseEvent(null)}
                >
                  ✕
                </button>
              </div>
            </div>
            <p style={{ fontSize: 12.5, lineHeight: 1.6, margin: '6px 0 10px' }}>
              {surpriseEvent.description}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {surpriseEvent.choices.map((ch: IndoorSurpriseChoice) => (
                <button
                  key={ch.id}
                  type="button"
                  className="pixel-btn cyan"
                  onClick={() => {
                    const { state: nextS, message } = resolveIndoorSurpriseChoice(
                      state,
                      config,
                      surpriseEvent,
                      ch,
                    );
                    pixelAudio.play((ch.cashDelta ?? 0) > 0 ? 'coin' : 'click');
                    onResolveSurpriseState(nextS, message);
                    setSurpriseEvent(null);
                    showRoomNotice(message);
                  }}
                >
                  {ch.label}
                </button>
              ))}
            </div>
          </div>
        )}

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

      {sandboxRoom && (
        <>
          <div className="paper-room-hud-top" aria-label="状态栏">
            <div className="paper-room-vitals">
              <img src="./assets/sprites/hero/hero.png" alt="主角" />
              <div
                className="paper-vital-row energy"
                style={
                  {
                    '--pct': `${Math.min(100, Math.round((hud.energy / Math.max(1, hud.energyMax)) * 100))}%`,
                  } as React.CSSProperties
                }
              >
                <span>
                  精力 {hud.energy}/{hud.energyMax}
                </span>
              </div>
              <div
                className="paper-vital-row stamina"
                style={
                  {
                    '--pct': `${Math.min(100, Math.round((hud.stamina / Math.max(1, hud.staminaMax)) * 100))}%`,
                  } as React.CSSProperties
                }
              >
                <span>体力 {hud.stamina}</span>
              </div>
              <div
                className="paper-vital-row stress"
                style={
                  {
                    '--pct': `${Math.min(100, Math.max(0, Math.round(hud.stress)))}%`,
                  } as React.CSSProperties
                }
              >
                <span>压力 {hud.stress}</span>
              </div>
            </div>

            <div className="paper-room-card">
              <span className="paper-card-label">现金</span>
              <strong className="paper-card-value">{hud.cashText}</strong>
            </div>

            <div className="paper-room-card">
              <span className="paper-card-label">{hud.careerLabel}</span>
              <strong className="paper-card-value">Lv. {hud.careerLevel}</strong>
            </div>

            <div className="paper-room-clock">
              <div className="paper-clock-main">
                <span className="paper-sky-glyph">{skyGlyph}</span>
                {clockLabel(state.clockMinutes)} · {sky.phaseLabel}
              </div>
              <div className="paper-clock-sub">
                {dateLabel(state.turn)} / {weatherLabel}
              </div>
            </div>
          </div>

          <aside className="paper-room-note" aria-label="室内指引">
            <div className="paper-note-head">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M19 10Q19 15 12 22Q5 15 5 10A7 7 0 0 1 19 10M15 10A3 3 0 1 1 9 10A3 3 0 1 1 15 10" />
              </svg>
              <span>{interior.name}</span>
            </div>
            <div className="paper-note-sub">{location.subtitle}</div>
            <button type="button" className="paper-note-row" onClick={onOpenTerminalPanel}>
              <span>{terminalOpen ? '收起业务总台' : '打开业务总台'}</span>
              <b>T</b>
            </button>
            <button type="button" className="paper-note-row" onClick={onExit}>
              <span>走出建筑</span>
              <b>Esc</b>
            </button>
          </aside>

          <nav className="paper-room-dock" aria-label="快捷工具栏">
            <button
              type="button"
              className="paper-dock-btn"
              title="业务与产业总台"
              aria-expanded={terminalOpen}
              aria-label={terminalOpen ? '收起业务总台' : '打开业务总台'}
              onClick={onOpenTerminalPanel}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 4H20V21H4ZM9 2H15V6H9ZM7 11L8 12L10 10M13 11H17M7 16L8 17L10 15M13 16H17" />
              </svg>
              <span className="paper-dock-key">T</span>
            </button>
            <button
              type="button"
              className="paper-dock-btn"
              title="随身背包 (B)"
              onClick={() => onOpenProfile?.('bag')}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 21H19V10Q19 4 12 4Q5 4 5 10ZM9 5V2H15V5M8 21V14H16V21M9 10H15" />
              </svg>
              <span className="paper-dock-key">B</span>
            </button>
            <button
              type="button"
              className="paper-dock-btn"
              title="角色档案 (C)"
              onClick={() => onOpenProfile?.('overview')}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 3H20V21H5ZM3 7H6M3 12H6M3 17H6M15 9A2.5 2.5 0 1 1 10 9A2.5 2.5 0 1 1 15 9M9 17Q9 13 12.5 13Q16 13 16 17" />
              </svg>
              <span className="paper-dock-key">C</span>
            </button>
            <button
              type="button"
              className="paper-dock-btn"
              title="城市日志"
              onClick={() => onToggleLogsDrawer?.()}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 5H21V17H11L6 21V17H3ZM7 9H17M7 13H14" />
              </svg>
              <span className="paper-dock-key">L</span>
            </button>
            {(state.phase === 'business' || state.phase === 'action') && (
              <button
                type="button"
                className="paper-dock-btn"
                title={state.phase === 'business' ? '进入行动阶段' : '结束本季行动'}
                onClick={() =>
                  state.phase === 'business' ? onProceedToAction?.() : onFinishQuarterActions?.()
                }
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M5 12H19M13 6L19 12L13 18" />
                </svg>
                <span className="paper-dock-key">→</span>
              </button>
            )}
            {(state.phase === 'business' || state.phase === 'action') && onAutoAdvance && (
              <button
                type="button"
                className="paper-dock-btn"
                title="自动推进"
                onClick={onAutoAdvance}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M13 2L4 14H11L10 22L20 10H13L13 2Z" />
                </svg>
                <span className="paper-dock-key">⚡</span>
              </button>
            )}
            <button
              type="button"
              className="paper-dock-btn"
              title="走出建筑 (Esc)"
              onClick={onExit}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 11L12 3L21 11M5 10V21H19V10M10 21V14H14V21" />
              </svg>
              <span className="paper-dock-key">Esc</span>
            </button>
          </nav>
        </>
      )}
    </div>
  );
};

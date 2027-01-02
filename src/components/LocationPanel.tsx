import { broadcastNotice } from './grayDiscovery';
import { routeTerms, starterNotice } from './legalDiscovery';
import React, { useEffect, useRef, useState } from 'react';
import type {
  CareerId,
  GameConfigBundle,
  GameState,
  LocationDef,
  QuarterlyActionType,
  SkillKey,
} from '../types/game';
import { getSkillTrainingCost } from '../engine/actionEngine';
import { canStartRoute, upgradeQuote } from '../engine/businessEngine';
import { getCareerState } from '../engine/careerEngine';
import { formatMoney } from '../engine/formatters';
import { getInventoryState, hasInventoryItem } from '../engine/inventoryEngine';
import {
  CAREER_MINIGAME,
  getCareerStageInfo,
  getLegalReputation,
  getLegalReputationTier,
  MINIGAME_META,
  type MinigameLaunchSpec,
} from '../engine/minigameEngine';
import { getNpcDialogueState } from '../engine/npcEngine';
import {
  calculatePartTimePay,
  checkPartTimeRequirements,
} from '../engine/parttimeEngine';
import {
  getSpecialServiceRiskPreview,
  getStdCureCost,
  getStressHealthState,
} from '../engine/stressEngine';
import { BarSign } from './BarSign';
import { getLocationOpenStatus, getTimeOfDayInfo, resolveScheduledLocationForNpc } from '../engine/worldClock';
import { PixelArtBox } from './PixelArtBox';

interface LocationPanelProps {
  location: LocationDef;
  state: GameState;
  config: GameConfigBundle;
  hasTrendHere: boolean;
  trendNamesHere: string[];
  onClose: () => void;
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
  onPerformAction: (
    action: QuarterlyActionType,
    opts?: { skillId?: SkillKey; withProtection?: boolean },
  ) => void;
  onPerformPartTime: (jobId: string) => void;
  onNpcInteract: (npcId: string, optionId: string) => void;
  onUnlockCareer: (careerId: CareerId, locationId: string) => void;
  onSwitchCareer: (careerId: CareerId) => void;
  onThiefWork: (locationId: string) => void;
  onSecurityWork: (locationId: string) => void;
  onDeliveryWork: (targetZone: 'low_residence' | 'upscale_residence') => void;
  onSellCategories: (mode: 'fence' | 'waste') => void;
  onBuyItem: (itemId: string) => void;
  onLaunchMinigame?: (spec: MinigameLaunchSpec) => void;
}

const ACTION_META: Record<
  QuarterlyActionType,
  { title: string; desc: string; btn: string }
> = {
  study_skill: {
    title: '📚 职业技能进修',
    desc: '消耗 1 AP 与学费，提升指定技能 1 级（压力 +6）。',
    btn: '进修技能',
  },
  socialize: {
    title: '🤝 社交攒局刷口碑',
    desc: '花 ¥1,000（-8 体力，1 AP，压力 +6），提升魅力与声望。',
    btn: '攒局社交',
  },
  market_run: {
    title: '🛵 街头跑市场揽客',
    desc: '消耗 12 体力（1 AP，压力 +8），挣外快并提高口碑。',
    btn: '跑市场',
  },
  lay_low: {
    title: '🕶️ 低调隐匿压热度',
    desc: '花 ¥3,500（-5 体力，1 AP，压力 +6），降低警方热度。',
    btn: '低调避风头',
  },
  rest_recover: {
    title: '🛌 歇脚养精蓄锐',
    desc: '免费休息（1 AP），恢复体力 +22 以上并小幅降压。',
    btn: '休息回血',
  },
  hospital_treat: {
    title: '🏥 中心医院深度理疗',
    desc: '花 ¥1,800（1 AP），大幅恢复 +48 体力并舒缓疲劳。',
    btn: '体检理疗',
  },
  police_surrender: {
    title: '🚓 主动自查缴罚整改',
    desc: '花 ¥12,000（1 AP），配合片警整改，大幅消除热度与压力。',
    btn: '配合整改',
  },
  park_walk: {
    title: '🌳 公园散步发呆',
    desc: '免费（1 AP），舒缓减压 -8，概率偶遇路人小惊喜。',
    btn: '散步减压',
  },
  stadium_sport: {
    title: '🏃 体育场挥汗夜跑',
    desc: '免费（1 AP），减压 -12、回体力 +8，概率提升体魄/魅力。',
    btn: '运动流汗',
  },
  gym_workout: {
    title: '🏋️ 商业街健身私教',
    desc: '花 ¥1,500（-6 体力，1 AP），减压 -8 且必涨体魄 +1。',
    btn: '私教增肌',
  },
  bar_drink: {
    title: '🍸 小酒馆微醺解乏',
    desc: '花 ¥500（1 AP），减压 -15，概率交友或宿醉/小冲突。',
    btn: '喝两杯',
  },
  club_sing: {
    title: '🎤 会所 K 歌社交',
    desc: '花 ¥2,000（1 AP），减压 -20、魅力 +2，概率遇大客户。',
    btn: '唱歌放松',
  },
  club_special: {
    title: '🚨 会所特殊付费项目',
    desc: '极速大幅减压 -32，但伴随热度、扫黄及递增感染隐患。',
    btn: '付费体验',
  },
  hospital_therapy: {
    title: '🧠 医院心理科治疗',
    desc: '花 ¥3,000（1 AP），减压 -25；连续 2 次可消除焦虑/抑郁惩罚。',
    btn: '心理疏导',
  },
  hospital_checkup: {
    title: '🩺 医院隐疾筛查体检',
    desc: '花 ¥1,000（1 AP），提前排查潜伏期隐患，早查早治省钱保命。',
    btn: '做专项体检',
  },
  hospital_std_cure: {
    title: '💊 医院规范根治疗程',
    desc: '针对潜伏期/发作期感染进行正规治疗，治愈后恢复体力上限。',
    btn: '规范治疗',
  },
  hospital_quit_smoke: {
    title: '🚭 医院戒烟门诊治疗',
    desc: '花 ¥1,500（1 AP），彻底戒断烟瘾并减压 -6。',
    btn: '戒烟治疗',
  },
};

export const LocationPanel: React.FC<LocationPanelProps> = ({
  location,
  state,
  config,
  hasTrendHere,
  trendNamesHere,
  onClose,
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
  onPerformAction,
  onPerformPartTime,
  onNpcInteract,
  onUnlockCareer,
  onSwitchCareer,
  onThiefWork,
  onSecurityWork,
  onDeliveryWork,
  onSellCategories,
  onBuyItem,
  onLaunchMinigame,
}) => {
  const [selectedSkill, setSelectedSkill] = useState<SkillKey>(
    config.skills[0]?.id ?? 'eloquence',
  );
  const [useSpecialProtection, setUseSpecialProtection] = useState(true);
  const [activeNpcId, setActiveNpcId] = useState<string | null>(
    location.npcIds[0] ?? null,
  );

  const canDoQuarterOps = state.phase === 'business' || state.phase === 'action';
  const isBusinessPhase = state.phase === 'business';
  const timeInfo = getTimeOfDayInfo(state.clockMinutes);
  const openStatus = getLocationOpenStatus(location, state.clockMinutes);
  const sh = getStressHealthState(state);
  const cs = getCareerState(state);
  const inv = getInventoryState(state);
  const legalRep = getLegalReputation(state);
  const legalRepTier = getLegalReputationTier(legalRep);

  const mapLocsSameSide = config.locations.filter((l) => l.mapId === location.mapId);
  const scheduledNpcIdsHere = config.npcs
    .filter((npc) => {
      const target = resolveScheduledLocationForNpc(npc, location.mapId, timeInfo.phase, mapLocsSameSide);
      return target?.id === location.id;
    })
    .map((n) => n.id);
  const mergedNpcIds = Array.from(new Set([...scheduledNpcIdsHere, ...location.npcIds]));

  useEffect(() => {
    setActiveNpcId(mergedNpcIds[0] ?? null);
  }, [location.id, timeInfo.phase]);

  const localRoutes = config.routes.filter((r) => location.routeIds.includes(r.id));
  const notice = starterNotice(state, config, location);
  const broadcast = broadcastNotice(state, config, location);
  const broadcastCard = useRef<HTMLDivElement>(null);
  const starterCard = useRef<HTMLDivElement>(null);
  const localBusinesses = state.businesses.filter((b) =>
    location.routeIds.includes(b.routeId),
  );
  const localPartTimes = config.parttime.filter((pt) =>
    pt.locationIds.includes(location.id),
  );
  const localCareers = config.careers.filter(
    (c) =>
      (location.careerIds ?? []).includes(c.id) ||
      c.unlockLocations.includes(location.id) ||
      c.workLocations.includes(location.id),
  );
  const localShopItems = config.items.filter((i) =>
    (i.shopLocations ?? []).includes(location.id),
  );

  const washTargets = localBusinesses.filter((b) => {
    const def = config.routes.find((r) => r.id === b.routeId);
    return def?.category === 'legal' && def.isWashFriendly;
  });

  const activeNpcDlg = activeNpcId
    ? getNpcDialogueState(state, config, activeNpcId)
    : null;

  const specialPreview = getSpecialServiceRiskPreview(
    state,
    config,
    useSpecialProtection,
  );

  if (location.id === 'bar' && !openStatus.open) {
    return (
      <div className="location-drawer">
        <BarSign hours={openStatus.hint} onClose={onClose} />
      </div>
    );
  }

  return (
    <div className="location-drawer">
      <div className="location-drawer-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <strong style={{ fontSize: 16, color: 'var(--neon-cyan)' }}>
              📍 {location.name}
            </strong>
            <span
              className={`tag ${openStatus.open ? 'legal' : 'illegal'}`}
              title={openStatus.hint}
            >
              {timeInfo.icon} {openStatus.badgeText}
            </span>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              {location.subtitle}
            </span>
            {hasTrendHere && (
              <span className="tag" style={{ borderColor: 'var(--neon-amber)', color: 'var(--neon-amber)' }}>
                🔥 踩中风口：{trendNamesHere.join(' / ')}
              </span>
            )}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
            {location.description}
          </div>
        </div>
        <button className="pixel-btn" onClick={onClose}>
          ✕ 收起面板
        </button>
      </div>

      {!openStatus.open && (
        <div className="pixel-card" style={{ borderColor: 'var(--neon-amber)', color: '#fef08a', fontSize: 12 }}>
          🌙 {openStatus.hint}
        </div>
      )}

      {!canDoQuarterOps && (
        <div className="pixel-card" style={{ borderColor: 'var(--neon-amber)', fontSize: 12 }}>
          当前正在处理本季事件，请先在右侧完成事件抉择后再继续本地区操作。
        </div>
      )}

      <div className="location-drawer-body">
        {notice && (
          <aside className="loc-section" aria-label="本地合法经营" style={{ flexShrink: 0, lineHeight: 1.5 }}>
            <div className="loc-section-title" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              <strong style={{ flex: '1 1 200px' }}>合法经营 · {notice.route.name}</strong>
              <button className="pixel-btn" type="button" onClick={() => starterCard.current?.scrollIntoView({ block: 'center' })}>
                查看立项条件 ↓
              </button>
            </div>
            <div style={{ fontSize: 13 }}>
              启动 {formatMoney(notice.route.entryCost)} · {notice.cost}
              <div style={{ color: notice.ready ? 'var(--neon-green)' : 'var(--neon-amber)' }}>
                {notice.ready ? '符合条件。按季结算，立项时没有收入。' : notice.reason}
              </div>
              {notice.alternative && <div>{notice.alternative}</div>}
            </div>
          </aside>
        )}
        {broadcast && (
          <aside className="loc-section" aria-label="夜市招募" style={{ flexShrink: 0, lineHeight: 1.5 }}>
            <div className="loc-section-title">灰色机会 · {broadcast.route.name}</div>
            <div style={{ fontSize: 13 }}>
              夜市有人递来一页台本。“今晚这段，你愿意照着演吗？”
              <div>启动 {formatMoney(broadcast.route.entryCost)} · {broadcast.cost}</div>
              <div>每季基础变化：声望 {broadcast.route.reputationPerQuarter} · 热度 {broadcast.route.heatPerQuarter > 0 ? '+' : ''}{broadcast.route.heatPerQuarter}</div>
              <div style={{ color: broadcast.ready ? 'var(--neon-green)' : 'var(--neon-amber)' }}>
                {broadcast.ready ? '已满足条件，立项时才扣启动金。' : broadcast.reason}
              </div>
            </div>
            <button className="pixel-btn" type="button" onClick={() => broadcastCard.current?.scrollIntoView({ block: 'center' })}>
              只看立项卡 ↓
            </button>
          </aside>
        )}
        {/* 1. 本地职业岗位（解锁 / 激活切换 / 专属玩法） */}
        {localCareers.length > 0 && (
          <section className="loc-section">
            <div className="loc-section-title" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
              <span>🪪 职业身份与执勤（当前激活：{cs.activeCareer ? config.careers.find((c) => c.id === cs.activeCareer)?.name : '无'}）</span>
              <span className="tag cyan" title={legalRepTier.hint}>
                ⭐ 行业口碑 {legalRep} · {legalRepTier.label}
              </span>
            </div>
            <div className="loc-action-grid">
              {localCareers.map((car) => {
                const prog = cs.careers[car.id];
                const stageInfo = getCareerStageInfo(prog);
                const isActive = cs.activeCareer === car.id;
                const canUnlockHere = car.unlockLocations.includes(location.id);
                const canWorkHere = car.workLocations.includes(location.id);

                return (
                  <div key={car.id} className="pixel-card" style={{ borderColor: isActive ? 'var(--neon-amber)' : undefined, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: 12, color: 'var(--neon-amber)' }}>
                        {car.name} {prog.unlocked ? `Lv.${prog.level}（${stageInfo.label}）` : ''}
                      </strong>
                      <span className={`tag ${isActive ? 'legal' : ''}`}>
                        {isActive ? '激活中' : prog.unlocked ? '已解锁' : '未解锁'}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                      {car.description}
                    </div>

                    {!prog.unlocked && (
                      canUnlockHere ? (
                        car.id === 'thief' ? (
                          <div style={{ fontSize: 11, color: 'var(--neon-magenta)' }}>
                            提示：请在下方 NPC 栏找「老贼头」拜师习得（需 ¥1,500）。
                          </div>
                        ) : (
                          <button
                            className="pixel-btn primary"
                            disabled={!canDoQuarterOps}
                            onClick={() => onUnlockCareer(car.id, location.id)}
                          >
                            应聘解锁（{car.unlockCost > 0 ? formatMoney(car.unlockCost) : '免费'}）
                          </button>
                        )
                      ) : (
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{car.unlockHint}</div>
                      )
                    )}

                    {prog.unlocked && !isActive && (
                      <button
                        className="pixel-btn"
                        disabled={!canDoQuarterOps || state.stats.energy < 1}
                        onClick={() => onSwitchCareer(car.id)}
                      >
                        切换激活此职业 (1 AP)
                      </button>
                    )}

                    {isActive && canWorkHere && car.id === 'thief' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <div style={{ fontSize: 11, color: 'var(--neon-cyan)' }}>
                          片区警戒度：{cs.theftAlertByZone[location.id] ?? 0}%
                          {hasInventoryItem(state, 'lockpick_set') && ' · 开锁工具+12%'}
                          {cs.careers.security.unlocked && ' · 熟巡逻+10%'}
                        </div>
                        <button
                          className="pixel-btn danger"
                          disabled={!canDoQuarterOps || state.stats.energy < 1}
                          onClick={() =>
                            onLaunchMinigame
                              ? onLaunchMinigame({
                                  minigameId: 'thief',
                                  locationId: location.id,
                                  careerId: 'thief',
                                })
                              : onThiefWork(location.id)
                          }
                        >
                          🥷 指尖潜行摸金 (1 AP · 物品进背包)
                        </button>
                      </div>
                    )}

                    {isActive && canWorkHere && car.id === 'security' && (
                      <button
                        className="pixel-btn primary"
                        disabled={!canDoQuarterOps || state.stats.energy < 1}
                        onClick={() =>
                          onLaunchMinigame
                            ? onLaunchMinigame({
                                minigameId: 'security',
                                locationId: location.id,
                                careerId: 'security',
                              })
                            : onSecurityWork(location.id)
                        }
                      >
                        📹 监控锁定执勤 (1 AP · 领薪)
                      </button>
                    )}

                    {isActive && canWorkHere && car.id === 'delivery' && (
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          className="pixel-btn primary"
                          disabled={!canDoQuarterOps || state.stats.energy < 1}
                          onClick={() =>
                            onLaunchMinigame
                              ? onLaunchMinigame({
                                  minigameId: 'delivery',
                                  locationId: location.id,
                                  careerId: 'delivery',
                                  deliveryZone: 'low_residence',
                                })
                              : onDeliveryWork('low_residence')
                          }
                        >
                          🛵 低档区走量跑单 (1 AP)
                        </button>
                        <button
                          className="pixel-btn auto"
                          disabled={!canDoQuarterOps || state.stats.energy < 1}
                          onClick={() =>
                            onLaunchMinigame
                              ? onLaunchMinigame({
                                  minigameId: 'delivery',
                                  locationId: location.id,
                                  careerId: 'delivery',
                                  deliveryZone: 'upscale_residence',
                                })
                              : onDeliveryWork('upscale_residence')
                          }
                        >
                          🛵 高档区高价单 (1 AP)
                        </button>
                      </div>
                    )}

                    {isActive && car.id === 'cleaner' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                        <div style={{ fontSize: 11, color: 'var(--neon-green)' }}>
                          ✓ 街道「垃圾点」已为你显形！除捡垃圾外也可接保洁擦污考核：
                        </div>
                        <button
                          className="pixel-btn primary"
                          disabled={!canDoQuarterOps || state.stats.energy < 1}
                          onClick={() =>
                            onLaunchMinigame
                              ? onLaunchMinigame({
                                  minigameId: 'cleaner',
                                  locationId: location.id,
                                  careerId: 'cleaner',
                                })
                              : onSellCategories('waste')
                          }
                        >
                          🧹 街区擦污连击上工 (1 AP)
                        </button>
                      </div>
                    )}

                    {isActive && canWorkHere && CAREER_MINIGAME[car.id] && onLaunchMinigame && (
                      <button
                        className="pixel-btn primary"
                        disabled={!canDoQuarterOps || state.stats.energy < 1}
                        onClick={() =>
                          onLaunchMinigame({
                            minigameId: CAREER_MINIGAME[car.id]!,
                            locationId: location.id,
                            careerId: car.id,
                          })
                        }
                      >
                        {MINIGAME_META[CAREER_MINIGAME[car.id]!].icon}{' '}
                        {MINIGAME_META[CAREER_MINIGAME[car.id]!].title}上工 (1 AP · 领薪)
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 2. 本地特殊渠道（黑市销赃 / 垃圾场结算 / 便利店采购 / 洗白） */}
        {(localShopItems.length > 0 ||
          location.specialFeatures?.includes('fence_pawn') ||
          location.specialFeatures?.includes('waste_recycle')) && (
          <section className="loc-section">
            <div className="loc-section-title">
              <span>🛒 商店采购、销赃与回收</span>
            </div>

            {location.specialFeatures?.includes('fence_pawn') && (
              <div className="pixel-card" style={{ borderColor: 'var(--neon-magenta)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <div style={{ fontSize: 12 }}>
                  <strong>🕶️ 地下当铺 / 黑市销赃</strong>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                    一键折价变现背包内的赃物与拾获贵重品（热度微增 +2）。
                  </div>
                </div>
                <button className="pixel-btn danger" onClick={() => onSellCategories('fence')}>
                  全部销赃变现
                </button>
              </div>
            )}

            {location.specialFeatures?.includes('waste_recycle') && (
              <div className="pixel-card" style={{ borderColor: 'var(--neon-green)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <div style={{ fontSize: 12 }}>
                  <strong>♻️ 垃圾场过磅回收结算</strong>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                    把背包里的废塑料、废铁纸箱及捡到的旧手机/首饰折价变现（手艺或旧手机产业额外加价）。
                  </div>
                </div>
                <button className="pixel-btn primary" onClick={() => onSellCategories('waste')}>
                  过磅回收结算
                </button>
              </div>
            )}

            {localShopItems.length > 0 && (
              <div className="loc-action-grid">
                {localShopItems.map((item) => {
                  const owned = hasInventoryItem(state, item.id);
                  const isEbikeUpgrade = item.id === 'ebike_key' && owned;
                  const price = isEbikeUpgrade ? 4000 : item.price;
                  const maxed = isEbikeUpgrade && inv.ebikeLevel >= 2;
                  return (
                    <div key={item.id} className="pixel-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 5 }}>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 4 }}>
                          <strong style={{ fontSize: 12 }}>{item.icon} {item.name}</strong>
                          <span className="tag">{formatMoney(price)}</span>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
                          {item.description}
                        </div>
                      </div>
                      <button
                        className="pixel-btn primary"
                        disabled={maxed || (!item.stackable && owned && !isEbikeUpgrade) || state.cash < price}
                        onClick={() => onBuyItem(item.id)}
                      >
                        {maxed
                          ? '已升至满级'
                          : !item.stackable && owned && !isEbikeUpgrade
                            ? '已持有'
                            : isEbikeUpgrade
                              ? `升级 Lv.2 (${formatMoney(price)})`
                              : state.cash < price
                                ? `现金不足`
                                : `购买 (${formatMoney(price)})`}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* 3. 本地产业经营 */}
        {(localBusinesses.length > 0 || localRoutes.length > 0) && (
          <section className="loc-section">
            <div className="loc-section-title">
              <span>🏢 本地产业经营与路线入口</span>
              {!isBusinessPhase && canDoQuarterOps && (
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  （已进入行动阶段，下季度可开新盘）
                </span>
              )}
            </div>

            {localBusinesses.map((biz) => {
              const routeDef = config.routes.find((r) => r.id === biz.routeId);
              const maxSlots = (routeDef?.staffSlotsBase ?? 0) * biz.branches;
              const upgrades = (routeDef?.upgradeToIds ?? [])
                .map((uid) => config.routes.find((r) => r.id === uid))
                .filter((r): r is NonNullable<typeof r> => Boolean(r));

              return (
                <div key={biz.instanceId} className="pixel-card" style={{ borderColor: 'var(--neon-cyan)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                    <div>
                      <span className={`tag ${biz.category}`} style={{ marginRight: 6 }}>
                        {biz.category === 'legal' ? '合法' : biz.category === 'gray' ? '灰色' : '非法'}
                      </span>
                      <strong>{biz.name}</strong>
                      <span style={{ marginLeft: 8, fontSize: 11, color: 'var(--neon-amber)' }}>
                        Lv.{biz.level} · {biz.branches} 店 · 估值 {formatMoney(biz.valuation)}
                      </span>
                    </div>
                    <span style={{ fontSize: 12, color: biz.lastQuarterNet >= 0 ? 'var(--neon-green)' : 'var(--neon-red)' }}>
                      上季净利 {biz.lastQuarterNet >= 0 ? '+' : ''}{formatMoney(biz.lastQuarterNet)}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)', margin: '5px 0' }}>
                    员工 {biz.staffCount}/{maxSlots}（精英 {biz.eliteStaffCount}）· 忠诚 {biz.loyalty} · 口碑 {biz.wordOfMouth}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    <button className="pixel-btn" disabled={!isBusinessPhase} onClick={() => onOpenBranch(biz.instanceId)}>
                      开分店
                    </button>
                    <button className="pixel-btn" disabled={!isBusinessPhase} onClick={() => onAcquireCompetitor(biz.instanceId)}>
                      收购竞品
                    </button>
                    {maxSlots > 0 && (
                      <>
                        <button className="pixel-btn" disabled={!isBusinessPhase} onClick={() => onHireStaff(biz.instanceId, 'normal')}>
                          招员工
                        </button>
                        <button className="pixel-btn" disabled={!isBusinessPhase} onClick={() => onHireStaff(biz.instanceId, 'elite')}>
                          挖精英
                        </button>
                        {biz.staffCount > 0 && (
                          <button className="pixel-btn" disabled={!isBusinessPhase} onClick={() => onDismissStaff(biz.instanceId)}>
                            精简
                          </button>
                        )}
                      </>
                    )}
                    {upgrades.map((up) => {
                      const quote = biz.category === 'legal' && up.category === 'legal'
                        ? upgradeQuote(state, biz, up) : undefined;
                      const button = (
                        <button
                          key={up.id}
                          className="pixel-btn primary"
                          disabled={!isBusinessPhase || !!(quote?.missing.length || quote?.shortfall)}
                          onClick={() => onUpgradeRoute(biz.instanceId, up.id)}
                        >
                          升级→{up.name}
                        </button>
                      );
                      if (!quote) return button;
                      return (
                        <div key={up.id}>
                          {button}
                          <div className="muted">
                            补差 {formatMoney(quote.cost)}
                            {quote.shortfall > 0 && ` · 还差 ${formatMoney(quote.shortfall)}`}
                            {quote.missing.map(({ key, current, level }) => (
                              <div key={key}>
                                {config.skills.find(s => s.id === key)?.name ?? key} Lv.{current} → Lv.{level}
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                    <button className="pixel-btn danger" disabled={!isBusinessPhase} onClick={() => onLiquidate(biz.instanceId)}>
                      盘出变现
                    </button>
                  </div>
                </div>
              );
            })}

            {localRoutes.length > 0 && (
              <div className="loc-route-list">
                {localRoutes.map((route) => {
                  const check = canStartRoute(state, route, config);
                  const invitation = broadcast?.route.id === route.id ? broadcast : undefined;
                  const terms = route.category === 'legal' ? routeTerms(state, config, route, check) : invitation;
                  const cardRef = invitation ? broadcastCard : notice?.route.id === route.id ? starterCard : undefined;
                  return (
                    <div key={route.id} ref={cardRef} className="pixel-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 5 }}>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 4 }}>
                          <strong style={{ fontSize: 12 }}>{route.name}</strong>
                          <span className={`tag ${route.category}`}>
                            {route.category === 'legal' ? '合法' : route.category === 'gray' ? '灰色' : '非法'}
                          </span>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--neon-amber)', marginTop: 2 }}>
                          启动 {formatMoney(route.entryCost)} · {terms ? '季度营收' : '季收'} {formatMoney(route.quarterlyRevenueRange[0])}~{formatMoney(route.quarterlyRevenueRange[1])}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                          {invitation ? '台本写好了，观众却以为都是真的。按季结算，声望会下降，热度会上升。' : route.description}
                          {terms && <div style={{ color: 'var(--text-primary)', fontSize: 12 }}>{terms.cost}</div>}
                          {terms?.reason && <div style={{ color: 'var(--neon-amber)', fontSize: 12 }}>{terms.reason}</div>}
                        </div>
                      </div>
                      <button
                        className="pixel-btn primary"
                        disabled={!isBusinessPhase || !check.ok}
                        onClick={() => onStartRoute(route.id)}
                      >
                        {!isBusinessPhase ? '仅经营阶段可开新盘' : check.ok ? '在此地立项开干' : terms ? '暂未满足条件' : check.reason}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* 4. 本地兼职系统 */}
        {localPartTimes.length > 0 && (
          <section className="loc-section">
            <div className="loc-section-title">
              <span>💼 本地临时兼职（本季 {state.partTimeCountThisTurn ?? 0}/2 次）</span>
            </div>
            <div className="loc-action-grid">
              {localPartTimes.map((job) => {
                const check = checkPartTimeRequirements(state, config, job);
                const estPay = calculatePartTimePay(state, job, config);
                return (
                  <div key={job.id} className="pixel-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 6 }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                        <strong style={{ fontSize: 12, color: 'var(--neon-cyan)' }}>{job.name}</strong>
                        <span className="tag legal">约 {formatMoney(estPay)}</span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 3 }}>
                        {job.description}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--neon-amber)', marginTop: 3 }}>
                        耗精力 {job.energyCost} · 耗体力 {job.staminaCost} · 压力 {job.stressDelta >= 0 ? `+${job.stressDelta}` : job.stressDelta}
                      </div>
                    </div>
                    <button
                      className="pixel-btn primary"
                      disabled={!canDoQuarterOps || !check.ok}
                      title={check.reason}
                      onClick={() => {
                        if (onLaunchMinigame) {
                          const ptMap: Record<string, MinigameLaunchSpec['minigameId']> = {
                            bartender: 'bartender',
                            club_bouncer: 'club_bouncer',
                            delivery_rider: 'delivery',
                            home_tutor: 'home_tutor',
                            night_driver: 'night_driver',
                            night_helper: 'night_helper',
                          };
                          onLaunchMinigame({
                            minigameId: ptMap[job.id] ?? 'night_helper',
                            locationId: location.id,
                            partTimeId: job.id,
                          });
                        } else {
                          onPerformPartTime(job.id);
                        }
                      }}
                    >
                      {check.ok ? `开始兼职挑战 (${job.energyCost} AP)` : check.reason}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 5. 本地行动与减压/医疗/退路 */}
        {(location.actionIds.length > 0 || (location.specialFeatures?.length ?? 0) > 0) && (
          <section className="loc-section">
            <div className="loc-section-title">
              <span>⚡ 本地行动与身心调节（当前精力 {state.stats.energy} AP）</span>
            </div>
            <div className="loc-action-grid">
              {location.actionIds.map((actId) => {
                const meta = ACTION_META[actId];
                if (actId === 'study_skill') {
                  return (
                    <div key={actId} className="pixel-card" style={{ gridColumn: '1 / -1' }}>
                      <strong style={{ fontSize: 12 }}>{meta.title}</strong>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)', margin: '3px 0 6px' }}>
                        {meta.desc}
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                        <select
                          value={selectedSkill}
                          onChange={(e) => setSelectedSkill(e.target.value as SkillKey)}
                          style={{
                            background: 'var(--bg-asphalt)',
                            color: 'var(--text-primary)',
                            border: '2px solid var(--border-highlight)',
                            padding: '5px 8px',
                            fontFamily: 'inherit',
                            fontSize: 12,
                          }}
                        >
                          {config.skills.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} (Lv.{state.skills[s.id] ?? 0})
                            </option>
                          ))}
                        </select>
                        <button
                          className="pixel-btn primary"
                          disabled={!openStatus.open || !canDoQuarterOps || state.stats.energy <= 0}
                          onClick={() => onPerformAction('study_skill', { skillId: selectedSkill })}
                        >
                          {!openStatus.open
                            ? '深夜闭馆打烊'
                            : `${meta.btn}（${formatMoney(getSkillTrainingCost(state.skills[selectedSkill] ?? 0))}）`}
                        </button>
                      </div>
                    </div>
                  );
                }

                if (actId === 'club_special') {
                  return (
                    <div key={actId} className="pixel-card" style={{ borderColor: 'var(--neon-magenta)', gridColumn: '1 / -1' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                        <strong style={{ fontSize: 12, color: 'var(--neon-magenta)' }}>{meta.title}</strong>
                        <span className="tag illegal">已累计体验 {specialPreview.count} 次</span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)', margin: '3px 0 6px' }}>
                        {meta.desc} 多次消费会推高感染概率。
                      </div>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, marginBottom: 8, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={useSpecialProtection}
                          onChange={(e) => setUseSpecialProtection(e.target.checked)}
                        />
                        <span>加钱做全面防护（费用 +50% → {formatMoney(specialPreview.cost)}，感染概率减半）</span>
                      </label>
                      <button
                        className="pixel-btn danger"
                        disabled={!canDoQuarterOps || state.stats.energy <= 0 || state.cash < specialPreview.cost}
                        onClick={() => onPerformAction('club_special', { withProtection: useSpecialProtection })}
                      >
                        {state.cash < specialPreview.cost
                          ? `需现金 ${formatMoney(specialPreview.cost)}`
                          : `${meta.btn}（${formatMoney(specialPreview.cost)} · 1 AP）`}
                      </button>
                    </div>
                  );
                }

                if (actId === 'hospital_std_cure') {
                  const hasStd = sh.stdStatus !== 'none';
                  const cureCost = getStdCureCost(state, config);
                  return (
                    <div key={actId} className="pixel-card" style={{ borderColor: hasStd ? 'var(--neon-red)' : undefined }}>
                      <strong style={{ fontSize: 12 }}>{meta.title}</strong>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)', margin: '3px 0 6px' }}>
                        {hasStd
                          ? `当前可进行规范疗程（费用 ${formatMoney(cureCost)}），治愈后恢复体力上限。`
                          : '目前未检测到隐疾症状（可先做 ¥1,000 专项体检）。'}
                      </div>
                      <button
                        className="pixel-btn primary"
                        disabled={!canDoQuarterOps || state.stats.energy <= 0 || !hasStd || state.cash < cureCost}
                        onClick={() => onPerformAction('hospital_std_cure')}
                      >
                        {!hasStd ? '当前无需治疗' : `${meta.btn}（${formatMoney(cureCost)}）`}
                      </button>
                    </div>
                  );
                }

                if (actId === 'hospital_quit_smoke') {
                  return (
                    <div key={actId} className="pixel-card">
                      <strong style={{ fontSize: 12 }}>{meta.title}</strong>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)', margin: '3px 0 6px' }}>
                        {inv.nicotineAddicted
                          ? '你已染上烟瘾，可在此做规范门诊戒断（¥1,500）。'
                          : '你当前没有烟瘾，无需戒烟治疗。'}
                      </div>
                      <button
                        className="pixel-btn primary"
                        disabled={!canDoQuarterOps || state.stats.energy <= 0 || !inv.nicotineAddicted || state.cash < 1500}
                        onClick={() => onPerformAction('hospital_quit_smoke')}
                      >
                        {inv.nicotineAddicted ? '戒烟治疗 (¥1,500 · 1 AP)' : '无烟瘾'}
                      </button>
                    </div>
                  );
                }

                const closedNow = !openStatus.open && actId === 'stadium_sport';
                return (
                  <div key={actId} className="pixel-card">
                    <strong style={{ fontSize: 12 }}>{meta.title}</strong>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)', margin: '3px 0 6px' }}>
                      {meta.desc}
                    </div>
                    <button
                      className="pixel-btn primary"
                      disabled={closedNow || !canDoQuarterOps || state.stats.energy <= 0}
                      onClick={() => onPerformAction(actId)}
                    >
                      {closedNow ? '深夜已闭馆打烊' : `${meta.btn} (1 AP)`}
                    </button>
                  </div>
                );
              })}
            </div>

            {location.specialFeatures && location.specialFeatures.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                {location.specialFeatures.includes('wash') && washTargets.length > 0 && (
                  <button
                    className="pixel-btn primary"
                    disabled={!isBusinessPhase}
                    onClick={() => onLaunder(washTargets[0].instanceId, 20000)}
                  >
                    🧺 洗白注资 ¥20,000 → {washTargets[0].name}
                  </button>
                )}
                {location.specialFeatures.includes('scapegoat') && (
                  <button className="pixel-btn" disabled={!canDoQuarterOps} onClick={onRecruitScapegoat}>
                    🧢 配顶罪小弟 (¥2.5万)
                  </button>
                )}
                {location.specialFeatures.includes('umbrella') && (
                  <button className="pixel-btn" disabled={!canDoQuarterOps} onClick={onBuildUmbrella}>
                    ☂️ 找保护伞 (Lv.{state.umbrellaLevel})
                  </button>
                )}
                {location.specialFeatures.includes('run_away') && (
                  <button className="pixel-btn danger" disabled={!canDoQuarterOps} onClick={onRunAway}>
                    ✈️ 码头秘密跑路海外
                  </button>
                )}
              </div>
            )}
          </section>
        )}

        {/* 6. 本地常驻与巡逻日程 NPC 对话与互动 */}
        {mergedNpcIds.length > 0 && (
          <section className="loc-section">
            <div className="loc-section-title">
              <span>🗣️ 本地与当前在场人物（{timeInfo.phaseLabel}）</span>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {mergedNpcIds.map((nid) => {
                  const n = config.npcs.find((x) => x.id === nid);
                  if (!n) return null;
                  const isSchedHere = scheduledNpcIdsHere.includes(nid);
                  return (
                    <button
                      key={nid}
                      className={`pixel-btn ${activeNpcId === nid ? 'primary' : ''}`}
                      onClick={() => setActiveNpcId(nid)}
                    >
                      {n.name}{isSchedHere ? ' · 在场' : ''}
                    </button>
                  );
                })}
              </div>
            </div>

            {activeNpcDlg && (
              <div className="pixel-card" style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                <PixelArtBox
                  assetKey={activeNpcDlg.npc.portraitKey}
                  label={activeNpcDlg.npc.name}
                  badge={activeNpcDlg.npc.role}
                  compact
                  tone={activeNpcDlg.npc.faction === 'official' ? 'cyan' : activeNpcDlg.npc.faction === 'underground' ? 'magenta' : 'amber'}
                />
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span
                      className="tag"
                      style={{
                        borderColor: activeNpcDlg.favorability >= 50 ? 'var(--neon-green)' : 'var(--neon-cyan)',
                        color: activeNpcDlg.favorability >= 50 ? 'var(--neon-green)' : 'var(--neon-cyan)',
                      }}
                    >
                      ♥ 好感 {activeNpcDlg.favorability}/100 · {activeNpcDlg.favorLabel}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-primary)' }}>
                    {activeNpcDlg.greeting}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {activeNpcDlg.options.length === 0 && (
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        寒暄了几句街面近况，暂时没有特别委托。
                      </span>
                    )}
                    {activeNpcDlg.options.map((opt) => (
                      <button
                        key={opt.id}
                        className="pixel-btn auto"
                        disabled={!canDoQuarterOps || Boolean(opt.disabledReason)}
                        title={opt.disabledReason ?? opt.hint}
                        onClick={() => onNpcInteract(activeNpcDlg.npc.id, opt.id)}
                      >
                        {opt.label}
                        {opt.disabledReason ? ` [${opt.disabledReason}]` : ''}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};

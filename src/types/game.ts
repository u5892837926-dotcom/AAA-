import type { DifficultyLevel } from '../engine/settings';

export type StatKey = 'stamina' | 'intelligence' | 'charm' | 'luck' | 'physique';

export type SkillKey =
  | 'eloquence'   // 口才
  | 'coding'      // 编程
  | 'driving'     // 驾驶
  | 'combat'      // 格斗
  | 'disguise'    // 伪装
  | 'finance'     // 财务
  | 'cooking'     // 厨艺
  | 'marketing'   // 营销
  | 'negotiation' // 谈判
  | 'management'  // 管理
  | 'craft';      // 手艺

export type RouteCategory = 'legal' | 'gray' | 'illegal';

export type TurnPhase = 'business' | 'action' | 'event' | 'summary' | 'ended';

export type MapId = 'business' | 'living';
export type DayPhase = 'dawn' | 'day' | 'dusk' | 'night';

export type CareerId =
  | 'thief'
  | 'security'
  | 'delivery'
  | 'cleaner'
  | 'tutor'
  | 'driver'
  | 'mixologist'
  | 'bouncer'
  | 'night_cook';

export type MinigameId =
  | 'thief'
  | 'security'
  | 'delivery'
  | 'cleaner'
  | 'bartender'
  | 'club_bouncer'
  | 'home_tutor'
  | 'night_driver'
  | 'night_helper';

export type InteriorHotspotKind =
  | 'exit'
  | 'terminal'
  | 'shop'
  | 'work'
  | 'leisure'
  | 'service';

export type LeisureActivityId =
  | 'mahjong'
  | 'fishing'
  | 'chess'
  | 'dumpster'
  | 'jukebox'
  | 'workout_free'
  | 'coffee_sip'
  | 'square_dance';

export interface InteriorFurnitureSpec {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  heightPct?: number;
  kind:
    | 'counter'
    | 'table'
    | 'booth'
    | 'shelves'
    | 'bed'
    | 'machine'
    | 'atm'
    | 'desk'
    | 'sofa'
    | 'fountain'
    | 'plant'
    | 'arcade'
    | 'crate'
    | 'bench'
    | 'pond'
    | 'track'
    | 'mahjong'
    | 'chess'
    | 'jukebox'
    | 'stage'
    | 'prison_bars'
    | 'scale'
    | 'lockers';
  label?: string;
  color: string;
  accent?: string;
  solid?: boolean;
}

export interface InteriorHotspotDef {
  id: string;
  kind: InteriorHotspotKind;
  label: string;
  hint: string;
  x: number;
  y: number;
  icon: string;
  actionId?: QuarterlyActionType;
  leisureId?: LeisureActivityId;
  partTimeId?: string;
  careerId?: CareerId;
  minigameId?: MinigameId;
  deliveryZone?: 'low_residence' | 'upscale_residence';
  openBank?: boolean;
}

export interface InteriorNpcSlot {
  phases?: DayPhase[];
  x: number;
  y: number;
  facing?: 'left' | 'right' | 'down';
  spotLabel: string;
}

export interface InteriorDef {
  id: string;
  name: string;
  theme: string;
  floorColor: string;
  floorTileColor: string;
  wallColor: string;
  trimColor: string;
  ambientGlow: string;
  isOutdoorPark?: boolean;
  doorPos: [number, number];
  spawnPos: [number, number];
  furniture: InteriorFurnitureSpec[];
  hotspots: InteriorHotspotDef[];
  npcSlots: InteriorNpcSlot[];
}

export type QuarterlyActionType =
  | 'study_skill'
  | 'socialize'
  | 'market_run'
  | 'lay_low'
  | 'rest_recover'
  | 'hospital_treat'
  | 'police_surrender'
  | 'park_walk'
  | 'stadium_sport'
  | 'bar_drink'
  | 'club_sing'
  | 'club_special'
  | 'gym_workout'
  | 'hospital_therapy'
  | 'hospital_checkup'
  | 'hospital_std_cure'
  | 'hospital_quit_smoke';

export type LocationIconType =
  | 'urban_village'
  | 'night_market'
  | 'commercial'
  | 'cbd'
  | 'university'
  | 'industrial'
  | 'old_town'
  | 'dock'
  | 'plaza'
  | 'police'
  | 'hospital'
  | 'training'
  | 'park'
  | 'stadium'
  | 'bar'
  | 'club'
  | 'upscale_res'
  | 'low_res'
  | 'delivery_hub'
  | 'waste_yard';

export type LocationSpecialFeature =
  | 'wash'
  | 'scapegoat'
  | 'umbrella'
  | 'run_away'
  | 'shop_convenience'
  | 'fence_pawn'
  | 'waste_recycle';

export interface LocationDef {
  id: string;
  mapId: MapId;
  name: string;
  subtitle: string;
  description: string;
  x: number; // 0..100 percentage left
  y: number; // 0..100 percentage top
  iconType: LocationIconType;
  routeIds: string[];
  actionIds: QuarterlyActionType[];
  npcIds: string[];
  specialFeatures?: LocationSpecialFeature[];
  careerIds?: CareerId[];
}

export interface OriginDef {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  portraitKey: string;
  startMapId: MapId;
  startLocationId: string;
  startingCash: number;
  startingDebt?: number;
  statsDelta: Partial<Record<StatKey, number>>;
  reputationStart: number;
  energyMaxBonus: number;
  staminaRecoveryBonus: number;
  startingSkills: Partial<Record<SkillKey, number>>;
  startingFlags: string[];
  tags: string[];
}

export interface TalentEffect {
  statsDelta?: Partial<Record<StatKey, number>>;
  startingCashDelta?: number;
  energyMaxDelta?: number;
  staminaRecoveryDelta?: number;
  quarterlyLivingCostDelta?: number;
  incomeMultiplier?: number;
  costMultiplier?: number;
  skillGainMultiplier?: number;
  reputationGainMultiplier?: number;
  heatGainMultiplier?: number;
  luckVolatility?: number;
}

export interface TalentDef {
  id: string;
  name: string;
  polarity: 'positive' | 'negative';
  description: string;
  effects: TalentEffect;
}

export interface SkillDef {
  id: SkillKey;
  name: string;
  category: 'social' | 'tech' | 'street' | 'ops';
  description: string;
  maxLevel: number;
  linkedRouteHint: string;
}

export interface RouteDef {
  id: string;
  name: string;
  category: RouteCategory;
  tier: 1 | 2 | 3;
  parentRouteId?: string;
  upgradeToIds?: string[];
  sceneKey: string;
  description: string;
  tags: string[];
  entryCost: number;
  skillRequirements: Partial<Record<SkillKey, number>>;
  minReputation?: number;
  maxHeat?: number;
  quarterlyRevenueRange: [number, number];
  quarterlyCostBase: number;
  staffSlotsBase: number;
  staffWagePerHead: number;
  valuationBase: number;
  reputationPerQuarter: number;
  heatPerQuarter: number;
  trendTags: string[];
  isWashFriendly?: boolean;
}

export interface TrendDef {
  id: string;
  name: string;
  description: string;
  tags: string[];
  durationQuarters: [number, number];
  revenueMultiplier: number;
  riskHeatDelta?: number;
}

export interface NpcDef {
  id: string;
  name: string;
  role: string;
  faction: 'civil' | 'gray' | 'underground' | 'official';
  portraitKey: string;
  description: string;
  tags: string[];
}

export interface PartTimeEventOutcome {
  id: string;
  probability: number;
  summary: string;
  cashDelta?: number;
  staminaDelta?: number;
  stressDelta?: number;
  reputationDelta?: number;
  heatDelta?: number;
  statsDelta?: Partial<Record<StatKey, number>>;
  skillsDelta?: Partial<Record<SkillKey, number>>;
  setFlags?: string[];
}

export interface PartTimeDef {
  id: string;
  name: string;
  locationIds: string[];
  description: string;
  requirements?: {
    minSkills?: Partial<Record<SkillKey, number>>;
    minStats?: Partial<Record<StatKey, number>>;
  };
  basePay: number;
  scaling?: {
    type: 'skill' | 'stat';
    key: SkillKey | StatKey;
    perPointMultiplier: number;
  };
  energyCost: number;
  staminaCost: number;
  stressDelta: number;
  events: PartTimeEventOutcome[];
}

export interface StressStageDef {
  id: 'relaxed' | 'tense' | 'anxious' | 'depressed' | 'breakdown';
  label: string;
  min: number;
  max: number;
  energyMaxDelta: number;
  staminaCostMultiplier: number;
  businessIncomeMultiplier: number;
  eventPositiveBonus: number;
  negativeEventWeightMultiplier: number;
  bedriddenChance: number;
  colorToken: string;
  hint: string;
}

export interface StressConfig {
  naturalDecayPerQuarter: number;
  grayBusinessStressPerQuarter: number;
  illegalBusinessStressPerQuarter: number;
  debtStressPerQuarter: number;
  policeWatchStressPerQuarter: number;
  lossBusinessStressPerQuarter: number;
  highPhysiqueThreshold: number;
  highPhysiqueStressGainMultiplier: number;
  breakdownThreshold: number;
  breakdownMaxStreak: number;
  stages: StressStageDef[];
  disease: {
    specialCost: number;
    specialProtectionExtraRate: number;
    specialStressDrop: number;
    specialHeatDelta: number;
    specialRaidChance: number;
    specialRaidFine: number;
    stdBaseChance: number;
    stdPerCountIncrement: number;
    stdMaxChance: number;
    stdLatentRange: [number, number];
    stdActiveStaminaCapPenalty: number;
    stdActiveStressPerQuarter: number;
    stdCureCostEarly: number;
    stdCureCostActiveBase: number;
    hivBaseChance: number;
    hivActiveStdMultiplier: number;
    hivPerCountIncrement: number;
    checkupCost: number;
    therapyCost: number;
    therapyStressDrop: number;
  };
}

export type ItemCategory =
  | 'core'
  | 'consumable'
  | 'career_gear'
  | 'equipment'
  | 'tool'
  | 'document'
  | 'gift'
  | 'loot'
  | 'trash'
  | 'valuable';

export interface ItemEffect {
  stressDelta?: number;
  energyDelta?: number;
  staminaDelta?: number;
  capacityBonus?: number;
  addictive?: boolean;
  openApp?: 'wallet' | 'phone' | 'bank';
  /** 装备/工具类：持有或装备时的属性修正 */
  statsDelta?: Partial<Record<'stamina' | 'intelligence' | 'charm' | 'luck' | 'physique', number>>;
  /** 技能判定加成，如 { disguise: 1 } */
  skillBonus?: Record<string, number>;
  /** 相关产业/职业收入倍率 */
  incomeMultiplier?: number;
  heatDelta?: number;
  reputationDelta?: number;
  /** 送礼价值（人脉事件判定） */
  giftValue?: number;
}

export interface ItemDef {
  id: string;
  name: string;
  icon: string;
  category: ItemCategory;
  slots: number; // grid slots per stack
  stackable: boolean;
  maxStack: number;
  price: number;
  sellPrice: number;
  shopLocations?: string[];
  description: string;
  effects?: ItemEffect;
}

export interface CareerDef {
  id: CareerId;
  name: string;
  subtitle: string;
  description: string;
  unlockLocations: string[];
  unlockCost: number;
  unlockHint: string;
  exclusiveWith?: CareerId[];
  workLocations: string[];
  basePay: number;
}

export interface InventorySlot {
  itemId: string;
  quantity: number;
}

export interface CareerProgress {
  unlocked: boolean;
  level: number;
  xp: number;
}

export interface TrashNode {
  id: string;
  mapId: MapId;
  x: number;
  y: number;
  itemId: string;
  label: string;
}

export interface EventConditions {
  minTurn?: number;
  maxTurn?: number;
  minAge?: number;
  maxAge?: number;
  minCash?: number;
  maxCash?: number;
  minNetWorth?: number;
  minReputation?: number;
  maxReputation?: number;
  minHeat?: number;
  maxHeat?: number;
  minStress?: number;
  maxStress?: number;
  requiredOrigins?: string[];
  requiredTalents?: string[];
  requiredRoutes?: string[];
  requiredRouteCategories?: RouteCategory[];
  requiredSkills?: Partial<Record<SkillKey, number>>;
  requiredFlags?: string[];
  excludedFlags?: string[];
  activeTrends?: string[];
  requiredLocations?: string[];
}

export interface ChoiceRequirement {
  minCash?: number;
  minSkills?: Partial<Record<SkillKey, number>>;
  minStats?: Partial<Record<StatKey, number>>;
  minReputation?: number;
  maxHeat?: number;
  requiredRoutes?: string[];
  requiredFlags?: string[];
}

export interface BusinessEffect {
  target: 'all' | 'route_category' | 'specific_route';
  category?: RouteCategory;
  routeId?: string;
  valuationPctDelta?: number;
  loyaltyDelta?: number;
  reputationDelta?: number;
  addStaff?: number;
  loseStaff?: number;
  suspendQuarters?: number;
}

export interface EventOutcome {
  summary: string;
  cashDelta?: number;
  debtDelta?: number;
  staminaDelta?: number;
  energyDelta?: number;
  stressDelta?: number;
  statsDelta?: Partial<Record<StatKey, number>>;
  reputationDelta?: number;
  heatDelta?: number;
  skillsDelta?: Partial<Record<SkillKey, number>>;
  businessEffect?: BusinessEffect;
  setFlags?: string[];
  clearFlags?: string[];
  triggerChainEvent?: {
    eventId: string;
    delayQuarters: number;
  };
  triggerEndingId?: string;
  grantScapegoatDelta?: number;
  grantUmbrellaDelta?: number;
}

export interface EventProbability {
  base: number; // 0..1
  statBonus?: {
    stat: StatKey;
    factor: number;
  };
  skillBonus?: {
    skill: SkillKey;
    factor: number;
  };
  success: EventOutcome;
  failure: EventOutcome;
}

export interface EventChoice {
  id: string;
  label: string;
  hint?: string;
  require?: ChoiceRequirement;
  costCash?: number;
  probability?: EventProbability;
  outcome?: EventOutcome;
}

export type EventCategory =
  | 'daily'
  | 'route'
  | 'trend'
  | 'chain'
  | 'police'
  | 'reputation'
  | 'origin'
  | 'npc'
  | 'health'
  | 'residence';

export interface EventDef {
  id: string;
  title: string;
  description: string;
  npcId?: string;
  category: EventCategory;
  tags: string[];
  weight: number;
  repeatable?: boolean;
  cooldownQuarters?: number;
  isChainOnly?: boolean;
  conditions?: EventConditions;
  choices: EventChoice[];
}

export interface EndingCondition {
  minNetWorth?: number;
  maxNetWorth?: number;
  minReputation?: number;
  maxReputation?: number;
  minHeat?: number;
  maxHeat?: number;
  requiredFlags?: string[];
  excludedFlags?: string[];
  requiredRouteCategories?: RouteCategory[];
  /** 任一所列路线在营即成立（.some 语义，与 requiredRouteCategories 一致） */
  requiredRouteIds?: string[];
  priority: number;
}

export interface EndingDef {
  id: string;
  title: string;
  tier: 'legendary' | 'good' | 'neutral' | 'bad' | 'special';
  triggerType: 'retirement' | 'midgame';
  subtitle: string;
  epilogue: string;
  condition: EndingCondition;
}

export interface RoadNetworkDef {
  mapId: MapId;
  laneOffset: number;
  carNodes: Record<string, [number, number]>;
  carEdges: Array<[string, string]>;
  walkNodes: Record<string, [number, number]>;
  walkEdges: Array<[string, string]>;
  locationNodeMap: Record<string, string>;
  buildingPolygons: Array<Array<[number, number]>>;
}

export interface GameConfigBundle {
  origins: OriginDef[];
  talents: TalentDef[];
  skills: SkillDef[];
  routes: RouteDef[];
  trends: TrendDef[];
  npcs: NpcDef[];
  events: EventDef[];
  endings: EndingDef[];
  locations: LocationDef[];
  parttime: PartTimeDef[];
  stress: StressConfig;
  items: ItemDef[];
  careers: CareerDef[];
  roads?: Record<MapId, RoadNetworkDef>;
  interiors?: InteriorDef[];
  clock?: import('../engine/cityClock').ClockConfig;
}

export interface BusinessInstance {
  instanceId: string;
  routeId: string;
  name: string;
  category: RouteCategory;
  level: number;
  branches: number;
  staffCount: number;
  eliteStaffCount: number;
  loyalty: number;
  moleRisk: number;
  wordOfMouth: number;
  valuation: number;
  launderedAmount: number;
  lastQuarterRevenue: number;
  lastQuarterCost: number;
  lastQuarterNet: number;
  suspendedQuarters: number;
}

export interface ActiveTrend {
  trendId: string;
  remainingQuarters: number;
}

export interface ScheduledChainEvent {
  eventId: string;
  triggerTurn: number;
  sourceEventId?: string;
}

export interface LogEntry {
  id: string;
  turn: number;
  ageLabel: string;
  phase: TurnPhase;
  kind: 'info' | 'income' | 'risk' | 'event' | 'ending';
  text: string;
}

export interface ResolvedEventSummary {
  eventId: string;
  title: string;
  choiceLabel: string;
  succeeded?: boolean;
  summary: string;
}

export interface PlayerStats {
  stamina: number;
  staminaMax: number;
  energy: number;
  energyMax: number;
  intelligence: number;
  charm: number;
  luck: number;
  physique: number;
  stress: number;
  reputation: number;
  heat: number;
}

export interface StressHealthState {
  breakdownStreak: number;
  therapyProgress: number;
  therapyClearDebuffTurns: number;
  specialServiceCount: number;
  stdStatus: 'none' | 'latent' | 'active';
  stdLatentTurns: number;
  stdDiagnosed: boolean;
}

export interface CareerState {
  activeCareer: CareerId | null;
  careers: Record<CareerId, CareerProgress>;
  theftAlertByZone: Record<string, number>; // 0..100 dynamic security alertness
  detainedThisTurn: boolean;
}

export interface InventoryState {
  baseCapacity: number; // default 12
  items: InventorySlot[];
  bankSavings: number;
  bankFrozen: boolean;
  smokeStreak: number;
  smokedThisTurn: boolean;
  nicotineAddicted: boolean;
  energyDrinksThisTurn: number;
  ebikeLevel: number; // 0=none, 1=basic ebike key, 2=upgraded
}

export interface PxxShelfListing {
  itemId: string;
  price: number;
  basePrice: number;
  discountPct: number; // -20..+20 integer percent
  stock: number; // remaining purchase limit; 0 = sold out
  maxLimit: number; // 1..3
  rarity: 'common' | 'rare';
}

export interface PendingPhoneDelivery {
  id: string;
  itemId: string;
  qty: number;
  deliverOnDay: number;
  source: 'pxx' | 'tg_blackmarket';
  orderedPrice: number;
}

export type PhoneNewsCategory =
  | 'trend_preview'
  | 'crackdown_warning'
  | 'policy_change'
  | 'npc_gossip';

export interface PhoneNewsItem {
  id: string;
  category: PhoneNewsCategory;
  tag: string;
  title: string;
  body: string;
  turn: number;
}

export type PhoneCommissionMetric =
  | 'cash_gain'
  | 'actions_taken'
  | 'parttime_done'
  | 'business_count'
  | 'reputation_target'
  | 'heat_below';

export interface PhoneCommission {
  id: string;
  title: string;
  issuerNpcId: string;
  issuerName: string;
  channel: 'hall' | 'tg';
  description: string;
  metric: PhoneCommissionMetric;
  targetValue: number;
  startBaseline: number;
  rewardCash: number;
  rewardRep?: number;
  rewardHeat?: number;
  status: 'available' | 'active' | 'claimed';
}

export interface TgChatMessage {
  id: string;
  turn: number;
  sender: 'system' | 'contact' | 'me';
  senderName: string;
  text: string;
  incriminating: boolean;
}

export interface PhoneState {
  day: number;
  pxxShelfDay: number;
  pxxShelf: PxxShelfListing[];
  pendingDeliveries: PendingPhoneDelivery[];
  newsTurn: number;
  news: PhoneNewsItem[];
  commissionsTurn: number;
  commissions: PhoneCommission[];
  tgUnlocked: boolean;
  tgMessages: TgChatMessage[];
  tgBlackMarketTurn: number;
  tgBlackMarketItems: PxxShelfListing[];
  tgRecruitTurn?: number;
  tgIntelTurn?: number;
  contactGiftTurns: Record<string, number>;
  contactInquireTurns: Record<string, number>;
}

export interface NpcArcBaseState<TBranch extends string = string> {
  stage: string;
  workShiftsCount: number;
  metTurn?: number;
  opportunityTurn?: number;
  decisionTurn?: number;
  branch?: TBranch;
  quartersSinceDecision: number;
  followupMilestoneDone?: boolean;
  unreadNotice?: string | null;
  memoryNotes: string[];
}

export type WangArcStage =
  | 'unmet'
  | 'acquainted'
  | 'opportunity_ready'
  | 'resolved_partner'
  | 'resolved_decline'
  | 'resolved_poach';

export type WangArcBranch = 'partner' | 'decline' | 'poach';

export interface WangArcState extends NpcArcBaseState<WangArcBranch> {
  stage: WangArcStage;
  totalDividendsEarned: number;
  rivalPenaltyCount: number;
}

export type LiuArcStage =
  | 'unmet'
  | 'acquainted'
  | 'opportunity_ready'
  | 'resolved_deputy'
  | 'resolved_freelance'
  | 'resolved_poach_route';

export type LiuArcBranch = 'deputy' | 'freelance' | 'poach_route';

export interface LiuArcState extends NpcArcBaseState<LiuArcBranch> {
  stage: LiuArcStage;
  totalCommissionsEarned: number;
  crackdownPenaltyCount: number;
}

export interface StreetAccount {
  turn: number;
  cash: number;
  stamina: number;
  stress: number;
  favor: Record<string, number>;
}
export interface StreetRecord {
  turn: number;
  label: string;
  amount: number;
  dividend?: boolean;
}
export interface StreetLetter {
  from: string;
  text: string;
  turn: number;
  read: boolean;
  reply?: string;
  invitation: boolean;
}
export interface StreetJournal {
  opening: StreetAccount;
  entries: StreetRecord[];
  letters: StreetLetter[];
  visited: string[];
  report?: {
    opening: StreetAccount;
    event: string;
    decision: string;
    outcome: string;
    updates: string[];
  };
}

export interface AudioPreferences {
  music: number; // 0..100
  effects: number; // 0..100
  ambient: number; // 0..100
  musicMuted: boolean;
  effectsMuted: boolean;
  ambientMuted: boolean;
}

export interface GameState {
  streetJournal?:StreetJournal;
  audioPreferences?: AudioPreferences;
  version: number;
  seed: number;
  difficulty?: DifficultyLevel;
  turn: number;
  maxTurns: number;
  phase: TurnPhase;
  clockMinutes?: number;
  /** 新游戏流程里起的名字（旧存档没有该字段） */
  playerName?: string;
  originId: string;
  activeMapId?: MapId;
  currentLocationId?: string;
  mapLocations?: Record<MapId, string>;
  npcVisitedTurns?: Record<string, number>;
  npcFavorability?: Record<string, number>;
  wangArc?: WangArcState;
  liuArc?: LiuArcState;
  interiorEventTurns?: Record<string, number>;
  leisureVisitedTurns?: Record<string, number>;
  legalReputation?: number; // 0..100 lawful career口碑 score
  partTimeCountThisTurn?: number;
  partTimeIncomeThisTurn?: number;
  talentIds: string[];
  stats: PlayerStats;
  stressState?: StressHealthState;
  careerState?: CareerState;
  inventoryState?: InventoryState;
  phoneState?: PhoneState;
  streetTrashNodes?: TrashNode[];
  cash: number;
  debt: number;
  skills: Record<SkillKey, number>;
  businesses: BusinessInstance[];
  activeTrends: ActiveTrend[];
  flags: string[];
  scapegoats: number;
  umbrellaLevel: number;
  currentEventId: string | null;
  lastResolvedEvent: ResolvedEventSummary | null;
  eventHistory: Record<string, number>;
  chainQueue: ScheduledChainEvent[];
  logs: LogEntry[];
  endingId: string | null;
  hospitalizedThisTurn: boolean;
  lastQuarterSummary: {
    revenue: number;
    partTimeIncome?: number;
    cost: number;
    livingCost: number;
    netCashFlow: number;
    reputationDelta: number;
    heatDelta: number;
    stressDelta?: number;
  };
  statsSummary: {
    peakNetWorth: number;
    totalEarned: number;
    eventsResolved: number;
    actionsTaken: number;
    autoAdvancesUsed: number;
  };
}

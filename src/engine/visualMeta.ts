import type {
  EventChoice,
  EventDef,
  EventOutcome,
  GameConfigBundle,
  GameState,
  LocationDef,
} from '../types/game';
import { getNetWorth } from './formatters';
import { getEffectiveStressModifiers } from './stressEngine';

export interface WealthStageInfo {
  tier: 0 | 1 | 2 | 3;
  label: string;
  outfitLabel: string;
  portraitOverride: string | null;
}

export function getWealthStage(state: GameState): WealthStageInfo {
  const nw = getNetWorth(state);
  if (nw >= 1_500_000) {
    return {
      tier: 3,
      label: '资本大佬',
      outfitLabel: '高定风衣',
      portraitOverride: 'portraits/protagonist/tycoon',
    };
  }
  if (nw >= 200_000) {
    return {
      tier: 2,
      label: '实业新贵',
      outfitLabel: '商务西装',
      portraitOverride: 'portraits/protagonist/entrepreneur',
    };
  }
  if (nw >= 25_000) {
    return {
      tier: 1,
      label: '站稳脚跟',
      outfitLabel: '都市休闲',
      portraitOverride: null,
    };
  }
  return {
    tier: 0,
    label: '街头拼搏',
    outfitLabel: '摆摊围裙',
    portraitOverride: null,
  };
}

export function getStressExpressionInfo(
  state: GameState,
  config: GameConfigBundle,
): {
  moodClass: 'mood-relaxed' | 'mood-tense' | 'mood-anxious' | 'mood-depressed';
  faceEmoji: string;
  faceLabel: string;
} {
  const stage = getEffectiveStressModifiers(state, config);
  if (stage.id === 'depressed' || stage.id === 'breakdown') {
    return {
      moodClass: 'mood-depressed',
      faceEmoji: '😣',
      faceLabel: stage.id === 'breakdown' ? '崩溃边缘' : '阴郁重压',
    };
  }
  if (stage.id === 'anxious') {
    return {
      moodClass: 'mood-anxious',
      faceEmoji: '😰',
      faceLabel: '焦虑紧绷',
    };
  }
  if (stage.id === 'tense') {
    return {
      moodClass: 'mood-tense',
      faceEmoji: '😐',
      faceLabel: '绷紧节奏',
    };
  }
  return {
    moodClass: 'mood-relaxed',
    faceEmoji: '😏',
    faceLabel: '从容淡定',
  };
}

export function resolveEventPortrait(
  event: EventDef,
  config: GameConfigBundle,
): { assetKey: string; label: string; role: string } {
  if (event.npcId) {
    const npc = config.npcs.find((n) => n.id === event.npcId);
    if (npc) {
      return {
        assetKey: npc.portraitKey,
        label: npc.name,
        role: npc.role,
      };
    }
  }

  const hay = `${event.id} ${event.title} ${event.tags.join(' ')}`.toLowerCase();

  if (hay.includes('thief') || hay.includes('贼')) {
    return { assetKey: 'portraits/npcs/old_thief', label: '老贼头', role: '城中村老手' };
  }
  if (
    event.category === 'police' ||
    hay.includes('hygiene') ||
    hay.includes('minor_check') ||
    hay.includes('inspection') ||
    hay.includes('security')
  ) {
    return { assetKey: 'portraits/npcs/district_cop', label: '执法检查 / 片警', role: '街区监管' };
  }
  if (hay.includes('borrower') || hay.includes('debt') || hay.includes('bouncer') || hay.includes('欠')) {
    return { assetKey: 'portraits/npcs/debt_collector', label: '催债 / 讨债人', role: '债权催收' };
  }
  if (
    hay.includes('refund') ||
    hay.includes('complaint') ||
    hay.includes('comment_storm') ||
    hay.includes('family') ||
    hay.includes('dispute') ||
    hay.includes('维权')
  ) {
    return { assetKey: 'portraits/npcs/rights_leader', label: '维权代表 / 投诉方', role: '舆论现场' };
  }
  if (
    hay.includes('layoff') ||
    hay.includes('coworker') ||
    hay.includes('delivery') ||
    hay.includes('cleaner') ||
    hay.includes('supplier') ||
    hay.includes('server_bill')
  ) {
    return { assetKey: 'portraits/npcs/staff', label: '一线员工 / 同事', role: '都市打工人' };
  }
  if (hay.includes('reporter') || hay.includes('self_media')) {
    return { assetKey: 'portraits/npcs/reporter', label: '小敏', role: '都市媒体人' };
  }
  if (hay.includes('residential_rent') || hay.includes('landlord')) {
    return { assetKey: 'portraits/npcs/landlord', label: '陈姐（房东）', role: '包租婆' };
  }

  return {
    assetKey: 'portraits/npcs/customer',
    label: '街头来客',
    role: event.category === 'route' ? '往来客商' : '都市路人',
  };
}

export function isRareOrChainEvent(event: EventDef): boolean {
  return Boolean(
    event.isChainOnly ||
      event.category === 'chain' ||
      event.category === 'police' ||
      event.category === 'health' ||
      !event.repeatable ||
      event.weight <= 7,
  );
}

export interface ChoicePreviewBadge {
  text: string;
  tone: 'good' | 'bad' | 'warn' | 'info';
}

export function getChoicePreviewBadges(choice: EventChoice): ChoicePreviewBadge[] {
  const badges: ChoicePreviewBadge[] = [];
  const sample: EventOutcome | undefined = choice.probability
    ? choice.probability.success
    : choice.outcome;

  if (choice.costCash && choice.costCash > 0) {
    badges.push({ text: `💰↓`, tone: 'warn' });
  } else if (sample?.cashDelta !== undefined && sample.cashDelta !== 0) {
    badges.push({
      text: sample.cashDelta > 0 ? '💰↑' : '💰↓',
      tone: sample.cashDelta > 0 ? 'good' : 'bad',
    });
  }

  if (sample?.stressDelta !== undefined && sample.stressDelta !== 0) {
    badges.push({
      text: sample.stressDelta < 0 ? '🧠↓' : '🧠↑',
      tone: sample.stressDelta < 0 ? 'good' : 'warn',
    });
  }

  if (sample?.heatDelta !== undefined && sample.heatDelta !== 0) {
    badges.push({
      text: sample.heatDelta < 0 ? '🚨↓' : '🚨↑',
      tone: sample.heatDelta < 0 ? 'info' : 'bad',
    });
  }

  if (sample?.reputationDelta !== undefined && sample.reputationDelta !== 0) {
    badges.push({
      text: sample.reputationDelta > 0 ? '★↑' : '★↓',
      tone: sample.reputationDelta > 0 ? 'info' : 'bad',
    });
  }

  if (sample?.staminaDelta !== undefined && sample.staminaDelta !== 0) {
    badges.push({
      text: sample.staminaDelta > 0 ? '❤↑' : '❤↓',
      tone: sample.staminaDelta > 0 ? 'good' : 'warn',
    });
  }

  if (choice.probability) {
    badges.push({ text: '🎲 风险判定', tone: 'info' });
  }

  return badges.slice(0, 4);
}

export interface MilestoneDef {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
}

export const MILESTONES: MilestoneDef[] = [
  { id: 'first_pot', title: '第一桶金', subtitle: '净资产突破 ¥10,000', icon: '🪙' },
  { id: 'first_business', title: '下海老板', subtitle: '开启人生首项产业', icon: '🏪' },
  { id: 'first_branch', title: '首家分店', subtitle: '扩大规模开出分店', icon: '🏬' },
  { id: 'hundred_k', title: '十万新锐', subtitle: '净资产突破 ¥100,000', icon: '💼' },
  { id: 'wash_clean', title: '洗白上岸', subtitle: '成功将资金转入合法实业', icon: '🛡️' },
  { id: 'millionaire', title: '百万大亨', subtitle: '净资产突破 ¥1,000,000', icon: '🏆' },
  { id: 'empire', title: '商业版图', subtitle: '同时掌控 4 项及以上产业', icon: '🏙️' },
  { id: 'survivor_5yr', title: '五年沉浮', subtitle: '稳健走过 20 个城市季度', icon: '📅' },
];

export function evaluateUnlockedMilestones(state: GameState): MilestoneDef[] {
  const nw = getNetWorth(state);
  const totalLaundered = state.businesses.reduce((s, b) => s + (b.launderedAmount ?? 0), 0);
  const unlocked = new Set<string>();

  if (nw >= 10_000) unlocked.add('first_pot');
  if (state.businesses.length >= 1) unlocked.add('first_business');
  if (state.businesses.some((b) => b.branches >= 2)) unlocked.add('first_branch');
  if (nw >= 100_000) unlocked.add('hundred_k');
  if (totalLaundered > 0) unlocked.add('wash_clean');
  if (nw >= 1_000_000) unlocked.add('millionaire');
  if (state.businesses.length >= 4) unlocked.add('empire');
  if (state.turn >= 20) unlocked.add('survivor_5yr');

  return MILESTONES.filter((m) => unlocked.has(m.id));
}

export function isRainyQuarter(seed: number, turn: number): boolean {
  const q = ((turn - 1) % 4) + 1;
  // Deterministic pseudo-random per seed + turn; spring/summer rainier
  const h = Math.abs(Math.sin(seed * 0.137 + turn * 91.73) * 10000);
  const frac = h - Math.floor(h);
  const threshold = q === 1 || q === 2 ? 0.36 : q === 3 ? 0.24 : 0.18;
  return frac < threshold;
}

export function getLocationActionBadges(
  loc: LocationDef,
  config: GameConfigBundle,
): string[] {
  const badges: string[] = [];
  if (loc.routeIds.length > 0) badges.push('💼 经营');
  if (config.parttime.some((pt) => pt.locationIds.includes(loc.id))) badges.push('🛵 兼职');
  if ((loc.careerIds ?? []).length > 0) badges.push('🪪 职业');
  if (loc.actionIds.some((a) => ['park_walk', 'stadium_sport', 'bar_drink', 'club_sing', 'hospital_therapy'].includes(a))) {
    badges.push('🌿 减压');
  }
  if (loc.actionIds.includes('study_skill')) badges.push('📚 进修');
  if (loc.npcIds.length > 0) badges.push('💬 NPC');
  if ((loc.specialFeatures ?? []).includes('shop_convenience')) badges.push('🛒 商店');
  if ((loc.specialFeatures ?? []).includes('fence_pawn')) badges.push('🕶 销赃');
  if ((loc.specialFeatures ?? []).includes('waste_recycle')) badges.push('♻ 废品');
  return badges.slice(0, 4);
}

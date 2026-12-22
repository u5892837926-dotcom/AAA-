import type { GameConfigBundle, GameState, QuarterlyActionType, SkillKey } from '../types/game';
import { clamp, formatMoney, getAgeAndQuarter } from './formatters';
import type { Rng } from './rng';
import {
  applyStressDelta,
  computeStaminaMax,
  getEffectiveStressModifiers,
  getSpecialServiceRiskPreview,
  getStdCureCost,
  getStressHealthState,
} from './stressEngine';
import { getInventoryState } from './inventoryEngine';
import {
  getEffectiveSkillLevel,
  getEffectiveStat,
  getInventoryPassiveModifiers,
} from './itemModifiers';
import { getTalentModifiers } from './talentHelpers';

export type { QuarterlyActionType };

export interface ActionExecutionResult {
  ok: boolean;
  message: string;
  state: GameState;
  confrontationContext?: {
    contextKind: 'vice_raid';
    locationId: string;
    baseSuspicion: number;
  };
}

export interface ActionExtraOptions {
  skillId?: SkillKey;
  withProtection?: boolean;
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

export function getSkillTrainingCost(currentLevel: number): number {
  return (currentLevel + 1) * 700;
}

export function performQuarterlyAction(
  state: GameState,
  config: GameConfigBundle,
  actionType: QuarterlyActionType,
  rng: Rng,
  skillIdOrOpts?: SkillKey | ActionExtraOptions,
): ActionExecutionResult {
  if (state.phase !== 'action') {
    return { ok: false, message: '当前不在行动阶段', state };
  }
  if (state.stats.energy <= 0) {
    return { ok: false, message: '本季度精力已耗尽，请进入事件阶段', state };
  }

  const opts: ActionExtraOptions =
    typeof skillIdOrOpts === 'string'
      ? { skillId: skillIdOrOpts }
      : (skillIdOrOpts ?? {});

  const mods = getTalentModifiers(state, config);
  const invMods = getInventoryPassiveModifiers(state, config);
  const stressStage = getEffectiveStressModifiers(state, config);
  const scaleStamina = (cost: number) =>
    Math.ceil(cost * stressStage.staminaCostMultiplier);

  let next: GameState = {
    ...state,
    stats: {
      ...state.stats,
      energy: state.stats.energy - 1,
    },
    statsSummary: {
      ...state.statsSummary,
      actionsTaken: state.statsSummary.actionsTaken + 1,
    },
  };

  switch (actionType) {
    case 'study_skill': {
      const skillId = opts.skillId;
      if (!skillId) return { ok: false, message: '请选择要学习的技能', state };
      const skillDef = config.skills.find((s) => s.id === skillId);
      if (!skillDef) return { ok: false, message: '技能不存在', state };
      const curr = state.skills[skillId] ?? 0;
      if (curr >= skillDef.maxLevel) {
        return { ok: false, message: `${skillDef.name}已达满级`, state };
      }
      const cost = getSkillTrainingCost(curr);
      if (state.cash < cost) {
        return { ok: false, message: `进修费用不足（需 ${formatMoney(cost)}）`, state };
      }
      const bonusChance = clamp(
        (getEffectiveStat(state, config, 'intelligence') / 100) * 0.25 * mods.skillGainMultiplier,
        0,
        0.5,
      );
      const gain = rng.next() < bonusChance && curr + 2 <= skillDef.maxLevel ? 2 : 1;
      next = {
        ...next,
        cash: next.cash - cost,
        skills: { ...next.skills, [skillId]: curr + gain },
        stats: {
          ...next.stats,
          stamina: clamp(next.stats.stamina - scaleStamina(6), 0, next.stats.staminaMax),
          intelligence: clamp(next.stats.intelligence + 1, 0, 100),
        },
      };
      next = applyStressDelta(next, config, 6);
      next = appendLog(
        next,
        'info',
        `进修「${skillDef.name}」+${gain}（当前 Lv.${curr + gain}），花费 ${formatMoney(cost)}（压力小涨）。`,
      );
      return { ok: true, message: `${skillDef.name} 提升至 Lv.${curr + gain}`, state: next };
    }

    case 'socialize': {
      const cost = 1000;
      if (state.cash < cost) {
        return { ok: false, message: `社交饭局至少需要 ${formatMoney(cost)}`, state };
      }
      const charmFactor = 1 + getEffectiveStat(state, config, 'charm') / 100;
      const repGain = Math.max(
        2,
        Math.round((4 + rng.int(0, 3)) * charmFactor * mods.reputationGainMultiplier) +
          Math.floor(invMods.giftValue / 5),
      );
      const heatDrop = state.stats.heat > 10 && rng.next() < 0.4 ? -3 : 0;
      next = {
        ...next,
        cash: next.cash - cost,
        stats: {
          ...next.stats,
          stamina: clamp(next.stats.stamina - scaleStamina(8), 0, next.stats.staminaMax),
          charm: clamp(next.stats.charm + 1, 0, 100),
          reputation: clamp(next.stats.reputation + repGain, -100, 100),
          heat: clamp(next.stats.heat + heatDrop, 0, 100),
        },
      };
      next = applyStressDelta(next, config, 6);
      next = appendLog(
        next,
        'info',
        `请客攒局跑人脉（-${formatMoney(cost)}），魅力与社会风评略有提升。`,
      );
      return { ok: true, message: '人脉拓展完成，声望提升', state: next };
    }

    case 'market_run': {
      const hustleCash = Math.round(
        (rng.int(1200, 3200) +
          getEffectiveSkillLevel(state, config, 'eloquence') * 350 +
          getEffectiveSkillLevel(state, config, 'marketing') * 350) *
          invMods.incomeMultiplier,
      );
      const businesses = next.businesses.map((b) => ({
        ...b,
        wordOfMouth: clamp(b.wordOfMouth + 4, 0, 100),
      }));
      next = {
        ...next,
        cash: next.cash + hustleCash,
        businesses,
        stats: {
          ...next.stats,
          stamina: clamp(next.stats.stamina - scaleStamina(12), 0, next.stats.staminaMax),
        },
      };
      next = applyStressDelta(next, config, 8);
      next = appendLog(
        next,
        'income',
        `连轴转跑市场拉客接散单，赚得外快 ${formatMoney(hustleCash)}，压力随之攀升。`,
      );
      return { ok: true, message: `跑市场收获外快 ${formatMoney(hustleCash)}`, state: next };
    }

    case 'lay_low': {
      const cost = 3500;
      if (state.cash < cost) {
        return { ok: false, message: `低调公关/压热度需 ${formatMoney(cost)}`, state };
      }
      const heatDrop = 10 + getEffectiveSkillLevel(state, config, 'disguise') * 2 + rng.int(0, 4);
      next = {
        ...next,
        cash: next.cash - cost,
        stats: {
          ...next.stats,
          stamina: clamp(next.stats.stamina - scaleStamina(5), 0, next.stats.staminaMax),
          heat: clamp(next.stats.heat - heatDrop, 0, 100),
        },
      };
      next = applyStressDelta(next, config, 6);
      next = appendLog(
        next,
        'info',
        `花钱梳理台账、压低曝光（-${formatMoney(cost)}），风声明显回落。`,
      );
      return { ok: true, message: '低调避风头成功，热度下降', state: next };
    }

    case 'rest_recover': {
      const recover = 22 + Math.max(0, mods.staminaRecoveryDelta);
      next = {
        ...next,
        stats: {
          ...next.stats,
          stamina: clamp(next.stats.stamina + recover, 0, next.stats.staminaMax),
        },
      };
      next = applyStressDelta(next, config, -4);
      next = appendLog(next, 'info', `在家躺平补觉调理，体力 +${recover}，压力小降。`);
      return { ok: true, message: `体力恢复 +${recover}`, state: next };
    }

    case 'hospital_treat': {
      const fee = 1800;
      if (state.cash < fee) {
        return { ok: false, message: `医院全套调理挂号费需 ${formatMoney(fee)}`, state };
      }
      const recover = 48;
      next = {
        ...next,
        cash: next.cash - fee,
        stats: {
          ...next.stats,
          stamina: clamp(next.stats.stamina + recover, 0, next.stats.staminaMax),
        },
      };
      next = applyStressDelta(next, config, -4);
      next = appendLog(
        next,
        'info',
        `去中心医院做了深度理疗调养（-${formatMoney(fee)}），体力大幅恢复 +${recover}。`,
      );
      return { ok: true, message: `医院理疗恢复 +${recover} 体力`, state: next };
    }

    case 'police_surrender': {
      const fine = 12000;
      if (state.cash < fine) {
        return { ok: false, message: `主动配合整改与缴清行政罚款需 ${formatMoney(fine)}`, state };
      }
      const heatDrop = 24 + rng.int(0, 6);
      next = {
        ...next,
        cash: next.cash - fine,
        stats: {
          ...next.stats,
          heat: clamp(next.stats.heat - heatDrop, 0, 100),
          reputation: clamp(next.stats.reputation + 2, -100, 100),
        },
      };
      next = applyStressDelta(next, config, -6);
      next = appendLog(
        next,
        'info',
        `前往派出所主动说明情况并缴清整改罚款（-${formatMoney(fine)}），警方热度与心理负担同步大幅回落。`,
      );
      return { ok: true, message: '已完成合规自首整改，热度显著下降', state: next };
    }

    case 'park_walk': {
      next = applyStressDelta(next, config, -8);
      let extraMsg = '';
      if (rng.next() < 0.25) {
        next.stats.reputation = clamp(next.stats.reputation + 2, -100, 100);
        next.stats.charm = clamp(next.stats.charm + 1, 0, 100);
        extraMsg = '，顺路在长椅边偶遇熟人聊了几句（声望+2、魅力+1）';
      }
      next = appendLog(next, 'info', `在街心公园散步吹风，压力 -8${extraMsg}。`);
      return { ok: true, message: `公园散步减压 -8${extraMsg}`, state: next };
    }

    case 'stadium_sport': {
      next = applyStressDelta(next, config, -12);
      next.stats.stamina = clamp(next.stats.stamina + 8, 0, next.stats.staminaMax);
      const gained: string[] = [];
      const physGain = invMods.hasGymCard ? 2 : 1;
      if (invMods.hasGymCard || rng.next() < 0.45) {
        next.stats.physique = clamp(next.stats.physique + physGain, 0, 100);
        next.stats.staminaMax = computeStaminaMax(next, config);
        gained.push(`体魄 +${physGain}`);
      }
      if (rng.next() < 0.3) {
        next.stats.charm = clamp(next.stats.charm + 1, 0, 100);
        gained.push('魅力 +1');
      }
      const note = gained.length > 0 ? `，意外收获 ${gained.join('、')}` : '';
      next = appendLog(next, 'info', `去大学城体育场跑圈出汗，压力 -12、体力 +8${note}。`);
      return { ok: true, message: `运动减压 -12${note}`, state: next };
    }

    case 'gym_workout': {
      const fee = 1500;
      if (state.cash < fee) {
        return { ok: false, message: `商业街健身私教课需 ${formatMoney(fee)}`, state };
      }
      const physGain = invMods.hasGymCard ? 2 : 1;
      next = {
        ...next,
        cash: next.cash - fee,
        stats: {
          ...next.stats,
          stamina: clamp(next.stats.stamina - scaleStamina(6), 0, next.stats.staminaMax),
          physique: clamp(next.stats.physique + physGain, 0, 100),
        },
      };
      next.stats.staminaMax = computeStaminaMax(next, config);
      next = applyStressDelta(next, config, -8);
      next = appendLog(
        next,
        'info',
        `在商业街健身房上了一季私教课（-${formatMoney(fee)}），体魄${invMods.hasGymCard ? '年卡翻倍 ' : '稳步 '}+${physGain}，压力 -8。`,
      );
      return { ok: true, message: `健身房特训完成：体魄 +${physGain}，压力 -8`, state: next };
    }

    case 'bar_drink': {
      const fee = 500;
      if (state.cash < fee) {
        return { ok: false, message: `酒吧喝酒消费至少需 ${formatMoney(fee)}`, state };
      }
      next = { ...next, cash: next.cash - fee };
      next = applyStressDelta(next, config, -15);
      const roll = rng.next();
      let note = '';
      if (roll < 0.25) {
        next.stats.reputation = clamp(next.stats.reputation + 3, -100, 100);
        next.stats.charm = clamp(next.stats.charm + 1, 0, 100);
        note = '，吧台聊得投机结识了几位新朋友（声望+3）';
      } else if (roll < 0.42) {
        next.stats.heat = clamp(next.stats.heat + 5, 0, 100);
        note = '，隔壁桌喝高推搡闹了小纠纷（热度+5）';
      } else if (roll < 0.62) {
        next.stats.stamina = clamp(next.stats.stamina - 10, 0, next.stats.staminaMax);
        note = '，宿醉头疼掉了一波体力（体力-10）';
      }
      next = appendLog(next, 'info', `夜市酒吧微醺买醉（-${formatMoney(fee)}），压力 -15${note}。`);
      return { ok: true, message: `酒吧减压 -15${note}`, state: next };
    }

    case 'club_sing': {
      const fee = invMods.hasClubMembership ? 1600 : 2000;
      const stressDrop = invMods.hasClubMembership ? -24 : -20;
      if (state.cash < fee) {
        return { ok: false, message: `会所 K 歌社交局需 ${formatMoney(fee)}`, state };
      }
      next = {
        ...next,
        cash: next.cash - fee,
        stats: {
          ...next.stats,
          charm: clamp(next.stats.charm + 2, 0, 100),
          stamina: clamp(next.stats.stamina - scaleStamina(4), 0, next.stats.staminaMax),
        },
      };
      next = applyStressDelta(next, config, stressDrop);
      let note = '';
      if (rng.next() < 0.3) {
        next.cash += 3500;
        next.stats.reputation = clamp(next.stats.reputation + 3, -100, 100);
        note = '，包厢里顺手谈成一笔大客户单子（回款 +¥3,500）';
      }
      next = appendLog(next, 'info', `在霓虹会所唱歌放松（-${formatMoney(fee)}），压力 ${stressDrop}、魅力 +2${note}。`);
      return { ok: true, message: `会所欢唱减压 ${stressDrop}${note}`, state: next };
    }

    case 'club_special': {
      const withProtection = Boolean(opts.withProtection);
      const preview = getSpecialServiceRiskPreview(state, config, withProtection);
      const d = config.stress.disease;
      if (state.cash < preview.cost) {
        return {
          ok: false,
          message: `特殊付费项目需 ${formatMoney(preview.cost)}`,
          state,
        };
      }

      const sh = getStressHealthState(state);
      next = {
        ...next,
        cash: next.cash - preview.cost,
        stats: {
          ...next.stats,
          heat: clamp(next.stats.heat + d.specialHeatDelta, 0, 100),
        },
        stressState: {
          ...sh,
          specialServiceCount: sh.specialServiceCount + 1,
        },
      };
      const extraDrop = invMods.hasClubMembership ? 4 : 0;
      next = applyStressDelta(next, config, -(d.specialStressDrop + extraDrop));

      const notes: string[] = [`压力 -${d.specialStressDrop + extraDrop}`, `热度 +${d.specialHeatDelta}`];

      // 1. 扫黄风波
      let confrontationContext: ActionExecutionResult['confrontationContext'];
      if (rng.next() < d.specialRaidChance) {
        confrontationContext = {
          contextKind: 'vice_raid',
          locationId: 'club',
          baseSuspicion: clamp(42 + Math.round(next.stats.heat * 0.45), 38, 86),
        };
        notes.push('警灯闪烁突击临检！你被片警拦在包厢走廊盘问！');
      }

      // 2. 艾滋极端风险判定
      if (rng.next() < preview.hivChance) {
        const flags = next.flags.includes('ended_illness')
          ? next.flags
          : [...next.flags, 'ended_illness'];
        next = {
          ...next,
          flags,
          phase: 'ended',
          endingId: 'ending_illness',
        };
        next = appendLog(
          next,
          'ending',
          '在一次高危消费后常规筛查确诊严重不可逆传染病，人生被迫提前停下脚步……',
        );
        return { ok: true, message: '确诊重疾，触发病逝结局', state: next };
      }

      // 3. 性病潜伏感染判定
      if (sh.stdStatus === 'none' && rng.next() < preview.stdChance) {
        const latentTurns = rng.int(d.stdLatentRange[0], d.stdLatentRange[1]);
        const flags = next.flags.includes('std_latent_unchecked')
          ? next.flags
          : [...next.flags, 'std_latent_unchecked'];
        next = {
          ...next,
          flags,
          stressState: {
            ...getStressHealthState(next),
            stdStatus: 'latent',
            stdLatentTurns: latentTurns,
            stdDiagnosed: false,
          },
        };
        notes.push('身体暗处似乎埋下了不适隐患（建议及早去中心医院体检）');
      }

      next = appendLog(
        next,
        'risk',
        `体验会所高价特殊减压项目${withProtection ? '（已加钱做安全防护）' : ''}，消费 ${formatMoney(preview.cost)}：${notes.join('；')}。`,
      );
      return { ok: true, message: notes.join('；'), state: next, confrontationContext };
    }

    case 'hospital_therapy': {
      const d = config.stress.disease;
      if (state.cash < d.therapyCost) {
        return { ok: false, message: `心理科治疗每次需 ${formatMoney(d.therapyCost)}`, state };
      }
      const sh = getStressHealthState(state);
      const nextProgress = sh.therapyProgress + 1;
      const clearedDebuff = nextProgress >= 2;

      const flags = next.flags.filter((f) => f !== 'breakdown_crisis');
      if (!flags.includes('breakdown_treated_this_turn')) {
        flags.push('breakdown_treated_this_turn');
      }

      next = {
        ...next,
        cash: next.cash - d.therapyCost,
        flags,
        stressState: {
          ...sh,
          breakdownStreak: 0,
          therapyProgress: clearedDebuff ? 0 : nextProgress,
          therapyClearDebuffTurns: clearedDebuff ? 2 : sh.therapyClearDebuffTurns,
        },
      };
      next = applyStressDelta(next, config, -d.therapyStressDrop);
      const extra = clearedDebuff
        ? '（连续 2 次规范治疗见效：焦虑/抑郁阶段负面效果已暂时消除！）'
        : `（疗程进度 ${nextProgress}/2）`;
      next = appendLog(
        next,
        'info',
        `在中心医院心理科接受疏导治疗（-${formatMoney(d.therapyCost)}），压力 -${d.therapyStressDrop}${extra}。`,
      );
      return { ok: true, message: `心理治疗完成，压力 -${d.therapyStressDrop}${extra}`, state: next };
    }

    case 'hospital_checkup': {
      const d = config.stress.disease;
      if (state.cash < d.checkupCost) {
        return { ok: false, message: `定期隐疾体检需 ${formatMoney(d.checkupCost)}`, state };
      }
      const sh = getStressHealthState(state);
      next = { ...next, cash: next.cash - d.checkupCost };
      if (sh.stdStatus === 'latent' || sh.stdStatus === 'active') {
        next.stressState = { ...sh, stdDiagnosed: true };
        next = appendLog(
          next,
          'risk',
          `中心医院体检（-${formatMoney(d.checkupCost)}）：检出存在感染指标！趁现在早治仅需 ${formatMoney(getStdCureCost(next, config))}，请立即在医院治疗。`,
        );
        return { ok: true, message: '体检发现早期感染隐患，请立即点击治疗！', state: next };
      }
      next = appendLog(
        next,
        'info',
        `中心医院全面体检（-${formatMoney(d.checkupCost)}）：各项指标健康正常，心头一块石头落地。`,
      );
      return { ok: true, message: '体检一切正常！', state: next };
    }

    case 'hospital_std_cure': {
      const sh = getStressHealthState(state);
      if (sh.stdStatus === 'none') {
        return { ok: false, message: '当前未检出需要针对性治疗的隐疾', state };
      }
      const cost = getStdCureCost(state, config);
      if (state.cash < cost) {
        return { ok: false, message: `彻底治愈疗程费用需 ${formatMoney(cost)}`, state };
      }
      // 治愈后累计次数保留一半，使感染概率回落但不归零
      const halvedCount = Math.floor(sh.specialServiceCount / 2);
      next = {
        ...next,
        cash: next.cash - cost,
        flags: next.flags.filter((f) => f !== 'std_latent_unchecked'),
        stressState: {
          ...sh,
          stdStatus: 'none',
          stdLatentTurns: 0,
          stdDiagnosed: false,
          specialServiceCount: halvedCount,
        },
      };
      next.stats.staminaMax = computeStaminaMax(next, config);
      next = applyStressDelta(next, config, -8);
      next = appendLog(
        next,
        'info',
        `在中心医院完成规范疗程并顺利治愈隐疾（-${formatMoney(cost)}），体力上限恢复，往后务必注意防护。`,
      );
      return { ok: true, message: '已顺利治愈！体力上限恢复', state: next };
    }

    case 'hospital_quit_smoke': {
      const inv = getInventoryState(state);
      if (!inv.nicotineAddicted) {
        return { ok: false, message: '当前并未染上烟瘾，无需戒烟治疗', state };
      }
      const cost = 1500;
      if (state.cash < cost) {
        return { ok: false, message: `戒烟门诊疗程需 ${formatMoney(cost)}`, state };
      }
      next = {
        ...next,
        cash: next.cash - cost,
        inventoryState: {
          ...inv,
          nicotineAddicted: false,
          smokeStreak: 0,
        },
      };
      next = applyStressDelta(next, config, -6);
      next = appendLog(next, 'info', `在中心医院戒烟门诊成功戒断烟瘾（-${formatMoney(cost)}），压力 -6。`);
      return { ok: true, message: '成功戒除烟瘾！', state: next };
    }
  }
}

import type { GameState } from '../types/game';
import type { StreetShopId } from '../street/streetBridge';
import { DAY_ONE_COPY } from '../street/introStory';

/**
 * 新手「第一天」引导目标链：找住处 → 找第一份活 → 认识第一个人。
 * 状态全部落在 GameState.flags 上，旧存档没有 day1_started 标记，不会冒出第一天目标。
 */
export const DAY_ONE_FLAGS = {
  started: 'day1_started',
  intro: 'day1_intro',
  lodging: 'day1_lodging',
  job: 'day1_job',
  met: 'day1_met',
  done: 'day1_done',
} as const;

export type DayOneGoalKey = 'lodging' | 'job' | 'met';
export const DAY_ONE_ORDER: readonly DayOneGoalKey[] = ['lodging', 'job', 'met'];

export interface DayOneGoalCopy {
  key: DayOneGoalKey;
  flag: string;
  id: string;
  title: string;
  detail: string;
  /** 常驻任务行右侧的行动提示 */
  hint: string;
  place?: StreetShopId | 'residential';
  doneProgress: string;
  todoProgress: string;
  feedback: string;
}

export const DAY_ONE_GOALS: Record<DayOneGoalKey, DayOneGoalCopy> = {
  lodging: {
    key: 'lodging',
    flag: DAY_ONE_FLAGS.lodging,
    id: 'day1_lodging',
    title: '先找个住处，把行李放下。',
    detail: '初来乍到，先安顿下来。从巷子深处进生活区，去陈姐三栋楼看房定下住处。',
    hint: '进巷子去生活区找陈姐看房',
    place: 'residential',
    doneProgress: '已安顿',
    todoProgress: '0 / 1',
    feedback: '行李放下了，今晚有地方睡。',
  },
  job: {
    key: 'job',
    flag: DAY_ONE_FLAGS.job,
    id: 'day1_job',
    title: '去店里问问，找第一份活。',
    detail: '街上的店都缺人手，进店接一份零工，先把饭钱挣出来。',
    hint: '山茶咖啡 · 吧台按 E 接零工',
    place: 'camellia_cafe',
    doneProgress: '第一份活到手',
    todoProgress: '0 / 1',
    feedback: '第一份活到手。工钱不多，饭钱够了。',
  },
  met: {
    key: 'met',
    flag: DAY_ONE_FLAGS.met,
    id: 'day1_met',
    title: '跟街上的人说上话，记住他叫什么。',
    detail: '按 E 跟街坊搭句话，听人家怎么称呼自己。',
    hint: '跟任意一位街坊搭话',
    place: 'nanfeng_florist',
    doneProgress: '认识街坊了',
    todoProgress: '0 / 1',
    feedback: '这条街上，有一个人认得你了。',
  },
};

export interface DayOneStatus {
  /** 这份存档走过新游戏流程（旧存档为 false） */
  started: boolean;
  /** 目标链尚未收尾，需要常驻左下任务面板 */
  active: boolean;
  done: boolean;
  completed: Record<DayOneGoalKey, boolean>;
  completedCount: number;
  /** 下一条待完成的目标 */
  next?: DayOneGoalKey;
}

function hasFlag(state: GameState, flag: string): boolean {
  return state.flags.includes(flag);
}

function withFlag(state: GameState, flag: string): GameState {
  if (hasFlag(state, flag)) return state;
  return { ...state, flags: [...state.flags, flag] };
}

export function dayOneStatus(state: GameState): DayOneStatus {
  const started = hasFlag(state, DAY_ONE_FLAGS.started);
  const done = hasFlag(state, DAY_ONE_FLAGS.done);
  const completed: Record<DayOneGoalKey, boolean> = {
    lodging: hasFlag(state, DAY_ONE_FLAGS.lodging),
    job: hasFlag(state, DAY_ONE_FLAGS.job),
    met: hasFlag(state, DAY_ONE_FLAGS.met),
  };
  const completedCount = DAY_ONE_ORDER.filter((k) => completed[k]).length;
  return {
    started,
    active: started && !done,
    done: started && done,
    completed,
    completedCount,
    next: started && !done ? DAY_ONE_ORDER.find((k) => !completed[k]) : undefined,
  };
}

/** 新游戏流程确认后调用：开始第一天目标链。幂等。 */
export function startDayOne(state: GameState): GameState {
  return withFlag(state, DAY_ONE_FLAGS.started);
}

/** 开场旁白已经出现过（进入游戏 1.5 秒后显示一次）。 */
export function markDayOneIntroSeen(state: GameState): GameState {
  return withFlag(state, DAY_ONE_FLAGS.intro);
}

export interface DayOneCompletion {
  state: GameState;
  changed: boolean;
  /** 完成时的一句反馈（changed 为 true 时存在） */
  feedback?: string;
  /** 这是第三条，目标链就此收尾 */
  finished?: boolean;
  key?: DayOneGoalKey;
}

/**
 * 完成某一条第一天目标。
 * - 旧存档（没有 day1_started）不生效，直接原样返回；
 * - 已完成 / 已收尾的不重复触发；
 * - 三条全部完成时追加 day1_done，目标链清空。
 */
export function completeDayOneGoal(state: GameState, key: DayOneGoalKey): DayOneCompletion {
  const status = dayOneStatus(state);
  if (!status.active || status.completed[key]) return { state, changed: false };
  const copy = DAY_ONE_GOALS[key];
  let next = withFlag(state, copy.flag);
  const finished = DAY_ONE_ORDER.every((k) => hasFlag(next, DAY_ONE_GOALS[k].flag));
  if (finished) next = withFlag(next, DAY_ONE_FLAGS.done);
  return { state: next, changed: true, feedback: copy.feedback, finished, key };
}

/** 第一天开场旁白是否还需要显示（新档进街时用一次）。 */
export function shouldShowDayOneIntro(state: GameState): boolean {
  return dayOneStatus(state).active && !hasFlag(state, DAY_ONE_FLAGS.intro);
}

export { DAY_ONE_COPY };

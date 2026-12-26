/**
 * 新游戏开场文案与流程文本池。
 * 纯数据 + 纯函数，不依赖 DOM，便于单元测试直接校验。
 */

export interface OpeningShot {
  /** 内部标识，同时对应 newGameFlow 里的白描画面 */
  id: 'depart' | 'arrive' | 'pockets' | 'florist' | 'cafe' | 'night_stall' | 'liu' | 'landing';
  index: number;
  title: string;
  /** 镜头起点（毫秒，相对开场开始） */
  fromMs: number;
  /** 镜头终点（毫秒） */
  toMs: number;
  /** 画面描述（无障碍标签 / 分镜备注） */
  scene: string;
  /** 旁白（第一人称回望），终幕镜头为空 */
  narration: string;
  /** 旁白淡入时机（毫秒，相对本镜头开始） */
  narrationAtMs: number;
  /** 终幕字幕（仅第 8 镜） */
  caption?: string;
  /** 转场方式：切 / 声效转场 / 渐暗 / 自动进入取名 */
  transition: 'cut' | 'sound' | 'fade' | 'auto';
}

/** 开场 1.5 秒后右下角出现「跳过 ›」 */
export const OPENING_SKIP_DELAY_MS = 1500;
/** 开场总时长：28 秒 */
export const OPENING_TOTAL_MS = 28000;
/** 黑屏 0.5 秒后第一句旁白淡入 */
export const OPENING_FIRST_NARRATION_MS = 500;
/** 终幕字幕：黑屏 0.4 秒后淡入 */
export const OPENING_CAPTION_DELAY_MS = 400;
/** 跳过按钮文案（不完全等于旧引导的「跳过」，避免选择器误命中） */
export const OPENING_SKIP_LABEL = '跳过 ›';

export const OPENING_SHOTS: readonly OpeningShot[] = [
  {
    id: 'depart',
    index: 1,
    title: '出村',
    fromMs: 0,
    toMs: 3000,
    scene: '黑底，出村土路，路灯把少年影子拉长，远处长途车尾灯拐过山口只剩两点红',
    narration: '十八岁那年，我背着包离开了家。',
    narrationAtMs: OPENING_FIRST_NARRATION_MS,
    transition: 'cut',
  },
  {
    id: 'arrive',
    index: 2,
    title: '到站',
    fromMs: 3000,
    toMs: 6000,
    scene: '清晨长途站台，中巴喷尾气开远，站牌「东桥」，少年背包站牌子下脚边旧行李箱，车票特写一闪',
    narration: '到站了。没人来接，也没人催。',
    narrationAtMs: 400,
    transition: 'cut',
  },
  {
    id: 'pockets',
    index: 3,
    title: '口袋',
    fromMs: 6000,
    toMs: 10000,
    scene: '街口翻口袋，几枚硬币几张零钱落手心，风掀衣角，抬头看街，肩膀松了一点',
    narration: '兜里没几个钱，脚下却很宽。',
    narrationAtMs: 1200,
    transition: 'cut',
  },
  {
    id: 'florist',
    index: 4,
    title: '花房',
    fromMs: 10000,
    toMs: 13000,
    scene: '南风花房门口卷帘门升到一半，一桶新到的花搬上台阶，老板直起腰手背擦额头',
    narration: '花房先醒，水珠滚在石板上。',
    narrationAtMs: 1000,
    transition: 'sound',
  },
  {
    id: 'cafe',
    index: 5,
    title: '咖啡',
    fromMs: 13000,
    toMs: 17000,
    scene: '山茶咖啡窗透暖光，有人低头擦吧台，磨豆机轻响，蒸汽升起，玻璃蒙白',
    narration: '咖啡在煮，有人在等今天开张。',
    narrationAtMs: 1200,
    transition: 'sound',
  },
  {
    id: 'night_stall',
    index: 6,
    title: '夜宵摊',
    fromMs: 17000,
    toMs: 21000,
    scene: '入夜路灯下小推车，锅冒白气，摊主把一把串放进油锅，有人蹲马路牙子边吹气边吃',
    narration: '天黑以后，路灯下还有一口热锅。',
    narrationAtMs: 1000,
    transition: 'sound',
  },
  {
    id: 'liu',
    index: 7,
    title: '刘站长',
    fromMs: 21000,
    toMs: 25000,
    scene: '第二天清早站台边值班亭，刘站长端搪瓷缸抬头看钟，瞧见生面孔点头',
    narration: '站台的老刘，认得每个早出晚归的人。',
    narrationAtMs: 1200,
    transition: 'fade',
  },
  {
    id: 'landing',
    index: 8,
    title: '落点',
    fromMs: 25000,
    toMs: 28000,
    scene: '全黑一行白字',
    narration: '',
    narrationAtMs: 0,
    caption: '东桥街不大，日子得自己一天一天过。',
    transition: 'auto',
  },
];

/* ------------------------------ 取名流程 ------------------------------ */

export const NAME_MIN_LENGTH = 2;
export const NAME_MAX_LENGTH = 6;

export const NAME_COPY = {
  prompt: '先给自己起个名字。往后东桥街的人，都这么叫你。',
  placeholder: '两到六个字，叫得顺口就行',
  emptyHint: '名字空着，街坊可没法喊你。',
  shortHint: '两个字以上，叫得顺口就行。',
  longHint: '名字太长，街坊记不住。',
  defaultHint: '拿不定主意，就看看这几个。',
} as const;

export interface DefaultNameOption {
  name: string;
  reason: string;
}

export const DEFAULT_NAMES: readonly DefaultNameOption[] = [
  { name: '陈小满', reason: '小满那天生的，村里长辈爱这么起。' },
  { name: '李冬生', reason: '腊月出生，名字是爷爷随口定的。' },
  { name: '张明亮', reason: '普通姓，普通名，叫起来敞亮。' },
];

export const ORIGIN_COPY = {
  prompt: '挑一个出身。每条路都有人走通，也都不好走。',
  previewHint: '你的起点在这儿。房租、饭钱、工作，都得自己张罗。',
  randomHint: '拿不定主意？让它替你选。',
} as const;

export const TALENT_COPY = {
  prompt: '挑两个长处，再认一个短板。人嘛，总有不擅长的。',
  flawHint: '短板不丢人，知道它在哪儿就行。',
  positiveSection: '两个长处',
  negativeSection: '一个短板',
} as const;

export const CONFIRM_COPY = {
  prompt: '行，就这样。十八岁，从东桥街开始。',
  confirmButton: '就从这儿开始',
  backButton: '再想想',
  randomButton: '替我选一个',
  nextButton: '下一步',
  startOverButton: '重新来',
} as const;

export interface PlayerNameCheck {
  ok: boolean;
  /** 去掉首尾空白、压缩连续空白后的名字 */
  name: string;
  /** 校验失败时的提示语（直接进游戏文本池） */
  error?: string;
}

/** 取名校验：两到六个字；留空 / 太短 / 太长各有对应提示。 */
export function validatePlayerName(raw: string): PlayerNameCheck {
  const name = (raw ?? '').trim().replace(/\s+/g, ' ');
  const length = Array.from(name).length;
  if (length === 0) return { ok: false, name, error: NAME_COPY.emptyHint };
  if (length < NAME_MIN_LENGTH) return { ok: false, name, error: NAME_COPY.shortHint };
  if (length > NAME_MAX_LENGTH) return { ok: false, name, error: NAME_COPY.longHint };
  return { ok: true, name };
}

/** 存档里只保留合法名字；不合法返回 undefined（旧档 / 跳过流程的新档不带名字）。 */
export function normalizePlayerName(raw?: string): string | undefined {
  if (!raw) return undefined;
  const check = validatePlayerName(raw);
  return check.ok ? check.name : undefined;
}

/* ---------------------------- 新手第一天 ---------------------------- */

export const DAY_ONE_COPY = {
  title: '第一天',
  intro: '初来乍到，先把日子安顿下来。',
  outro: '三件事办完了。剩下的日子，自己安排。',
  /** 完成反馈在任务面板顶部停留时长 */
  feedbackMs: 2500,
  /** 第三条完成反馈显示 2 秒后，目标链清空、面板淡出 */
  outroDelayMs: 2000,
  /** 开场旁白在进入游戏 1.5 秒后任务面板展开时出现 */
  introDelayMs: 1500,
  introMs: 4200,
} as const;

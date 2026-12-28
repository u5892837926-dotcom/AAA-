import type { NpcDef } from '../types/game';

/**
 * 街景额外店主注册表（不修改 public/data/npcs.json，保持 27 条核心通讯录不变）。
 * 东桥书局（teacher_he）、青禾商店（partner）、东桥果行（old_hai）复用 npcs.json 已有角色。
 */
export const STREET_EXTRA_SHOPKEEPERS: readonly NpcDef[] = [
  {
    id: 'florist_lin',
    name: '林穗',
    role: '南风花房店主',
    faction: 'civil',
    portraitKey: 'portraits/npcs/dr_li',
    description:
      '原园林设计院绘图员，六年前辞职在东桥街 1 号盘下南风花房。每天清晨五点半去花卉市场挑鲜切花，性子温润但算账细，最怕花束晚送半小时蔫在半路。',
    tags: ['dongqiao_street', 'florist', 'shopkeeper'],
  },
  {
    id: 'bakery_xu',
    name: '许哲',
    role: '日和面包店主',
    faction: 'civil',
    portraitKey: 'portraits/npcs/director_zheng',
    description:
      '早年在酒店西点房做了十二年，嫌流水线冷冻面团没嚼劲，回东桥街 4 号开了日和面包。每天凌晨四点半发老面，话少手稳，和隔壁王婶一早一晚交接路灯。',
    tags: ['dongqiao_street', 'bakery', 'shopkeeper'],
  },
] as const;

export interface ShopkeeperBio {
  npcId: string;
  shopId: string;
  shopName: string;
  name: string;
  age: number;
  bio: string;
  crossoverNpcId: string;
  crossoverSpeaker: string;
  crossoverLine: string;
}

export const SHOPKEEPER_BIOS: Record<string, ShopkeeperBio> = {
  florist_lin: {
    npcId: 'florist_lin',
    shopId: 'nanfeng_florist',
    shopName: '南风花房',
    name: '林穗',
    age: 32,
    bio: '林穗，32 岁，原园林设计院绘图员，六年前辞职在东桥街 1 号盘下南风花房。每天清晨五点半去花卉市场挑鲜切花，门前石板总滚着露水。性子温润但算账细，花泥和水桶永远摆得齐整，最怕花束晚送半小时蔫在半路。',
    crossoverNpcId: 'station_master_liu',
    crossoverSpeaker: '刘站长',
    crossoverLine: '「林穗那间花房我天天路过，急单都先派她家——一束花晚半小时就蔫了，不能砸她招牌。」',
  },
  teacher_he: {
    npcId: 'teacher_he',
    shopId: 'dongqiao_books',
    shopName: '东桥书局',
    name: '何老师',
    age: 54,
    bio: '何老师，54 岁，退休中学语文与财会代课老师，在东桥街 2 号守着东桥书局十二年。店里一半是旧书和教辅，一半是静读角，桌腿垫着旧报纸。说话慢条斯理，总说嘴皮子利索、账算得明白，在这条街上就饿不着。',
    crossoverNpcId: 'auntie_wang',
    crossoverSpeaker: '王婶',
    crossoverLine: '「何老师当年教过我闺女认字，现在守着一屋子旧书——你进修要是手头紧，提我名字他准给你留本旧教材。」',
  },
  bakery_xu: {
    npcId: 'bakery_xu',
    shopId: 'rihe_bakery',
    shopName: '日和面包',
    name: '许哲',
    age: 39,
    bio: '许哲（许师傅），39 岁，早年在酒店西点房做了十二年，嫌流水线冷冻面团没嚼劲，回东桥街 4 号开了日和面包。每天凌晨四点半发老面，六点半第一炉吐司出炉，甜香飘半条街。话少手稳，和隔壁摆夜宵摊的王婶一早一晚交接路灯。',
    crossoverNpcId: 'old_classmate',
    crossoverSpeaker: '大宇',
    crossoverLine: '「许师傅烤的碱水结比连锁店强多了，我吧台每天早上的配餐都从他后厨拿——他嘴硬，其实最怕手艺没人接。」',
  },
  partner: {
    npcId: 'partner',
    shopId: 'qinghe_store',
    shopName: '青禾商店',
    name: '阿凯',
    age: 27,
    bio: '阿凯，27 岁，脑子活、嘴皮子利索，把家里留下来的东桥街 5 号青禾商店改成便利百货加快递驿站。饮料、药包、茶礼样样备齐，手机里存着半条街批发群，总琢磨着“把小卖部做成社区供应链”，账本却经常记乱。',
    crossoverNpcId: 'landlord',
    crossoverSpeaker: '陈姐',
    crossoverLine: '「阿凯这小子脑子活，我三栋楼租客的押金条和快递常放他柜台——就是太爱折腾新货架，你帮他把把关。」',
  },
  old_hai: {
    npcId: 'old_hai',
    shopId: 'dongqiao_fruit',
    shopName: '东桥果行',
    name: '老海',
    age: 51,
    bio: '老海，51 岁，在码头干过二十多年货柜调度，腿脚落了风湿后退回东桥街 6 号开了东桥果行。天不亮就去港口冷链提第一车鲜果，橘子、芒果、柚子码得像集装箱。话少嘴严，秤从不缺斤少两，却总有旧码头熟人半夜打电话找他拼柜。',
    crossoverNpcId: 'district_cop',
    crossoverSpeaker: '老周',
    crossoverLine: '「老海早年跑码头，规矩比谁都懂。果行只要走正经冷链，我从不找他麻烦；可要是有人往果箱底下塞私货，我一眼就看出来。」',
  },
};

export function findExtraShopkeeper(npcId: string): NpcDef | undefined {
  return STREET_EXTRA_SHOPKEEPERS.find((n) => n.id === npcId);
}

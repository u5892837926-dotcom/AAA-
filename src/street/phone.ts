import type { GameState, GameConfigBundle } from '../types/game';
import { formatMoney } from '../engine/formatters';
import { getPhoneContacts, sendContactGift } from '../engine/phoneEngine';
import { hasInventoryItem } from '../engine/inventoryEngine';
import {
  getStreetShopActions,
  executeStreetShopAction,
  getWangArcOverview,
  getLiuArcOverview,
  getChenArcOverview,
  getZhouArcOverview,
  getDayuArcOverview,
  getFloristArcOverview,
  getBooksArcOverview,
  getBakeryArcOverview,
  getStoreArcOverview,
  getFruitArcOverview,
  sendStreetWangGift,
  sendStreetLiuGift,
  sendStreetChenGift,
  sendStreetZhouGift,
  sendStreetDayuGift,
  sendStreetFloristGift,
  sendStreetBooksGift,
  sendStreetBakeryGift,
  sendStreetStoreGift,
  sendStreetFruitGift,
} from '../engine/streetSession';
import { STREET_EXTRA_SHOPKEEPERS } from '../data/shopkeepers';
import { getNpcFavorability, getNpcFavorabilityTier } from '../engine/npcEngine';
import { getNpcCurrentLocation, type PhoneContactEntry } from '../engine/phoneEngine';
import { getTimeOfDayInfo } from '../engine/worldClock';
import type { StreetShopId } from './streetBridge';
import { journal, totals, arcIds, replyToLetter, replies } from '../engine/streetJournal';
import {
  el,
  icon,
  button,
  clockLabel,
  dateLabel,
  signed,
  applySettings,
  type Settings,
} from './controls';

import {catalogue,doorstep} from '../engine/doorstep';
import {getHomeAccessStatus,orderHomeFurniture,ensureHomeState,FURNITURE_CATALOG} from '../engine/homeEngine';
const apps = { bag:'网购', contacts: '联系人', messages: '消息', wallet: '钱包', settings: '设置' };
type App = keyof typeof apps;
export type PhonePage = { app: App | 'lock' | 'home'; id?: string };
interface PhoneHost {
  page: PhonePage;
  settings: Settings;
  root: HTMLElement;
  weather: string;
  go: (page: PhonePage) => void;
  close: () => void;
  act: (res: { ok: boolean; state: GameState; message: string }, label: string) => void;
  onAudioChange?: (settings: Settings) => void;
}
function avatar(name: string, path: string) {
  const img = el('img', 'dq-avatar');
  img.src = './assets/' + path + '.png';
  img.alt = name;
  return img;
}
export function settingsView(body: HTMLElement, h: Pick<PhoneHost, 'root' | 'settings' | 'onAudioChange'>) {
  const s = h.settings;
  const save = (isAudio = false) => {
    applySettings(h.root, s);
    if (isAudio) h.onAudioChange?.(s);
  };
  const muteMap = {
    music: 'musicMuted',
    effects: 'effectsMuted',
    ambient: 'ambientMuted',
  } as const;
  for (const [key, title, min, max, step] of [
    ['music', '音乐', 0, 100, 5],
    ['effects', '音效', 0, 100, 5],
    ['ambient', '环境音', 0, 100, 5],
    ['scale', '界面缩放', 85, 120, 5],
    ['font', '正文字号', 15, 21, 1],
  ] as const) {
    const isAudio = key === 'music' || key === 'effects' || key === 'ambient';
    const label = el('label', 'dq-slider', title),
      input = el('input'),
      value = el('b');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(s[key]);
    const refresh = () => {
      const muted = isAudio && s[muteMap[key]];
      value.textContent = muted ? '静音' : s[key] + (key === 'font' ? ' px' : '%');
    };
    refresh();
    input.oninput = () => {
      s[key] = Number(input.value);
      refresh();
      save(isAudio);
    };
    label.append(input, value);
    body.append(label);
    if (isAudio) {
      const muteKey = muteMap[key];
      const muteRow = el('label', 'dq-switch', `${title}静音`);
      const muteInput = el('input');
      muteInput.type = 'checkbox';
      muteInput.checked = s[muteKey];
      muteInput.onchange = () => {
        s[muteKey] = muteInput.checked;
        refresh();
        save(true);
      };
      muteRow.append(muteInput);
      body.append(muteRow);
    }
  }
  for (const [key, title] of [
    ['pin', '显示装饰密码点（免密）'],
    ['reduced', '简化手机动画'],
    ['notifications', 'HUD 未读提醒'],
    ['preview', '锁屏显示消息内容'],
  ] as const) {
    const row = el('label', 'dq-switch', title),
      input = el('input');
    input.type = 'checkbox';
    input.checked = s[key];
    input.onchange = () => {
      s[key] = input.checked;
      save(false);
    };
    row.append(input);
    body.append(row);
  }
}
export function renderPhone(frame: HTMLElement, s: GameState, c: GameConfigBundle, h: PhoneHost) {
  const { page, go } = h;
  const j = journal(s),
    unread = j.letters.filter((m) => !m.read);
  const baseContacts = getPhoneContacts(s, c);
  const { phase } = getTimeOfDayInfo(s.clockMinutes ?? 510);
  const extraContacts: PhoneContactEntry[] = STREET_EXTRA_SHOPKEEPERS.map((npc) => {
    const favorability = getNpcFavorability(s, npc.id);
    const tier = getNpcFavorabilityTier(favorability);
    return {
      npc,
      favorability,
      favorLabel: tier.label,
      favorColor: tier.color,
      location: getNpcCurrentLocation(npc, c, phase),
      giftedThisTurn: (s.phoneState?.contactGiftTurns[npc.id] ?? -1) === s.turn,
      inquiredThisTurn: (s.phoneState?.contactInquireTurns[npc.id] ?? -1) === s.turn,
    };
  });
  const contacts = [...baseContacts, ...extraContacts];
  const rank = (id: string) => {
    const idx = arcIds.indexOf(id);
    return idx === -1 ? arcIds.length : idx;
  };
  contacts.sort((a, b) => rank(a.npc.id) - rank(b.npc.id));
  const arcs = [
    getWangArcOverview(s, c),
    getLiuArcOverview(s, c),
    getChenArcOverview(s, c),
    getZhouArcOverview(s, c),
    getDayuArcOverview(s, c),
    getFloristArcOverview(s, c),
    getBooksArcOverview(s, c),
    getBakeryArcOverview(s, c),
    getStoreArcOverview(s, c),
    getFruitArcOverview(s, c),
  ];
  const giftSenders: Record<string, typeof sendStreetWangGift> = {
    auntie_wang: sendStreetWangGift,
    station_master_liu: sendStreetLiuGift,
    landlord: sendStreetChenGift,
    district_cop: sendStreetZhouGift,
    old_classmate: sendStreetDayuGift,
    florist_lin: sendStreetFloristGift,
    teacher_he: sendStreetBooksGift,
    bakery_xu: sendStreetBakeryGift,
    partner: sendStreetStoreGift,
    old_hai: sendStreetFruitGift,
  };
  const arcShopMeta: Record<string, { place: StreetShopId; branchPrefix: string }> = {
    auntie_wang: { place: 'rihe_bakery', branchPrefix: 'wang_branch_' },
    station_master_liu: { place: 'nanfeng_florist', branchPrefix: 'liu_branch_' },
    landlord: { place: 'qinghe_store', branchPrefix: 'chen_branch_' },
    district_cop: { place: 'camellia_cafe', branchPrefix: 'zhou_branch_' },
    old_classmate: { place: 'camellia_cafe', branchPrefix: 'dayu_branch_' },
    florist_lin: { place: 'nanfeng_florist', branchPrefix: 'lin_branch_' },
    teacher_he: { place: 'dongqiao_books', branchPrefix: 'he_branch_' },
    bakery_xu: { place: 'rihe_bakery', branchPrefix: 'xu_branch_' },
    partner: { place: 'qinghe_store', branchPrefix: 'kai_branch_' },
    old_hai: { place: 'dongqiao_fruit', branchPrefix: 'hai_branch_' },
  };
  const selected = contacts.find((n) => n.npc.id === page.id);
  const arc = arcs.find((a) => a.npcId === page.id);
  const lock = page.app === 'lock' || page.app === 'home';
  const status = el('div', 'dq-status');
  const close = button('dq-icon', '', h.close);
  close.title = '关闭手机 (Esc)';
  close.append(icon('close'));
  status.append(
    el('b', '', clockLabel(s.clockMinutes)),
    el('span', 'dq-speaker'),
    el('span', 'dq-reception', '▂▄▆  ▰'),
    close,
  );
  const body = el('div', 'dq-scroll dq-screen');
  frame.append(status);
  if (!lock) {
    const head = el('div', 'dq-phone-head');
    const back = button('dq-icon', '', () => go({ app: page.id ? page.app : 'home' }));
    back.title = '返回';
    back.append(icon('back'));
    const title = selected?.npc.name ?? apps[page.app as App];
    head.append(
      back,
      el('h2', '', title),
      el('small', '', page.app === 'contacts' && !page.id ? contacts.length + ' 人' : '东桥街'),
    );
    frame.append(head);
  }
  frame.append(body);
  const messageLink = (id: string) => () => go({ app: 'messages', id });
  if (lock) {
    body.classList.add('dq-lock');
    body.append(
      el('p', '', dateLabel(s.turn) + '　' + h.weather),
      el('strong', '', clockLabel(s.clockMinutes)),
    );
    if (h.settings.pin && page.app === 'lock')
      body.append(button('dq-cosmetic', '●  ●  ●  ●　轻触解锁', () => go({ app: 'home' })));
    const note = button('dq-lock-notice', '', () => go({ app: 'messages' }));
    note.append(
      icon('messages'),
      el('b', '', unread.length ? '未读通知 · ' + unread.length : '暂无未读通知'),
    );
    if (unread.length && h.settings.preview) note.append(el('span', '', unread[0].text));
    body.append(note, el('span', 'dq-unlock', '轻触应用打开'));
  } else if (page.app === 'settings') settingsView(body, h);
  else if(page.app==='bag'){
    const ready=getHomeAccessStatus(s).allowed;
    const parcels=s.doorstepParcels??[];
    body.append(el('p','dq-quote', ready ? '送至三号楼 · 出租屋待领 '+parcels.length+' 件' : '先去二号楼找陈姐确认租约'));
    for(const [title,ids] of Object.entries(catalogue)){
      body.append(el('h3','dq-section',title));
      for(const id of ids){
        const item=c.items.find(i=>i.id===id);
        if(!item) continue;
        const count=parcels.filter(x=>x===id).length;
        body.append(button('dq-action-btn',item.name+'　¥'+item.price+(count?'　已送 '+count:'　下单'),
          ()=>h.act(doorstep(s,c,id),'网购 · '+item.name),!ready||s.cash<item.price));
      }
    }
    body.append(el('h3','dq-section','家具'));
    const home=ensureHomeState(s);
    for(const key of ['bed','desk','appliance'] as const){
      const spec=FURNITURE_CATALOG[key][home[(key+'Level') as 'bedLevel'|'deskLevel'|'applianceLevel']];
      if(!spec) continue;
      const delivered=home.deliveries?.includes(key);
      body.append(button('dq-action-btn',spec.name+(delivered?'　待摆放':'　¥'+spec.cost),
        ()=>h.act(orderHomeFurniture(s,key),'网购 · '+spec.name),!ready||delivered||s.cash<spec.cost));
    }
  }
  else if (page.app === 'wallet') {
    const records = j.entries.filter((r) => r.turn === s.turn),
      v = totals(records);
    const card = el('div', 'dq-balance');
    card.append(
      el('small', '', '可用现金'),
      el('strong', '', formatMoney(s.cash)),
      el('span', '', '当前债务　' + formatMoney(s.debt)),
    );
    body.append(card, el('h3', '', '本季收支'));
    for (const [name, n] of [
      ['收入', v.income],
      ['支出', v.expense],
      ['累计分红与抽成', totals(j.entries).dividend],
    ] as const) {
      const row = el('div', 'dq-line', name);
      row.append(el('b', '', formatMoney(n)));
      body.append(row);
    }
    body.append(el('h3', '', '收支明细'));
    if (!j.entries.length) body.append(el('p', '', '从本次记账起，现金变化会显示在这里。'));
    for (const r of j.entries) {
      const row = el('div', 'dq-line');
      row.append(
        el('span', '', '第 ' + r.turn + ' 季 · ' + r.label),
        el('b', r.amount < 0 ? 'loss' : 'gain', signed(r.amount)),
      );
      body.append(row);
    }
    const bag = el('details', 'dq-memo');
    bag.append(el('summary', '', '随身包 · ' + (s.inventoryState?.items.length ?? 0) + ' 类'));
    for (const slot of s.inventoryState?.items ?? [])
      bag.append(
        el(
          'p',
          '',
          (c.items.find((i) => i.id === slot.itemId)?.name ?? slot.itemId) + ' × ' + slot.quantity,
        ),
      );
    body.append(bag);
  } else if (page.app === 'contacts' && !selected) {
    contacts.forEach(({ npc, favorability, favorLabel }, i) => {
      const a = arcs.find((a) => a.npcId === npc.id);
      if (i === 0 || i === 3)
        body.append(el('div', 'dq-section', i === 0 ? '街坊与熟人' : '城市通讯录'));
      const row = button('dq-contact', '', () => go({ app: 'contacts', id: npc.id }));
      const info = el('span');
      info.append(el('strong', '', npc.name), el('small', '', a?.npcStatusLabel ?? npc.role));
      row.append(
        avatar(npc.name, npc.portraitKey),
        info,
        el('span', 'dq-favor', favorLabel + ' · ' + favorability),
      );
      body.append(row);
    });
  } else if (page.app === 'contacts' && selected) {
    const { npc, favorability, favorLabel, giftedThisTurn } = selected;
    const profile = el('div', 'dq-profile');
    profile.append(
      avatar(npc.name, npc.portraitKey),
      el('b', '', npc.role),
      el('span', 'dq-favor', favorLabel + ' · ' + favorability),
    );
    const bio = el('details', 'dq-memo');
    bio.append(el('summary', '', '人物简介'), el('p', '', npc.description));
    body.append(profile, bio);
    if (arc)
      body.append(
        el('h3', '', arc.stageLabel),
        el(
          'p',
          '',
          arc.stage === 'acquainted'
            ? '打工 ' +
                arc.workShiftsCount +
                '/' +
                arc.requiredShifts +
                '　好感 ' +
                arc.favorability +
                '/' +
                arc.requiredFavor
            : arc.unlockHint.replace('下方或', '消息中或'),
        ),
        el('small', '', arc.activeEffects.join(' · ') || '暂未获得关系加成'),
      );
    const notes = arc?.memoryNotes ?? [];
    const memory = el('details', 'dq-memo dq-long-memory');
    const excerpt = notes[0]
      ?.replace(/^第\s*\d+\s*季[：:]/, '')
      .replace(/[，。·（](?:好感|累计|结款|收入|本季|现金|[+¥]).*$/, '');
    memory.append(el('summary', '', '长期记忆 · ' + (excerpt || '还没有共同经历')));
    for (const n of notes) memory.append(el('p', '', n));
    body.append(memory);
    if ((arc?.stage === 'unmet' && arc.npcId !== 'old_classmate') || arc?.blocked) return appendTabs();
    if (arc || j.letters.some((m) => m.from === npc.id))
      body.append(
        button(
          'dq-cta',
          arc?.stage === 'opportunity_ready' ? '查看邀约并回复' : '查看消息',
          messageLink(npc.id),
        ),
      );
    const tea = hasInventoryItem(s, 'tea_gift_box');
    if (!arc || arc.stage === 'acquainted' || (arc.npcId === 'old_classmate' && arc.stage === 'unmet'))
      body.append(
        button(
          'dq-outline',
          giftedThisTurn ? '本季已送礼' : tea ? '送出茶叶礼盒' : '发 ¥300 红包',
          () => {
            const sendGift = arc ? giftSenders[arc.npcId] : undefined;
            const res = sendGift
              ? sendGift(s, c)
              : sendContactGift(s, c, npc.id, tea ? 'tea_gift_box' : 'redpacket');
            h.act(res, '问候' + npc.name);
          },
          giftedThisTurn || (!tea && s.cash < 300),
        ),
      );
  } else if (!selected) {
    body.append(el('div', 'dq-section', '通知中心 · ' + unread.length + ' 未读'));
    const threads = new Set(j.letters.map((m) => m.from));
    for (const a of arcs) if (a.stage === 'opportunity_ready') threads.add(a.npcId);
    if (!threads.size)
      body.append(
        el('h3', '', '街上还很安静'),
        el('p', '', '去咖啡馆帮个忙，结识的街坊会主动给你发消息。'),
      );
    for (const id of threads) {
      const npc = c.npcs.find((n) => n.id === id) ?? STREET_EXTRA_SHOPKEEPERS.find((n) => n.id === id);
      if (!npc) continue;
      const list = j.letters.filter((m) => m.from === id);
      const count = list.filter((m) => !m.read).length;
      const row = button('dq-contact dq-thread', '', messageLink(id)),
        text = el('span');
      text.append(
        el('strong', '', npc.name),
        el('small', '', list[0]?.reply ?? list[0]?.text ?? '待回复的邀约'),
      );
      row.append(
        avatar(npc.name, npc.portraitKey),
        text,
        el('b', count ? 'dq-count' : '', count ? String(count) : '›'),
      );
      body.append(row);
    }
  } else {
    const id = selected.npc.id;
    const letters = j.letters.filter((m) => m.from === id);
    const latest = letters[0];
    for (const m of letters.slice().reverse()) {
      body.append(el('small', '', dateLabel(m.turn)), el('p', 'dq-bubble', m.text));
      if (m.reply) body.append(el('p', 'dq-bubble mine', m.reply));
    }
    if (arc?.stage === 'opportunity_ready') {
      const meta = arcShopMeta[arc.npcId] ?? { place: 'camellia_cafe' as StreetShopId, branchPrefix: '_branch_' };
      body.append(el('h3', '', '回复邀约'), el('small', '', '以下选择会改变长期关系，决定后不可撤回。'));
      for (const a of getStreetShopActions(s, c, meta.place).filter((a) =>
        a.id.startsWith(meta.branchPrefix),
      )) {
        const label = a.label.replace(/^【.*?】/, '');
        const option = button(
          'dq-choice',
          label,
          () => h.act(executeStreetShopAction(s, c, meta.place, a.id), label),
          a.disabled,
        );
        option.append(el('small', '', (a.costTag ?? '') + ' · ' + a.detail));
        body.append(option);
      }
    } else if (latest && !latest.reply && !latest.invitation && !arc?.blocked) {
      for (const [tone, label] of [
        ['positive', '正向'],
        ['negative', '负向'],
        ['absurd', '抽象'],
      ] as const)
        body.append(
          button('dq-choice', label + '　' + replies[tone], () =>
            h.act({ ok: true, state: replyToLetter(s, id, tone), message: '已回复' }, '回复消息'),
          ),
        );
    }
    requestAnimationFrame(() => (body.scrollTop = body.scrollHeight));
  }
  appendTabs();
  function appendTabs() {
    const tabs = el('div', 'dq-apps');
    for (const key of Object.keys(apps) as App[]) {
      const tab = button('dq-app ' + key + (key === page.app ? ' selected' : ''), '', () =>
        go({ app: key }),
      );
      tab.append(icon(key), el('span', '', apps[key]));
      if (key === 'messages' && unread.length) tab.append(el('b', 'dq-count', String(unread.length)));
      tabs.append(tab);
    }
    const home = button('dq-home', '', () => go({ app: 'home' }));
    home.title = '返回手机首页';
    home.setAttribute('aria-label', '返回手机首页');
    frame.append(tabs, home);
  }
}

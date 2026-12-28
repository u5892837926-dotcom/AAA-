import type { GameConfigBundle, GameState } from '../types/game';
import { catalogue, doorstep } from '../engine/doorstep';
import {
  ensureHomeState,
  FURNITURE_CATALOG,
  getHomeAccessStatus,
  orderHomeFurniture,
} from '../engine/homeEngine';
import { el, button } from './controls';
import './phoneShop.css';

export const SHOP_PRODUCT_IMAGES: Record<string, string> = {
  grocery_pack: './assets/shop/grocery_pack.png',
  soy_sauce: './assets/shop/soy_sauce.png',
  coffee: './assets/shop/coffee.png',
  cap_mask: './assets/shop/cap_mask.png',
  running_shoes: './assets/shop/running_shoes.png',
  tea_gift_box: './assets/shop/tea_gift_box.png',
  walkie_talkie: './assets/shop/walkie_talkie.png',
  pos_machine: './assets/shop/pos_machine.png',
  camera: './assets/shop/camera.png',
  laptop: './assets/shop/laptop.png',
  bed_2: './assets/shop/bed_2.png',
  bed_3: './assets/shop/bed_3.png',
  desk_2: './assets/shop/desk_2.png',
  desk_3: './assets/shop/desk_3.png',
  appliance_2: './assets/shop/appliance_2.png',
  appliance_3: './assets/shop/appliance_3.png',
};

const SHORT_NOTES: Record<string, string> = {
  grocery_pack: '出租屋做饭省钱食材',
  soy_sauce: '家常调味 · 街坊常借',
  coffee: '精力 +1 · 压力 -4',
  cap_mask: '伪装 +1 · 热度 -2',
  running_shoes: '体力 +10 · 效率 +5%',
  tea_gift_box: '体面伴手礼 · 好感加成',
  walkie_talkie: '格斗 +1 · 伪装 +1',
  pos_machine: '财务 +1 · 移动收款',
  camera: '营销 +1 · 营收 +5%',
  laptop: '编程 +1 · 营收 +8%',
};

interface ShopHost {
  act: (res: { ok: boolean; state: GameState; message: string }, label: string) => void;
}

function productCard(opts: {
  imageKey: string;
  name: string;
  price: number;
  note: string;
  badge?: string;
  btnLabel: string;
  disabled: boolean;
  onClick: () => void;
}) {
  const card = el('div', 'dq-shop-card');
  const thumb = el('img', 'dq-shop-thumb');
  thumb.src = SHOP_PRODUCT_IMAGES[opts.imageKey] ?? '';
  thumb.alt = opts.name;
  thumb.width = 58;
  thumb.height = 58;
  thumb.loading = 'eager';

  const info = el('div', 'dq-shop-info');
  info.append(el('div', 'dq-shop-name', opts.name));
  const meta = el('div', 'dq-shop-meta');
  meta.append(el('span', 'dq-shop-price', '¥' + opts.price.toLocaleString('zh-CN')));
  if (opts.badge) meta.append(el('span', 'dq-shop-badge', opts.badge));
  info.append(meta, el('div', 'dq-shop-note', opts.note));

  const buy = button('dq-shop-buy', opts.btnLabel, opts.onClick, opts.disabled);
  card.append(thumb, info, buy);
  return card;
}

export function renderPhoneShop(
  body: HTMLElement,
  s: GameState,
  c: GameConfigBundle,
  h: ShopHost,
) {
  const ready = getHomeAccessStatus(s).allowed;
  const parcels = s.doorstepParcels ?? [];
  body.append(
    el(
      'p',
      'dq-shop-banner',
      ready
        ? `配送至三号楼 · 门口待领 ${parcels.length} 件（可用 ¥${s.cash.toLocaleString('zh-CN')}）`
        : '先去二号楼找陈姐确认租约后可下单',
    ),
  );

  for (const [title, ids] of Object.entries(catalogue)) {
    body.append(el('h3', 'dq-section', title));
    const list = el('div', 'dq-shop-list');
    for (const id of ids) {
      const item = c.items.find((i) => i.id === id);
      if (!item) continue;
      const count = parcels.filter((x) => x === id).length;
      const affordable = s.cash >= item.price;
      list.append(
        productCard({
          imageKey: id,
          name: item.name,
          price: item.price,
          note: SHORT_NOTES[id] ?? item.description,
          badge: count > 0 ? `已送 ${count}` : undefined,
          btnLabel: !ready ? '未租房' : !affordable ? '余额不足' : '下单',
          disabled: !ready || !affordable,
          onClick: () => h.act(doorstep(s, c, id), '网购 · ' + item.name),
        }),
      );
    }
    body.append(list);
  }

  body.append(el('h3', 'dq-section', '出租屋家具'));
  const home = ensureHomeState(s);
  const furnList = el('div', 'dq-shop-list');
  for (const key of ['bed', 'desk', 'appliance'] as const) {
    const level = home[(key + 'Level') as 'bedLevel' | 'deskLevel' | 'applianceLevel'];
    const spec = FURNITURE_CATALOG[key][level];
    if (!spec) continue;
    const delivered = Boolean(home.deliveries?.includes(key));
    const affordable = s.cash >= spec.cost;
    furnList.append(
      productCard({
        imageKey: `${key}_${spec.tier}`,
        name: spec.name,
        price: spec.cost,
        note: `Lv.${spec.tier} · ${spec.bonusText}`,
        badge: delivered ? '待摆放' : undefined,
        btnLabel: delivered ? '待摆放' : !ready ? '未租房' : !affordable ? '余额不足' : '下单',
        disabled: !ready || delivered || !affordable,
        onClick: () => h.act(orderHomeFurniture(s, key), '网购 · ' + spec.name),
      }),
    );
  }
  body.append(furnList);
}

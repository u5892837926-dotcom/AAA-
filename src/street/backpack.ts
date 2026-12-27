import { getInventoryCapacity, getInventoryState } from '../engine/inventoryEngine';
import { streetPackOffer } from '../engine/streetSession';
import { formatMoney } from '../engine/formatters';
import type { GameState, GameConfigBundle } from '../types/game';
import { el, button, icon } from './controls';
import './backpack.css';

// Pixel silhouettes on a common 24-unit grid. Each row is a shaded layer.
const art: Record<string, string[]> = {
  cash_wallet: [
    '#783a32 M2 5H21V20H2Z',
    '#f1bb68 M4 4H19V6H4Z',
    '#ce7546 M3 8H21V18H3Z',
    '#713333 M14 11H22V16H14Z',
    '#ffe495 M16 12H19V14H16Z',
  ],
  phone: [
    '#627689 M6 2H18V22H6Z',
    '#242735 M7 3H17V21H7Z',
    '#429aab M8 5H16V18H8Z',
    '#8eecde M8 5H16L8 14Z',
    '#f9dc9f M11 19H13V20H11Z',
  ],
  card: [
    '#916032 M2 6H22V19H2Z',
    '#edbd5b M2 5H22V17H2Z',
    '#ffdf91 M2 5H14L6 17H2Z',
    '#885022 M5 9H9V12H5ZM5 14H15V15H5Z',
    '#bf542b M16 8H20V11H16Z',
  ],
  energy_drink: [
    '#882c29 M7 4H17V21H7Z',
    '#e95333 M8 5H16V19H8Z',
    '#ff9551 M8 5H10V18H8Z',
    '#f8d568 M12 6H15L12 11H15L10 18L11 13H9Z',
    '#f5e6ba M7 3H17V5H7ZM7 19H17V20H7Z',
  ],
  medicine: [
    '#644236 M9 4H15V8H9Z',
    '#e1be93 M3 8H21V20H3Z',
    '#fff0cd M3 7H21V17H3Z',
    '#d94c38 M11 8H14V11H17V14H14V17H11V14H8V11H11Z',
  ],
  key: ['#ffc259 M3 6H12V9H21V14H19V12H17V14H15V12H12V16H3Z', '#6e453a M5 8H9V13H5Z'],
  gift: [
    '#8d3731 M4 10H20V21H4Z',
    '#da5641 M4 9H20V19H4Z',
    '#ff9660 M3 7H21V11H3Z',
    '#ffe299 M10 6H14V21H10ZM6 4H10V7H6ZM14 4H18V7H14Z',
  ],
  bag: [
    '#b56b3c M5 7H19V21H5ZM8 4H16V9H8Z',
    '#fcca7c M6 8H18V12H6ZM7 14H17V19H7Z',
    '#634135 M11 11H13V14H11Z',
  ],
};
function itemImage(id: string, category?: string) {
  const key = art[id]
    ? id
    : /phone|laptop|camera/.test(id)
      ? 'phone'
      : /card|license|fake_id/.test(id)
        ? 'card'
        : /key|pick/.test(id)
          ? 'key'
          : /medicine|cure/.test(id)
            ? 'medicine'
            : category === 'gift'
              ? 'gift'
              : category === 'consumable'
                ? 'energy_drink'
                : 'bag';
  const img = el('img');
  const paths = art[key]
    .map((layer) => '<path fill="' + layer.slice(0, 7) + '" d="' + layer.slice(8) + '"/>')
    .join('');
  img.src =
    'data:image/svg+xml,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" shape-rendering="crispEdges">' +
        paths +
        '</svg>',
    );
  img.alt = '';
  return img;
}
export function backpack(
  panel: HTMLElement,
  state: GameState,
  config: GameConfigBundle,
  close: () => void,
  use: (id: string, name: string) => void,
) {
  const slots = getInventoryState(state).items;
  const capacity = getInventoryCapacity(state, config);
  const offer = streetPackOffer(state, config);
  const head = el('header');
  head.append(
    icon('bag'),
    el('h2', '', '随身背包'),
    el('b', '', slots.length + ' / ' + capacity + ' 格'),
    button('dq-outline', '关闭　Esc', close),
  );
  const body = el('div', 'pack-body');
  const grid = el('div', 'pack-grid');
  const info = el('article');
  info.append(
    icon('bag'),
    el('h3', '', '点击图标查看详情'),
    el(
      'p',
      '',
      offer ? '青禾商店可扩容 ' + offer.size + ' 格　' + formatMoney(offer.price) : '背包已达最高等级',
    ),
  );
  for (let i = 0; i < Math.max(capacity, slots.length); i++) {
    const slot = slots[i];
    if (!slot) {
      grid.append(el('div', 'pack-slot empty'));
      continue;
    }
    const def = config.items.find((item) => item.id === slot.itemId);
    const name = def?.name ?? slot.itemId;
    const image = itemImage(slot.itemId, def?.category);
    const cell = button('pack-slot', '', () => {
      grid.querySelector('.chosen')?.classList.remove('chosen');
      cell.classList.add('chosen');
      info.replaceChildren(
        image.cloneNode(),
        el('h2', '', name),
        el('small', '', '数量　' + slot.quantity + ' / ' + (def?.maxStack ?? 1)),
        el('p', '', def?.description),
      );
      const usable =
        def?.category === 'consumable' ||
        def?.effects?.stressDelta ||
        def?.effects?.staminaDelta ||
        def?.effects?.energyDelta;
      info.append(
        usable
          ? button('dq-cta', '使用', () => {
              use(slot.itemId, name);
              if (!panel.closest('.reduce')) panel.animate([{scale:'.98',opacity:.7},{scale:'1',opacity:1}],300);
            })
          : el('strong', '', def?.category === 'gift' ? '在人物互动中赠送' : '随身携带 · 不可直接使用'),
      );
    });
    cell.dataset.tier = (def?.price ?? 0) >= 2000 ? 'gold' : (def?.price ?? 0) >= 500 ? 'jade' : 'plain';
    cell.draggable = true;
    image.draggable = false;
    cell.ondragstart = e => {
      e.dataTransfer?.setData('text/plain',slot.itemId);
      cell.classList.add('dragging');
    };
    cell.ondragend = () => cell.classList.remove('dragging');
    cell.dataset.item = slot.itemId;
    cell.setAttribute('aria-label', name + ' × ' + slot.quantity);
    cell.append(image, el('span', '', name), el('b', '', '×' + slot.quantity));
    grid.append(cell);
  }
  grid.ondragover = e => e.preventDefault();
  grid.ondrop = e => {
    e.preventDefault();
    const from = grid.querySelector('.dragging');
    const to = (e.target as Element).closest('.pack-slot');
    if (!from || !to || from === to) return;
    const marker = document.createComment('slot');
    to.replaceWith(marker);
    from.replaceWith(to);
    marker.replaceWith(from);
    (from as HTMLElement).click();
  };
  body.append(grid, info);
  panel.append(head, body);
}

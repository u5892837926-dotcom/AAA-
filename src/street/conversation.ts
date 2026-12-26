import type { GameState, GameConfigBundle } from '../types/game';
import { getPhoneContacts } from '../engine/phoneEngine';
import { DONGQIAO_SHOP_PROFILES } from '../engine/streetSession';
import { button, el } from './controls';
import { shops, lines } from './sideState';
import type { StreetShopId } from './streetBridge';
import './conversation.css';

export function conversation(
  state: GameState,
  config: GameConfigBundle,
  id: StreetShopId,
  index: number,
  history?: string[],
) {
  const actor = ['station_master_liu', 'teacher_he', 'old_classmate', 'auntie_wang', 'street_customer'][
    shops.findIndex((s) => s.id === id)
  ];
  const contact = getPhoneContacts(state, config).find((c) => c.npc.id === actor)!;
  const name = actor === 'street_customer' ? '顾客' : contact.npc.name;
  const section = el('section', 'speaker');
  const portrait = el('img');
  portrait.src = './assets/' + contact.npc.portraitKey + '.png';
  portrait.alt = name;
  const identity = el('div');
  identity.append(
    el('strong', '', name),
    el('span', '', contact.favorLabel + '  ·  ' + contact.favorability),
  );
  const words = lines(DONGQIAO_SHOP_PROFILES[id].keeperNote);
  const speech = el('p');
  speech.setAttribute('aria-live', 'polite');
  const next = button('dq-outline', '', () => {
    index = (index + 1) % words.length;
    show();
  });
  function show() {
    speech.textContent = words[index] + (index === words.length - 1 ? '。' : '，');
    next.textContent =
      index +
      1 +
      ' / ' +
      words.length +
      '　' +
      (index === words.length - 1 ? '重听' : '下一句') +
      '　空格 ▸';
    const line = name + '　' + speech.textContent;
    if (history && history[0] !== line) {
      history.unshift(line);
      history.splice(80);
    }
  }
  show();
  section.append(portrait, identity, speech, next);
  return { section, position: () => index };
}

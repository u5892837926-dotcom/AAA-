import type { GameState, GameConfigBundle } from '../types/game';
import { getPhoneContacts } from '../engine/phoneEngine';
import { DONGQIAO_SHOP_PROFILES } from '../engine/streetSession';
import { button, el } from './controls';
import { lines } from './sideState';
import { STREET_SHOP_CENTERS, type StreetShopId } from './streetBridge';
import './conversation.css';

export function conversation(
  state: GameState,
  config: GameConfigBundle,
  id: StreetShopId,
  index: number,
  history?: string[],
) {
  const { actor, keeper: name } = STREET_SHOP_CENTERS.find((shop) => shop.id === id)!;
  const contact = getPhoneContacts(state, config).find((c) => c.npc.id === actor)!;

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
  let timer = 0, sentence = '';
  const next = button('dq-outline', '', () => {
    if (speech.textContent !== sentence) {
      clearInterval(timer);
      speech.textContent = sentence;
      return;
    }
    index = (index + 1) % words.length;
    show();
  });
  function show() {
    sentence = words[index] + (index === words.length - 1 ? '。' : '，');
    next.textContent =
      index +
      1 +
      ' / ' +
      words.length +
      '　' +
      (index === words.length - 1 ? '重听' : '下一句') +
      '　空格';
    const line = name + '　' + sentence;
    speech.textContent = sentence;
    if (!document.querySelector('#street-ui.reduce')) {
      let i = 1;
      speech.textContent = sentence.slice(0,i);
      timer = window.setInterval(() => {
        if (!speech.isConnected || ++i >= sentence.length) clearInterval(timer);
        speech.textContent = sentence.slice(0,i);
      }, 32);
    }
    if (history && history[0] !== line) {
      history.unshift(line);
      history.splice(80);
    }
  }
  show();
  section.append(portrait, identity, speech, next);
  return { section, position: () => index };
}

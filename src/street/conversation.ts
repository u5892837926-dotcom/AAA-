import {portraitAsset} from './paperPortrait';
import type { GameState, GameConfigBundle } from '../types/game';
import { getPhoneContacts } from '../engine/phoneEngine';
import { dayuReturn, DONGQIAO_SHOP_PROFILES } from '../engine/streetSession';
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
  portrait.src = portraitAsset(contact.npc.portraitKey);
  portrait.alt = name;
  const identity = el('div');
  identity.append(
    el('strong', '', name),
    el('span', '', contact.favorLabel + '  ·  ' + contact.favorability),
  );
  const dayu = id === 'camellia_cafe' ? state.dayuShift?.status : undefined;
  const visit = dayu && dayuReturn(state);
  const past = dayu && dayu !== 'offered' && state.turn > state.dayuShift!.turn;
  const words = visit ? (visit.ready ? [visit.words, '这季都能来，忙的话先去忙。'] :
    ['咱俩最近有点生分了。', '这回先坐下来聊聊吧。']) :
    past ? (dayu === 'order' ? ['楼上还在用你那套杯签。', '忙起来也没人拿错了。'] :
      ['还记得那半袋豆子吗？', '今天这杯回甘慢，你再尝一口。']) : dayu ? {
    offered: ['刚才那排杯子码得真齐！', '楼上订了二十杯。你想接单，还是跟我学手冲？'],
    order: ['二十杯，一杯没洒。加班费跟工钱一块儿转了！', '今天辛苦了，坐会儿再走吧。'],
    lesson: ['这杯你自己冲的，尝尝看。', '下次水别太烫，豆子的甜味就出来了。'],
  }[dayu] : lines(DONGQIAO_SHOP_PROFILES[id].keeperNote);
  if (dayu) index = 0;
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
    sentence = dayu ? words[index] : words[index] + (index === words.length - 1 ? '。' : '，');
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

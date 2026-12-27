import { describe, expect, it } from 'vitest';
import { calendarPage, chapterSequence, endingLines } from './chapters';
import type { GameState } from '../types/game';

const base = {
  phase: 'summary' as GameState['phase'], turn: 4, maxTurns: 168, endingId: null, currentEventId: null,
};
describe('chapter transitions', () => {
  it('wraps winter to the next birthday', () => {
    expect(calendarPage(base)).toEqual({age:18,quarter:4,season:'冬'});
    expect(calendarPage({...base,turn:5})).toEqual({age:19,quarter:1,season:'春'});
  });
  it('never shows an extra season on retirement or midgame ending', () => {
    for (const turn of [4,169])
      expect(chapterSequence(base,{...base,turn,phase:'ended'})).toEqual(['ending']);
  });
  it('plays the name card after a combined quarter and event, without repeating on a render', () => {
    const event = {...base,turn:5,phase:'event' as const,currentEventId:'first'};
    expect(chapterSequence(base,event)).toEqual(['season','event']);
    expect(chapterSequence(event,{...event})).toEqual([]);
    expect(chapterSequence(event,{...event,currentEventId:'second'})).toEqual(['event']);
  });
  it('separates the last sentence and retains punctuation', () => {
    expect(endingLines({subtitle:'路口',epilogue:'灯亮了。回家吗？回家。'})).toEqual({
      sentences:['路口','灯亮了。','回家吗？'],last:'回家。',
    });
  });
  it('does not repeat a one-line ending', () => {
    expect(endingLines({subtitle:'晚安',epilogue:''})).toEqual({sentences:[],last:'晚安'});
  });
});

import { describe, expect, it } from 'vitest';
import { OPENING_SHOTS } from './introStory';
import { openingArt } from './openingArt';

describe('opening artwork', () => {
  it('has a different static vector plate for every narrated shot', () => {
    const frames = OPENING_SHOTS.filter(s => s.narration).map(s => openingArt(s.id));
    expect(new Set(frames).size).toBe(7);
    for (const frame of frames) {
      expect(frame).toContain('viewBox="0 0 900 440"');
      expect(frame).not.toMatch(/NaN|undefined|<image|<script/);
    }
  });

  it('leaves the closing caption on black', () => {
    expect(openingArt('landing')).toBe('');
  });
});

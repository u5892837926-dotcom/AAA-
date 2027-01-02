import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { portraitAsset, retryPortrait } from './paperPortrait';

it('wraps each NPC original once and keeps the right identity stamp', () => {
  const people: { portraitKey: string; name: string }[] =
    JSON.parse(readFileSync('public/data/npcs.json', 'utf8'));
  const urls = people.map(n => portraitAsset(n.portraitKey));
  expect(new Set(urls).size).toBe(27);
  expect(urls.length).toBe(readdirSync('public/assets/portraits/paper').length);
  people.forEach(({ portraitKey, name }, i) => {
    const svg = readFileSync('public/' + urls[i], 'utf8');
    const png = readFileSync('public/assets/' + portraitKey + '.png');
    expect(svg).toContain('data:image/png;base64,' + png.toString('base64'));
    expect(svg).toContain('>' + name[0] + '</text>');
  });
});

it('preserves unrelated art and falls back from a failed card only once', () => {
  expect(portraitAsset('portraits/protagonist/tycoon')).toBe('./assets/portraits/protagonist/tycoon.png');
  const key = 'portraits/npcs/landlord';
  const img = { src: portraitAsset(key), getAttribute: () => img.src } as HTMLImageElement;
  expect(retryPortrait(img, key)).toBe(true);
  expect(img.src).toBe('./assets/portraits/npcs/landlord.png');
  expect(retryPortrait(img, key)).toBe(false);
});

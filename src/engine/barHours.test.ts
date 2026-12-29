import { expect, it } from 'vitest';
import { getLocationOpenStatus } from './worldClock';
import type { LocationDef } from '../types/game';

const bar = { id: 'bar', name: '夜市霓虹酒吧' } as LocationDef;
it.each([
  [17 * 60 + 59, false],
  [18 * 60, true],
  [23 * 60 + 59, true],
  [0, true],
  [119, true],
  [120, false],
  [1440 + 120, false],
] as const)('bar hours at minute %i', (minute, expected) => {
  const status = getLocationOpenStatus(bar, minute);
  expect(status.open).toBe(expected);
  if (!expected) expect(status.hint).toContain('18:00');
});

it('does not impose bar hours on the police station', () => {
  expect(getLocationOpenStatus({ ...bar, id: 'police_station' }, 720).open).toBe(true);
});

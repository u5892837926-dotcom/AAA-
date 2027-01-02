import { expect, it } from 'vitest';
import { canToggleDesk } from './interiorDesk';

const key = { key: 't', repeat: false, isComposing: false, ctrlKey: false, altKey: false, metaKey: false, defaultPrevented: false };

it('accepts plain or uppercase T only in a free room or its own desk', () => {
  expect(canToggleDesk(key, false)).toBe(true);
  expect(canToggleDesk({ ...key, key: 'T' }, false)).toBe(true);
  expect(canToggleDesk(key, true)).toBe(false);
});
it.each(['repeat', 'isComposing', 'ctrlKey', 'altKey', 'metaKey', 'defaultPrevented'])('ignores %s', flag => {
  expect(canToggleDesk({ ...key, [flag]: true }, false)).toBe(false);
});
it('leaves movement and escape alone', () => {
  for (const k of ['w', 'Escape', 'e']) expect(canToggleDesk({ ...key, key: k }, false)).toBe(false);
});

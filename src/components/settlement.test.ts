import { afterEach, expect, it, vi } from 'vitest';
import { rollCash } from './settlement';
import { formatMoney } from '../engine/formatters';

afterEach(() => vi.unstubAllGlobals());

it.each(['system', 'game'])('renders the final balance immediately for %s reduced motion', mode => {
  const raf = vi.fn();
  vi.stubGlobal('requestAnimationFrame', raf);
  vi.stubGlobal('window', { matchMedia: () => ({ matches: mode === 'system' }) });
  const node = { closest: (selector: string) => mode === 'game' && selector === '.reduce' } as unknown as HTMLElement;
  rollCash(node, -2300);
  expect(node.textContent).toBe(formatMoney(-2300));
  expect(raf).not.toHaveBeenCalled();
});

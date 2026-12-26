import { formatMoney } from '../engine/formatters';
import './settlement.css';

// Pure presentation: settlement has already been committed by the engine.
export function rollCash(node: HTMLElement, total: number) {
  node.textContent = formatMoney(total);
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || node.closest('.reduce')) return;
  let start: number | undefined;
  function frame(now: number) {
    if (!node.isConnected) return;
    start ??= now;
    const fraction = Math.min(1, (now - start) / 720);
    node.textContent = formatMoney(Math.round(total * (1 - (1 - fraction) ** 3)));
    if (fraction < 1) request = requestAnimationFrame(frame);
  }
  let request = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(request);
}

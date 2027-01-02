import { expect, it, vi } from 'vitest';
import type { InteriorRenderInput } from '../interiorRenderer';
import { drawStationedPerson } from './stationedPerson';

const calls = vi.hoisted(() => ({ person: vi.fn(), figure: vi.fn() }));
vi.mock('../../street', () => ({ brush: { person: calls.person } }));
vi.mock('../districtRenderer', () => ({ figure: calls.figure }));
vi.mock('./roomPrimitives', () => ({ sandboxRoomActorBoost: () => 1.6, rect: vi.fn(), shade: vi.fn() }));

it.each(['reader', 'triage', 'duty', 'trainee', 'bartender', 'teller', 'scholar', 'concierge'] as const)('%s uses a non-interactive walker at actor scale', role => {
  const g = { save: vi.fn(), restore: vi.fn(), translate: vi.fn(), scale: vi.fn(),
    beginPath: vi.fn(), rect: vi.fn(), clip: vi.fn() };
  const npcs = Object.freeze([]);
  calls.person.mockClear();
  drawStationedPerson(g as unknown as CanvasRenderingContext2D,
    { width: 1440, height: 900, npcs } as unknown as InteriorRenderInput, 0, 11, 15, role);
  expect(calls.figure.mock.lastCall?.[0]).toMatch(/^walkers\//);
  if (role === 'teller' || role === 'scholar') {
    const sprite = role === 'teller' ? 'office_lady' : 'student_amber';
    expect(calls.figure.mock.lastCall).toEqual(['walkers/' + sprite, 1, 0, 0, 'down', false, 0]);
  }
  if (role === 'concierge') {
    expect(calls.figure.mock.lastCall).toEqual(['walkers/commuter_teal', 1, 0, 0, 'down', false, 0]);
  }
  if (role === 'trainee') {
    expect(calls.figure.mock.lastCall).toEqual(['walkers/student', 1, 0, 0, 'down', false, 0]);
  }
  expect(calls.person).toHaveBeenCalledTimes(1);
  expect(g.scale).toHaveBeenCalledWith(1.6, 1.6);
  expect(g.clip).toHaveBeenCalledTimes(1);
  expect(g.rect.mock.lastCall?.[1] + g.rect.mock.lastCall?.[3]).toBe(role === 'reader' ? -12 : -16);
  expect(g.save.mock.calls.length).toBe(g.restore.mock.calls.length);
});

import type { ReactNode } from 'react';
import type { GameConfigBundle, GameState } from '../types/game';
import { getStreetHudSummary } from '../engine/streetSession';
import { skyAt } from '../engine/cityClock';
import { isRainyQuarter } from '../engine/visualMeta';
import { dateLabel, clockLabel } from '../street/controls';
import '../styles/tripCards.css';

type Tier = { label: string; hint: string };
interface Props {
  state: GameState;
  config: GameConfigBundle;
  origin: string;
  age: string;
  stress: Tier;
  reputation: Tier;
  heat: Tier;
  children: ReactNode;
  onProfile: () => void;
}

export function TripCards({ state, config, origin, age, stress, reputation, heat, children, onProfile }: Props) {
  const hud = getStreetHudSummary(state, config);
  const sky = skyAt(state.clockMinutes ?? 510);
  const rain = isRainyQuarter(state.seed, state.turn);
  const weather = rain ? '小雨' : sky.night > .5 ? '晴夜' : '晴';
  const meter = (label: string, value: number, max: number) => (
    <span>{label} {value}{label === '精力' && '/' + max}
      <i><i style={{ width: Math.max(0, Math.min(100, 100 * value / Math.max(1, max))) + '%' }} /></i>
    </span>
  );
  return <>
    <button className="trip-person" title={origin + ' · 点击查看角色档案 (C)'} onClick={onProfile}>
      <img src="./assets/sprites/hero/hero.png" alt={origin} />
      {meter('精力', hud.energy, hud.energyMax)}
      {meter('体力', hud.stamina, hud.staminaMax)}
      {meter('压力', state.stats.stress, 100)}
    </button>
    <div className="trip-money">现金<strong className={[(state.cash < 0 ? 'deficit' : ''), (hud.cashText.length > 10 ? 'long-amount' : '')].join(' ')}>{children}</strong></div>
    <div className="trip-job">{hud.careerLabel}<strong>Lv. {hud.careerLevel}</strong></div>
    <div className="trip-clock">
      <b><span>{rain ? '☂' : sky.night > .5 ? '☾' : '☀'}</span> {clockLabel(state.clockMinutes)} · {sky.phaseLabel}</b>
      <span>{state.playerName && state.playerName + ' · '}{dateLabel(state.turn)} / {weather}</span>
    </div>
    <div className="trip-details">
      <span>{origin} · {age} ({Math.min(state.turn, state.maxTurns)}/{state.maxTurns})</span>
      <span title={stress.hint}>压力 {stress.label}</span>
      <span title={reputation.hint}>口碑 {reputation.label}</span>
      <span title={heat.hint}>热度 {heat.label}</span>
    </div>
  </>;
}

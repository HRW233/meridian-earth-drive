import type { SpeedUnit } from '../game/types';

const KM_PER_MILE = 1.609344;

export function formatSpeed(speedKmh: number, unit: SpeedUnit): string {
  const value = unit === 'mph' ? speedKmh / KM_PER_MILE : speedKmh;
  return String(Math.max(0, Math.round(value)));
}

export function speedUnit(unit: SpeedUnit): string {
  return unit === 'mph' ? 'mph' : 'km/h';
}

export function formatDistance(meters: number, unit: SpeedUnit): string {
  const safe = Math.max(0, meters);
  const value = unit === 'mph' ? safe / 1000 / KM_PER_MILE : safe / 1000;
  const suffix = unit === 'mph' ? 'mi' : 'km';
  return `${value.toFixed(value < 10 ? 2 : 1)} ${suffix}`;
}

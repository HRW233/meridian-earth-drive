import { CITIES, DEFAULT_CITY_ID, getCity } from './cities';
import type { CameraMode, Settings, SpeedUnit } from './types';

const KEYS = {
  apiKey: 'meridian.apiKey',
  settings: 'meridian.settings',
  odometer: 'meridian.odometer',
  city: 'meridian.city',
  autostart: 'meridian.autostart',
} as const;

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private mode or blocked storage: the game still works for this session.
  }
}

function remove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function defaultUnits(): SpeedUnit {
  try {
    const lang = (navigator.languages?.[0] || navigator.language || '').toLowerCase();
    return ['en-us', 'en-gb', 'en-lr', 'my-mm'].includes(lang) ? 'mph' : 'kmh';
  } catch {
    return 'kmh';
  }
}

export function defaultSettings(): Settings {
  return {
    units: defaultUnits(),
    camera: 'chase',
    labels: true,
    sound: true,
    lowPower: false,
    flipCar: false,
  };
}

export function loadSettings(): Settings {
  const fallback = defaultSettings();
  try {
    const raw = read(KEYS.settings);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<Settings>;
    const cameras: CameraMode[] = ['close', 'chase', 'wide'];
    return {
      units: parsed.units === 'kmh' || parsed.units === 'mph' ? parsed.units : fallback.units,
      camera: cameras.includes(parsed.camera as CameraMode) ? (parsed.camera as CameraMode) : fallback.camera,
      labels: typeof parsed.labels === 'boolean' ? parsed.labels : fallback.labels,
      sound: typeof parsed.sound === 'boolean' ? parsed.sound : fallback.sound,
      lowPower: typeof parsed.lowPower === 'boolean' ? parsed.lowPower : fallback.lowPower,
      flipCar: typeof parsed.flipCar === 'boolean' ? parsed.flipCar : fallback.flipCar,
    };
  } catch {
    return fallback;
  }
}

export function saveSettings(settings: Settings): void {
  write(KEYS.settings, JSON.stringify(settings));
}

export function loadOdometerM(): number {
  const value = Number(read(KEYS.odometer));
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function saveOdometerM(meters: number): void {
  write(KEYS.odometer, String(Math.max(0, Math.round(meters))));
}

export function loadSelectedCityId(): string {
  const id = read(KEYS.city);
  return id && CITIES.some((city) => city.id === id) ? id : DEFAULT_CITY_ID;
}

export function saveSelectedCityId(id: string): void {
  write(KEYS.city, id);
}

export function getStoredApiKey(): string {
  return (read(KEYS.apiKey) ?? '').trim();
}

export function saveStoredApiKey(key: string): void {
  write(KEYS.apiKey, key.trim());
}

export function clearStoredApiKey(): void {
  remove(KEYS.apiKey);
}

export function setAutostartCity(cityId: string): void {
  try {
    window.sessionStorage.setItem(KEYS.autostart, cityId);
  } catch {
    // ignore
  }
}

export function takeAutostartCity(): string | null {
  try {
    const id = window.sessionStorage.getItem(KEYS.autostart);
    if (id) window.sessionStorage.removeItem(KEYS.autostart);
    return id ? getCity(id).id : null;
  } catch {
    return null;
  }
}

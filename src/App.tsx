import { useState } from 'react';
import { getCity } from './game/cities';
import {
  clearStoredApiKey,
  getStoredApiKey,
  loadOdometerM,
  loadSelectedCityId,
  loadSettings,
  saveOdometerM,
  saveSelectedCityId,
  saveSettings,
  saveStoredApiKey,
  setAutostartCity,
  takeAutostartCity,
} from './game/storage';
import type { City, Settings } from './game/types';
import { CitySheet } from './components/CitySheet';
import { GameScreen } from './components/GameScreen';
import { Home } from './components/Home';
import { KeySheet } from './components/KeySheet';
import { SettingsSheet } from './components/SettingsSheet';

interface DriveSession {
  city: City;
  apiKey: string;
  session: number;
}

type HomeSheet = 'cities' | 'key' | 'settings' | null;
type KeyIntent = 'start' | 'manage';

export default function App() {
  const envKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '').trim();
  const envKeyConfigured = envKey.length > 0;

  const [storedKey, setStoredKey] = useState<string>(() => getStoredApiKey());
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [odometerM, setOdometerM] = useState<number>(() => loadOdometerM());
  const [selectedCityId, setSelectedCityId] = useState<string>(() => loadSelectedCityId());
  const [sheet, setSheet] = useState<HomeSheet>(null);
  const [keyIntent, setKeyIntent] = useState<KeyIntent>('start');
  const [drive, setDrive] = useState<DriveSession | null>(() => {
    // A reload can resume a drive automatically (retry, or after replacing a key).
    const autoCity = takeAutostartCity();
    const key = envKey || getStoredApiKey();
    if (autoCity && key) return { city: getCity(autoCity), apiKey: key, session: Date.now() };
    return null;
  });

  const effectiveKey = envKey || storedKey;
  const selectedCity = getCity(selectedCityId);

  const handleSettingsChange = (next: Settings) => {
    setSettings(next);
    saveSettings(next);
  };

  const handleOdometer = (total: number) => {
    setOdometerM(total);
    saveOdometerM(total);
  };

  const selectCity = (city: City) => {
    setSelectedCityId(city.id);
    saveSelectedCityId(city.id);
  };

  const launchDrive = (city: City, key: string) => {
    selectCity(city);
    setSheet(null);
    setDrive({ city, apiKey: key, session: Date.now() });
  };

  const handleStart = () => {
    if (!effectiveKey) {
      setKeyIntent('start');
      setSheet('key');
      return;
    }
    launchDrive(selectedCity, effectiveKey);
  };

  const handleHomeKeySaved = (key: string) => {
    saveStoredApiKey(key);
    setStoredKey(key);
    if (keyIntent === 'start') launchDrive(selectedCity, key);
    else setSheet(null);
  };

  const handleHomeKeyRemoved = () => {
    clearStoredApiKey();
    setStoredKey('');
    setSheet('settings');
  };

  const handleReplaceKey = (key: string, cityId: string) => {
    saveStoredApiKey(key);
    setStoredKey(key);
    setAutostartCity(cityId);
    window.location.reload();
  };

  if (drive) {
    return (
      <GameScreen
        key={drive.session}
        apiKey={drive.apiKey}
        initialCity={drive.city}
        settings={settings}
        odometerM={odometerM}
        envKeyConfigured={envKeyConfigured}
        storedKey={storedKey}
        onSettingsChange={handleSettingsChange}
        onOdometer={handleOdometer}
        onCityChange={selectCity}
        onReplaceKey={handleReplaceKey}
        onExit={() => setDrive(null)}
      />
    );
  }

  return (
    <>
      <Home
        selectedCity={selectedCity}
        odometerM={odometerM}
        settings={settings}
        hasKey={Boolean(effectiveKey)}
        usingEnvKey={envKeyConfigured && !storedKey}
        onStart={handleStart}
        onChooseCity={() => setSheet('cities')}
        onOpenSettings={() => setSheet('settings')}
      />

      {sheet === 'cities' && (
        <CitySheet
          selectedId={selectedCityId}
          mode="home"
          onSelect={(city) => {
            selectCity(city);
            setSheet(null);
          }}
          onClose={() => setSheet(null)}
        />
      )}

      {sheet === 'settings' && (
        <SettingsSheet
          settings={settings}
          context="home"
          envKeyConfigured={envKeyConfigured}
          storedKey={storedKey}
          onChange={handleSettingsChange}
          onManageKey={() => {
            setKeyIntent('manage');
            setSheet('key');
          }}
          onClose={() => setSheet(null)}
        />
      )}

      {sheet === 'key' && (
        <KeySheet
          intro={
            keyIntent === 'start'
              ? `Enter your Google Maps API key. When it is saved, Meridian loads ${selectedCity.name} in 3D so you can drive.`
              : undefined
          }
          submitLabel={keyIntent === 'start' ? `Save key & drive in ${selectedCity.name}` : 'Save key'}
          savedKey={keyIntent === 'manage' ? storedKey || undefined : undefined}
          onClose={() => setSheet(null)}
          onSaved={handleHomeKeySaved}
          onRemove={keyIntent === 'manage' && storedKey ? handleHomeKeyRemoved : undefined}
        />
      )}
    </>
  );
}

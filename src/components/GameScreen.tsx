import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  KeyRound,
  MapPin,
  Maximize2,
  Minimize2,
  MonitorX,
  Route,
  RotateCw,
  SlidersHorizontal,
  TriangleAlert,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { MeridianGame } from '../game/MeridianGame';
import { DriveControls, type HeldState } from '../game/controls';
import { setAutostartCity } from '../game/storage';
import type { City, DriveAction, MapsError, Settings, Telemetry } from '../game/types';
import { formatDistance, formatSpeed, speedUnit } from '../lib/format';
import { Brand } from './Brand';
import { CitySheet } from './CitySheet';
import { KeySheet } from './KeySheet';
import { SettingsSheet } from './SettingsSheet';

interface GameScreenProps {
  apiKey: string;
  initialCity: City;
  settings: Settings;
  odometerM: number;
  envKeyConfigured: boolean;
  storedKey: string;
  onSettingsChange: (next: Settings) => void;
  onOdometer: (totalMeters: number) => void;
  onCityChange: (city: City) => void;
  onReplaceKey: (key: string, cityId: string) => void;
  onExit: () => void;
}

type SheetName = 'cities' | 'settings' | 'key' | null;

const EMPTY_HELD: HeldState = { left: false, right: false, throttle: false, brake: false, handbrake: false };
const LOADING_LINES = ['Raising the streets…', 'Sharpening the skyline…', 'Waking the engine…'];

// Compass ribbon geometry. Keep COMPASS_CENTER equal to half the CSS width.
// At 2.1 px per degree the nearest 45° label is always inside the clear
// centre of the 148px window (never a blank strip between two labels).
const COMPASS_PX_PER_DEG = 2.1;
const COMPASS_CENTER = 74;
const COMPASS_LABELS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const COMPASS_TICKS = (() => {
  const ticks: { deg: number; label: string; cardinal: boolean; north: boolean }[] = [];
  for (let deg = -360; deg <= 720; deg += 15) {
    const norm = ((deg % 360) + 360) % 360;
    const cardinal = norm % 45 === 0;
    ticks.push({ deg, label: cardinal ? COMPASS_LABELS[norm / 45] : '', cardinal, north: norm === 0 });
  }
  return ticks;
})();

// Static ribbon content, built once so HUD updates do not reconcile 70+ spans.
const COMPASS_NODES = COMPASS_TICKS.map((tick) => (
  <span
    key={tick.deg}
    className={`compass__tick ${tick.cardinal ? 'is-cardinal' : ''} ${tick.north ? 'is-north' : ''}`}
    style={{ left: `${(tick.deg + 360) * COMPASS_PX_PER_DEG}px` }}
  >
    {tick.label && <em>{tick.label}</em>}
    <i />
  </span>
));

function initialState(city: City): Telemetry {
  return { speedKmh: 0, gear: 'N', rpm: 0.13, heading: city.heading, distanceM: 0, drifting: false };
}

export function GameScreen({
  apiKey,
  initialCity,
  settings,
  odometerM,
  envKeyConfigured,
  storedKey,
  onSettingsChange,
  onOdometer,
  onCityChange,
  onReplaceKey,
  onExit,
}: GameScreenProps) {
  const mapHostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<MeridianGame | null>(null);
  const controlsRef = useRef<DriveControls | null>(null);
  if (!controlsRef.current) controlsRef.current = new DriveControls();

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const onOdometerRef = useRef(onOdometer);
  onOdometerRef.current = onOdometer;
  const onCityChangeRef = useRef(onCityChange);
  onCityChangeRef.current = onCityChange;
  const initialOdometerRef = useRef(odometerM);
  const initialCityRef = useRef(initialCity);
  const apiKeyRef = useRef(apiKey);
  apiKeyRef.current = apiKey;

  const [city, setCity] = useState<City>(initialCity);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<MapsError | null>(null);
  const [telemetry, setTelemetry] = useState<Telemetry>(() => initialState(initialCity));
  const [held, setHeld] = useState<HeldState>(EMPTY_HELD);
  const [sheet, setSheet] = useState<SheetName>(null);
  const [arrival, setArrival] = useState<{ city: City; nonce: number } | null>(null);
  const [hasDriven, setHasDriven] = useState(false);
  const [loadingIndex, setLoadingIndex] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const arrivalTimer = useRef(0);

  const paused = sheet !== null || status !== 'ready';

  // Mount the 3D map and game loop once per drive session.
  useEffect(() => {
    const host = mapHostRef.current;
    const controlsInstance = controlsRef.current;
    if (!host || !controlsInstance) return;

    let alive = true;

    controlsInstance.attach();
    controlsInstance.onHeldChange = (next) => {
      if (!alive) return;
      setHeld(next);
      if (next.throttle) setHasDriven(true);
    };
    controlsInstance.onFirstInput = () => {
      engineRef.current?.unlockAudio();
    };

    const game = new MeridianGame({
      container: host,
      apiKey: apiKeyRef.current,
      city: initialCityRef.current,
      settings: settingsRef.current,
      odometerM: initialOdometerRef.current,
      getInput: () => controlsInstance.getInput(),
      callbacks: {
        onReady: () => {
          if (alive) setStatus('ready');
        },
        onTelemetry: (next) => {
          if (alive) setTelemetry(next);
        },
        onOdometer: (total) => {
          // Do not gate on `alive`: the final flush runs during unmount.
          onOdometerRef.current(total);
        },
        onError: (nextError) => {
          if (!alive) return;
          setError(nextError);
          setStatus('error');
        },
      },
    });
    engineRef.current = game;
    void game.start();

    return () => {
      alive = false;
      window.clearTimeout(arrivalTimer.current);
      game.destroy();
      if (engineRef.current === game) engineRef.current = null;
      controlsInstance.detach();
      controlsInstance.onHeldChange = undefined;
      controlsInstance.onFirstInput = undefined;
    };
  }, []);

  // Pause physics and clear held controls whenever a sheet is open or the map is not ready.
  useEffect(() => {
    engineRef.current?.setPaused(paused);
    controlsRef.current?.setEnabled(!paused);
  }, [paused]);

  // Push settings changes into the running game.
  useEffect(() => {
    engineRef.current?.updateSettings(settings);
  }, [settings]);

  // Save the odometer when the tab is hidden or closed, which phones do often.
  useEffect(() => {
    const flush = () => engineRef.current?.flushOdometer();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Rotate the loading message.
  useEffect(() => {
    if (status !== 'loading') return;
    const id = window.setInterval(() => setLoadingIndex((index) => (index + 1) % LOADING_LINES.length), 2600);
    return () => window.clearInterval(id);
  }, [status]);

  // Track fullscreen state where the browser supports it.
  useEffect(() => {
    const update = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);

  const canFullscreen = typeof document !== 'undefined' && Boolean(document.fullscreenEnabled);

  const bindHold = (action: DriveAction) => ({
    onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => {
      event.preventDefault();
      if (!controlsRef.current) return;
      controlsRef.current.pointerDown(action, event.pointerId, event.currentTarget);
    },
    onPointerUp: (event: ReactPointerEvent<HTMLButtonElement>) => controlsRef.current?.pointerUp(event.pointerId),
    onPointerCancel: (event: ReactPointerEvent<HTMLButtonElement>) => controlsRef.current?.pointerUp(event.pointerId),
    onLostPointerCapture: (event: ReactPointerEvent<HTMLButtonElement>) => controlsRef.current?.pointerUp(event.pointerId),
    onContextMenu: (event: ReactPointerEvent<HTMLButtonElement>) => event.preventDefault(),
  });

  const handleSelectCity = (next: City) => {
    setSheet(null);
    if (next.id === city.id) return;
    setCity(next);
    engineRef.current?.setCity(next);
    onCityChangeRef.current(next);
    setTelemetry(initialState(next));
    setHeld(EMPTY_HELD);
    setHasDriven(true);
    if (arrivalTimer.current) window.clearTimeout(arrivalTimer.current);
    setArrival({ city: next, nonce: Date.now() });
    arrivalTimer.current = window.setTimeout(() => setArrival(null), 2700);
  };

  const handleEndDrive = () => {
    engineRef.current?.flushOdometer();
    setSheet(null);
    onExit();
  };

  const handleRetry = () => {
    engineRef.current?.flushOdometer();
    setAutostartCity(city.id);
    window.location.reload();
  };

  const handleReplaceKey = (key: string) => {
    engineRef.current?.flushOdometer();
    onReplaceKey(key, city.id);
  };

  const toggleSound = () => {
    onSettingsChange({ ...settingsRef.current, sound: !settingsRef.current.sound });
  };

  const toggleFullscreen = () => {
    try {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      else void document.documentElement.requestFullscreen().catch(() => undefined);
    } catch {
      // Fullscreen is optional.
    }
  };

  const speed = formatSpeed(telemetry.speedKmh, settings.units);
  const unit = speedUnit(settings.units);
  const compassShift = COMPASS_CENTER - (telemetry.heading + 360) * COMPASS_PX_PER_DEG;
  const year = new Date().getFullYear();
  const calloutVisible = status === 'ready' && !hasDriven && !arrival && sheet === null;

  return (
    <div className="game" data-status={status}>
      <div className="map-stage">
        <div ref={mapHostRef} className="map-host" aria-hidden="true" />
        <div className="map-vignette" aria-hidden="true" />
      </div>

      {status === 'loading' && (
        <div className="map-gate" role="status" aria-live="polite">
          <div className="map-gate__glow" aria-hidden="true" />
          <div className="map-gate__inner">
            <Brand />
            <div className="map-gate__loader" aria-hidden="true">
              <span />
            </div>
            <p className="map-gate__city">Flying to {city.name}</p>
            <p className="map-gate__line">{LOADING_LINES[loadingIndex]}</p>
            <p className="map-gate__hint">Photorealistic 3D streets are on the way. The first load can take a few seconds.</p>
          </div>
        </div>
      )}

      {status === 'error' && error && (
        <div className="map-gate map-gate--error" role="alert">
          <div className="map-gate__glow map-gate__glow--error" aria-hidden="true" />
          <div className="error-card">
            <Brand compact />
            <div className="error-card__icon" aria-hidden="true">
              {error.code === 'webgl' ? (
                <MonitorX size={26} />
              ) : error.code === 'no-key' || error.code === 'auth' ? (
                <KeyRound size={26} />
              ) : error.code === 'network' ? (
                <WifiOff size={26} />
              ) : (
                <TriangleAlert size={26} />
              )}
            </div>
            <h1 className="error-card__title">{error.title}</h1>
            <p className="error-card__message">{error.message}</p>
            {error.code === 'webgl' && (
              <p className="error-card__hint">
                On a computer, open your browser settings and turn on “Use hardware acceleration when available”, then restart
                the browser. On a phone, try Chrome on Android or Safari on iOS.
              </p>
            )}
            {error.detail && (
              <details className="error-card__detail">
                <summary>Technical detail</summary>
                <code>{error.detail}</code>
              </details>
            )}
            <div className="error-card__actions">
              {error.code !== 'webgl' && (
                <button type="button" className="btn btn--primary" onClick={handleRetry}>
                  <RotateCw size={17} aria-hidden="true" /> Try again
                </button>
              )}
              {!envKeyConfigured && error.code !== 'webgl' && (
                <button type="button" className="btn btn--soft" onClick={() => setSheet('key')}>
                  <KeyRound size={17} aria-hidden="true" /> {storedKey ? 'Change API key' : 'Add API key'}
                </button>
              )}
              {envKeyConfigured && error.code === 'auth' && (
                <p className="error-card__hint">This site’s Google Maps key was rejected. The site owner needs to update it.</p>
              )}
              <button type="button" className="btn btn--plain" onClick={onExit}>
                <ArrowLeft size={17} aria-hidden="true" /> Back to title
              </button>
            </div>
          </div>
        </div>
      )}

      {status === 'ready' && (
        <div className="hud-layer">
          <div className="hud-top">
            <div className="hud-top__left">
              <button
                type="button"
                className="city-chip"
                onClick={() => setSheet('cities')}
                aria-label={`Change city. Current city: ${city.name}, ${city.country}.`}
              >
                <span className="city-chip__icon" aria-hidden="true">
                  <MapPin size={16} />
                </span>
                <span className="city-chip__text">
                  <strong>{city.name}</strong>
                  <small>{city.country}</small>
                </span>
                <ChevronDown size={16} className="city-chip__chevron" aria-hidden="true" />
              </button>
              <div className="trip-chip" title="Trip distance in this city">
                <Route size={13} aria-hidden="true" />
                <span>{formatDistance(telemetry.distanceM, settings.units)}</span>
              </div>
            </div>

            <div className="hud-top__right">
              <button
                type="button"
                className="orb-btn"
                onClick={toggleSound}
                aria-label={settings.sound ? 'Mute engine sound' : 'Turn engine sound on'}
                aria-pressed={settings.sound}
              >
                {settings.sound ? <Volume2 size={18} /> : <VolumeX size={18} />}
              </button>
              {canFullscreen && (
                <button
                  type="button"
                  className="orb-btn fullscreen-btn"
                  onClick={toggleFullscreen}
                  aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                >
                  {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
                </button>
              )}
              <button type="button" className="orb-btn" onClick={() => setSheet('settings')} aria-label="Settings">
                <SlidersHorizontal size={18} />
              </button>
            </div>
          </div>

          <div className="compass" aria-hidden="true">
            <div className="compass__strip" style={{ transform: `translateX(${compassShift}px)` }}>
              {COMPASS_NODES}
            </div>
            <span className="compass__needle" />
          </div>

          {arrival && (
            <div className="arrival" key={arrival.nonce} aria-live="polite">
              <p className="arrival__eyebrow">Now driving</p>
              <h2 className="arrival__city">{arrival.city.name}</h2>
              <p className="arrival__meta">
                <span>{arrival.city.country}</span>
                <span>{arrival.city.road}</span>
              </p>
            </div>
          )}

          <div className={`speedo ${telemetry.drifting ? 'is-drifting' : ''}`}>
            <div className="speedo__row">
              <span className="speedo__value" data-speed={speed}>
                {speed}
              </span>
              <span className="speedo__unit">{unit}</span>
            </div>
            <div className="speedo__meta">
              <span className={`speedo__gear ${telemetry.gear === 'R' ? 'is-reverse' : ''}`} aria-label={`Gear ${telemetry.gear}`}>
                {telemetry.gear}
              </span>
              <span className="speedo__rpm" aria-hidden="true">
                <span style={{ width: `${Math.max(4, Math.round(telemetry.rpm * 100))}%` }} />
              </span>
              <span className="speedo__drift" aria-hidden="true">
                DRIFT
              </span>
            </div>
          </div>

          <div className="pad pad--left">
            <button
              type="button"
              className={`drift-btn ${held.handbrake ? 'is-held' : ''}`}
              aria-label="Handbrake and drift"
              {...bindHold('handbrake')}
            >
              DRIFT
            </button>
            <div className="steer-row">
              <button
                type="button"
                className={`drive-btn drive-btn--steer ${held.left ? 'is-held' : ''}`}
                aria-label="Steer left"
                {...bindHold('left')}
              >
                <ChevronLeft size={34} strokeWidth={2.4} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={`drive-btn drive-btn--steer ${held.right ? 'is-held' : ''}`}
                aria-label="Steer right"
                {...bindHold('right')}
              >
                <ChevronRight size={34} strokeWidth={2.4} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="pad pad--right">
            {calloutVisible && (
              <div className="control-callout" aria-hidden="true">
                <span className="callout-touch">
                  Hold <b>GAS</b> to drive
                </span>
                <span className="callout-keys">
                  Hold <b>W</b> or <b>↑</b> to drive
                </span>
              </div>
            )}
            <div className="pedal-row">
              <button
                type="button"
                className={`drive-btn drive-btn--pedal drive-btn--brake ${held.brake ? 'is-held' : ''}`}
                aria-label="Brake and reverse"
                {...bindHold('brake')}
              >
                <ChevronDown size={24} strokeWidth={2.5} aria-hidden="true" />
                <span>BRAKE</span>
              </button>
              <button
                type="button"
                className={`drive-btn drive-btn--pedal drive-btn--gas ${held.throttle ? 'is-held' : ''} ${
                  calloutVisible ? 'is-coaching' : ''
                }`}
                aria-label="Accelerate"
                {...bindHold('throttle')}
              >
                <ChevronUp size={28} strokeWidth={2.6} aria-hidden="true" />
                <span>GAS</span>
              </button>
            </div>
          </div>

          <a className="map-credit" href="https://maps.google.com" target="_blank" rel="noreferrer">
            Map data ©{year} Google
          </a>
        </div>
      )}

      {sheet === 'cities' && (
        <CitySheet selectedId={city.id} mode="drive" onSelect={handleSelectCity} onClose={() => setSheet(null)} />
      )}

      {sheet === 'settings' && (
        <SettingsSheet
          settings={settings}
          context="drive"
          envKeyConfigured={envKeyConfigured}
          storedKey={storedKey}
          onChange={onSettingsChange}
          onManageKey={() => setSheet('key')}
          onEndDrive={handleEndDrive}
          onClose={() => setSheet(null)}
        />
      )}

      {sheet === 'key' && (
        <KeySheet
          intro={`Enter a Google Maps API key. Saving restarts the drive in ${city.name}.`}
          submitLabel="Save key & restart"
          savedKey={storedKey}
          onClose={() => setSheet(null)}
          onSaved={handleReplaceKey}
        />
      )}
    </div>
  );
}

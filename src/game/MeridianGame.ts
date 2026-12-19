import { CAMERA_FOV, CAMERA_PRESETS } from './cities';
import { EngineAudio } from './audio';
import { MapsLoadError, hasWebGL, loadMaps3D, onAuthFailure, type Maps3DModule } from './googleMaps';
import {
  CAR,
  buildTelemetry,
  clamp,
  createCarState,
  normalizeHeading,
  shortestAngleDelta,
  stepCar,
  type CarState,
} from './physics';
import type { City, DriveInput, MapsError, MapsErrorCode, Settings, Telemetry } from './types';

const DEG = Math.PI / 180;
const METERS_PER_DEG_LAT = 111_320;
const ZERO_INPUT: DriveInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };
const READY_TIMEOUT_MS = 30_000;
const MODEL_FILE = 'models/meridian-gt.glb';
// The documented steady-state event is gmp-steadychange. Older docs and samples
// use gmp-steadystate, so listen for both.
const STEADY_EVENTS = ['gmp-steadychange', 'gmp-steadystate'] as const;

export interface MeridianGameCallbacks {
  onReady: () => void;
  onTelemetry: (telemetry: Telemetry) => void;
  onOdometer: (totalMeters: number) => void;
  onError: (error: MapsError) => void;
}

export interface MeridianGameOptions {
  container: HTMLElement;
  apiKey: string;
  city: City;
  settings: Settings;
  odometerM: number;
  getInput: () => DriveInput;
  callbacks: MeridianGameCallbacks;
}

export function makeMapsError(code: MapsErrorCode, detail?: string): MapsError {
  const base: Record<MapsErrorCode, Omit<MapsError, 'detail'>> = {
    auth: {
      code: 'auth',
      title: 'Google Maps rejected the key',
      message:
        "Check that Maps JavaScript API is enabled, billing is on, and this website matches the key's restrictions. If the key is new, wait a minute and try again.",
    },
    network: {
      code: 'network',
      title: "Can't reach Google Maps",
      message: 'The map script did not load. Check your internet connection and try again.',
    },
    timeout: {
      code: 'timeout',
      title: 'The 3D map is taking too long',
      message: 'Google Maps did not finish loading. Try again, or check that Google Maps is not blocked on this network.',
    },
    load: {
      code: 'load',
      title: 'The 3D map did not start',
      message: 'Google Maps loaded, but the photorealistic map could not start. Try again, or check your key and API setup.',
    },
    'map-error': {
      code: 'map-error',
      title: 'The 3D scene stopped loading',
      message: 'Google Maps reported an error while starting the 3D scene. Try again, or check your key and API setup.',
    },
    webgl: {
      code: 'webgl',
      title: '3D graphics are not available',
      message:
        'This browser could not start WebGL 2, which Google’s 3D map needs. Turn on hardware acceleration or open Meridian in a newer version of Chrome or Safari.',
    },
    'no-key': {
      code: 'no-key',
      title: 'Google Maps key missing',
      message: 'Add a Google Maps API key to load the 3D Earth.',
    },
  };
  const clean = detail ? detail.replace(/\s+/g, ' ').slice(0, 220) : undefined;
  return { ...base[code], ...(clean ? { detail: clean } : {}) };
}

/**
 * Owns the 3D map, the car model, the physics loop, the chase camera, and audio.
 * React only renders the HUD and calls methods here.
 */
export class MeridianGame {
  private readonly container: HTMLElement;
  private readonly apiKey: string;
  private readonly getInput: () => DriveInput;
  private readonly callbacks: MeridianGameCallbacks;
  private readonly modelUrl: string;

  private city: City;
  private settings: Settings;
  private car: CarState;
  private odometerBaseM: number;

  private map: google.maps.maps3d.Map3DElement | null = null;
  private model: google.maps.maps3d.Model3DElement | null = null;
  private audio = new EngineAudio();

  private rafId = 0;
  private lastFrameMs = 0;
  private ready = false;
  private paused = false;
  private failed = false;
  private destroyed = false;

  private camHeading: number;
  private camRange = 30;
  private camTilt = 64;
  private lastModelKey = '';

  private readyTimer = 0;
  private lastTelemetryAt = 0;
  private lastOdometerEmit = 0;
  private lastOdometerAt = 0;
  private unsubscribeAuth: (() => void) | null = null;

  private readonly handleSteady = (event: Event) => {
    const custom = event as Event & { isSteady?: boolean; detail?: { isSteady?: boolean } };
    const isSteady = custom.isSteady ?? custom.detail?.isSteady ?? true;
    if (isSteady && !this.ready && !this.failed && !this.destroyed) this.markReady();
  };

  private readonly handleMapError = () => {
    if (this.destroyed || this.failed) return;
    if (!this.ready) {
      this.fail(makeMapsError('map-error'));
    }
  };

  constructor(options: MeridianGameOptions) {
    this.container = options.container;
    this.apiKey = options.apiKey;
    this.getInput = options.getInput;
    this.callbacks = options.callbacks;
    this.city = options.city;
    this.settings = options.settings;
    this.car = createCarState(options.city);
    this.odometerBaseM = options.odometerM;
    this.lastOdometerEmit = options.odometerM;
    this.lastOdometerAt = performance.now();
    this.camHeading = normalizeHeading(options.city.heading);
    this.audio.setEnabled(options.settings.sound);
    const base = this.modelBaseUrl();
    this.modelUrl = new URL(`${import.meta.env.BASE_URL}${MODEL_FILE}`, base).href;
  }

  private modelBaseUrl(): string {
    return window.location.href.split('#')[0].split('?')[0];
  }

  async start(): Promise<void> {
    this.unsubscribeAuth = onAuthFailure(() => {
      if (!this.destroyed) this.fail(makeMapsError('auth'));
    });

    if (!hasWebGL()) {
      this.fail(makeMapsError('webgl'));
      return;
    }
    if (!this.apiKey) {
      this.fail(makeMapsError('no-key'));
      return;
    }

    this.rafId = requestAnimationFrame(this.frame);
    try {
      const library = await loadMaps3D(this.apiKey);
      if (this.destroyed || this.failed) return;
      this.mountMap(library);
    } catch (error) {
      if (this.destroyed || this.failed) return;
      if (error instanceof MapsLoadError) {
        this.fail(makeMapsError(error.code, error.detail));
      } else {
        this.fail(makeMapsError('load', error instanceof Error ? error.message : String(error)));
      }
    }
  }

  private mountMap(library: Maps3DModule): void {
    const { Map3DElement, Model3DElement } = library;
    const base = this.cameraBase();
    const center = this.centerPoint(5, this.camHeading);

    const map = new Map3DElement({
      center,
      range: base.range,
      tilt: base.tilt,
      heading: this.camHeading,
      fov: base.fov,
      mode: this.settings.labels ? 'HYBRID' : 'SATELLITE',
      defaultUIHidden: true,
      qualityMode: this.settings.lowPower ? 'PERFORMANCE' : 'FIDELITY',
      description: `Photorealistic 3D map of ${this.city.name} with a driveable sports car.`,
    });
    map.style.position = 'absolute';
    map.style.inset = '0';
    map.style.width = '100%';
    map.style.height = '100%';
    map.style.opacity = '0';
    map.style.transition = 'opacity 700ms ease';
    map.style.pointerEvents = 'none';
    map.style.display = 'block';
    for (const type of STEADY_EVENTS) map.addEventListener(type, this.handleSteady);
    map.addEventListener('gmp-error', this.handleMapError);

    const model = new Model3DElement({
      src: this.modelUrl,
      position: { lat: this.car.lat, lng: this.car.lng },
      altitudeMode: 'CLAMP_TO_GROUND',
      orientation: { heading: this.modelHeading(), tilt: 0, roll: 0 },
      scale: 1,
    });

    map.append(model);
    this.container.replaceChildren(map);
    this.map = map;
    this.model = model;
    this.lastModelKey = this.modelKey();
    this.applyCamera(0, true);

    this.readyTimer = window.setTimeout(() => {
      if (!this.ready && !this.failed && !this.destroyed) {
        this.fail(makeMapsError('timeout'));
      }
    }, READY_TIMEOUT_MS);
  }

  private markReady(): void {
    if (this.ready || this.failed || this.destroyed) return;
    this.ready = true;
    window.clearTimeout(this.readyTimer);
    if (this.map) this.map.style.opacity = '1';
    this.lastFrameMs = 0;
    this.callbacks.onReady();
    this.emitTelemetry(true);
  }

  private fail(error: MapsError): void {
    if (this.failed || this.destroyed) return;
    this.failed = true;
    window.clearTimeout(this.readyTimer);
    if (this.map) this.map.style.opacity = '0';
    this.callbacks.onError(error);
  }

  private readonly frame = (timeMs: number): void => {
    if (this.destroyed) return;
    this.rafId = requestAnimationFrame(this.frame);

    const dt = this.lastFrameMs === 0 ? 1 / 60 : Math.min(0.05, Math.max(0, (timeMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = timeMs;
    if (!this.ready || this.failed) return;

    const input = this.paused ? ZERO_INPUT : this.getInput();

    if (!this.paused) {
      this.car = stepCar(this.car, input, dt);
      this.applyCamera(dt, false);
      this.applyModel(false);
      this.updateOdometer(false);
    }

    const drive = buildTelemetry(this.car, input.throttle);
    this.audio.update({
      rpm: drive.rpm,
      throttle: input.throttle,
      speedRatio: clamp(Math.abs(this.car.speed) / CAR.MAX_FORWARD_MPS, 0, 1),
      handbrake: input.handbrake,
      paused: this.paused,
    });
    this.emitTelemetry(false, drive, input);
  };

  private cameraBase(): { range: number; tilt: number; fov: number } {
    const preset = CAMERA_PRESETS[this.settings.camera] ?? CAMERA_PRESETS.chase;
    const width = this.container.clientWidth || window.innerWidth || 1;
    const height = this.container.clientHeight || window.innerHeight || 1;
    const aspect = width / Math.max(1, height);
    // Landscape screens have a wider field of view, so pull the camera in.
    const scale = aspect >= 1 ? 0.74 : 1;
    return { range: preset.range * scale, tilt: preset.tilt, fov: CAMERA_FOV };
  }

  private centerPoint(aheadM: number, heading: number): google.maps.LatLngAltitudeLiteral {
    const rad = heading * DEG;
    const lat = clamp(this.car.lat + (aheadM * Math.cos(rad)) / METERS_PER_DEG_LAT, -85, 85);
    const lng = this.car.lng + (aheadM * Math.sin(rad)) / (METERS_PER_DEG_LAT * Math.max(0.15, Math.cos(this.car.lat * DEG)));
    return { lat, lng, altitude: this.city.altitude + 1.2 };
  }

  private applyCamera(dt: number, immediate: boolean): void {
    const map = this.map;
    if (!map) return;

    const speedRatio = clamp(Math.abs(this.car.speed) / CAR.MAX_FORWARD_MPS, 0, 1);
    const base = this.cameraBase();
    const targetRange = base.range * (1 + 0.22 * speedRatio);
    const targetTilt = base.tilt - 1.8 * speedRatio;

    if (immediate) {
      this.camHeading = normalizeHeading(this.car.heading);
      this.camRange = targetRange;
      this.camTilt = targetTilt;
    } else {
      const headingBlend = 1 - Math.exp(-11 * dt);
      this.camHeading = normalizeHeading(
        this.camHeading + shortestAngleDelta(this.camHeading, this.car.heading) * headingBlend,
      );
      const blend = 1 - Math.exp(-3.2 * dt);
      this.camRange += (targetRange - this.camRange) * blend;
      this.camTilt += (targetTilt - this.camTilt) * blend;
    }

    const lookAhead = 4.5 + speedRatio * 4.5;
    map.center = this.centerPoint(lookAhead, this.camHeading);
    map.heading = this.camHeading;
    map.range = this.camRange;
    map.tilt = this.camTilt;
    if (map.fov !== base.fov) map.fov = base.fov;
  }

  private modelHeading(): number {
    return normalizeHeading(this.car.heading + (this.settings.flipCar ? 180 : 0));
  }

  private modelKey(): string {
    return `${this.car.lat.toFixed(6)},${this.car.lng.toFixed(6)},${this.modelHeading().toFixed(2)}`;
  }

  private applyModel(force: boolean): void {
    const model = this.model;
    if (!model) return;
    const key = this.modelKey();
    if (!force && key === this.lastModelKey) return;
    this.lastModelKey = key;
    model.position = { lat: this.car.lat, lng: this.car.lng };
    model.orientation = { heading: this.modelHeading(), tilt: 0, roll: 0 };
  }

  private emitTelemetry(force = false, prebuilt?: Telemetry, prebuiltInput?: DriveInput): void {
    const now = performance.now();
    if (!force && now - this.lastTelemetryAt < 64) return;
    this.lastTelemetryAt = now;
    const telemetry = prebuilt ?? buildTelemetry(this.car, prebuiltInput?.throttle ?? 0);
    this.callbacks.onTelemetry(telemetry);
  }

  private updateOdometer(forceFinal: boolean): void {
    const total = this.odometerBaseM + this.car.distanceM;
    const now = performance.now();
    const due = now - this.lastOdometerAt > 1000 || Math.abs(total - this.lastOdometerEmit) >= 25;
    if (!forceFinal && !due) return;
    if (!forceFinal && Math.abs(total - this.lastOdometerEmit) < 0.25) return;
    this.lastOdometerEmit = total;
    this.lastOdometerAt = now;
    this.callbacks.onOdometer(total);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  /** Open or resume audio. Called from every tap or key press so a suspended context recovers. */
  unlockAudio(): void {
    this.audio.unlock();
  }

  updateSettings(next: Settings): void {
    const previous = this.settings;
    this.settings = next;
    this.audio.setEnabled(next.sound);
    if (this.map) {
      if (previous.labels !== next.labels) {
        this.map.mode = next.labels ? 'HYBRID' : 'SATELLITE';
      }
      if (previous.lowPower !== next.lowPower) {
        this.map.qualityMode = next.lowPower ? 'PERFORMANCE' : 'FIDELITY';
      }
    }
    if (previous.flipCar !== next.flipCar) this.applyModel(true);
    if (previous.camera !== next.camera && !this.paused) this.applyCamera(0, false);
  }

  /** Move the car to a new city, keeping the total odometer. */
  setCity(city: City): void {
    if (this.destroyed) return;
    this.odometerBaseM += this.car.distanceM;
    this.city = city;
    this.car = createCarState(city);
    this.lastModelKey = '';
    this.applyCamera(0, true);
    this.applyModel(true);
    this.emitTelemetry(true);
  }

  /** Push the latest odometer total to the app before a reload or exit. */
  flushOdometer(): void {
    if (this.ready && !this.failed) this.updateOdometer(true);
  }

  destroy(): void {
    if (this.destroyed) return;
    if (this.ready && !this.failed) this.updateOdometer(true);
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.readyTimer);
    this.unsubscribeAuth?.();
    this.unsubscribeAuth = null;
    if (this.map) {
      for (const type of STEADY_EVENTS) this.map.removeEventListener(type, this.handleSteady);
      this.map.removeEventListener('gmp-error', this.handleMapError);
    }
    this.audio.dispose();
    if (this.map) this.map.remove();
    this.container.replaceChildren();
    this.map = null;
    this.model = null;
  }
}

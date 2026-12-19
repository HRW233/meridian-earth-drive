export type CameraMode = 'close' | 'chase' | 'wide';
export type SpeedUnit = 'kmh' | 'mph';

export interface Settings {
  units: SpeedUnit;
  camera: CameraMode;
  labels: boolean;
  sound: boolean;
  lowPower: boolean;
  flipCar: boolean;
}

export interface City {
  id: string;
  name: string;
  country: string;
  countryCode: string;
  region: string;
  tagline: string;
  road: string;
  lat: number;
  lng: number;
  /** Approximate ground elevation at the start point, in metres. */
  altitude: number;
  /** Compass heading at the start, in degrees (0 = north). */
  heading: number;
}

export type DriveAction = 'left' | 'right' | 'throttle' | 'brake' | 'handbrake';

export interface DriveInput {
  throttle: number;
  brake: number;
  steer: number;
  handbrake: boolean;
}

export interface Telemetry {
  speedKmh: number;
  gear: string;
  rpm: number;
  heading: number;
  distanceM: number;
  drifting: boolean;
}

export type MapsErrorCode = 'auth' | 'network' | 'timeout' | 'webgl' | 'map-error' | 'load' | 'no-key';

export interface MapsError {
  code: MapsErrorCode;
  title: string;
  message: string;
  detail?: string;
}

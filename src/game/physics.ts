import type { City, DriveInput, Telemetry } from './types';

const DEG = Math.PI / 180;
const METERS_PER_DEG_LAT = 111_320;

export const CAR = {
  MAX_FORWARD_MPS: 54,
  MAX_REVERSE_MPS: 11,
  ENGINE_ACCEL: 14,
  ENGINE_FADE_MPS: 66,
  BRAKE_DECEL: 24,
  REVERSE_ACCEL: 6.5,
} as const;

export interface CarState {
  lat: number;
  lng: number;
  /** Direction the body points, degrees clockwise from north. */
  heading: number;
  /** Direction the car actually travels. Lags heading while drifting. */
  travelHeading: number;
  /** Signed speed in metres per second. */
  speed: number;
  /** Smoothed steering input, -1 (left) to 1 (right). */
  steer: number;
  distanceM: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function normalizeHeading(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

/** Signed shortest turn from `from` to `to`, in degrees, within (-180, 180]. */
export function shortestAngleDelta(from: number, to: number): number {
  return ((to - from + 540) % 360) - 180;
}

export function createCarState(city: City): CarState {
  return {
    lat: city.lat,
    lng: city.lng,
    heading: normalizeHeading(city.heading),
    travelHeading: normalizeHeading(city.heading),
    speed: 0,
    steer: 0,
    distanceM: 0,
  };
}

/**
 * Advance the car by `dt` seconds. Arcade handling: strong acceleration, planted
 * grip, and a looser rear end when the handbrake is held.
 */
export function stepCar(state: CarState, input: DriveInput, dt: number): CarState {
  const step = clamp(dt, 0.001, 0.05);
  const throttle = clamp(input.throttle, 0, 1);
  const brake = clamp(input.brake, 0, 1);
  const steerTarget = clamp(input.steer, -1, 1);
  const handbrake = input.handbrake;

  // Smooth steering so quick taps do not snap the car sideways.
  const steerRate = steerTarget === 0 ? 8.5 : 5.2;
  const steer = state.steer + clamp(steerTarget - state.steer, -steerRate * step, steerRate * step);

  // Longitudinal forces.
  let v = state.speed;
  if (throttle > 0) {
    if (v < -0.35) {
      v = Math.min(0, v + CAR.BRAKE_DECEL * throttle * step);
    } else {
      const fade = Math.max(0, 1 - Math.max(0, v) / CAR.ENGINE_FADE_MPS);
      const drag = 0.22 + 0.00125 * v * v;
      v += (CAR.ENGINE_ACCEL * throttle * fade - drag * (0.5 + 0.5 * throttle)) * step;
    }
  }
  if (brake > 0) {
    if (v > 0.35) {
      v = Math.max(0, v - CAR.BRAKE_DECEL * brake * step);
    } else {
      v -= CAR.REVERSE_ACCEL * brake * step;
    }
  }
  if (throttle === 0 && brake === 0) {
    const rolling = 0.45 + 0.0017 * v * v;
    if (Math.abs(v) <= rolling * step) v = 0;
    else v -= Math.sign(v) * rolling * step;
  }
  if (handbrake) {
    const sliding = 11 + 0.002 * v * v;
    if (Math.abs(v) <= sliding * step) v = 0;
    else v -= Math.sign(v) * sliding * step;
  }
  v = clamp(v, -CAR.MAX_REVERSE_MPS, CAR.MAX_FORWARD_MPS);

  // Steering turns the body; yaw rate tapers with speed.
  const absV = Math.abs(v);
  const speedSteer = Math.min(1, absV / 5.5);
  const highSpeedDamp = 1 - 0.58 * Math.min(1, absV / CAR.MAX_FORWARD_MPS);
  const handbrakeTurn = handbrake ? 1.55 : 1;
  const yawRate = steer * 82 * speedSteer * highSpeedDamp * handbrakeTurn * (v >= 0 ? 1 : -1);
  const heading = normalizeHeading(state.heading + yawRate * step);

  // Travel direction chases the body heading. Low grip = drift.
  let travelHeading = state.travelHeading;
  if (absV < 1.2) {
    travelHeading = heading;
  } else {
    const grip = handbrake ? 1.9 : Math.max(5.2, 9.2 - 2.8 * Math.min(1, absV / CAR.MAX_FORWARD_MPS));
    const slip = shortestAngleDelta(travelHeading, heading);
    travelHeading = normalizeHeading(travelHeading + slip * (1 - Math.exp(-grip * step)));
  }

  // Move across the globe along the travel heading.
  const ds = v * step;
  const rad = travelHeading * DEG;
  let lat = state.lat + (ds * Math.cos(rad)) / METERS_PER_DEG_LAT;
  let lng = state.lng + (ds * Math.sin(rad)) / (METERS_PER_DEG_LAT * Math.max(0.15, Math.cos(state.lat * DEG)));
  lat = clamp(lat, -84, 84);
  lng = ((((lng + 180) % 360) + 360) % 360) - 180;

  return {
    lat,
    lng,
    heading,
    travelHeading,
    speed: v,
    steer,
    distanceM: state.distanceM + Math.abs(ds),
  };
}

export function isDrifting(state: CarState): boolean {
  const absV = Math.abs(state.speed);
  const slip = Math.abs(shortestAngleDelta(state.travelHeading, state.heading));
  return absV > 6 && slip > 7;
}

const GEAR_STEPS_KMH = [0, 28, 52, 82, 116, 150, 185, 260];

/** Returns the display gear and a 0..1 engine speed for the tachometer. */
export function getDrivetrain(speedMps: number, throttle: number): { gear: string; rpm: number } {
  const absV = Math.abs(speedMps);
  const kmh = absV * 3.6;
  if (speedMps < -0.3) {
    return { gear: 'R', rpm: clamp(0.24 + (absV / CAR.MAX_REVERSE_MPS) * 0.58 + throttle * 0.12, 0, 1) };
  }
  if (kmh < 1 && throttle === 0) {
    return { gear: 'N', rpm: 0.13 };
  }
  let index = 1;
  for (let i = 1; i < GEAR_STEPS_KMH.length - 1; i++) {
    if (kmh >= GEAR_STEPS_KMH[i]) index = i + 1;
  }
  const low = GEAR_STEPS_KMH[index - 1];
  const high = GEAR_STEPS_KMH[index];
  const frac = clamp((kmh - low) / (high - low), 0, 1);
  const rpm = clamp(0.22 + frac * 0.68 + throttle * 0.08 * (1 - frac), 0, 1);
  return { gear: String(index), rpm };
}

export function buildTelemetry(state: CarState, throttle: number): Telemetry {
  const { gear, rpm } = getDrivetrain(state.speed, throttle);
  const moving = Math.abs(state.speed) > 0.25;
  return {
    speedKmh: moving ? Math.abs(state.speed) * 3.6 : 0,
    gear,
    rpm,
    heading: state.heading,
    distanceM: state.distanceM,
    drifting: isDrifting(state),
  };
}

import type { MapsErrorCode } from './types';

export class MapsLoadError extends Error {
  code: MapsErrorCode;
  detail?: string;

  constructor(code: MapsErrorCode, message: string, detail?: string) {
    super(message);
    this.name = 'MapsLoadError';
    this.code = code;
    this.detail = detail;
  }
}

export interface Maps3DModule {
  Map3DElement: typeof google.maps.maps3d.Map3DElement;
  Model3DElement: typeof google.maps.maps3d.Model3DElement;
}

type WindowWithGoogle = Window & {
  google?: typeof google;
  __meridianMapsReady?: () => void;
  gm_authFailure?: () => void;
};

const authListeners = new Set<() => void>();
let authFailed = false;

// Google calls this global when the API key is rejected, billing is missing, or
// the API is not enabled. Install it before the script starts loading.
if (typeof window !== 'undefined') {
  (window as WindowWithGoogle).gm_authFailure = () => {
    authFailed = true;
    authListeners.forEach((listener) => {
      try {
        listener();
      } catch {
        // A listener must never stop the others.
      }
    });
  };
}

/** Subscribe to Google API authentication failures. Returns an unsubscribe function. */
export function onAuthFailure(listener: () => void): () => void {
  authListeners.add(listener);
  return () => authListeners.delete(listener);
}

export function hasWebGL(): boolean {
  try {
    // Google's 3D map renders with WebGL 2. WebGL 1 alone is not enough.
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        window.clearTimeout(timer);
        reject(error);
      },
    );
  });
}

let scriptPromise: Promise<void> | null = null;
let scriptKey: string | null = null;

/**
 * Load the Maps JavaScript API with the maps3d library. The page keeps one
 * loader per key; changing keys reloads the page.
 */
export function loadMapsScript(key: string): Promise<void> {
  if (scriptPromise && scriptKey === key) return scriptPromise;
  scriptKey = key;
  scriptPromise = new Promise<void>((resolve, reject) => {
    const w = window as WindowWithGoogle;
    if (w.google?.maps && 'importLibrary' in w.google.maps) {
      resolve();
      return;
    }

    let settled = false;
    let authCheck = 0;
    const timeout = window.setTimeout(() => {
      finish(new MapsLoadError('timeout', 'Google Maps did not answer in time.'));
    }, 20_000);

    function finish(error?: MapsLoadError): void {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      if (authCheck) window.clearInterval(authCheck);
      if (error) {
        scriptPromise = null;
        reject(error);
      } else {
        resolve();
      }
    }

    // If auth fails before the loader callback, reject immediately.
    if (authFailed) {
      finish(new MapsLoadError('auth', 'Google rejected the API key.'));
      return;
    }
    authCheck = window.setInterval(() => {
      if (authFailed) finish(new MapsLoadError('auth', 'Google rejected the API key.'));
    }, 250);

    w.__meridianMapsReady = () => {
      if (authFailed) {
        finish(new MapsLoadError('auth', 'Google rejected the API key.'));
        return;
      }
      if (w.google?.maps && 'importLibrary' in w.google.maps) finish();
      else finish(new MapsLoadError('load', 'The Google Maps library loaded, but did not start.'));
    };

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&libraries=maps3d&loading=async&callback=__meridianMapsReady`;
    script.onerror = () => finish(new MapsLoadError('network', 'The Google Maps script could not be loaded.'));
    document.head.appendChild(script);
  });
  return scriptPromise;
}

export async function loadMaps3D(key: string): Promise<Maps3DModule> {
  if (!key) throw new MapsLoadError('no-key', 'No Google Maps API key is set.');
  await loadMapsScript(key);
  try {
    const w = window as WindowWithGoogle;
    if (!w.google?.maps) throw new Error('google.maps is missing');
    const library = (await withTimeout(
      w.google.maps.importLibrary('maps3d'),
      15_000,
      'The 3D map library did not finish loading.',
    )) as unknown as Partial<Maps3DModule>;
    if (!library.Map3DElement || !library.Model3DElement) {
      throw new Error('The maps3d library is missing required elements.');
    }
    return library as Maps3DModule;
  } catch (error) {
    throw new MapsLoadError('load', 'The 3D map library could not start.', error instanceof Error ? error.message : String(error));
  }
}

export function maskKey(key: string): string {
  const clean = key.trim();
  if (clean.length <= 10) return '••••••••';
  return `${clean.slice(0, 6)}••••••••${clean.slice(-4)}`;
}

import type { DriveAction, DriveInput } from './types';

const KEY_ACTIONS: Record<string, DriveAction> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'throttle',
  KeyW: 'throttle',
  ArrowDown: 'brake',
  KeyS: 'brake',
  Space: 'handbrake',
};

export type HeldState = Record<DriveAction, boolean>;

const EMPTY_HELD: HeldState = { left: false, right: false, throttle: false, brake: false, handbrake: false };

/**
 * Merges keyboard and multi-touch input. Each finger is tracked separately so
 * steering and throttle work at the same time.
 */
export class DriveControls {
  private keys = new Set<string>();
  private pointers = new Map<number, DriveAction>();
  private enabled = true;
  private bound = false;
  private held: HeldState = { ...EMPTY_HELD };

  onHeldChange?: (held: HeldState) => void;
  onFirstInput?: () => void;

  private readonly handleKeyDown = (event: KeyboardEvent) => {
    if (!this.enabled) return;
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
    const action = KEY_ACTIONS[event.code];
    if (!action) return;
    event.preventDefault();
    if (!event.repeat) this.onFirstInput?.();
    this.keys.add(event.code);
    this.publish();
  };

  private readonly handleKeyUp = (event: KeyboardEvent) => {
    if (KEY_ACTIONS[event.code]) {
      this.keys.delete(event.code);
      this.publish();
    }
  };

  private readonly handleBlur = () => {
    this.reset();
  };

  attach(): void {
    if (this.bound) return;
    this.bound = true;
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  detach(): void {
    if (!this.bound) return;
    this.bound = false;
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.reset();
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    if (!enabled) this.reset();
  }

  pointerDown(action: DriveAction, pointerId: number, element: HTMLElement): void {
    if (!this.enabled) return;
    this.onFirstInput?.();
    this.pointers.set(pointerId, action);
    try {
      element.setPointerCapture(pointerId);
    } catch {
      // Pointer capture is best-effort (some embedded browsers reject it).
    }
    this.publish();
  }

  pointerUp(pointerId: number): void {
    if (this.pointers.delete(pointerId)) this.publish();
  }

  reset(): void {
    this.keys.clear();
    this.pointers.clear();
    this.publish();
  }

  private publish(): void {
    const active = new Set<DriveAction>(this.pointers.values());
    for (const key of this.keys) {
      const action = KEY_ACTIONS[key];
      if (action) active.add(action);
    }
    const next: HeldState = {
      left: active.has('left'),
      right: active.has('right'),
      throttle: active.has('throttle'),
      brake: active.has('brake'),
      handbrake: active.has('handbrake'),
    };
    const changed = (Object.keys(next) as DriveAction[]).some((key) => next[key] !== this.held[key]);
    this.held = next;
    if (changed) this.onHeldChange?.({ ...next });
  }

  /** Current steering (-1..1), throttle, brake, and handbrake. */
  getInput(): DriveInput {
    if (!this.enabled) return { throttle: 0, brake: 0, steer: 0, handbrake: false };
    const active = new Set<DriveAction>(this.pointers.values());
    for (const key of this.keys) {
      const action = KEY_ACTIONS[key];
      if (action) active.add(action);
    }
    return {
      throttle: active.has('throttle') ? 1 : 0,
      brake: active.has('brake') ? 1 : 0,
      steer: (active.has('right') ? 1 : 0) - (active.has('left') ? 1 : 0),
      handbrake: active.has('handbrake'),
    };
  }

}

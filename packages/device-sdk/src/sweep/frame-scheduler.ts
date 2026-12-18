/**
 * Asks for a callback before the next repaint. The callback only triggers a
 * repaint; the time to draw comes from the injected clock, never from the
 * scheduler. Tests pass a manual scheduler.
 */
export interface FrameScheduler {
  /** Runs `callback` once before the next repaint and returns a handle for {@link FrameScheduler.cancel}. */
  request(callback: () => void): number;
  /** Cancels a request that has not run yet. */
  cancel(handle: number): void;
}

/** A {@link FrameScheduler} backed by `requestAnimationFrame` and `cancelAnimationFrame`. */
export function createBrowserFrameScheduler(): FrameScheduler {
  return {
    request(callback: () => void): number {
      return window.requestAnimationFrame(() => {
        callback();
      });
    },
    cancel(handle: number): void {
      window.cancelAnimationFrame(handle);
    },
  };
}

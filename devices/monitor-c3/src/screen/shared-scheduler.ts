import { createEffect } from "solid-js";

import type { FrameScheduler } from "@openresus/device-sdk/sweep";

import type { Accessor } from "solid-js";

/**
 * One frame trigger for many canvases: the callbacks that are requested before the next frame
 * run together in one callback of the base scheduler. The twelve cells of the diagnostic ECG
 * paint in the same frame, so they need one animation frame request between them, not twelve (a
 * test browser with a fake clock handles every request as a timer of its own).
 *
 * @param base - The scheduler that triggers the frames.
 * @returns A scheduler that makes one request of the base scheduler for all requests of a frame.
 */
export function createSharedScheduler(base: FrameScheduler): FrameScheduler {
  let pending = new Map<number, () => void>();
  let next = 1;
  let handle: number | undefined;
  const run = (): void => {
    handle = undefined;
    const callbacks = [...pending.values()];
    pending = new Map();
    for (const callback of callbacks) {
      callback();
    }
  };
  return {
    request: (callback): number => {
      const id = next;
      next += 1;
      pending.set(id, callback);
      handle ??= base.request(run);
      return id;
    },
    cancel: (id): void => {
      pending.delete(id);
      if (pending.size === 0 && handle !== undefined) {
        base.cancel(handle);
        handle = undefined;
      }
    },
  };
}

/**
 * A frame trigger that stops while a condition holds: a request made while it holds is kept, and
 * runs through the base scheduler when the condition ends. The monitoring canvases stay mounted and
 * hidden while the diagnostic ECG covers them; they draw nothing then, and on the next frame they
 * draw the picture of the clock of that frame (the sweep is a function of the clock).
 *
 * @param base - The scheduler that triggers the frames.
 * @param paused - Whether the frames stop.
 * @returns The scheduler; it must be created inside a reactive owner.
 */
export function createPausableScheduler(
  base: FrameScheduler,
  paused: Accessor<boolean>,
): FrameScheduler {
  const held = new Map<number, () => void>();
  const running = new Map<number, number>();
  let next = 1;
  const start = (id: number, callback: () => void): void => {
    running.set(
      id,
      base.request(() => {
        running.delete(id);
        callback();
      }),
    );
  };
  createEffect(() => {
    if (!paused()) {
      const waiting = [...held];
      held.clear();
      for (const [id, callback] of waiting) {
        start(id, callback);
      }
    }
  });
  return {
    request: (callback): number => {
      const id = next;
      next += 1;
      if (paused()) {
        held.set(id, callback);
      } else {
        start(id, callback);
      }
      return id;
    },
    cancel: (id): void => {
      held.delete(id);
      const handle = running.get(id);
      if (handle !== undefined) {
        base.cancel(handle);
        running.delete(id);
      }
    },
  };
}

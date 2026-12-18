import { createRoot, createSignal } from "solid-js";
import { describe, expect, it } from "vitest";

import type { FrameScheduler } from "@openresus/device-sdk/sweep";

import { ManualScheduler } from "./canvas.test-support.js";
import { createPausableScheduler, createSharedScheduler } from "./shared-scheduler.js";

/** Counts the requests that reach the base scheduler. */
class CountingScheduler extends ManualScheduler {
  public requests = 0;

  public override request(callback: () => void): number {
    this.requests += 1;
    return super.request(callback);
  }
}

describe("the shared frame scheduler", () => {
  it("C3-L12-012 runs the callbacks of one frame together on one request of the base scheduler", () => {
    const base = new CountingScheduler();
    const shared = createSharedScheduler(base);
    const ran: number[] = [];
    for (let cell = 0; cell < 12; cell += 1) {
      shared.request(() => ran.push(cell));
    }
    expect(base.requests).toBe(1);
    base.fire();
    expect(ran).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it("C3-L12-012 lets a callback ask for the next frame while it runs", () => {
    const base = new CountingScheduler();
    const shared = createSharedScheduler(base);
    let frames = 0;
    const tick = (): void => {
      frames += 1;
      shared.request(tick);
    };
    shared.request(tick);
    base.fire();
    base.fire();
    expect(frames).toBe(2);
    expect(base.requests).toBe(3);
  });

  it("C3-L12-012 does not run a cancelled callback and cancels the base request when none is left", () => {
    const base = new CountingScheduler();
    const shared = createSharedScheduler(base);
    const ran: string[] = [];
    const first = shared.request(() => ran.push("first"));
    const second = shared.request(() => ran.push("second"));
    shared.cancel(first);
    base.fire();
    expect(ran).toEqual(["second"]);
    const third = shared.request(() => ran.push("third"));
    shared.cancel(third);
    shared.cancel(second);
    base.fire();
    expect(ran).toEqual(["second"]);
  });
});

/** What {@link pausable} makes. */
interface PausableRig {
  readonly base: CountingScheduler;
  readonly scheduler: FrameScheduler;
  readonly setPaused: (paused: boolean) => void;
  readonly dispose: () => void;
}

/** A pausable scheduler over a counting base, and the switch of its pause. */
function pausable(initiallyPaused: boolean): PausableRig {
  const base = new CountingScheduler();
  return createRoot((dispose) => {
    const [paused, setPaused] = createSignal(initiallyPaused);
    return { base, scheduler: createPausableScheduler(base, paused), setPaused, dispose };
  });
}

describe("the pausable frame scheduler", () => {
  it("C3-L12-008 forwards a request at once while it runs and keeps it while it is paused", () => {
    const { base, scheduler, setPaused, dispose } = pausable(false);
    const ran: string[] = [];
    scheduler.request(() => ran.push("running"));
    expect(base.requests).toBe(1);
    setPaused(true);
    base.fire();
    expect(ran).toEqual(["running"]);
    scheduler.request(() => ran.push("held"));
    expect(base.requests).toBe(1);
    base.fire();
    expect(ran).toEqual(["running"]);
    setPaused(false);
    expect(base.requests).toBe(2);
    base.fire();
    expect(ran).toEqual(["running", "held"]);
    dispose();
  });

  it("C3-L12-008 does not run a request cancelled while it was held or while it waited for its frame", () => {
    const { base, scheduler, setPaused, dispose } = pausable(true);
    const ran: string[] = [];
    scheduler.cancel(scheduler.request(() => ran.push("held")));
    setPaused(false);
    scheduler.cancel(scheduler.request(() => ran.push("waiting")));
    base.fire();
    expect(ran).toEqual([]);
    dispose();
  });
});

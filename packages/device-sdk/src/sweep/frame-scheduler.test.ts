import { afterEach, describe, expect, it, vi } from "vitest";

import { createBrowserFrameScheduler } from "./frame-scheduler.js";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("browser frame scheduler", () => {
  it("repaints on requestAnimationFrame and passes the handle back", () => {
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      frames.push(callback);
      return 41;
    });
    const calls: string[] = [];
    const handle = createBrowserFrameScheduler().request(() => {
      calls.push("frame");
    });
    expect(handle).toBe(41);
    expect(calls).toEqual([]);
    frames[0]?.(16.7);
    expect(calls).toEqual(["frame"]);
  });

  it("cancels with cancelAnimationFrame", () => {
    const cancel = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => undefined);
    createBrowserFrameScheduler().cancel(41);
    expect(cancel).toHaveBeenCalledWith(41);
  });
});

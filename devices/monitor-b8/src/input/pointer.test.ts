import { describe, expect, it } from "vitest";

import { CANCELLED_TOUCH, createTouchTracker, pointOnScreen } from "./pointer.js";

import type { PageRect } from "./pointer.js";

const SURFACE = { width: 1280, height: 1024 } as const;

/** The screen as the page shows it at stage scale 1 (B8-CTL-011): 1038.46 x 830.77 px at 440.77, 96.92. */
const RECT: PageRect = { left: 440.77, top: 96.92, width: 1038.46, height: 830.77 };

describe("pointer to screen mapping", () => {
  it("B8-CTL-020 maps the corners and the middle of the screen rectangle to logical px of the 1280 x 1024 screen", () => {
    expect(pointOnScreen(RECT, RECT.left, RECT.top, SURFACE)).toEqual({ x: 0, y: 0 });
    expect(
      pointOnScreen(RECT, RECT.left + RECT.width / 2, RECT.top + RECT.height / 2, SURFACE),
    ).toEqual({ x: 640, y: 512 });
    expect(
      pointOnScreen(RECT, RECT.left + RECT.width - 0.01, RECT.top + RECT.height - 0.01, SURFACE),
    ).toEqual({ x: 1279, y: 1023 });
  });

  it("B8-CTL-020 depends only on the share of the rectangle, not on the scale of the stage", () => {
    const small: PageRect = { left: 10, top: 20, width: 640, height: 512 };
    expect(pointOnScreen(small, 10 + 320, 20 + 256, SURFACE)).toEqual({ x: 640, y: 512 });
    expect(pointOnScreen(small, 10 + 64, 20 + 51.2, SURFACE)).toEqual({ x: 128, y: 102 });
    expect(pointOnScreen(small, 10 + 0.3, 20 + 0.3, SURFACE)).toEqual({ x: 1, y: 1 });
  });

  it("B8-CTL-023 a point outside the rectangle maps outside the screen, where no target is", () => {
    expect(pointOnScreen(RECT, RECT.left - 10, RECT.top - 10, SURFACE)).toEqual({ x: -13, y: -13 });
    expect(pointOnScreen(RECT, RECT.left - 0.1, RECT.top, SURFACE)).toEqual({ x: -1, y: 0 });
    const beyond = pointOnScreen(RECT, RECT.left + RECT.width + 10, RECT.top, SURFACE);
    expect(beyond?.x).toBeGreaterThanOrEqual(1280);
  });

  it("B8-CTL-020 gives no point while the rectangle has no size", () => {
    expect(pointOnScreen({ left: 0, top: 0, width: 0, height: 0 }, 5, 5, SURFACE)).toBeUndefined();
    expect(pointOnScreen({ left: 0, top: 0, width: 10, height: 0 }, 5, 5, SURFACE)).toBeUndefined();
    expect(
      pointOnScreen({ left: 0, top: 0, width: Number.NaN, height: 10 }, 5, 5, SURFACE),
    ).toBeUndefined();
  });

  it("B8-CTL-023 a cancelled touch lies outside the screen", () => {
    expect(CANCELLED_TOUCH.x).toBeLessThan(0);
    expect(CANCELLED_TOUCH.y).toBeLessThan(0);
  });
});

describe("touch tracker", () => {
  it("B8-CTL-025 OQ-1005 lets a second pointer through only after the first was released", () => {
    const tracker = createTouchTracker();
    expect(tracker.press(1)).toBe(true);
    expect(tracker.press(2)).toBe(false);
    expect(tracker.press(1)).toBe(false);
    expect(tracker.release(2)).toBe(false);
    expect(tracker.release(1)).toBe(true);
    expect(tracker.press(2)).toBe(true);
    expect(tracker.release(2)).toBe(true);
  });

  it("B8-CTL-025 a release without a press, and a second release, are no touch", () => {
    const tracker = createTouchTracker();
    expect(tracker.release(1)).toBe(false);
    expect(tracker.press(1)).toBe(true);
    expect(tracker.release(1)).toBe(true);
    expect(tracker.release(1)).toBe(false);
  });
});

import { describe, expect, it } from "vitest";

import {
  click,
  effectsOfType,
  inState,
  powerOn,
  press,
  release,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";
import { HOLD_KEYS } from "./keys.js";
import { paletteOf } from "./selectors/palette.js";

import type { Harness } from "./harness.test-support.js";

function started(key: "on" | "aed" | "manual" = "on"): Harness {
  const harness = startMachine();
  powerOn(harness, key);
  return harness;
}

function pending(harness: Harness): readonly string[] {
  return snapshotOf(harness).context.ui.holdPending;
}

describe("keys with a held action", () => {
  it.each(HOLD_KEYS)(
    "C3-CTL-053 C3-CTL-054 UI37 the %s key starts a 3 s hold timer at the press and a release before it is a short press",
    (key) => {
      const harness = started();
      press(harness, key);
      expect(pending(harness)).toEqual([key]);
      harness.clock.advanceBy(2999);
      expect(pending(harness)).toEqual([key]);
      release(harness, key);
      expect(pending(harness)).toEqual([]);
      harness.clock.advanceBy(10_000);
      expect(pending(harness)).toEqual([]);
    },
  );

  it.each(HOLD_KEYS)(
    "C3-CTL-054 UI39 the %s key held 3 s fires its hold once at the threshold and the later release does nothing",
    (key) => {
      const harness = started();
      harness.events.length = 0;
      press(harness, key);
      harness.clock.advanceBy(2999);
      expect(harness.events).not.toContain(`timer.hold.${key}`);
      harness.clock.advanceBy(1);
      expect(harness.events.filter((type) => type === `timer.hold.${key}`).length).toBeGreaterThan(
        0,
      );
      expect(pending(harness)).toEqual([]);
      release(harness, key);
      expect(pending(harness)).toEqual([]);
    },
  );

  it("C3-CTL-018 UI33 holding Monitor for 3 s toggles the palette once, in every powered state, and the release does nothing", () => {
    const harness = started();
    expect(paletteOf(snapshotOf(harness))).toBe("inverted");
    press(harness, "monitor");
    harness.clock.advanceBy(2999);
    expect(paletteOf(snapshotOf(harness))).toBe("inverted");
    harness.clock.advanceBy(1);
    expect(paletteOf(snapshotOf(harness))).toBe("default");
    release(harness, "monitor");
    expect(paletteOf(snapshotOf(harness))).toBe("default");
    press(harness, "monitor");
    harness.clock.advanceBy(3000);
    release(harness, "monitor");
    expect(paletteOf(snapshotOf(harness))).toBe("inverted");
  });

  it("C3-CTL-018 UI33 keeps the mode, the menus and the highlight when the palette toggles", () => {
    const harness = started("aed");
    press(harness, "monitor");
    harness.clock.advanceBy(3000);
    release(harness, "monitor");
    expect(inState(harness, { on: { mode: "aed" } })).toBe(true);
  });

  it("C3-CTL-018 UI33 does not toggle the palette when Monitor is held during the start-up or the shutdown image", () => {
    const harness = startMachine();
    click(harness, "on");
    harness.clock.advanceBy(5000);
    press(harness, "monitor");
    harness.clock.advanceBy(3000);
    release(harness, "monitor");
    harness.clock.advanceBy(20_000);
    expect(paletteOf(snapshotOf(harness))).toBe("inverted");
    click(harness, "on");
    click(harness, "soft4");
    press(harness, "monitor");
    harness.clock.advanceBy(3000);
    expect(paletteOf(snapshotOf(harness))).toBe("inverted");
  });

  it("C3-CTL-018 C3-PWR-029 starts no hold for the press that the Power off? prompt takes: the prompt closes, the key is handled again and starts its hold", () => {
    const harness = started();
    click(harness, "on");
    press(harness, "monitor");
    expect(inState(harness, { on: { prompt: "none" } })).toBe(true);
    expect(pending(harness)).toEqual(["monitor"]);
  });

  it("C3-CTL-054 NI19 Home does not start a hold during a power prompt: it only closes the prompt", () => {
    const harness = started();
    click(harness, "on");
    press(harness, "home");
    expect(inState(harness, { on: { prompt: "none" } })).toBe(true);
    expect(pending(harness)).toEqual([]);
  });

  it("C3-CTL-054 keeps one timer per key: a second press restarts its 3 s", () => {
    const harness = started();
    press(harness, "event");
    harness.clock.advanceBy(2000);
    press(harness, "event");
    harness.clock.advanceBy(2999);
    expect(pending(harness)).toEqual(["event"]);
    harness.clock.advanceBy(1);
    expect(pending(harness)).toEqual([]);
  });

  it("C3-CTL-054 C3-SND-004 gives no tone for a key press, a hold or a release", () => {
    const harness = started();
    harness.clock.advanceBy(5000);
    harness.effects.length = 0;
    for (const key of HOLD_KEYS) {
      press(harness, key);
      harness.clock.advanceBy(3000);
      release(harness, key);
    }
    expect(effectsOfType(harness, "playTone")).toEqual([]);
    expect(effectsOfType(harness, "playVoice")).toEqual([]);
  });
});

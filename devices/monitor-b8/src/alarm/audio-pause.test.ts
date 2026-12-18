import { describe, expect, it } from "vitest";

import {
  PAUSE_ALL_MS,
  FIRST_PAUSE_MS,
  allPause,
  countdownText,
  extendedPause,
  firstPause,
  nextCountdownEdgeMs,
  noPause,
  pauseEndsAtMs,
  pauseIsOver,
} from "./audio-pause.js";

describe("MonitorB8 audio pause state", () => {
  it("B8-ALM-120 B8-ALM-125 B8-ALM-126 B8-ALM-132 B8-SET-228 the pauses last 2 min, alarms.pauseExtendedMin (2 or 5 min) and 5 min, and only Pause All Audio for 5 min lets nothing through", () => {
    expect(FIRST_PAUSE_MS).toBe(120_000);
    expect(PAUSE_ALL_MS).toBe(300_000);
    expect(firstPause(1000)).toMatchObject({
      kind: "first",
      startedAtMs: 1000,
      durationMs: 120_000,
      allowsBreakthrough: true,
    });
    expect(extendedPause(0, 2).durationMs).toBe(120_000);
    expect(extendedPause(0, 5)).toMatchObject({ kind: "extended", durationMs: 300_000 });
    expect(allPause(0)).toMatchObject({
      kind: "all5",
      durationMs: 300_000,
      allowsBreakthrough: false,
    });
    expect(extendedPause(0, 5).allowsBreakthrough).toBe(true);
  });

  it.each([
    [0, "2:00"],
    [1, "2:00"],
    [999, "2:00"],
    [1000, "1:59"],
    [1999, "1:59"],
    [2000, "1:58"],
    [60_000, "1:00"],
    [60_001, "1:00"],
    [61_000, "0:59"],
    [119_000, "0:01"],
    [119_999, "0:01"],
    [120_000, "0:00"],
    [130_000, "0:00"],
  ])(
    "B8-ALM-131 AP09 the countdown of the first pause shows %i ms after the press as %s, rounded up to whole seconds",
    (afterMs, text) => {
      expect(countdownText(firstPause(5000), 5000 + afterMs)).toBe(text);
    },
  );

  it("B8-ALM-131 the countdown of a 5 min pause starts at 5:00 and a time before the start does not exceed the full time", () => {
    expect(countdownText(allPause(0), 0)).toBe("5:00");
    expect(countdownText(allPause(10_000), 0)).toBe("5:00");
    expect(countdownText(extendedPause(0, 5), 61_000)).toBe("3:59");
  });

  it("B8-ALM-131 without a pause there is no countdown, no end time and no edge", () => {
    expect(countdownText(noPause(), 0)).toBeUndefined();
    expect(pauseEndsAtMs(noPause())).toBeUndefined();
    expect(nextCountdownEdgeMs(noPause(), 0)).toBeUndefined();
    expect(pauseIsOver(noPause(), 1_000_000)).toBe(false);
  });

  it("B8-ALM-128 AP06 a pause is over exactly when its countdown reaches 0:00", () => {
    const pause = firstPause(0);
    expect(pauseEndsAtMs(pause)).toBe(120_000);
    expect(pauseIsOver(pause, 119_999)).toBe(false);
    expect(pauseIsOver(pause, 120_000)).toBe(true);
  });

  it("B8-ALM-131 AP09 the countdown changes at each whole second after the press", () => {
    const pause = firstPause(250);
    expect(nextCountdownEdgeMs(pause, 250)).toBe(1250);
    expect(nextCountdownEdgeMs(pause, 1249)).toBe(1250);
    expect(nextCountdownEdgeMs(pause, 1250)).toBe(2250);
    expect(nextCountdownEdgeMs(pause, 0)).toBe(1250);
  });
});

import { describe, expect, it } from "vitest";

import { RunStateSchema } from "@openresus/protocol";

import { countdownText, elapsedShareNow, leftNowMs, liveScenarioMs } from "./scenario-time.js";

function run(
  overrides: Readonly<Record<string, unknown>> = {},
): ReturnType<typeof RunStateSchema.parse> {
  return RunStateSchema.parse({
    phase: "running",
    startedAtMs: 10_000,
    endedAtMs: null,
    cycleStartedAtMs: 10_000,
    ...overrides,
  });
}

describe("the scenario clock", () => {
  it("is the run time: the session time minus the start and the finished pauses", () => {
    expect(liveScenarioMs(run(), 70_000)).toBe(60_000);
    expect(liveScenarioMs(run({ pausedTotalMs: 20_000 }), 70_000)).toBe(40_000);
  });

  it("stands still while the run is paused and after it ended", () => {
    const paused = run({ paused: true, pauseStartedAtMs: 40_000 });
    expect(liveScenarioMs(paused, 40_000)).toBe(30_000);
    expect(liveScenarioMs(paused, 400_000)).toBe(30_000);
    expect(liveScenarioMs(run({ phase: "ended", endedAtMs: 50_000 }), 400_000)).toBe(40_000);
  });

  it("is 0 before the run and before the first state", () => {
    expect(liveScenarioMs(undefined, 70_000)).toBe(0);
    expect(
      liveScenarioMs(
        run({ phase: "preparation", startedAtMs: null, cycleStartedAtMs: null }),
        70_000,
      ),
    ).toBe(0);
  });
});

describe("the time left", () => {
  it("takes the time since the view was sent off what the server counted down", () => {
    expect(leftNowMs(100_000, 120_000, 100_000)).toBe(120_000);
    expect(leftNowMs(100_000, 120_000, 160_000)).toBe(60_000);
    expect(leftNowMs(100_000, 120_000, 220_000)).toBe(0);
    expect(leftNowMs(100_000, 120_000, 900_000)).toBe(0);
  });

  it("never counts up when the clock reads before the send", () => {
    expect(leftNowMs(100_000, 5_000, 90_000)).toBe(5_000);
  });

  it("works out the elapsed share from the share and the time left of the view", () => {
    // 40 % elapsed and 120 s left: the whole time is 200 s.
    expect(elapsedShareNow(0.4, 120_000, 120_000)).toBeCloseTo(0.4);
    expect(elapsedShareNow(0.4, 120_000, 60_000)).toBeCloseTo(0.7);
    expect(elapsedShareNow(0.4, 120_000, 0)).toBe(1);
  });

  it("shows a full share for a transition that is due or has no time left", () => {
    expect(elapsedShareNow(1, 0, 0)).toBe(1);
    expect(elapsedShareNow(0, 0, 10)).toBe(1);
  });

  it("rounds a countdown up to the second so that 0:00 means nothing is left", () => {
    expect(countdownText(5_000)).toBe("0:05");
    expect(countdownText(4_200)).toBe("0:05");
    expect(countdownText(1)).toBe("0:01");
    expect(countdownText(0)).toBe("0:00");
    expect(countdownText(-50)).toBe("0:00");
    expect(countdownText(61_000)).toBe("1:01");
  });
});

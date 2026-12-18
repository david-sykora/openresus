import { describe, expect, it } from "vitest";

import { showPatient } from "../monitoring/rig.test-support.js";
import { NIBP_READY_MS } from "./constants.js";
import { holdOnToPowerOff, powerOn, send, startMachine, tapOn } from "./harness.test-support.js";
import {
  CUFF_ON,
  finishMeasurement,
  intervalIs,
  moduleIs,
  nibpMachine,
  nibpOf,
  nibpProfile,
  pressNibp,
  removeCuff,
  rngWithDuration,
  shown,
  startMeasurement,
  viewOf,
} from "./nibp-rig.test-support.js";

/** A measurement of 40 s, so that the clock of a test needs no guess. */
const FORTY_SECONDS = rngWithDuration(40_000);

function countdown(harness: Parameters<typeof viewOf>[0]): string | undefined {
  return viewOf(harness).countdown;
}

describe("NB10 NB11 NB12 interval countdown", () => {
  it("NB10 L15-NBP-005 L15-SCR-085 an interval from the menu starts the countdown MM:SS at the interval", () => {
    const harness = nibpMachine();
    expect(countdown(harness)).toBeUndefined();
    send(harness, { type: "ui.nibpInterval", minutes: 5 });
    expect(intervalIs(harness, "counting")).toBe(true);
    expect(countdown(harness)).toBe("05:00");
  });

  it("NB12 L15-NBP-005 the countdown goes down once per second", () => {
    const harness = nibpMachine();
    send(harness, { type: "ui.nibpInterval", minutes: 5 });
    harness.clock.advanceBy(1);
    expect(countdown(harness)).toBe("05:00");
    harness.clock.advanceBy(999);
    expect(countdown(harness)).toBe("04:59");
    harness.clock.advanceBy(61_000);
    expect(countdown(harness)).toBe("03:58");
  });

  it("NB12 the countdown reads 00:01 in the last second", () => {
    const harness = nibpMachine();
    send(harness, { type: "ui.nibpInterval", minutes: 2 });
    harness.clock.advanceBy(119_000);
    expect(countdown(harness)).toBe("00:01");
  });

  it.each([2, 3, 5, 10, 15, 30, 60] as const)(
    "NB10 L15-NBP-005 the interval of %s min counts down from MM:00",
    (minutes) => {
      const harness = nibpMachine();
      send(harness, { type: "ui.nibpInterval", minutes });
      expect(countdown(harness)).toBe(`${String(minutes).padStart(2, "0")}:00`);
      expect(nibpOf(harness).interval).toBe(minutes);
    },
  );

  it("NB11 L15-NBP-005 Off removes the countdown and stops the interval", () => {
    const harness = nibpMachine();
    send(harness, { type: "ui.nibpInterval", minutes: 2 });
    harness.clock.advanceBy(30_000);
    send(harness, { type: "ui.nibpInterval", minutes: "off" });
    expect(intervalIs(harness, "off")).toBe(true);
    expect(countdown(harness)).toBeUndefined();
    harness.clock.advanceBy(300_000);
    expect(moduleIs(harness, "measuring")).toBe(false);
    expect(nibpOf(harness).dueAtMs).toBeUndefined();
  });

  it("NB10 L15-NBP-005 another interval while counting starts the countdown again", () => {
    const harness = nibpMachine();
    send(harness, { type: "ui.nibpInterval", minutes: 5 });
    harness.clock.advanceBy(60_000);
    send(harness, { type: "ui.nibpInterval", minutes: 10 });
    expect(countdown(harness)).toBe("10:00");
    harness.clock.advanceBy(120_000);
    expect(moduleIs(harness, "measuring")).toBe(false);
  });

  it("NB11 Off while it is already off changes nothing", () => {
    const harness = nibpMachine();
    send(harness, { type: "ui.nibpInterval", minutes: "off" });
    expect(intervalIs(harness, "off")).toBe(true);
    expect(nibpOf(harness).interval).toBe("off");
  });

  it("NB01 NB10 L15-SET-076 a setup interval other than Off counts when the module is ready", () => {
    const harness = startMachine({ setup: nibpProfile({ nibpIntervalMin: 3 }) });
    powerOn(harness);
    expect(intervalIs(harness, "off")).toBe(true);
    expect(countdown(harness)).toBeUndefined();
    harness.clock.advanceBy(NIBP_READY_MS);
    expect(intervalIs(harness, "counting")).toBe(true);
    expect(countdown(harness)).toBe("03:00");
  });

  it("NB01 L15-SET-076 the setup interval Off starts no countdown", () => {
    const harness = nibpMachine();
    expect(intervalIs(harness, "off")).toBe(true);
  });

  it("NB10 OQ-351 an interval set from the menu is gone after power off and on: the setup interval counts again", () => {
    const harness = nibpMachine({}, { setup: nibpProfile({ nibpIntervalMin: 3 }) });
    send(harness, { type: "ui.nibpInterval", minutes: "off" });
    holdOnToPowerOff(harness);
    tapOn(harness);
    harness.clock.advanceBy(8000 + NIBP_READY_MS);
    expect(intervalIs(harness, "counting")).toBe(true);
    expect(nibpOf(harness).interval).toBe(3);
  });

  it("NB11 TOP11 power off ends the interval", () => {
    const harness = nibpMachine();
    send(harness, { type: "ui.nibpInterval", minutes: 2 });
    holdOnToPowerOff(harness);
    harness.clock.advanceBy(600_000);
    expect(harness.actions.filter((action) => action.type === "nibpMeasured")).toEqual([]);
    expect(nibpOf(harness).dueAtMs).toBeUndefined();
  });
});

describe("NB05 NB06 interval measurement", () => {
  it("NB05 L15-NBP-005 a measurement starts when the countdown reaches 0: kind auto, LED lit", () => {
    const harness = nibpMachine({}, { rng: FORTY_SECONDS });
    send(harness, { type: "ui.nibpInterval", minutes: 2 });
    harness.clock.advanceBy(119_999);
    expect(moduleIs(harness, "measuring")).toBe(false);
    harness.clock.advanceBy(1);
    expect(moduleIs(harness, "measuring")).toBe(true);
    expect(nibpOf(harness).measure?.kind).toBe("auto");
    expect(viewOf(harness)).toMatchObject({ measuring: true, countdown: undefined });
  });

  it("NB05 an interval measurement restarts the interval at its end, and the countdown is hidden while it runs", () => {
    const harness = nibpMachine({}, { rng: FORTY_SECONDS });
    send(harness, { type: "ui.nibpInterval", minutes: 2 });
    harness.clock.advanceBy(120_000);
    harness.clock.advanceBy(20_000);
    expect(countdown(harness)).toBeUndefined();
    harness.clock.advanceBy(20_000);
    expect(moduleIs(harness, "idle")).toBe(true);
    expect(countdown(harness)).toBe("02:00");
    expect(viewOf(harness).result).toEqual({ systolic: 120, diastolic: 80, mean: 93 });
    harness.clock.advanceBy(120_000);
    expect(moduleIs(harness, "measuring")).toBe(true);
  });

  it("NB05 L15-NBP-005 the interval measurement repeats and sends a result each time", () => {
    const harness = nibpMachine({}, { rng: FORTY_SECONDS });
    send(harness, { type: "ui.nibpInterval", minutes: 2 });
    harness.clock.advanceBy(3 * 160_000);
    expect(harness.actions.filter((action) => action.type === "nibpMeasured")).toHaveLength(3);
  });

  it("NB06 L15-NBP-005 L15-NBP-002 the interval without a cuff shows NIBP Check Cuff for 3 s and restarts at once", () => {
    const harness = nibpMachine({ attachments: { nibpCuff: false } });
    send(harness, { type: "ui.nibpInterval", minutes: 2 });
    harness.clock.advanceBy(120_000);
    expect(shown(harness)).toContain("nibpCheckCuff");
    expect(moduleIs(harness, "measuring")).toBe(false);
    expect(countdown(harness)).toBe("02:00");
    harness.clock.advanceBy(3000);
    expect(shown(harness)).not.toContain("nibpCheckCuff");
    showPatient(harness, CUFF_ON);
    harness.clock.advanceBy(117_000);
    expect(moduleIs(harness, "measuring")).toBe(true);
  });

  it("NB09 L15-NBP-004 L15-NBP-005 cancelling an interval measurement shows Auto NIBP Cancelled for 3 s and restarts the interval", () => {
    const harness = nibpMachine({}, { rng: FORTY_SECONDS });
    send(harness, { type: "ui.nibpInterval", minutes: 2 });
    harness.clock.advanceBy(120_000);
    harness.clock.advanceBy(10_000);
    pressNibp(harness);
    expect(moduleIs(harness, "idle")).toBe(true);
    expect(shown(harness)).toEqual(["autoNibpCancelled"]);
    expect(countdown(harness)).toBe("02:00");
    harness.clock.advanceBy(3000);
    expect(shown(harness)).toEqual([]);
    harness.clock.advanceBy(117_000);
    expect(moduleIs(harness, "measuring")).toBe(true);
  });

  it("NB09 L15-NBP-004 cancelling a manual measurement shows no message", () => {
    const harness = nibpMachine({}, { rng: FORTY_SECONDS });
    startMeasurement(harness);
    pressNibp(harness);
    expect(shown(harness)).toEqual([]);
  });

  it("NB14 OQ-187 the cuff coming off during an interval measurement ends it silently and restarts the interval", () => {
    const harness = nibpMachine({}, { rng: FORTY_SECONDS });
    send(harness, { type: "ui.nibpInterval", minutes: 2 });
    harness.clock.advanceBy(130_000);
    removeCuff(harness);
    expect(moduleIs(harness, "idle")).toBe(true);
    expect(shown(harness)).toEqual([]);
    expect(countdown(harness)).toBe("02:00");
  });

  it("NB05 an interval set while a measurement runs counts from the moment it was set", () => {
    const harness = nibpMachine({}, { rng: FORTY_SECONDS });
    startMeasurement(harness);
    harness.clock.advanceBy(10_000);
    send(harness, { type: "ui.nibpInterval", minutes: 2 });
    expect(countdown(harness)).toBeUndefined();
    finishMeasurement(harness);
    expect(moduleIs(harness, "idle")).toBe(true);
    expect(countdown(harness)).toBe("01:30");
  });

  it("NB11 Off while the interval measurement runs stops the interval", () => {
    const harness = nibpMachine({}, { rng: FORTY_SECONDS });
    send(harness, { type: "ui.nibpInterval", minutes: 2 });
    harness.clock.advanceBy(130_000);
    send(harness, { type: "ui.nibpInterval", minutes: "off" });
    finishMeasurement(harness);
    expect(intervalIs(harness, "off")).toBe(true);
    harness.clock.advanceBy(600_000);
    expect(moduleIs(harness, "measuring")).toBe(false);
  });

  it("NB10 another interval while the interval measurement runs applies from its end", () => {
    const harness = nibpMachine({}, { rng: FORTY_SECONDS });
    send(harness, { type: "ui.nibpInterval", minutes: 2 });
    harness.clock.advanceBy(130_000);
    send(harness, { type: "ui.nibpInterval", minutes: 5 });
    finishMeasurement(harness);
    expect(countdown(harness)).toBe("05:00");
  });
});

describe("NB04 manual start and the interval", () => {
  it("NB04 L15-NBP-005 a manual measurement restarts the interval at its start and hides the countdown", () => {
    const harness = nibpMachine({}, { rng: FORTY_SECONDS });
    send(harness, { type: "ui.nibpInterval", minutes: 2 });
    harness.clock.advanceBy(100_000);
    expect(countdown(harness)).toBe("00:20");
    pressNibp(harness);
    expect(countdown(harness)).toBeUndefined();
    harness.clock.advanceBy(40_000);
    expect(moduleIs(harness, "idle")).toBe(true);
    expect(countdown(harness)).toBe("01:20");
  });

  it("NB04 the menu row Start restarts the interval at its start as well", () => {
    const harness = nibpMachine({}, { rng: FORTY_SECONDS });
    send(harness, { type: "ui.nibpInterval", minutes: 3 });
    harness.clock.advanceBy(100_000);
    send(harness, { type: "nibp.start" });
    harness.clock.advanceBy(40_000);
    expect(countdown(harness)).toBe("02:20");
  });

  it("NB04 a cancel of a manual measurement leaves the interval where the start put it", () => {
    const harness = nibpMachine({}, { rng: FORTY_SECONDS });
    send(harness, { type: "ui.nibpInterval", minutes: 2 });
    pressNibp(harness);
    harness.clock.advanceBy(10_000);
    pressNibp(harness);
    expect(countdown(harness)).toBe("01:50");
  });

  it("NB04 a manual measurement with no interval leaves the interval off", () => {
    const harness = nibpMachine({}, { rng: FORTY_SECONDS });
    startMeasurement(harness);
    finishMeasurement(harness);
    expect(intervalIs(harness, "off")).toBe(true);
    expect(countdown(harness)).toBeUndefined();
  });
});

describe("NB13 initial pressure", () => {
  it("NB13 L15-NBP-005 the menu sets the initial pressure in every module state", () => {
    const harness = startMachine();
    powerOn(harness);
    send(harness, { type: "ui.nibpInitialPressure", mmHg: 100 });
    expect(nibpOf(harness).initialPressureMmHg).toBe(100);
    harness.clock.advanceBy(NIBP_READY_MS);
    showPatient(harness, CUFF_ON);
    pressNibp(harness);
    send(harness, { type: "ui.nibpInitialPressure", mmHg: 120 });
    expect(nibpOf(harness).initialPressureMmHg).toBe(120);
    expect(nibpOf(harness).measure?.targetMmHg).toBe(100);
  });
});

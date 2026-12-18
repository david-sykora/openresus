import { describe, expect, it } from "vitest";

import { createSeededRng } from "@openresus/kernel";

import { showPatient } from "../monitoring/rig.test-support.js";
import { patientWith } from "../screen/patient.test-support.js";
import { NIBP_MEASURE_MAX_MS, NIBP_MEASURE_MIN_MS, NIBP_READY_MS } from "./constants.js";
import {
  holdOnToPowerOff,
  powerOn,
  send,
  snapshotOf,
  startMachine,
  tapOn,
} from "./harness.test-support.js";
import { deriveLeds, ledOf } from "./leds.js";
import {
  cuffPressureAt,
  deflationEndOf,
  meanPressure,
  readingOf,
  targetPressureOf,
} from "./nibp-measure.js";
import {
  CUFF_ON,
  finishMeasurement,
  measuredActions,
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

import type { Harness } from "./harness.test-support.js";
import type { NibpMeasure } from "./nibp-context.js";

function nibpLedLit(harness: Harness): boolean {
  return ledOf(deriveLeds(snapshotOf(harness), harness.clock.now()), "nibp").lit;
}

/** A measurement of 40 s that inflates to 160 mmHg and deflates to 60 mmHg. */
const CURVE: NibpMeasure = {
  kind: "manual",
  startedAtMs: 1000,
  durationMs: 40_000,
  targetMmHg: 160,
  endMmHg: 60,
};

describe("NB01 module self-test", () => {
  it("NB01 L15-NBP-001 L15-PWR-008 the module initialises for 3 s after power on, then it is idle", () => {
    const harness = startMachine();
    powerOn(harness);
    expect(moduleIs(harness, "initializing")).toBe(true);
    harness.clock.advanceBy(NIBP_READY_MS - 1);
    expect(moduleIs(harness, "initializing")).toBe(true);
    harness.clock.advanceBy(1);
    expect(moduleIs(harness, "idle")).toBe(true);
  });

  it("NB02 L15-NBP-001 NIBP during the self-test shows NIBP Initializing for 3 s and starts nothing", () => {
    const harness = startMachine();
    powerOn(harness);
    showPatient(harness, CUFF_ON);
    harness.clock.advanceBy(1000);
    pressNibp(harness);
    expect(shown(harness)).toContain("nibpInitializing");
    expect(moduleIs(harness, "initializing")).toBe(true);
    expect(nibpLedLit(harness)).toBe(false);
    harness.clock.advanceBy(2999);
    expect(shown(harness)).toContain("nibpInitializing");
    harness.clock.advanceBy(1);
    expect(shown(harness)).not.toContain("nibpInitializing");
  });

  it("NB02 L15-NBP-001 the menu row Start during the self-test says the same", () => {
    const harness = startMachine();
    powerOn(harness);
    send(harness, { type: "nibp.start" });
    expect(shown(harness)).toContain("nibpInitializing");
    expect(nibpOf(harness).measure).toBeUndefined();
  });

  it("NB01 L15-NBP-001 the module starts its self-test again at every power on", () => {
    const harness = nibpMachine();
    holdOnToPowerOff(harness);
    tapOn(harness);
    harness.clock.advanceBy(8000);
    expect(moduleIs(harness, "initializing")).toBe(true);
  });
});

describe("NB03 NB04 start", () => {
  it("NB03 L15-NBP-002 NIBP without a cuff shows NIBP Check Cuff for 3 s and starts nothing", () => {
    const harness = nibpMachine({ attachments: { nibpCuff: false } });
    pressNibp(harness);
    expect(shown(harness)).toContain("nibpCheckCuff");
    expect(moduleIs(harness, "idle")).toBe(true);
    expect(nibpLedLit(harness)).toBe(false);
    harness.clock.advanceBy(3000);
    expect(shown(harness)).not.toContain("nibpCheckCuff");
  });

  it("NB03 L15-NBP-002 the menu row Start without a cuff says the same", () => {
    const harness = nibpMachine({ attachments: { nibpCuff: false } });
    send(harness, { type: "nibp.start" });
    expect(shown(harness)).toContain("nibpCheckCuff");
  });

  it("NB03 L15-NBP-002 no patient snapshot counts as no cuff", () => {
    const harness = startMachine();
    powerOn(harness);
    harness.clock.advanceBy(NIBP_READY_MS);
    pressNibp(harness);
    expect(shown(harness)).toContain("nibpCheckCuff");
  });

  it("NB04 L15-NBP-002 L15-CTL-030 L15-CTL-086 NIBP with the cuff starts a measurement and lights the LED", () => {
    const harness = nibpMachine();
    expect(nibpLedLit(harness)).toBe(false);
    pressNibp(harness);
    expect(moduleIs(harness, "measuring")).toBe(true);
    expect(nibpOf(harness).measure?.kind).toBe("manual");
    expect(nibpLedLit(harness)).toBe(true);
    expect(shown(harness)).toEqual([]);
  });

  it("NB04 L15-NBP-002 the menu row Start starts a measurement like the key", () => {
    const harness = nibpMachine();
    send(harness, { type: "nibp.start" });
    expect(moduleIs(harness, "measuring")).toBe(true);
    expect(nibpLedLit(harness)).toBe(true);
  });

  it("NB04 L15-NBP-004 the menu row Start while measuring changes nothing (OQ-349)", () => {
    const harness = nibpMachine();
    const duration = startMeasurement(harness);
    harness.clock.advanceBy(5000);
    send(harness, { type: "nibp.start" });
    expect(moduleIs(harness, "measuring")).toBe(true);
    expect(nibpOf(harness).measure?.durationMs).toBe(duration);
  });

  it("NB04 L15-NBP-002 a key press with no patient change keeps the LED lit while measuring and off when idle", () => {
    const harness = nibpMachine();
    startMeasurement(harness);
    harness.clock.advanceBy(10_000);
    expect(nibpLedLit(harness)).toBe(true);
    finishMeasurement(harness);
    expect(nibpLedLit(harness)).toBe(false);
  });
});

describe("L15-NBP-002 duration", () => {
  it("L15-NBP-002 a measurement takes 35 s when the Rng draws the lowest duration", () => {
    const harness = nibpMachine({}, { rng: rngWithDuration(NIBP_MEASURE_MIN_MS) });
    startMeasurement(harness);
    harness.clock.advanceBy(NIBP_MEASURE_MIN_MS - 1);
    expect(moduleIs(harness, "measuring")).toBe(true);
    harness.clock.advanceBy(1);
    expect(moduleIs(harness, "idle")).toBe(true);
  });

  it("L15-NBP-002 a measurement takes 45 s when the Rng draws the highest duration", () => {
    const harness = nibpMachine({}, { rng: rngWithDuration(NIBP_MEASURE_MAX_MS) });
    startMeasurement(harness);
    harness.clock.advanceBy(NIBP_MEASURE_MAX_MS - 1);
    expect(moduleIs(harness, "measuring")).toBe(true);
    harness.clock.advanceBy(1);
    expect(moduleIs(harness, "idle")).toBe(true);
  });

  it("L15-NBP-002 the duration comes from the seeded Rng: whole milliseconds from 35 s to 45 s, the same for the same seed", () => {
    const first = nibpMachine({}, { rng: createSeededRng(7) });
    const second = nibpMachine({}, { rng: createSeededRng(7) });
    const durations: number[] = [];
    for (let count = 0; count < 12; count += 1) {
      const duration = startMeasurement(first);
      durations.push(duration);
      expect(Number.isInteger(duration)).toBe(true);
      expect(duration).toBeGreaterThanOrEqual(NIBP_MEASURE_MIN_MS);
      expect(duration).toBeLessThanOrEqual(NIBP_MEASURE_MAX_MS);
      finishMeasurement(first);
    }
    expect(new Set(durations).size).toBeGreaterThan(1);
    expect(startMeasurement(second)).toBe(durations[0]);
  });
});

describe("L15-NBP-003 target pressure", () => {
  it("L15-NBP-003 L15-SET-075 the first inflation targets the initial pressure of the setup (default 160 mmHg)", () => {
    const harness = nibpMachine();
    startMeasurement(harness);
    expect(nibpOf(harness).measure?.targetMmHg).toBe(160);
    const other = nibpMachine({}, { setup: nibpProfile({ nibpInitialPressureMmHg: 100 }) });
    startMeasurement(other);
    expect(nibpOf(other).measure?.targetMmHg).toBe(100);
  });

  it("NB13 L15-NBP-003 the initial pressure of the menu applies to the first inflation (80 to 180 mmHg)", () => {
    for (const mmHg of [80, 100, 120, 140, 160, 180] as const) {
      const harness = nibpMachine();
      send(harness, { type: "ui.nibpInitialPressure", mmHg });
      startMeasurement(harness);
      expect(nibpOf(harness).measure?.targetMmHg).toBe(mmHg);
    }
  });

  it("L15-NBP-003 later inflations target the last systolic pressure plus 30 mmHg", () => {
    const harness = nibpMachine({ vitals: { systolic: 118, diastolic: 76 } });
    startMeasurement(harness);
    finishMeasurement(harness);
    send(harness, { type: "ui.nibpInitialPressure", mmHg: 80 });
    startMeasurement(harness);
    expect(nibpOf(harness).measure?.targetMmHg).toBe(148);
  });

  it("NB13 L15-NBP-003 the menu pressure applies again while no reading succeeded since power on", () => {
    const harness = nibpMachine({ vitals: { systolic: null } });
    startMeasurement(harness);
    finishMeasurement(harness);
    expect(nibpOf(harness).lastSystolic).toBeUndefined();
    send(harness, { type: "ui.nibpInitialPressure", mmHg: 120 });
    startMeasurement(harness);
    expect(nibpOf(harness).measure?.targetMmHg).toBe(120);
  });

  it("L15-NBP-003 targetPressureOf reads the last systolic pressure first", () => {
    const harness = nibpMachine();
    const context = nibpOf(harness);
    expect(targetPressureOf(context)).toBe(160);
    expect(targetPressureOf({ ...context, lastSystolic: 0 })).toBe(30);
    expect(targetPressureOf({ ...context, lastSystolic: 250 })).toBe(280);
  });

  it("L15-NBP-003 OQ-351 the last systolic pressure is forgotten at power off", () => {
    const harness = nibpMachine();
    startMeasurement(harness);
    finishMeasurement(harness);
    expect(nibpOf(harness).lastSystolic).toBe(120);
    holdOnToPowerOff(harness);
    expect(nibpOf(harness).lastSystolic).toBeUndefined();
  });
});

describe("OQ-331 cuff curve", () => {
  it("OQ-331 L15-NBP-002 the cuff number is 0 at the start", () => {
    expect(cuffPressureAt(CURVE, 1000)).toBe(0);
  });

  it("OQ-331 L15-NBP-002 the cuff number rises linearly to the target in 8 s", () => {
    expect(cuffPressureAt(CURVE, 1000 + 4000)).toBe(80);
    expect(cuffPressureAt(CURVE, 1000 + 8000)).toBe(160);
  });

  it("OQ-331 L15-NBP-002 the cuff number falls linearly to the end pressure over the rest", () => {
    expect(cuffPressureAt(CURVE, 1000 + 8000 + 16_000)).toBe(110);
    expect(cuffPressureAt(CURVE, 1000 + 40_000)).toBe(60);
  });

  it("OQ-331 L15-NBP-002 the number is held for 250 ms: it changes four times per second", () => {
    expect(cuffPressureAt(CURVE, 1000 + 249)).toBe(0);
    expect(cuffPressureAt(CURVE, 1000 + 250)).toBe(5);
    expect(cuffPressureAt(CURVE, 1000 + 499)).toBe(5);
    expect(cuffPressureAt(CURVE, 1000 + 500)).toBe(10);
  });

  it("OQ-331 the number stays within its measurement: 0 before the start, the end pressure after the end", () => {
    expect(cuffPressureAt(CURVE, 0)).toBe(0);
    expect(cuffPressureAt(CURVE, 1000 + 99_000)).toBe(60);
  });

  it("OQ-331 the number runs on the clock of the machine: 0, the target at 8 s, nearly the end pressure in the last 250 ms, then the result", () => {
    const harness = nibpMachine({}, { rng: rngWithDuration(40_000) });
    startMeasurement(harness);
    expect(viewOf(harness)).toMatchObject({ measuring: true, liveMmHg: 0 });
    harness.clock.advanceBy(8000);
    expect(viewOf(harness).liveMmHg).toBe(160);
    harness.clock.advanceBy(16_000);
    expect(viewOf(harness).liveMmHg).toBe(110);
    harness.clock.advanceBy(15_999);
    expect(viewOf(harness).liveMmHg).toBe(61);
    harness.clock.advanceBy(1);
    expect(viewOf(harness)).toMatchObject({ measuring: false, liveMmHg: undefined });
  });

  it("OQ-331 the end pressure is 20 mmHg below the diastolic pressure of the start, not below 0", () => {
    expect(deflationEndOf(patientWith({ vitals: { diastolic: 80 } }))).toBe(60);
    expect(deflationEndOf(patientWith({ vitals: { diastolic: 15 } }))).toBe(0);
    expect(deflationEndOf(patientWith({ vitals: { diastolic: 20 } }))).toBe(0);
    expect(deflationEndOf(patientWith({ vitals: { diastolic: null } }))).toBe(0);
    expect(deflationEndOf(undefined)).toBe(0);
  });

  it("OQ-331 the end pressure is taken from the patient at the start of the measurement", () => {
    const harness = nibpMachine({ vitals: { diastolic: 80 } });
    startMeasurement(harness);
    showPatient(harness, { ...CUFF_ON, vitals: { diastolic: 100 } });
    expect(nibpOf(harness).measure?.endMmHg).toBe(60);
  });
});

describe("NB07 result", () => {
  it("NB07 L15-NBP-002 L15-NBP-008 the result is the systolic and diastolic pressure of the patient at the end, with the MAP", () => {
    const harness = nibpMachine();
    startMeasurement(harness);
    finishMeasurement(harness);
    expect(moduleIs(harness, "idle")).toBe(true);
    expect(nibpLedLit(harness)).toBe(false);
    expect(nibpOf(harness).lastResult).toEqual({ systolic: 120, diastolic: 80, mean: 93 });
    expect(viewOf(harness)).toMatchObject({
      measuring: false,
      liveMmHg: undefined,
      result: { systolic: 120, diastolic: 80, mean: 93 },
    });
    expect(shown(harness)).toEqual([]);
  });

  it("NB07 L15-NBP-008 the result is a snapshot of the end, not a live value and not the value of the start", () => {
    const harness = nibpMachine({ vitals: { systolic: 120, diastolic: 80 } });
    startMeasurement(harness);
    harness.clock.advanceBy(10_000);
    showPatient(harness, { ...CUFF_ON, vitals: { systolic: 90, diastolic: 50 } });
    finishMeasurement(harness);
    expect(nibpOf(harness).lastResult).toMatchObject({ systolic: 90, diastolic: 50 });
    showPatient(harness, { ...CUFF_ON, vitals: { systolic: 150, diastolic: 95 } });
    expect(nibpOf(harness).lastResult).toMatchObject({ systolic: 90, diastolic: 50 });
  });

  it("NB07 L15-NBP-002 L15-NBP-008 the device sends nibpMeasured with the displayed values and the session time", () => {
    const harness = nibpMachine();
    startMeasurement(harness);
    finishMeasurement(harness);
    expect(measuredActions(harness)).toEqual([
      {
        type: "nibpMeasured",
        systolic: 120,
        diastolic: 80,
        mean: 93,
        at: harness.clock.now(),
      },
    ]);
  });

  it("NB07 logs NIBP once", () => {
    const harness = nibpMachine();
    startMeasurement(harness);
    finishMeasurement(harness);
    expect(harness.logs.filter((log) => log.text === "NIBP")).toHaveLength(1);
  });

  it("NB07 L15-SCR-036 the pressures are rounded as displayed, and the MAP is worked out from them", () => {
    const harness = nibpMachine({ vitals: { systolic: 120.5, diastolic: 79.5 } });
    startMeasurement(harness);
    finishMeasurement(harness);
    expect(nibpOf(harness).lastResult).toEqual({ systolic: 121, diastolic: 80, mean: 94 });
  });

  it("L15-SCR-036 MAP is the diastolic pressure plus a third of the pulse pressure, rounded", () => {
    expect(meanPressure(120, 80)).toBe(93);
    expect(meanPressure(118, 76)).toBe(90);
    expect(meanPressure(100, 100)).toBe(100);
    expect(meanPressure(130, 70)).toBe(90);
  });

  it("NB07 OQ-021 L15-NBP-007 pressures outside the measurable range are shown as measured and sent", () => {
    for (const [systolic, diastolic] of [
      [250, 150],
      [0, 0],
      [30, 150],
    ] as const) {
      const harness = nibpMachine({ vitals: { systolic, diastolic } });
      startMeasurement(harness);
      finishMeasurement(harness);
      const mean = meanPressure(systolic, diastolic);
      expect(nibpOf(harness).lastResult).toEqual({ systolic, diastolic, mean });
      expect(measuredActions(harness)).toEqual([
        expect.objectContaining({ type: "nibpMeasured", systolic, diastolic, mean }),
      ]);
      expect(shown(harness)).toEqual([]);
    }
  });

  it("NB07 L15-NBP-008 readingOf takes the values of the snapshot and has none for a null pressure or no patient", () => {
    expect(readingOf(patientWith())).toEqual({
      kind: "value",
      result: { systolic: 120, diastolic: 80, mean: 93 },
    });
    expect(readingOf(patientWith({ vitals: { systolic: null } }))).toEqual({ kind: "none" });
    expect(readingOf(patientWith({ vitals: { diastolic: null } }))).toEqual({ kind: "none" });
    expect(readingOf(undefined)).toEqual({ kind: "none" });
  });
});

describe("NB16 null reading", () => {
  it.each([
    ["systolic", { systolic: null }],
    ["diastolic", { diastolic: null }],
    ["both", { systolic: null, diastolic: null }],
  ] as const)(
    "NB16 L15-NBP-008 OQ-332 a null %s pressure shows dashes, no message, nothing is sent, no failure",
    (_name, vitals) => {
      const harness = nibpMachine({ vitals });
      startMeasurement(harness);
      finishMeasurement(harness);
      expect(moduleIs(harness, "idle")).toBe(true);
      expect(nibpLedLit(harness)).toBe(false);
      expect(viewOf(harness).result).toBeUndefined();
      expect(shown(harness)).toEqual([]);
      expect(harness.actions.filter((action) => action.type.startsWith("nibp"))).toEqual([]);
      expect(nibpOf(harness).lastSystolic).toBeUndefined();
    },
  );

  it("NB16 OQ-332 a null reading replaces the previous result with dashes", () => {
    const harness = nibpMachine();
    startMeasurement(harness);
    finishMeasurement(harness);
    expect(viewOf(harness).result).toBeDefined();
    showPatient(harness, { ...CUFF_ON, vitals: { systolic: null, diastolic: null } });
    startMeasurement(harness);
    finishMeasurement(harness);
    expect(viewOf(harness).result).toBeUndefined();
    expect(nibpOf(harness).lastSystolic).toBe(120);
  });
});

describe("NB09 cancel", () => {
  it("NB09 L15-NBP-004 NIBP during a measurement cancels it: no value, LED off, nothing sent", () => {
    const harness = nibpMachine();
    startMeasurement(harness);
    harness.clock.advanceBy(12_000);
    pressNibp(harness);
    expect(moduleIs(harness, "idle")).toBe(true);
    expect(nibpLedLit(harness)).toBe(false);
    expect(viewOf(harness).result).toBeUndefined();
    expect(shown(harness)).toEqual([]);
    expect(harness.actions.filter((action) => action.type.startsWith("nibp"))).toEqual([]);
  });

  it("NB09 L15-NBP-004 the cancelled measurement does not end later", () => {
    const harness = nibpMachine();
    const duration = startMeasurement(harness);
    harness.clock.advanceBy(12_000);
    pressNibp(harness);
    harness.clock.advanceBy(duration);
    expect(moduleIs(harness, "idle")).toBe(true);
    expect(measuredActions(harness)).toEqual([]);
  });

  it("NB09 a cancel leaves the previous result in the area and the last systolic pressure unchanged", () => {
    const harness = nibpMachine();
    startMeasurement(harness);
    finishMeasurement(harness);
    showPatient(harness, { ...CUFF_ON, vitals: { systolic: 100, diastolic: 60 } });
    startMeasurement(harness);
    pressNibp(harness);
    expect(viewOf(harness).result).toEqual({ systolic: 120, diastolic: 80, mean: 93 });
    expect(nibpOf(harness).lastSystolic).toBe(120);
  });

  it("NB09 L15-NBP-004 a new press after the cancel starts a new measurement", () => {
    const harness = nibpMachine();
    startMeasurement(harness);
    pressNibp(harness);
    pressNibp(harness);
    expect(moduleIs(harness, "measuring")).toBe(true);
  });
});

describe("NB14 cuff removed", () => {
  it("NB14 OQ-187 L15-NBP-002 the cuff coming off ends the measurement at once without a value and without a message", () => {
    const harness = nibpMachine();
    startMeasurement(harness);
    harness.clock.advanceBy(15_000);
    removeCuff(harness);
    expect(moduleIs(harness, "idle")).toBe(true);
    expect(nibpLedLit(harness)).toBe(false);
    expect(shown(harness)).toEqual([]);
    expect(harness.actions.filter((action) => action.type.startsWith("nibp"))).toEqual([]);
    expect(nibpOf(harness).measure).toBeUndefined();
  });

  it("NB14 the previous result stays and the cuff coming off while idle changes nothing", () => {
    const harness = nibpMachine();
    startMeasurement(harness);
    finishMeasurement(harness);
    removeCuff(harness);
    expect(nibpOf(harness).lastResult).toEqual({ systolic: 120, diastolic: 80, mean: 93 });
    expect(shown(harness)).toEqual([]);
  });

  it("NB14 the cuff put on again does not start anything", () => {
    const harness = nibpMachine();
    startMeasurement(harness);
    removeCuff(harness);
    showPatient(harness, CUFF_ON);
    expect(moduleIs(harness, "idle")).toBe(true);
  });
});

describe("power off", () => {
  it("TOP11 L15-PWR-006 L15-CTL-086 power off during a measurement stops it and the LED goes off", () => {
    const harness = nibpMachine();
    startMeasurement(harness);
    harness.clock.advanceBy(5000);
    holdOnToPowerOff(harness);
    expect(snapshotOf(harness).matches("off")).toBe(true);
    expect(nibpLedLit(harness)).toBe(false);
    expect(nibpOf(harness).measure).toBeUndefined();
    harness.clock.advanceBy(60_000);
    expect(measuredActions(harness)).toEqual([]);
  });

  it("NB04 OQ-351 the module starts from the initial pressure of the setup profile at each power on", () => {
    const harness = nibpMachine({}, { setup: nibpProfile({ nibpInitialPressureMmHg: 80 }) });
    send(harness, { type: "ui.nibpInitialPressure", mmHg: 180 });
    holdOnToPowerOff(harness);
    tapOn(harness);
    harness.clock.advanceBy(8000);
    expect(nibpOf(harness).initialPressureMmHg).toBe(80);
  });
});

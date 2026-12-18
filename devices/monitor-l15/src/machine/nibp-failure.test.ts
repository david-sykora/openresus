import { describe, expect, it } from "vitest";

import { showPatient } from "../monitoring/rig.test-support.js";
import { holdOnToPowerOff, send, snapshotOf, tapOn } from "./harness.test-support.js";
import { deriveLeds, ledOf } from "./leds.js";
import {
  CUFF_ON,
  armFailure,
  failedActions,
  finishMeasurement,
  intervalIs,
  measuredActions,
  moduleIs,
  nibpMachine,
  nibpOf,
  pressNibp,
  removeCuff,
  rngWithDuration,
  shown,
  startMeasurement,
  viewOf,
} from "./nibp-rig.test-support.js";

/** Each failure kind and the key of its message (12-messages-and-sounds). */
const FAILURES = [
  ["weakPulse", "nibpWeakPulse"],
  ["motion", "nibpMotion"],
  ["timeOut", "nibpTimeOut"],
  ["overpressure", "nibpOverpressure"],
  ["airLeak", "nibpAirLeak"],
] as const;

describe("NB15 armed failure", () => {
  it("NB15 L15-NBP-006 arming shows nothing on the device and sends nothing", () => {
    const harness = nibpMachine();
    armFailure(harness, "motion");
    expect(nibpOf(harness).nextFailure).toBe("motion");
    expect(shown(harness)).toEqual([]);
    expect(harness.actions.filter((action) => action.type.startsWith("nibp"))).toEqual([]);
  });

  it("NB15 L15-NBP-006 null clears the armed failure, and the next measurement succeeds", () => {
    const harness = nibpMachine();
    armFailure(harness, "motion");
    armFailure(harness, null);
    expect(nibpOf(harness).nextFailure).toBeUndefined();
    startMeasurement(harness);
    finishMeasurement(harness);
    expect(measuredActions(harness)).toHaveLength(1);
    expect(failedActions(harness)).toEqual([]);
  });

  it("NB15 L15-NBP-006 arming again replaces the kind", () => {
    const harness = nibpMachine();
    armFailure(harness, "motion");
    armFailure(harness, "airLeak");
    expect(nibpOf(harness).nextFailure).toBe("airLeak");
  });

  it("NB15 L15-NBP-006 OQ-350 the failure is stored while the device is off and kept across a power cycle", () => {
    const harness = nibpMachine();
    holdOnToPowerOff(harness);
    armFailure(harness, "timeOut");
    tapOn(harness);
    harness.clock.advanceBy(8000);
    expect(nibpOf(harness).nextFailure).toBe("timeOut");
    showPatient(harness, CUFF_ON);
    harness.clock.advanceBy(3000);
    startMeasurement(harness);
    finishMeasurement(harness);
    expect(failedActions(harness)).toEqual([expect.objectContaining({ kind: "timeOut" })]);
  });

  it("NB15 L15-NBP-006 OQ-350 the failure armed during the self-test applies to the first measurement", () => {
    const harness = nibpMachine();
    holdOnToPowerOff(harness);
    tapOn(harness);
    harness.clock.advanceBy(8000);
    armFailure(harness, "weakPulse");
    expect(moduleIs(harness, "initializing")).toBe(true);
    expect(nibpOf(harness).nextFailure).toBe("weakPulse");
  });
});

describe("NB08 armed failure at the end", () => {
  it.each(FAILURES)(
    "NB08 L15-NBP-006 SC-122 an armed %s ends the measurement with dashes, its message %s for 3 s and nibpFailed",
    (kind, message) => {
      const harness = nibpMachine();
      armFailure(harness, kind);
      startMeasurement(harness);
      const ledBefore = ledOf(deriveLeds(snapshotOf(harness), harness.clock.now()), "nibp").lit;
      finishMeasurement(harness);
      expect(ledBefore).toBe(true);
      expect(moduleIs(harness, "idle")).toBe(true);
      expect(ledOf(deriveLeds(snapshotOf(harness), harness.clock.now()), "nibp").lit).toBe(false);
      expect(viewOf(harness).result).toBeUndefined();
      expect(shown(harness)).toEqual([message]);
      expect(failedActions(harness)).toEqual([
        { type: "nibpFailed", kind, at: harness.clock.now() },
      ]);
      expect(measuredActions(harness)).toEqual([]);
      harness.clock.advanceBy(2999);
      expect(shown(harness)).toEqual([message]);
      harness.clock.advanceBy(1);
      expect(shown(harness)).toEqual([]);
    },
  );

  it("NB08 L15-NBP-006 the armed failure is used up by the failure: the next measurement succeeds", () => {
    const harness = nibpMachine();
    armFailure(harness, "motion");
    startMeasurement(harness);
    finishMeasurement(harness);
    expect(nibpOf(harness).nextFailure).toBeUndefined();
    startMeasurement(harness);
    finishMeasurement(harness);
    expect(failedActions(harness)).toHaveLength(1);
    expect(measuredActions(harness)).toHaveLength(1);
  });

  it("NB08 L15-NBP-006 the failure armed during a measurement applies at its end", () => {
    const harness = nibpMachine();
    startMeasurement(harness);
    harness.clock.advanceBy(20_000);
    armFailure(harness, "overpressure");
    finishMeasurement(harness);
    expect(failedActions(harness)).toEqual([expect.objectContaining({ kind: "overpressure" })]);
  });

  it("NB08 L15-NBP-006 the failure cleared during a measurement does not apply", () => {
    const harness = nibpMachine();
    armFailure(harness, "overpressure");
    startMeasurement(harness);
    harness.clock.advanceBy(20_000);
    armFailure(harness, null);
    finishMeasurement(harness);
    expect(failedActions(harness)).toEqual([]);
    expect(measuredActions(harness)).toHaveLength(1);
  });

  it("NB08 a failure replaces the previous result with dashes and keeps the last systolic pressure", () => {
    const harness = nibpMachine();
    startMeasurement(harness);
    finishMeasurement(harness);
    armFailure(harness, "airLeak");
    startMeasurement(harness);
    finishMeasurement(harness);
    harness.clock.advanceBy(10_000);
    expect(viewOf(harness).result).toBeUndefined();
    expect(nibpOf(harness).lastSystolic).toBe(120);
  });

  it("NB08 OQ-332 an armed failure wins over a null reading", () => {
    const harness = nibpMachine({ vitals: { systolic: null, diastolic: null } });
    armFailure(harness, "motion");
    startMeasurement(harness);
    finishMeasurement(harness);
    expect(failedActions(harness)).toHaveLength(1);
    expect(shown(harness)).toEqual(["nibpMotion"]);
  });

  it("NB08 OQ-021 a pressure outside the measurable range is not a failure without an armed one", () => {
    const harness = nibpMachine({ vitals: { systolic: 250, diastolic: 150 } });
    startMeasurement(harness);
    finishMeasurement(harness);
    expect(failedActions(harness)).toEqual([]);
    expect(measuredActions(harness)).toHaveLength(1);
  });

  it("NB08 a failure of an interval measurement restarts the interval at its end", () => {
    const harness = nibpMachine({}, { rng: rngWithDuration(40_000) });
    send(harness, { type: "ui.nibpInterval", minutes: 2 });
    armFailure(harness, "motion");
    harness.clock.advanceBy(160_000);
    expect(failedActions(harness)).toHaveLength(1);
    expect(intervalIs(harness, "counting")).toBe(true);
    expect(viewOf(harness).countdown).toBe("02:00");
  });
});

describe("NB09 NB14 the armed failure stays", () => {
  it("NB09 L15-NBP-006 a cancelled measurement does not consume the armed failure", () => {
    const harness = nibpMachine();
    armFailure(harness, "motion");
    startMeasurement(harness);
    harness.clock.advanceBy(10_000);
    pressNibp(harness);
    expect(nibpOf(harness).nextFailure).toBe("motion");
    expect(failedActions(harness)).toEqual([]);
    startMeasurement(harness);
    finishMeasurement(harness);
    expect(failedActions(harness)).toEqual([expect.objectContaining({ kind: "motion" })]);
  });

  it("NB14 L15-NBP-006 a measurement ended by the cuff coming off does not consume the armed failure", () => {
    const harness = nibpMachine();
    armFailure(harness, "timeOut");
    startMeasurement(harness);
    removeCuff(harness);
    expect(nibpOf(harness).nextFailure).toBe("timeOut");
    expect(failedActions(harness)).toEqual([]);
  });

  it("NB03 NB06 L15-NBP-006 a press without a cuff does not consume the armed failure", () => {
    const harness = nibpMachine({ attachments: { nibpCuff: false } });
    armFailure(harness, "timeOut");
    pressNibp(harness);
    expect(nibpOf(harness).nextFailure).toBe("timeOut");
  });
});

describe("NB08 fail now", () => {
  it.each(FAILURES)(
    "NB08 L15-NBP-006 fail now with %s ends a running measurement at once and shows %s",
    (kind, message) => {
      const harness = nibpMachine();
      startMeasurement(harness);
      harness.clock.advanceBy(12_000);
      send(harness, { type: "server.nibpFailNow", kind });
      expect(moduleIs(harness, "idle")).toBe(true);
      expect(viewOf(harness).result).toBeUndefined();
      expect(shown(harness)).toEqual([message]);
      expect(failedActions(harness)).toEqual([
        { type: "nibpFailed", kind, at: harness.clock.now() },
      ]);
      expect(measuredActions(harness)).toEqual([]);
    },
  );

  it("NB08 L15-NBP-006 the measurement that was failed does not end a second time", () => {
    const harness = nibpMachine();
    const duration = startMeasurement(harness);
    send(harness, { type: "server.nibpFailNow", kind: "motion" });
    harness.clock.advanceBy(duration);
    expect(failedActions(harness)).toHaveLength(1);
    expect(measuredActions(harness)).toEqual([]);
  });

  it("NB08 fail now also clears the armed failure of the device", () => {
    const harness = nibpMachine();
    armFailure(harness, "airLeak");
    startMeasurement(harness);
    send(harness, { type: "server.nibpFailNow", kind: "motion" });
    expect(nibpOf(harness).nextFailure).toBeUndefined();
    expect(failedActions(harness)).toEqual([expect.objectContaining({ kind: "motion" })]);
    startMeasurement(harness);
    finishMeasurement(harness);
    expect(measuredActions(harness)).toHaveLength(1);
  });

  it("NB08 L15-NBP-006 fail now while idle is ignored: no message, nothing sent, the armed failure stays", () => {
    const harness = nibpMachine();
    armFailure(harness, "motion");
    send(harness, { type: "server.nibpFailNow", kind: "airLeak" });
    expect(shown(harness)).toEqual([]);
    expect(failedActions(harness)).toEqual([]);
    expect(nibpOf(harness).nextFailure).toBe("motion");
    expect(moduleIs(harness, "idle")).toBe(true);
  });

  it("NB08 L15-NBP-006 fail now during the self-test is ignored", () => {
    const harness = nibpMachine();
    holdOnToPowerOff(harness);
    tapOn(harness);
    harness.clock.advanceBy(8000);
    send(harness, { type: "server.nibpFailNow", kind: "motion" });
    expect(failedActions(harness)).toEqual([]);
    expect(shown(harness)).not.toContain("nibpMotion");
  });

  it("NB08 L15-NBP-006 fail now while the device is off is ignored", () => {
    const harness = nibpMachine();
    holdOnToPowerOff(harness);
    send(harness, { type: "server.nibpFailNow", kind: "motion" });
    expect(failedActions(harness)).toEqual([]);
  });

  it("NB08 a failure of an interval measurement by fail now restarts the interval", () => {
    const harness = nibpMachine({}, { rng: rngWithDuration(40_000) });
    send(harness, { type: "ui.nibpInterval", minutes: 2 });
    harness.clock.advanceBy(130_000);
    send(harness, { type: "server.nibpFailNow", kind: "motion" });
    expect(viewOf(harness).countdown).toBe("02:00");
  });
});

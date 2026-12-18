import { describe, expect, it } from "vitest";

import { NIBP_FAILURE_KINDS } from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import { click, hold, powerOn, send, snapshotOf, startMachine } from "./harness.test-support.js";
import {
  REALISTIC_180_MS,
  changePatient,
  nibpOf,
  nibpRig,
  nibpTexts,
  openedRig,
  pressStart,
} from "./nibp-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

const TEXT_OF_KIND = {
  weakPulse: "nibpWeakSignal",
  motion: "nibpNoisySignal",
  timeOut: "nibpMeasurementFailed",
  overpressure: "nibpCuffOverpressure",
  airLeak: "nibpInflatingImpossible",
} as const;

function sentTypes(harness: Harness): readonly string[] {
  return harness.actions.map((action) => action.type);
}

function armed(harness: Harness): string | undefined {
  return snapshotOf(harness).context.nibpNextFailure;
}

describe("a failure armed by the instructor", () => {
  it("C3-NBP-022 NB28 arms the failure of the next completed measurement and shows nothing", () => {
    const harness = openedRig();
    send(harness, { type: "server.nibpFailNext", kind: "weakPulse" });
    expect(armed(harness)).toBe("weakPulse");
    expect(nibpTexts(harness)).toEqual([]);
    expect(nibpOf(harness).shown).toBeUndefined();
  });

  it("C3-NBP-022 NB28 null clears the armed failure", () => {
    const harness = openedRig();
    send(harness, { type: "server.nibpFailNext", kind: "motion" });
    send(harness, { type: "server.nibpFailNext", kind: null });
    expect(armed(harness)).toBeUndefined();
    pressStart(harness);
    harness.clock.advanceBy(REALISTIC_180_MS);
    expect(sentTypes(harness)).toContain("nibpMeasured");
  });

  it.each(NIBP_FAILURE_KINDS)(
    "C3-NBP-022 OQ-623 NB09 the failure %s ends the measurement with its text, the dashes and nibpFailed",
    (kind) => {
      const harness = openedRig();
      send(harness, { type: "server.nibpFailNext", kind: kind });
      pressStart(harness);
      harness.clock.advanceBy(REALISTIC_180_MS - 1);
      expect(nibpTexts(harness)).toEqual([]);
      harness.clock.advanceBy(1);
      expect(nibpOf(harness)).toMatchObject({ meas: "lockout", shown: undefined, cuff: undefined });
      expect(nibpTexts(harness)).toEqual([entryOf(TEXT_OF_KIND, kind)]);
      expect(harness.actions.at(-1)).toEqual({
        type: "nibpFailed",
        kind,
        at: harness.clock.now(),
      });
      expect(sentTypes(harness)).not.toContain("nibpMeasured");
      expect(harness.logs).toEqual([]);
      expect(armed(harness)).toBeUndefined();
    },
  );

  it("C3-NBP-022 consumes the armed failure once: the next measurement is a result", () => {
    const harness = openedRig();
    send(harness, { type: "server.nibpFailNext", kind: "timeOut" });
    pressStart(harness);
    harness.clock.advanceBy(REALISTIC_180_MS + 5000);
    pressStart(harness);
    harness.clock.advanceBy(REALISTIC_180_MS);
    expect(sentTypes(harness).filter((type) => type.startsWith("nibp"))).toEqual([
      "nibpFailed",
      "nibpMeasured",
    ]);
    expect(nibpOf(harness).shown).toMatchObject({ systolic: 123 });
    expect(nibpTexts(harness)).toEqual([]);
  });

  it("C3-NBP-022 the dashes show after a failure and the initial pressure does not adapt (OQ-624)", () => {
    const harness = openedRig();
    pressStart(harness);
    harness.clock.advanceBy(REALISTIC_180_MS + 5000);
    expect(nibpOf(harness)).toMatchObject({ shown: { systolic: 123 }, initialPressureMmHg: 150 });
    send(harness, { type: "server.nibpFailNext", kind: "airLeak" });
    pressStart(harness);
    harness.clock.advanceBy(30_788);
    expect(nibpOf(harness)).toMatchObject({ shown: undefined, initialPressureMmHg: 150 });
    expect(nibpOf(harness).results).toHaveLength(1);
  });

  it("C3-NBP-022 the armed failure wins over a pulseless snapshot (NB09 before NB11)", () => {
    const harness = openedRig({ vitals: { systolic: null, diastolic: null } });
    send(harness, { type: "server.nibpFailNext", kind: "weakPulse" });
    pressStart(harness);
    harness.clock.advanceBy(REALISTIC_180_MS);
    expect(nibpTexts(harness)).toEqual(["nibpWeakSignal"]);
    expect(sentTypes(harness)).toContain("nibpFailed");
  });

  it("C3-NBP-022 a stopped measurement does not consume the armed failure", () => {
    const harness = openedRig();
    send(harness, { type: "server.nibpFailNext", kind: "motion" });
    pressStart(harness);
    harness.clock.advanceBy(8000);
    pressStart(harness);
    expect(armed(harness)).toBe("motion");
    expect(sentTypes(harness)).not.toContain("nibpFailed");
    pressStart(harness);
    harness.clock.advanceBy(REALISTIC_180_MS);
    expect(sentTypes(harness)).toContain("nibpFailed");
    expect(armed(harness)).toBeUndefined();
  });

  it("C3-NBP-022 a start without a cuff does not consume the armed failure and sends no nibpFailed", () => {
    const harness = openedRig({ attachments: { nibpCuff: false } });
    send(harness, { type: "server.nibpFailNext", kind: "overpressure" });
    pressStart(harness);
    harness.clock.advanceBy(3000);
    expect(armed(harness)).toBe("overpressure");
    expect(sentTypes(harness)).not.toContain("nibpFailed");
    expect(nibpTexts(harness)).toEqual(["nibpInflatingImpossible"]);
  });

  it("C3-NBP-022 OQ-623 a failed automatic measurement shows NIBP automeas. failed too", () => {
    const harness = openedRig();
    click(harness, "soft4");
    send(harness, { type: "server.nibpFailNext", kind: "weakPulse" });
    pressStart(harness);
    harness.clock.advanceBy(REALISTIC_180_MS);
    expect(nibpTexts(harness)).toEqual(["nibpWeakSignal", "nibpAutoFailed"]);
  });

  it("C3-NBP-022 OQ-624 the texts stay until the next start", () => {
    const harness = openedRig();
    send(harness, { type: "server.nibpFailNext", kind: "motion" });
    pressStart(harness);
    harness.clock.advanceBy(REALISTIC_180_MS + 5000);
    harness.clock.advanceBy(50_000);
    expect(nibpTexts(harness)).toEqual(["nibpNoisySignal"]);
    pressStart(harness);
    expect(nibpTexts(harness)).toEqual([]);
  });

  it("C3-NBP-022 OQ-624 NB29 the texts go after 60 s at the most", () => {
    const harness = openedRig();
    send(harness, { type: "server.nibpFailNext", kind: "motion" });
    pressStart(harness);
    harness.clock.advanceBy(REALISTIC_180_MS);
    harness.clock.advanceBy(59_999);
    expect(nibpTexts(harness)).toEqual(["nibpNoisySignal"]);
    harness.clock.advanceBy(1);
    expect(nibpTexts(harness)).toEqual([]);
  });

  it("C3-NBP-011 OQ-624 the lockout of 5 s follows a failure too", () => {
    const harness = openedRig();
    send(harness, { type: "server.nibpFailNext", kind: "motion" });
    pressStart(harness);
    harness.clock.advanceBy(REALISTIC_180_MS);
    expect(nibpOf(harness).meas).toBe("lockout");
    harness.clock.advanceBy(4999);
    expect(nibpOf(harness).meas).toBe("lockout");
    harness.clock.advanceBy(1);
    expect(nibpOf(harness).meas).toBe("idle");
  });

  it("C3-NBP-022 C3-NBP-029 keeps the armed failure while the device is off, across a switch-on, and uses it in the next mission", () => {
    const harness = startMachine();
    send(harness, { type: "server.nibpFailNext", kind: "weakPulse" });
    expect(armed(harness)).toBe("weakPulse");
    powerOn(harness);
    expect(armed(harness)).toBe("weakPulse");
    changePatient(harness, {});
    click(harness, "soft6");
    pressStart(harness);
    harness.clock.advanceBy(REALISTIC_180_MS);
    expect(sentTypes(harness)).toContain("nibpFailed");
    send(harness, { type: "server.nibpFailNext", kind: "motion" });
    hold(harness, "on", 8000);
    expect(snapshotOf(harness).matches("off")).toBe(true);
    send(harness, { type: "server.nibpFailNext", kind: "airLeak" });
    powerOn(harness);
    expect(armed(harness)).toBe("airLeak");
    expect(nibpOf(harness).shown).toBeUndefined();
  });
});

describe("fail now", () => {
  it("C3-NBP-022 NB10 fails a measurement during the inflation at once", () => {
    const harness = openedRig();
    pressStart(harness);
    harness.clock.advanceBy(3000);
    send(harness, { type: "server.nibpFailNow", kind: "overpressure" });
    expect(nibpOf(harness)).toMatchObject({ meas: "lockout", shown: undefined, cuff: undefined });
    expect(nibpTexts(harness)).toEqual(["nibpCuffOverpressure"]);
    expect(harness.actions.at(-1)).toEqual({
      type: "nibpFailed",
      kind: "overpressure",
      at: harness.clock.now(),
    });
    harness.clock.advanceBy(REALISTIC_180_MS);
    expect(sentTypes(harness)).not.toContain("nibpMeasured");
  });

  it("C3-NBP-022 NB10 fails a measurement during the deflation and in the second before the result", () => {
    const deflating = openedRig();
    pressStart(deflating);
    deflating.clock.advanceBy(20_000);
    send(deflating, { type: "server.nibpFailNow", kind: "timeOut" });
    expect(nibpTexts(deflating)).toEqual(["nibpMeasurementFailed"]);
    const waiting = openedRig();
    pressStart(waiting);
    waiting.clock.advanceBy(REALISTIC_180_MS - 500);
    send(waiting, { type: "server.nibpFailNow", kind: "weakPulse" });
    expect(nibpTexts(waiting)).toEqual(["nibpWeakSignal"]);
    waiting.clock.advanceBy(1000);
    expect(sentTypes(waiting).filter((type) => type.startsWith("nibp"))).toEqual(["nibpFailed"]);
  });

  it("C3-NBP-022 NB10 ignores fail now when no measurement runs", () => {
    const harness = openedRig();
    send(harness, { type: "server.nibpFailNow", kind: "motion" });
    expect(sentTypes(harness)).not.toContain("nibpFailed");
    pressStart(harness);
    harness.clock.advanceBy(REALISTIC_180_MS);
    send(harness, { type: "server.nibpFailNow", kind: "motion" });
    expect(sentTypes(harness)).not.toContain("nibpFailed");
    expect(nibpOf(harness).shown).toBeDefined();
  });

  it("C3-NBP-022 NB10 ignores fail now during the 3 s without a cuff", () => {
    const harness = openedRig({ attachments: { nibpCuff: false } });
    pressStart(harness);
    send(harness, { type: "server.nibpFailNow", kind: "motion" });
    expect(nibpOf(harness).meas).toBe("noCuff");
    expect(sentTypes(harness)).not.toContain("nibpFailed");
  });

  it("C3-NBP-022 ignores fail now while the device is off", () => {
    const harness = startMachine();
    send(harness, { type: "server.nibpFailNow", kind: "motion" });
    expect(harness.actions).toEqual([]);
  });

  it("C3-NBP-022 OQ-756 fail now also clears the failure the instructor armed", () => {
    const harness = openedRig();
    send(harness, { type: "server.nibpFailNext", kind: "motion" });
    pressStart(harness);
    harness.clock.advanceBy(3000);
    send(harness, { type: "server.nibpFailNow", kind: "airLeak" });
    expect(armed(harness)).toBeUndefined();
    harness.clock.advanceBy(5000);
    pressStart(harness);
    harness.clock.advanceBy(REALISTIC_180_MS);
    expect(sentTypes(harness).filter((type) => type === "nibpFailed")).toHaveLength(1);
    expect(nibpOf(harness).shown).toBeDefined();
  });

  it("C3-NBP-022 fail now on an automatic measurement adds NIBP automeas. failed and the interval continues", () => {
    const harness = openedRig();
    click(harness, "soft4");
    pressStart(harness);
    harness.clock.advanceBy(10_000);
    send(harness, { type: "server.nibpFailNow", kind: "weakPulse" });
    expect(nibpTexts(harness)).toEqual(["nibpWeakSignal", "nibpAutoFailed"]);
    expect(nibpOf(harness)).toMatchObject({ interval: "counting", countdownSec: 290 });
  });

  it("C3-NBP-022 a failure while the user interface is closed ends the measurement the same way", () => {
    const harness = nibpRig();
    click(harness, "soft6");
    pressStart(harness);
    click(harness, "soft7");
    send(harness, { type: "server.nibpFailNow", kind: "motion" });
    expect(nibpOf(harness)).toMatchObject({ ui: "closed", meas: "lockout" });
    expect(nibpTexts(harness)).toEqual(["nibpNoisySignal"]);
  });
});

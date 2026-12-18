import { describe, expect, it } from "vitest";

import { monitorC3FactoryProfile } from "@openresus/protocol";
import type { MonitorC3SetupProfile } from "@openresus/protocol";

import {
  actionsOfType,
  click,
  ecg12Of,
  ecg12Rig,
  dialPress,
  lineKeysOf,
  phaseOf,
  rotate,
  snapshotOf,
  toMeasured,
} from "./ecg12-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** The factory profile with another phone book. */
function withDestinations(
  destinations: MonitorC3SetupProfile["telemetry"]["destinations"],
  defaultDestination: string | null = null,
): MonitorC3SetupProfile {
  return { ...monitorC3FactoryProfile, telemetry: { destinations, defaultDestination } };
}

const TWO = withDestinations(
  [
    { name: "Cardiac centre", kind: "server" },
    { name: "Dispatch", kind: "fax" },
  ],
  "Dispatch",
);

function measuredWith(setup: MonitorC3SetupProfile): Harness {
  const harness = ecg12Rig(undefined, { setup });
  toMeasured(harness);
  return harness;
}

const sendPhase = (harness: Harness): string => snapshotOf(harness).context.ecg12Send.phase;
const reports = (harness: Harness): readonly unknown[] =>
  actionsOfType(harness, "reportTransmitted");

describe("the destination dialog (DG28, DG30, DG31, DG32)", () => {
  it("C3-TX-002 C3-L12-036 DG28 Send opens the destination dialog with the default destination highlighted", () => {
    const harness = measuredWith(TWO);
    click(harness, "soft4");
    expect(phaseOf(harness)).toBe("destination.select");
    expect(ecg12Of(harness).destRow).toBe(1);
  });

  it("C3-TX-005 the dialog opens on the first row when the profile has no default destination", () => {
    const harness = measuredWith(withDestinations(TWO.telemetry.destinations));
    click(harness, "soft4");
    expect(ecg12Of(harness).destRow).toBe(0);
  });

  it("C3-TX-006 DG30 the jog dial moves the highlight and wraps at both ends", () => {
    const harness = measuredWith(TWO);
    click(harness, "soft4");
    rotate(harness, 1);
    expect(ecg12Of(harness).destRow).toBe(0);
    rotate(harness, -1);
    expect(ecg12Of(harness).destRow).toBe(1);
    rotate(harness, 1, 2);
    expect(ecg12Of(harness).destRow).toBe(1);
  });

  it("C3-TX-006 DG32 Cancel (softkey 5) and Back close the dialog and send nothing", () => {
    for (const close of ["soft5", "back"] as const) {
      const harness = measuredWith(TWO);
      click(harness, "soft4");
      click(harness, close);
      expect(phaseOf(harness)).toBe("measured");
      expect(sendPhase(harness)).toBe("idle");
      harness.clock.advanceBy(30_000);
      expect(reports(harness)).toEqual([]);
    }
  });

  it("C3-TX-014 Monitor and Home (short) close the 12-lead ECG from the dialog without sending", () => {
    for (const key of ["monitor", "home"] as const) {
      const harness = measuredWith(TWO);
      click(harness, "soft4");
      click(harness, key);
      expect(phaseOf(harness)).toBe("closed");
      expect(sendPhase(harness)).toBe("idle");
    }
  });

  it("C3-TX-014 a mode key closes the dialog and the 12-lead ECG, and acts", () => {
    const harness = measuredWith(TWO);
    click(harness, "soft4");
    click(harness, "aed");
    expect(phaseOf(harness)).toBe("closed");
  });
});

describe("the transmission (DG31, DG33..DG36, C3-TX-007..C3-TX-011)", () => {
  it("C3-TX-007 DG31 a jog press confirms: the dialog closes, connecting 3 s, sending 5 s", () => {
    const harness = measuredWith(TWO);
    click(harness, "soft4");
    dialPress(harness);
    expect(phaseOf(harness)).toBe("measured");
    expect(sendPhase(harness)).toBe("connecting");
    harness.clock.advanceBy(2999);
    expect(sendPhase(harness)).toBe("connecting");
    harness.clock.advanceBy(1);
    expect(sendPhase(harness)).toBe("sending");
    harness.clock.advanceBy(4999);
    expect(sendPhase(harness)).toBe("sending");
    harness.clock.advanceBy(1);
    expect(sendPhase(harness)).toBe("succeeded");
  });

  it("C3-TX-007 DG31 OK (softkey 6) confirms the highlighted destination as well", () => {
    const harness = measuredWith(TWO);
    click(harness, "soft4");
    rotate(harness, 1);
    click(harness, "soft6");
    harness.clock.advanceBy(8000);
    expect(reports(harness)).toEqual([
      expect.objectContaining({ site: "Cardiac centre", reportKind: "twelveLead" }),
    ]);
  });

  it("C3-TX-010 DG35 reportTransmitted goes to the server once, at the end of the sending phase, with the destination name", () => {
    const harness = measuredWith(TWO);
    click(harness, "soft4");
    dialPress(harness);
    harness.clock.advanceBy(7999);
    expect(reports(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(reports(harness)).toHaveLength(1);
    expect(reports(harness)[0]).toMatchObject({
      type: "reportTransmitted",
      reportKind: "twelveLead",
      site: "Dispatch",
    });
    harness.clock.advanceBy(60_000);
    expect(reports(harness)).toHaveLength(1);
  });

  it("C3-TX-009 DG35 DG36 the success text shows 3 s and the tick symbol 10 s", () => {
    const harness = measuredWith(TWO);
    click(harness, "soft4");
    dialPress(harness);
    harness.clock.advanceBy(8000);
    expect(lineKeysOf(harness)).toContain("ecg12TransmissionSuccess");
    harness.clock.advanceBy(2999);
    expect(lineKeysOf(harness)).toContain("ecg12TransmissionSuccess");
    harness.clock.advanceBy(1);
    expect(lineKeysOf(harness)).not.toContain("ecg12TransmissionSuccess");
    harness.clock.advanceBy(6999);
    expect(sendPhase(harness)).toBe("succeeded");
    harness.clock.advanceBy(1);
    expect(sendPhase(harness)).toBe("idle");
  });

  it("C3-TX-008 the flashing symbol toggles every 0.5 s while connecting and sending and stands still after", () => {
    const harness = measuredWith(TWO);
    click(harness, "soft4");
    dialPress(harness);
    const flash = (): boolean => snapshotOf(harness).context.ecg12Send.flashOn;
    expect(flash()).toBe(true);
    harness.clock.advanceBy(499);
    expect(flash()).toBe(true);
    harness.clock.advanceBy(1);
    expect(flash()).toBe(false);
    harness.clock.advanceBy(500);
    expect(flash()).toBe(true);
    harness.clock.advanceBy(7000);
    expect(sendPhase(harness)).toBe("succeeded");
    const steady = flash();
    harness.clock.advanceBy(1500);
    expect(flash()).toBe(steady);
  });

  it("C3-TX-011 the transmission goes on when the 12-lead ECG is closed with Cancel and in AED mode", () => {
    const harness = measuredWith(TWO);
    click(harness, "soft4");
    dialPress(harness);
    click(harness, "soft7");
    expect(phaseOf(harness)).toBe("closed");
    harness.clock.advanceBy(3000);
    expect(sendPhase(harness)).toBe("sending");
    click(harness, "aed");
    harness.clock.advanceBy(5000);
    expect(reports(harness)).toHaveLength(1);
  });

  it("C3-TX-013 the same 12-lead ECG can be sent again after the first transmission ended; each send is one action", () => {
    const harness = measuredWith(TWO);
    for (let send = 0; send < 2; send += 1) {
      click(harness, "soft4");
      dialPress(harness);
      harness.clock.advanceBy(8000);
    }
    expect(reports(harness)).toHaveLength(2);
  });

  it("C3-TX-013 a new send replaces the tick of the previous one at once", () => {
    const harness = measuredWith(TWO);
    click(harness, "soft4");
    dialPress(harness);
    harness.clock.advanceBy(8000);
    expect(sendPhase(harness)).toBe("succeeded");
    click(harness, "soft4");
    dialPress(harness);
    expect(sendPhase(harness)).toBe("connecting");
    harness.clock.advanceBy(8000);
    expect(reports(harness)).toHaveLength(2);
  });
});

describe("a refused Send and the switch-off (DG29, DG37, C3-TX-012, C3-TX-015)", () => {
  it("C3-TX-012 DG29 OQ-855 Send with no destination shows the failure text for 3 s and nothing starts", () => {
    const harness = measuredWith(withDestinations([]));
    click(harness, "soft4");
    expect(phaseOf(harness)).toBe("measured");
    expect(lineKeysOf(harness)).toContain("ecg12TransmissionFailed");
    expect(sendPhase(harness)).toBe("idle");
    harness.clock.advanceBy(2999);
    expect(lineKeysOf(harness)).toContain("ecg12TransmissionFailed");
    harness.clock.advanceBy(1);
    expect(lineKeysOf(harness)).not.toContain("ecg12TransmissionFailed");
    expect(reports(harness)).toEqual([]);
  });

  it("C3-TX-012 DG29 OQ-855 Send while a transmission runs shows the failure text and leaves it alone", () => {
    const harness = measuredWith(TWO);
    click(harness, "soft4");
    dialPress(harness);
    harness.clock.advanceBy(1000);
    click(harness, "soft4");
    expect(phaseOf(harness)).toBe("measured");
    expect(lineKeysOf(harness)).toContain("ecg12TransmissionFailed");
    harness.clock.advanceBy(7000);
    expect(reports(harness)).toHaveLength(1);
  });

  it("C3-TX-015 DG37 a switch-off ends the transmission without an action and the next switch-on starts idle", () => {
    const harness = measuredWith(TWO);
    click(harness, "soft4");
    dialPress(harness);
    harness.clock.advanceBy(2000);
    click(harness, "on");
    click(harness, "soft4");
    harness.clock.advanceBy(60_000);
    expect(reports(harness)).toEqual([]);
    expect(sendPhase(harness)).toBe("idle");
  });
});

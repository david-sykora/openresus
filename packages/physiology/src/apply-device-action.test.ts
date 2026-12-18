import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";
import { DeviceActionSchema } from "@openresus/protocol";
import type { DeviceAction } from "@openresus/protocol";

import { applyCommand } from "./apply-command.js";
import { applyDeviceAction } from "./apply-device-action.js";
import { deepFreeze, fixtureContext, sinusPatient } from "./fixtures.test-support.js";
import { PhysiologyError } from "./physiology-error.js";
import { createSnapshot } from "./snapshot.js";

import type { PatientContext } from "./context.js";
import type { PatientState } from "./patient-state.js";

interface PacingFields {
  readonly on?: boolean;
  readonly rateBpm?: number;
  readonly currentMa?: number;
  readonly paused?: boolean;
  readonly overdrive?: boolean;
  readonly pauseKind?: "quarterRate" | "stopped";
}

function pacingChanged(fields: PacingFields = {}): DeviceAction {
  return DeviceActionSchema.parse({
    type: "pacingChanged",
    on: true,
    rateBpm: 90,
    currentMa: 70,
    mode: "demand",
    paused: false,
    at: 5_000,
    ...fields,
  });
}

function heartRateAfter(state: PatientState): number | null {
  return createSnapshot(state, 0).vitals.hr;
}

describe("applyDeviceAction pacingChanged", () => {
  it("stores what the pacing device reports with the session time and increases seq", () => {
    const { context, clock } = fixtureContext();
    clock.advanceTo(6_200.5);

    const next = applyDeviceAction(
      { ...sinusPatient(), seq: 3 },
      pacingChanged({ paused: true }),
      context,
    );

    expect(next.pacing).toEqual({
      on: true,
      rateBpm: 90,
      currentMa: 70,
      paused: true,
      updatedAtMs: 6_200,
    });
    expect(next.seq).toBe(4);
  });

  it("captures when the current reaches the threshold and the rate is above the intrinsic rate", () => {
    const next = applyDeviceAction(sinusPatient(), pacingChanged(), fixtureContext().context);

    expect(heartRateAfter(next)).toBe(90);
    expect(createSnapshot(next, 0).flags.pulsePresent).toBe(true);
  });

  it("does not capture one milliampere below the threshold", () => {
    const next = applyDeviceAction(
      sinusPatient(),
      pacingChanged({ currentMa: 69 }),
      fixtureContext().context,
    );

    expect(heartRateAfter(next)).toBe(80);
  });

  it("does not capture at a rate equal to the intrinsic rate and does at one above", () => {
    const { context } = fixtureContext();

    expect(
      heartRateAfter(applyDeviceAction(sinusPatient(), pacingChanged({ rateBpm: 80 }), context)),
    ).toBe(80);
    expect(
      heartRateAfter(applyDeviceAction(sinusPatient(), pacingChanged({ rateBpm: 81 }), context)),
    ).toBe(81);
  });

  it("captures only while the pads are attached, also when they are removed later", () => {
    const { context } = fixtureContext();
    const paced = applyDeviceAction(sinusPatient(), pacingChanged(), context);
    const removed = applyCommand(
      paced,
      { type: "setAttachment", attachment: "pads", value: false },
      context,
    );
    const padless = applyDeviceAction(
      { ...sinusPatient(), attachments: { ...sinusPatient().attachments, pads: false } },
      pacingChanged({ currentMa: 200 }),
      context,
    );

    expect(heartRateAfter(paced)).toBe(90);
    expect(heartRateAfter(removed)).toBe(80);
    expect(heartRateAfter(padless)).toBe(80);
  });

  it("ends capture when pacing is turned off", () => {
    const { context } = fixtureContext();
    const on = applyDeviceAction(sinusPatient(), pacingChanged(), context);
    const off = applyDeviceAction(on, pacingChanged({ on: false }), context);

    expect(heartRateAfter(on)).toBe(90);
    expect(heartRateAfter(off)).toBe(80);
    expect(off.seq).toBe(2);
  });

  it("paces at a quarter of the rate while paused", () => {
    const next = applyDeviceAction(
      sinusPatient(),
      pacingChanged({ rateBpm: 40, paused: true }),
      fixtureContext().context,
    );

    expect(heartRateAfter(next)).toBe(80);
  });

  it("accepts the boundaries of the pacing rate and current", () => {
    const { context } = fixtureContext();
    const lowest = applyDeviceAction(
      sinusPatient(),
      pacingChanged({ rateBpm: 40, currentMa: 0 }),
      context,
    );
    const highest = applyDeviceAction(
      sinusPatient(),
      pacingChanged({ rateBpm: 170, currentMa: 200 }),
      context,
    );

    expect(heartRateAfter(lowest)).toBe(80);
    expect(heartRateAfter(highest)).toBe(170);
  });

  it("keeps a pulse while the patient captures mechanically and loses it when not", () => {
    const { context } = fixtureContext();
    const mechanical = applyDeviceAction(sinusPatient(), pacingChanged(), context);
    const electrical = applyDeviceAction(
      {
        ...sinusPatient(),
        pacingResponse: { ...sinusPatient().pacingResponse, mechanicalCapture: false },
      },
      pacingChanged(),
      context,
    );

    expect(createSnapshot(mechanical, 0).flags.pulsePresent).toBe(true);
    expect(createSnapshot(electrical, 0).flags.pulsePresent).toBe(false);
  });

  it("does not change the state it is given", () => {
    const state = deepFreeze(sinusPatient());

    expect(() => applyDeviceAction(state, pacingChanged(), fixtureContext().context)).not.toThrow();
  });

  it("rejects a clock that is not at a session time", () => {
    const broken: PatientContext = { ...fixtureContext().context, clock: createFakeClock(-1) };

    expect(() => applyDeviceAction(sinusPatient(), pacingChanged(), broken)).toThrow(
      PhysiologyError,
    );
  });
});

describe("applyDeviceAction other actions", () => {
  const others: readonly unknown[] = [
    { type: "defibrillate", energyJ: 200, synchronized: false, shockNumber: 1, at: 1_000 },
    { type: "analysisDecided", decision: "shock", at: 1_000 },
    { type: "nibpMeasured", systolic: 118, diastolic: 76, mean: 90, at: 1_000 },
    {
      type: "twelveLeadAcquired",
      reportId: "423e4567-e89b-42d3-a456-426614174003",
      at: 1_000,
      windowStartMs: 0,
      ageYears: 50,
      ageDefaulted: true,
      sex: "male",
      sexDefaulted: true,
    },
    { type: "reportTransmitted", reportKind: "snapshot", site: "Site 1", at: 1_000 },
    { type: "eventMarked", eventKey: "oxygen", at: 1_000 },
    { type: "cprMetronome", on: true, ratio: "30:2", at: 1_000 },
    { type: "powerChanged", on: true, at: 1_000 },
  ];

  it.each(others)("returns the state unchanged for %j", (input) => {
    const state = sinusPatient();

    expect(
      applyDeviceAction(state, DeviceActionSchema.parse(input), fixtureContext().context),
    ).toBe(state);
  });
});

describe("applyDeviceAction pacingChanged of MonitorC3 (CP-08)", () => {
  it("CP-08 stores the pause kind and leaves it out when the device sends none", () => {
    const { context } = fixtureContext();

    const stopped = applyDeviceAction(
      sinusPatient(),
      pacingChanged({ paused: true, pauseKind: "stopped" }),
      context,
    );
    const quarter = applyDeviceAction(sinusPatient(), pacingChanged({ paused: true }), context);

    expect(stopped.pacing?.pauseKind).toBe("stopped");
    expect(quarter.pacing).not.toHaveProperty("pauseKind");
  });

  it("CP-08 delivers no pulse while paused and stopped: no capture, the patient keeps its rhythm", () => {
    const { context } = fixtureContext();
    const running = applyDeviceAction(sinusPatient(), pacingChanged({ rateBpm: 300 }), context);
    const stopped = applyDeviceAction(
      sinusPatient(),
      pacingChanged({ rateBpm: 300, paused: true, pauseKind: "stopped" }),
      context,
    );

    expect(heartRateAfter(running)).toBe(300);
    expect(createSnapshot(running, 0).flags.pacingCaptured).toBe(true);
    expect(createSnapshot(stopped, 0).flags.pacingCaptured).toBe(false);
    expect(heartRateAfter(stopped)).toBe(heartRateAfter(sinusPatient()));
  });

  it("CP-08 captures at 300 per minute and OVERDRIVE changes nothing on the patient side", () => {
    const { context } = fixtureContext();
    const plain = applyDeviceAction(sinusPatient(), pacingChanged({ rateBpm: 300 }), context);
    const overdrive = applyDeviceAction(
      sinusPatient(),
      pacingChanged({ rateBpm: 300, overdrive: true }),
      context,
    );

    expect(heartRateAfter(overdrive)).toBe(300);
    expect(createSnapshot(overdrive, 0)).toEqual(createSnapshot(plain, 0));
    expect(overdrive.pacing).toEqual(plain.pacing);
  });
});

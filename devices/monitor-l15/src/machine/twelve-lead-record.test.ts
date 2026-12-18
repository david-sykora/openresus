import { describe, expect, it } from "vitest";

import { createSeededRng } from "@openresus/kernel";
import { ReportIdSchema, SessionTimeMsSchema } from "@openresus/protocol";

import { showPatient } from "../monitoring/rig.test-support.js";
import { factoryProfile } from "../setup-profile.js";
import { advisoryMachine } from "./aed-rig.test-support.js";
import { powerOn, send, snapshotOf, startMachine } from "./harness.test-support.js";
import {
  acquisitionIs,
  completeTwelveLead,
  patientMoves,
  pressDial,
  pressTwelveLead,
  startAcquisition,
  twelveLeadMachine,
  twelveLeadOf,
  withTwelveLeadCable,
} from "./twelve-lead-rig.test-support.js";

import type { SetupProfile } from "../setup-profile.js";
import type { Harness } from "./harness.test-support.js";

/** The factory profile with other 12-lead fields. */
function twelveLeadProfile(fields: Partial<SetupProfile["twelveLead"]>): SetupProfile {
  return { ...factoryProfile, twelveLead: { ...factoryProfile.twelveLead, ...fields } };
}

/** The record the device made last. */
function lastRecord(harness: Harness): Harness["twelveLeadRecords"][number] {
  const record = harness.twelveLeadRecords.at(-1);
  if (record === undefined) {
    throw new Error("The device made no 12-lead record");
  }
  return record;
}

/** The batteries run out with no auxiliary power: the device goes off at once (TOP12). */
function powerExhausted(harness: Harness): void {
  send(harness, { type: "server.setAux", on: false });
  send(harness, { type: "power.exhausted" });
  expect(snapshotOf(harness).matches("off")).toBe(true);
}

describe("the record of a complete 12-lead (AQ15)", () => {
  it("L15-L12-007 AQ15 the effect carries the record id, the times, the age and the sex with their marks", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness, 62);
    const acquiringAt = harness.clock.now();
    completeTwelveLead(harness);
    expect(harness.twelveLeadRecords).toHaveLength(1);
    const record = lastRecord(harness);
    expect(ReportIdSchema.safeParse(record.reportId).success).toBe(true);
    expect(record).toMatchObject({
      type: "recordTwelveLead",
      at: acquiringAt + 12_200,
      windowStartMs: acquiringAt + 1000,
      ageYears: 62,
      ageDefaulted: false,
      sex: "female",
      sexDefaulted: false,
    });
    expect(SessionTimeMsSchema.safeParse(record.at).success).toBe(true);
    expect(SessionTimeMsSchema.safeParse(record.windowStartMs).success).toBe(true);
  });

  it("L15-L12-007 L15-L12-003 AQ15 an age left on --- is marked as default while the sex that was entered is not", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    completeTwelveLead(harness);
    expect(lastRecord(harness)).toMatchObject({
      ageYears: 50,
      ageDefaulted: true,
      sex: "female",
      sexDefaulted: false,
    });
  });

  it("L15-L12-007 L15-L12-003 AQ15 OQ-366 a prompt passed on --- gives 50 years and male, both marked as default", () => {
    const harness = twelveLeadMachine();
    pressTwelveLead(harness);
    harness.clock.advanceBy(1000);
    pressDial(harness);
    pressDial(harness);
    completeTwelveLead(harness);
    expect(lastRecord(harness)).toMatchObject({
      ageYears: 50,
      ageDefaulted: true,
      sex: "male",
      sexDefaulted: true,
    });
  });

  it("L15-L12-007 AQ15 the record carries the wall clock time of the end of the analysis", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    completeTwelveLead(harness);
    expect(lastRecord(harness).wallEpochMs).toBe(harness.wallClock.nowEpochMs());
  });

  it("L15-L12-007 AQ15 the count goes up with each 12-lead and each record has its own id", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    completeTwelveLead(harness);
    expect(twelveLeadOf(harness).twelveLeadCount).toBe(1);
    pressTwelveLead(harness);
    completeTwelveLead(harness);
    expect(twelveLeadOf(harness).twelveLeadCount).toBe(2);
    const [first, second] = harness.twelveLeadRecords;
    expect(first?.reportId).not.toBe(second?.reportId);
  });

  it("L15-L12-007 TL-01 AQ15 the id comes from a fork of the device Rng: the same seed gives the same id, the record ID of the patient does not", () => {
    const left = twelveLeadMachine({}, { rng: createSeededRng(11) });
    const right = twelveLeadMachine({}, { rng: createSeededRng(11) });
    const other = twelveLeadMachine({}, { rng: createSeededRng(12) });
    for (const harness of [left, right, other]) {
      startAcquisition(harness);
      completeTwelveLead(harness);
    }
    expect(lastRecord(left).reportId).toBe(lastRecord(right).reportId);
    expect(lastRecord(left).reportId).not.toBe(lastRecord(other).reportId);
    expect(lastRecord(left).reportId).not.toBe(snapshotOf(left).context.recordId);
  });

  it("L15-L12-007 AQ15 OQ-222 the log line 12-lead is a logEvent effect at the end of the analysis", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    completeTwelveLead(harness);
    expect(harness.logs.at(-1)).toEqual({
      type: "logEvent",
      text: "12-lead",
      atMs: lastRecord(harness).at,
    });
  });

  it("L15-L12-007 AQ15 a 12-lead in advisory monitoring makes a record", () => {
    const harness = advisoryMachine(withTwelveLeadCable());
    harness.clock.advanceBy(3000);
    startAcquisition(harness);
    completeTwelveLead(harness);
    expect(harness.twelveLeadRecords).toHaveLength(1);
  });

  it("L15-L12-007 AQ15 a 12-lead that is not complete makes no record", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    harness.clock.advanceBy(11_000 + 600);
    powerExhausted(harness);
    harness.clock.advanceBy(60_000);
    expect(harness.twelveLeadRecords).toHaveLength(0);
    expect(harness.twelveLeadOpens).toHaveLength(0);
  });
});

describe("the window of the record (L15-L12-015, OQ-360)", () => {
  it("L15-L12-015 OQ-360 clean: the window is the 10 s that end when Analyzing 12-Lead starts", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    const startedAt = harness.clock.now();
    completeTwelveLead(harness);
    expect(lastRecord(harness).windowStartMs).toBe(startedAt + 11_000 - 10_000);
  });

  it("L15-L12-015 OQ-360 after a noise pause the window holds nothing from before it", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    harness.clock.advanceBy(6000);
    patientMoves(harness);
    harness.clock.advanceBy(4000);
    showPatient(harness, withTwelveLeadCable([]));
    const resumedAt = harness.clock.now();
    completeTwelveLead(harness);
    expect(lastRecord(harness).windowStartMs).toBe(resumedAt + 1000);
  });

  it("L15-L12-015 OQ-360 accepted noise: the window is the 10 s before the press", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    harness.clock.advanceBy(6000);
    patientMoves(harness);
    harness.clock.advanceBy(2000);
    const pressedAt = harness.clock.now();
    pressTwelveLead(harness);
    harness.clock.advanceBy(1200);
    expect(lastRecord(harness).windowStartMs).toBe(pressedAt - 10_000);
    expect(lastRecord(harness).at).toBe(pressedAt + 1200);
  });

  it("L15-L12-015 OQ-360 accepted noise less than 10 s after the start reaches back before Acquiring 12-Lead", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    const startedAt = harness.clock.now();
    harness.clock.advanceBy(2000);
    patientMoves(harness);
    pressTwelveLead(harness);
    harness.clock.advanceBy(1200);
    expect(lastRecord(harness).windowStartMs).toBe(startedAt + 2000 - 10_000);
    expect(lastRecord(harness).windowStartMs).toBeLessThan(startedAt);
  });

  it("L15-L12-015 OQ-360 a window that would start before time 0 starts at 0", () => {
    const harness = startMachine();
    showPatient(harness, withTwelveLeadCable([], { flags: { motion: true } }));
    powerOn(harness);
    pressTwelveLead(harness);
    harness.clock.advanceBy(1000);
    pressDial(harness);
    pressDial(harness);
    pressTwelveLead(harness);
    harness.clock.advanceBy(1200);
    expect(lastRecord(harness).windowStartMs).toBe(0);
  });
});

describe("auto print and the setup (AQ15, L15-SET-080 to L15-SET-083)", () => {
  it("L15-L12-007 L15-SET-083 AQ15 with Auto Print on the view opens 1 s after the analysis: 999 ms not yet, 1000 ms with the record", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    completeTwelveLead(harness);
    harness.clock.advanceBy(999);
    expect(harness.twelveLeadOpens).toHaveLength(0);
    harness.clock.advanceBy(1);
    expect(harness.twelveLeadOpens).toEqual([
      { type: "openTwelveLead", reportId: lastRecord(harness).reportId },
    ]);
  });

  it("L15-L12-007 L15-SET-083 AQ15 with Auto Print off the record is only listed: no request", () => {
    const harness = twelveLeadMachine({}, { setup: twelveLeadProfile({ autoPrint: false }) });
    startAcquisition(harness);
    completeTwelveLead(harness);
    harness.clock.advanceBy(10_000);
    expect(harness.twelveLeadRecords).toHaveLength(1);
    expect(harness.twelveLeadOpens).toHaveLength(0);
  });

  it("L15-SET-080 L15-SET-081 L15-SET-082 Interpretation and Format change nothing, and Auto Transmit without a default site sends nothing", () => {
    const changed = twelveLeadProfile({
      autoTransmit: true,
      interpretation: false,
      format: { channelCount: 4, arrangement: "cabrera" },
    });
    const left = twelveLeadMachine();
    const right = twelveLeadMachine({}, { setup: changed });
    for (const harness of [left, right]) {
      startAcquisition(harness, 40);
      completeTwelveLead(harness);
      harness.clock.advanceBy(1000);
    }
    expect(right.twelveLeadRecords).toEqual(left.twelveLeadRecords);
    expect(right.twelveLeadOpens).toEqual(left.twelveLeadOpens);
    expect(right.actions).toEqual(left.actions);
  });

  it("L15-L12-007 AQ15 a second 12-lead within 1 s of the first does not lose the first request", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    completeTwelveLead(harness);
    const first = lastRecord(harness).reportId;
    harness.clock.advanceBy(500);
    pressTwelveLead(harness);
    harness.clock.advanceBy(500);
    expect(harness.twelveLeadOpens).toEqual([{ type: "openTwelveLead", reportId: first }]);
  });

  it("L15-L12-007 TOP12 a power off within 1 s of the analysis cancels the request", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    completeTwelveLead(harness);
    harness.clock.advanceBy(500);
    powerExhausted(harness);
    harness.clock.advanceBy(20_000);
    expect(harness.twelveLeadOpens).toHaveLength(0);
  });

  it("L15-L12-014 L15-SET-063 L15-ECG-011 12-LEAD changes neither the setup nor the pacer's detection", () => {
    const harness = twelveLeadMachine();
    const before = snapshotOf(harness).context;
    startAcquisition(harness);
    completeTwelveLead(harness);
    const after = snapshotOf(harness).context;
    expect(after.setup.pacing.internalPacerDetection).toBe(false);
    expect(after.setup).toBe(before.setup);
    expect(after.pacer).toEqual(before.pacer);
    expect(acquisitionIs(harness, "idle")).toBe(true);
  });
});

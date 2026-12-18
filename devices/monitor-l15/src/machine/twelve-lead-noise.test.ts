import { describe, expect, it } from "vitest";

import type { ElectrodeId } from "@openresus/protocol";

import { showPatient } from "../monitoring/rig.test-support.js";
import { snapshotOf } from "./harness.test-support.js";
import { tap } from "./therapy-rig.test-support.js";
import {
  acquisitionIs,
  changePatient,
  electrodesOff,
  patientMoves,
  patientQuiet,
  pressTwelveLead,
  startAcquisition,
  twelveLeadMachine,
  twelveLeadMessages,
  twelveLeadOf,
  withTwelveLeadCable,
} from "./twelve-lead-rig.test-support.js";

describe("noise during the acquisition (AQ10, AQ11, OQ-361)", () => {
  it("L15-L12-005 AQ10 motion pauses the acquisition with Noisy data! Press 12-LEAD to accept", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    harness.clock.advanceBy(4000);
    patientMoves(harness);
    expect(acquisitionIs(harness, "noisy")).toBe(true);
    expect(twelveLeadMessages(harness)).toEqual(["noisyTwelveLead"]);
  });

  it("L15-L12-005 AQ10 electrical noise pauses the acquisition", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    changePatient(harness, { flags: { ecgNoise: true } });
    expect(acquisitionIs(harness, "noisy")).toBe(true);
  });

  it.each<ElectrodeId>(["RA", "LA", "LL", "V1", "V2", "V3", "V4", "V5", "V6"])(
    "L15-L12-005 AQ10 OQ-361 the electrode %s coming off pauses the acquisition",
    (electrode) => {
      const harness = twelveLeadMachine();
      startAcquisition(harness);
      electrodesOff(harness, [electrode]);
      expect(acquisitionIs(harness, "noisy")).toBe(true);
    },
  );

  it("L15-L12-005 AQ10 OQ-254 the reference electrode RL coming off is no noise", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    electrodesOff(harness, ["RL"]);
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
  });

  it("L15-L12-005 AQ10 OQ-361 a cause already present when the acquisition begins pauses it at once", () => {
    const harness = twelveLeadMachine();
    patientMoves(harness);
    startAcquisition(harness);
    expect(acquisitionIs(harness, "noisy")).toBe(true);
    expect(twelveLeadMessages(harness)).toEqual(["noisyTwelveLead"]);
  });

  it("L15-L12-005 AQ10 OQ-361 an electrode off at the press pauses the acquisition after the prompts", () => {
    const harness = twelveLeadMachine();
    electrodesOff(harness, ["V4"]);
    startAcquisition(harness);
    expect(acquisitionIs(harness, "noisy")).toBe(true);
  });

  it("L15-L12-005 AQ10 the acquisition timer stops while the data are noisy", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    harness.clock.advanceBy(5000);
    patientMoves(harness);
    harness.clock.advanceBy(20_000);
    expect(acquisitionIs(harness, "noisy")).toBe(true);
    expect(harness.twelveLeadRecords).toHaveLength(0);
  });

  it("L15-L12-005 AQ11 OQ-360 when the last cause is gone Acquiring 12-Lead starts over with a full 11 s", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    harness.clock.advanceBy(9000);
    patientMoves(harness);
    harness.clock.advanceBy(5000);
    patientQuiet(harness);
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
    expect(twelveLeadMessages(harness)).toEqual(["acquiringTwelveLead"]);
    harness.clock.advanceBy(10_999);
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
    harness.clock.advanceBy(1);
    expect(acquisitionIs(harness, "analyzing")).toBe(true);
  });

  it("L15-L12-005 AQ11 the acquisition stays paused while one cause is left", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    showPatient(harness, withTwelveLeadCable(["V2"], { flags: { motion: true } }));
    showPatient(harness, withTwelveLeadCable(["V2"]));
    expect(acquisitionIs(harness, "noisy")).toBe(true);
    patientQuiet(harness);
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
  });

  it("L15-L12-005 AQ11 with two electrodes off the acquisition resumes only when the last one is back", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    electrodesOff(harness, ["V1", "V6"]);
    electrodesOff(harness, ["V6"]);
    expect(acquisitionIs(harness, "noisy")).toBe(true);
    patientQuiet(harness);
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
  });
});

describe("accepting and cancelling (AQ12, AQ13)", () => {
  it("L15-L12-005 AQ12 OQ-360 12-LEAD accepts the noisy data: analysis starts and the window ends at the press", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    harness.clock.advanceBy(6000);
    patientMoves(harness);
    harness.clock.advanceBy(2000);
    const pressedAt = harness.clock.now();
    pressTwelveLead(harness);
    expect(acquisitionIs(harness, "analyzing")).toBe(true);
    expect(twelveLeadMessages(harness)).toEqual(["analyzingTwelveLead"]);
    expect(twelveLeadOf(harness)).toMatchObject({ noiseAccepted: true, windowEndMs: pressedAt });
  });

  it("L15-L12-005 AQ12 an electrode off, then 12-LEAD accepts and the record is created", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    electrodesOff(harness, ["V2"]);
    pressTwelveLead(harness);
    harness.clock.advanceBy(1200);
    expect(acquisitionIs(harness, "idle")).toBe(true);
    expect(harness.twelveLeadRecords).toHaveLength(1);
  });

  it("L15-L12-006 AQ13 noise for 30 s cancels: 29.999 s still waits, 30 s shows Excessive Noise - 12-Lead Cancelled for 3 s", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    patientMoves(harness);
    harness.clock.advanceBy(29_999);
    expect(acquisitionIs(harness, "noisy")).toBe(true);
    harness.clock.advanceBy(1);
    expect(acquisitionIs(harness, "idle")).toBe(true);
    expect(twelveLeadMessages(harness)).toEqual(["excessiveNoiseTwelveLead"]);
    harness.clock.advanceBy(2999);
    expect(twelveLeadMessages(harness)).toEqual(["excessiveNoiseTwelveLead"]);
    harness.clock.advanceBy(1);
    expect(twelveLeadMessages(harness)).toEqual([]);
  });

  it("L15-L12-006 AQ13 a cancelled 12-lead makes no record and 12-LEAD must be pressed again", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    patientMoves(harness);
    harness.clock.advanceBy(60_000);
    expect(harness.twelveLeadRecords).toHaveLength(0);
    expect(harness.twelveLeadOpens).toHaveLength(0);
    expect(acquisitionIs(harness, "idle")).toBe(true);
    patientQuiet(harness);
    expect(acquisitionIs(harness, "idle")).toBe(true);
    pressTwelveLead(harness);
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
  });

  it("L15-L12-006 AQ13 each pause counts its own 30 s", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    patientMoves(harness);
    harness.clock.advanceBy(25_000);
    patientQuiet(harness);
    harness.clock.advanceBy(3000);
    patientMoves(harness);
    harness.clock.advanceBy(29_999);
    expect(acquisitionIs(harness, "noisy")).toBe(true);
    harness.clock.advanceBy(1);
    expect(acquisitionIs(harness, "idle")).toBe(true);
  });

  it("L15-L12-013 X13 X19 therapy pads coming off do not stop a 12-lead", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    showPatient(harness, withTwelveLeadCable([], { attachments: { pads: false } }));
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
    harness.clock.advanceBy(11_000);
    expect(acquisitionIs(harness, "analyzing")).toBe(true);
    expect(twelveLeadMessages(harness)).toEqual(["analyzingTwelveLead"]);
  });

  it("L15-L12-005 noise during the analysis does not stop it", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    harness.clock.advanceBy(11_000);
    patientMoves(harness);
    expect(acquisitionIs(harness, "analyzing")).toBe(true);
    harness.clock.advanceBy(1200);
    expect(harness.twelveLeadRecords).toHaveLength(1);
  });

  it("L15-L12-005 other keys do not take a 12-lead out of the noise pause", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    patientMoves(harness);
    tap(harness, "nibp");
    expect(acquisitionIs(harness, "noisy")).toBe(true);
    expect(snapshotOf(harness).context.twelveLead.noiseAccepted).toBe(false);
  });
});

import { describe, expect, it } from "vitest";

import { shownMessages, showPatient } from "../monitoring/rig.test-support.js";
import { SINUS_RHYTHM, patientWith } from "../screen/patient.test-support.js";
import { fixtureOf, rhythmOfFixture } from "../therapy/rhythms.test-support.js";
import { LEAD_LOST_MS, SENSE_MARKER_KEEP_MS, SYNC_BLINK_MS } from "./constants.js";
import { messageKeys, send, snapshotOf } from "./harness.test-support.js";
import { selectScreen } from "./screens.js";
import {
  QRS_MS,
  chargedInSync,
  detectFrom,
  ledIsLit,
  qrs,
  settledManual,
  syncMachine,
} from "./sync-rig.test-support.js";
import { CHARGE_200_MS, inManual, tap } from "./therapy-rig.test-support.js";

import type { PatientOverrides } from "../screen/patient.test-support.js";
import type { Harness } from "./harness.test-support.js";

/** The session times of the sense triangles recorded so far. */
function markersOf(harness: Harness): readonly number[] {
  return snapshotOf(harness).context.therapy.senseMarkersMs;
}

/** An ECG cable with the electrode RA off, which lead II needs: channel 1 has no ECG source. */
const LEAD_OFF: PatientOverrides = { attachments: { ecgLeads: { set: "limb5", off: ["RA"] } } };

/** Runs the real QRS detector for `ms` over a patient and returns the markers it caused. */
function markersFrom(overrides: PatientOverrides, ms: number): readonly number[] {
  const harness = syncMachine(overrides);
  const patient = patientWith(overrides);
  const detector = detectFrom(harness, () => patient);
  harness.clock.advanceBy(ms);
  detector.dispose();
  return markersOf(harness);
}

describe("a sensed QRS in Sync mode", () => {
  it("TH103 L15-SYN-003 puts a triangle at the middle of the QRS complex, 45 ms after the onset of a 90 ms QRS", () => {
    const harness = syncMachine();
    const onset = harness.clock.now();
    qrs(harness);
    expect(QRS_MS).toBe(90);
    expect(markersOf(harness)).toEqual([onset + 45]);
  });

  it("TH103 L15-SYN-003 rounds half a QRS duration to the nearest millisecond", () => {
    const harness = syncMachine();
    const onset = harness.clock.now();
    send(harness, { type: "qrs.detected", at: onset, qrsMs: 91 });
    expect(markersOf(harness)).toEqual([onset + 46]);
  });

  it("TH103 L15-SYN-003 OQ-001 takes the SYNC LED off for 100 ms and back on", () => {
    const harness = syncMachine();
    expect(ledIsLit(harness, "sync")).toBe(true);
    qrs(harness, 20);
    expect(ledIsLit(harness, "sync")).toBe(false);
    harness.clock.advanceBy(SYNC_BLINK_MS - 1);
    expect(ledIsLit(harness, "sync")).toBe(false);
    harness.clock.advanceBy(1);
    expect(ledIsLit(harness, "sync")).toBe(true);
  });

  it("TH103 L15-SYN-003 blinks again at the next QRS", () => {
    const harness = syncMachine();
    qrs(harness);
    harness.clock.advanceBy(600);
    expect(ledIsLit(harness, "sync")).toBe(true);
    qrs(harness);
    expect(ledIsLit(harness, "sync")).toBe(false);
    expect(markersOf(harness)).toHaveLength(2);
  });

  it("TH103 L15-SYN-003 with Sync off draws no triangle and does not blink", () => {
    const harness = settledManual();
    qrs(harness);
    expect(markersOf(harness)).toEqual([]);
    expect(ledIsLit(harness, "sync")).toBe(false);
    expect(snapshotOf(harness).context.therapy.syncSensedAtMs).toBeUndefined();
  });

  it("TH101 L15-SYN-001 markers stop when Sync is turned off but the ones drawn stay recorded", () => {
    const harness = syncMachine();
    qrs(harness);
    tap(harness, "sync");
    harness.clock.advanceBy(600);
    qrs(harness);
    expect(markersOf(harness)).toHaveLength(1);
  });

  it("TH103 L15-SYN-003 keeps the triangles of the last sweeps and drops older ones", () => {
    const harness = syncMachine();
    qrs(harness);
    harness.clock.advanceBy(SENSE_MARKER_KEEP_MS + 100);
    qrs(harness);
    expect(markersOf(harness)).toHaveLength(1);
    harness.clock.advanceBy(SENSE_MARKER_KEEP_MS - 1000);
    qrs(harness);
    expect(markersOf(harness)).toHaveLength(2);
  });

  it("TH103 L15-SYN-003 senses a QRS while a charge runs and while the panel shows", () => {
    const harness = chargedInSync();
    qrs(harness);
    expect(markersOf(harness)).toHaveLength(1);
    expect(inManual(harness, "charged")).toBe(true);
  });
});

describe("sensing every QRS of the rhythm (OQ-330)", () => {
  it("TH103 L15-SYN-003 OQ-330 senses every beat of sinus 60: one triangle per second", () => {
    const markers = markersFrom({ rhythm: { ...SINUS_RHYTHM, rateBpm: 60 } }, 10_000);
    expect(markers.length).toBeGreaterThanOrEqual(9);
    expect(markers.length).toBeLessThanOrEqual(10);
    const gaps = markers.slice(1).map((time, index) => time - (markers.at(index) ?? 0));
    expect(Math.min(...gaps)).toBeGreaterThan(900);
    expect(Math.max(...gaps)).toBeLessThan(1100);
  });

  it("TH103 L15-SYN-003 OQ-330 senses every beat of sinus 150 without an amplitude threshold", () => {
    const markers = markersFrom({ rhythm: { ...SINUS_RHYTHM, rateBpm: 150 } }, 10_000);
    // The rate varies a little between beats (rateVariability), so the count is a range.
    expect(markers.length).toBeGreaterThanOrEqual(22);
    expect(markers.length).toBeLessThanOrEqual(26);
  });

  it("TH103 L15-SYN-003 OQ-330 senses a QRS of a small amplitude too", () => {
    const markers = markersFrom({ rhythm: { ...SINUS_RHYTHM, amplitudeMv: 0.1 } }, 10_000);
    expect(markers.length).toBeGreaterThanOrEqual(12);
  });

  it("TH103 L15-SYN-007 OQ-330 VF has no QRS: no triangle and no blink", () => {
    const harness = syncMachine({ rhythm: rhythmOfFixture(fixtureOf("vf")) });
    const detector = detectFrom(harness, () => snapshotOf(harness).context.patient);
    harness.clock.advanceBy(10_000);
    detector.dispose();
    expect(markersOf(harness)).toEqual([]);
    expect(snapshotOf(harness).context.therapy.syncSensedAtMs).toBeUndefined();
    expect(ledIsLit(harness, "sync")).toBe(true);
  });

  it("TH103 L15-SYN-004 OQ-330 senses with the pads as the source of channel 1", () => {
    const harness = syncMachine({ attachments: { ecgLeads: { set: "none", off: [] } } });
    send(harness, { type: "press.lead" });
    expect(snapshotOf(harness).context.settings.channel1).toBe("paddles");
    qrs(harness);
    expect(markersOf(harness)).toHaveLength(1);
  });
});

describe("no ECG source on channel 1", () => {
  it("TH103 L15-SYN-004 leads off: no triangle and no blink", () => {
    const harness = syncMachine(LEAD_OFF);
    qrs(harness);
    expect(markersOf(harness)).toEqual([]);
    expect(ledIsLit(harness, "sync")).toBe(true);
  });

  it("TH103 L15-SYN-004 the 0.6 s lead-off pending state counts as no source", () => {
    const harness = syncMachine();
    qrs(harness);
    harness.clock.advanceBy(700);
    showPatient(harness, LEAD_OFF);
    harness.clock.advanceBy(LEAD_LOST_MS - 1);
    expect(shownMessages(harness)).not.toContain("leadOff");
    qrs(harness);
    expect(markersOf(harness)).toHaveLength(1);
    harness.clock.advanceBy(LEAD_LOST_MS);
    qrs(harness);
    expect(markersOf(harness)).toEqual([]);
  });

  it("TH103 L15-SYN-004 no cable and no pads: no source", () => {
    const harness = syncMachine({
      attachments: { pads: false, ecgLeads: { set: "none", off: [] } },
    });
    qrs(harness);
    expect(markersOf(harness)).toEqual([]);
  });

  it("TH103 X20 a new lead restarts sensing", () => {
    const harness = syncMachine(LEAD_OFF);
    qrs(harness);
    expect(markersOf(harness)).toEqual([]);
    showPatient(harness);
    harness.clock.advanceBy(600);
    qrs(harness);
    expect(markersOf(harness)).toHaveLength(1);
  });

  it("TH103 X20 a lost source removes the triangles", () => {
    const harness = syncMachine();
    qrs(harness);
    harness.clock.advanceBy(600);
    showPatient(harness, LEAD_OFF);
    harness.clock.advanceBy(LEAD_LOST_MS);
    expect(markersOf(harness)).toEqual([]);
  });
});

describe("CHARGE in Sync mode", () => {
  it("TH105 L15-SYN-004 OQ-181 without an ECG source shows Cannot Charge only and does not charge", () => {
    const harness = syncMachine(LEAD_OFF);
    harness.tones.length = 0;
    tap(harness, "charge");
    expect(inManual(harness, "idle")).toBe(true);
    expect(messageKeys(harness)).toEqual(["leadOff", "syncMode", "cannotCharge"]);
    expect(harness.tones).toEqual([]);
    expect(selectScreen(snapshotOf(harness))).toBe("SC-004");
  });

  it("TH105 L15-SYN-004 OQ-181 also with the pads off shows Cannot Charge and not Connect electrodes", () => {
    const harness = syncMachine({
      attachments: { pads: false, ecgLeads: { set: "none", off: [] } },
    });
    tap(harness, "charge");
    expect(inManual(harness, "idle")).toBe(true);
    expect(messageKeys(harness)).toContain("cannotCharge");
  });

  it("TH105 OQ-134 Cannot Charge stays until an ECG source appears", () => {
    const harness = syncMachine(LEAD_OFF);
    tap(harness, "charge");
    harness.clock.advanceBy(10_000);
    expect(messageKeys(harness)).toContain("cannotCharge");
    showPatient(harness);
    expect(messageKeys(harness)).not.toContain("cannotCharge");
    tap(harness, "charge");
    expect(inManual(harness, "charging")).toBe(true);
  });

  it("TH105 OQ-134 Cannot Charge goes when Sync is turned off", () => {
    const harness = syncMachine(LEAD_OFF);
    tap(harness, "charge");
    tap(harness, "sync");
    expect(messageKeys(harness)).not.toContain("cannotCharge");
    expect(snapshotOf(harness).context.therapy.cannotChargeNoSource).toBe(false);
  });

  it("TH105 OQ-134 Cannot Charge goes when the mode changes", () => {
    const harness = syncMachine(LEAD_OFF);
    tap(harness, "charge");
    tap(harness, "analyze");
    expect(messageKeys(harness)).not.toContain("cannotCharge");
  });

  it("TH105 pressing CHARGE again keeps one Cannot Charge", () => {
    const harness = syncMachine(LEAD_OFF);
    tap(harness, "charge");
    tap(harness, "charge");
    expect(messageKeys(harness).filter((key) => key === "cannotCharge")).toHaveLength(1);
  });

  it("TH105 TH073 without Sync the missing source does not matter", () => {
    const harness = settledManual(LEAD_OFF);
    tap(harness, "charge");
    expect(inManual(harness, "charging")).toBe(true);
    expect(messageKeys(harness)).not.toContain("cannotCharge");
  });

  it("TH075 a cable fault comes first: Connect cable with Cannot Charge", () => {
    const harness = syncMachine(LEAD_OFF);
    send(harness, { type: "server.cableFault" });
    tap(harness, "charge");
    expect(inManual(harness, "connectCable")).toBe(true);
    expect(snapshotOf(harness).context.therapy.cannotChargeNoSource).toBe(false);
    tap(harness, "sync");
    expect(messageKeys(harness)).toContain("cannotCharge");
  });

  it("TH074 with an ECG source and the pads off CHARGE shows Connect electrodes", () => {
    const harness = syncMachine({ attachments: { pads: false } });
    tap(harness, "charge");
    expect(inManual(harness, "connectElectrodes")).toBe(true);
  });

  it("TH104 L15-SYN-005 with an ECG source, the cable ok and the pads on CHARGE charges", () => {
    const harness = syncMachine();
    tap(harness, "charge");
    harness.clock.advanceBy(CHARGE_200_MS);
    expect(inManual(harness, "charged")).toBe(true);
  });
});

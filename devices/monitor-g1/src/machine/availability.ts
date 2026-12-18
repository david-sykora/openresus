import type { PatientSnapshot } from "@openresus/protocol";

import type { EcgSource } from "./ecg-source.js";

/**
 * Whether the pads are attached: the ECG source `Pads` is available while they are (G1-ECG-003).
 *
 * @param snapshot - The latest patient snapshot, `undefined` before the first one (G1-PLT-002).
 * @returns Whether the source `Pads` is available.
 */
export function padsSourceAvailable(snapshot: PatientSnapshot | undefined): boolean {
  return snapshot?.attachments.pads === true;
}

/**
 * Whether the electrodes of lead II are on: the ECG cable is connected and neither `RA` nor `LL` is
 * off (G1-ECG-003, OQ-2531). The other electrodes do not matter for lead II.
 *
 * @param snapshot - The latest patient snapshot, `undefined` before the first one (G1-PLT-002).
 * @returns Whether the source `II` is available.
 */
export function leadIiSourceAvailable(snapshot: PatientSnapshot | undefined): boolean {
  if (snapshot === undefined) {
    return false;
  }
  const { set, off } = snapshot.attachments.ecgLeads;
  return set !== "none" && !off.includes("RA") && !off.includes("LL");
}

/**
 * Whether an ECG source is available (the table of `04-monitoring.md`, G1-ECG-003).
 *
 * @param snapshot - The latest patient snapshot, `undefined` before the first one (G1-PLT-002).
 * @param source - The source the lead buttons chose.
 * @returns Whether the source is available.
 */
export function ecgSourceAvailable(
  snapshot: PatientSnapshot | undefined,
  source: EcgSource,
): boolean {
  return source === "pads" ? padsSourceAvailable(snapshot) : leadIiSourceAvailable(snapshot);
}

/**
 * Whether the pleth is available: the probe is on, a pulse is present and the vital `spo2` has a
 * value (G1-SPO-001, OQ-2531). A probe without a pulse draws no flat trace but a dashed baseline.
 *
 * @param snapshot - The latest patient snapshot, `undefined` before the first one (G1-PLT-002).
 * @returns Whether the pleth is available.
 */
export function plethAvailable(snapshot: PatientSnapshot | undefined): boolean {
  return (
    snapshot !== undefined &&
    snapshot.attachments.spo2Probe &&
    snapshot.flags.pulsePresent &&
    snapshot.vitals.spo2 !== null
  );
}

/**
 * Whether the capnogram is available: the CO2 sampling line is attached (G1-CO2-001).
 *
 * @param snapshot - The latest patient snapshot, `undefined` before the first one (G1-PLT-002).
 * @returns Whether the capnogram is available.
 */
export function capnogramAvailable(snapshot: PatientSnapshot | undefined): boolean {
  return snapshot?.attachments.co2Line === true;
}

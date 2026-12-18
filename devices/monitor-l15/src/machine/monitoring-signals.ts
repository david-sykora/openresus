import { advisoryOf, ecgSignal, hasPulse, isLowPerfusion } from "../monitoring/index.js";

import type { AdvisoryKind, SignalStatus } from "../monitoring/index.js";
import type { MachineContext } from "./context.js";

/**
 * Pure questions on the context for the ecg, spo2 and co2 regions: the states
 * of those regions follow the simulated patient through `always` transitions
 * that ask these.
 */

/** Where the HR area takes its value from (L15-ECG-013). */
export type HrSource = "ecg" | "prSpo2" | "none";

/** What the SpO2 module reports (L15-SPO-002, L15-SPO-005); `idle` while no patient is known. */
export type Spo2Status = "idle" | "noSensor" | "searching" | "lowPerfusion" | "measuring";

/** What the CO2 module reports about the sampling line. */
export type Co2Line = "off" | "attached";

/**
 * The signal of channel 1 now.
 *
 * @param context - The machine context.
 * @returns The signal; `ok` while no patient is known.
 */
export function signalOf(context: MachineContext): SignalStatus {
  if (context.patient === undefined) {
    return { kind: "ok", offLabels: [] };
  }
  return ecgSignal(context.settings.channel1, context.patient.attachments, context.pacer.on);
}

/**
 * Whether the labels of the electrodes that are off differ from the ones the lead-off message names.
 *
 * @param context - The machine context.
 * @returns `true` when the message must be renewed.
 */
export function offLabelsChanged(context: MachineContext): boolean {
  const now = signalOf(context).offLabels;
  const shown = context.monitoring.ecg.offLabels;
  return now.length !== shown.length || now.some((label, index) => label !== shown.at(index));
}

/**
 * Where the HR comes from: the ECG while it is sensed, else the pulse rate of the SpO2 probe, else nothing (L15-ECG-013).
 *
 * @param context - The machine context.
 * @returns The HR source.
 */
export function hrSourceOf(context: MachineContext): HrSource {
  if (!context.monitoring.ecg.sourceLost) {
    return "ecg";
  }
  return hasPulse(context.patient) ? "prSpo2" : "none";
}

/**
 * What the SpO2 module reports now.
 *
 * @param context - The machine context.
 * @returns The status.
 */
export function spo2StatusOf(context: MachineContext): Spo2Status {
  const { patient } = context;
  if (patient === undefined) {
    return "idle";
  }
  if (!patient.attachments.spo2Probe) {
    return "noSensor";
  }
  if (!patient.flags.pulsePresent) {
    return "searching";
  }
  return isLowPerfusion(patient) ? "lowPerfusion" : "measuring";
}

/**
 * The advisory that the vitals call for.
 *
 * @param context - The machine context.
 * @returns The advisory.
 */
export function advisoryNow(context: MachineContext): AdvisoryKind {
  return advisoryOf(context.patient);
}

/**
 * Whether a CO2 sampling line is attached.
 *
 * @param context - The machine context.
 * @returns `attached` or `off`.
 */
export function co2LineOf(context: MachineContext): Co2Line {
  return context.patient?.attachments.co2Line === true ? "attached" : "off";
}

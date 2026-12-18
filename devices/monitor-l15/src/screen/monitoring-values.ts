import type { PatientSnapshot } from "@openresus/protocol";

import { endTidal, respiratoryRate } from "../monitoring/index.js";
import { dashes, spo2Value, wholeNumber } from "./vital-rules.js";

import type { MonitoringView } from "../machine/index.js";
import type { ValueState } from "./vital-rules.js";

/**
 * What the monitoring regions say about the values of the SpO2 and CO2 areas
 * (L15-SPO-005, L15-SPO-006, L15-SPO-009, L15-CO2-001, L15-CO2-002).
 */

/** The coloured box of the SpO2 area: the COHb or MetHb view for 10 s, or the advisory (L15-SPO-006, L15-SPO-009). */
export type Spo2Box = "none" | "view" | "advisory";

/** The parameter the number of the SpO2 area is. */
export type Spo2Parameter = "spo2" | "cohb" | "methb";

/** The EtCO2 and RR of the CO2 area; the RR is the number or `--`, the view adds `RR`. */
export interface Co2Values {
  readonly etco2: number | null;
  readonly rr: string;
}

/** The RR of the CO2 area without a rate: two hyphens; the view adds `RR` (L15-CO2-002). */
const NO_RATE = "--";

/** The RR as text. */
function rateText(rate: number | null | undefined): string {
  return rate === null || rate === undefined ? NO_RATE : String(Math.round(rate));
}

/** The values dash when the pulse has been lost for the averaging time (L15-SPO-005). */
function spo2Dashed(monitoring: MonitoringView, nowMs: number): boolean {
  const { pulseLostAtMs, averagingS } = monitoring;
  return pulseLostAtMs !== undefined && nowMs - pulseLostAtMs >= averagingS * 1000;
}

/** What the SpO2 inputs of the area are. */
export interface Spo2Inputs {
  readonly patient: PatientSnapshot | undefined;
  readonly spo2Ready: boolean;
  readonly monitoring: MonitoringView;
  readonly nowMs: number;
}

/**
 * Whether the SpO2 area shows values: a probe is attached, the module is ready and the pulse was not lost for the averaging time.
 *
 * @param input - The patient, the readiness of the module, the monitoring state and the time.
 * @returns True when the values show.
 */
export function spo2Measuring(input: Spo2Inputs): boolean {
  return (
    input.patient?.attachments.spo2Probe === true &&
    input.spo2Ready &&
    !spo2Dashed(input.monitoring, input.nowMs)
  );
}

/**
 * The box of the SpO2 area.
 *
 * @param monitoring - The monitoring state.
 * @returns `advisory` while an advisory is shown, `view` while COHb or MetHb is, else `none`.
 */
export function spo2Box(monitoring: MonitoringView): Spo2Box {
  if (monitoring.advisory !== "none" && !monitoring.advisorySilenced) {
    return "advisory";
  }
  return monitoring.spo2View === "spo2" ? "none" : "view";
}

/**
 * The parameter of the number: the advisory shows the parameter that triggered it.
 *
 * @param monitoring - The monitoring state.
 * @param box - The box of the area.
 * @returns The parameter.
 */
export function boxParameter(monitoring: MonitoringView, box: Spo2Box): Spo2Parameter {
  if (box === "advisory") {
    return monitoring.advisory === "methb" ? "methb" : "cohb";
  }
  return box === "view" ? monitoring.spo2View : "spo2";
}

/**
 * The number of the SpO2 area for a parameter.
 *
 * @param patient - The patient.
 * @param parameter - What the number is.
 * @returns The value; dashes for COHb or MetHb the patient does not give.
 */
export function spo2Shown(
  patient: PatientSnapshot | undefined,
  parameter: Spo2Parameter,
): ValueState {
  const vitals = patient?.vitals;
  switch (parameter) {
    case "spo2":
      return spo2Value(vitals?.spo2 ?? null, "device.monitorL15.screen.belowRange");
    case "cohb":
      return wholeNumber(vitals?.cohb, dashes());
    case "methb":
      return wholeNumber(vitals?.methb, dashes());
  }
}

/**
 * The EtCO2 and RR of the CO2 area (L15-CO2-001, L15-CO2-002, L15-CO2-006):
 * dashes while the module initialises, the values of the detected breaths
 * afterwards, the server values during CPR.
 *
 * @param monitoring - The monitoring state; its breaths are the source.
 * @param nowMs - Session clock time; the EtCO2 is the maximum of the last 20 s.
 * @param patient - The patient.
 * @returns The EtCO2 in mmHg and the RR.
 */
export function co2Values(
  monitoring: MonitoringView,
  nowMs: number,
  patient: PatientSnapshot,
): Co2Values {
  if (monitoring.co2Phase === "initializing") {
    return { etco2: null, rr: NO_RATE };
  }
  if (patient.flags.cprInProgress) {
    return { etco2: patient.vitals.etco2, rr: rateText(patient.vitals.rr) };
  }
  return {
    etco2: endTidal(monitoring.breaths, nowMs) ?? null,
    rr: rateText(respiratoryRate(monitoring.breaths, nowMs)),
  };
}

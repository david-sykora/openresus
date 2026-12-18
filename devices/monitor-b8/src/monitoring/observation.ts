import type { EcgLeads, MonitorB8SetupProfile, PatientSnapshot } from "@openresus/protocol";

import type { Co2Input } from "./co2-channel.js";
import type { EcgInput } from "./ecg-channel.js";
import type { Spo2Input, Spo2Signal } from "./spo2-channel.js";
import type { TemperatureInput } from "./temperature-channel.js";

/** The cable of a patient that is not there: nothing attached. */
const NO_LEADS: EcgLeads = { set: "none", off: [] };

/** What the channels read from the patient snapshot and the settings in force. */
export interface Observation {
  readonly leads: EcgLeads;
  /** The probe, the server values and the averaging time of the SpO2 channel. */
  readonly spo2: Spo2Input;
  readonly co2: Co2Input;
  readonly temperature: TemperatureInput;
  /** The lead of the `ECG 1 Lead` setting. */
  readonly ecg1Lead: EcgInput["ecg1Lead"];
}

function signalOf(patient: PatientSnapshot | undefined): Spo2Signal {
  return {
    perfusionIndex: patient?.vitals.perfusionIndex ?? 0,
    motion: patient?.flags.motion ?? false,
    pulsePresent: patient?.flags.pulsePresent ?? false,
  };
}

function spo2InputOf(
  patient: PatientSnapshot | undefined,
  settings: MonitorB8SetupProfile,
): Spo2Input {
  return {
    probeOn: patient?.attachments.spo2Probe ?? false,
    spo2: patient?.vitals.spo2 ?? 0,
    hr: patient?.vitals.hr ?? 0,
    signal: signalOf(patient),
    averagingS: settings.spo2.averagingS,
  };
}

function co2InputOf(
  patient: PatientSnapshot | undefined,
  settings: MonitorB8SetupProfile,
): Co2Input {
  return {
    lineOn: patient?.attachments.co2Line ?? false,
    etco2: patient?.vitals.etco2 ?? 0,
    compressionsOnly: patient?.flags.cprInProgress === true && patient.vitals.rr === 0,
    apneaLimitS: settings.alarms.apneaLimitS,
  };
}

function temperatureInputOf(patient: PatientSnapshot | undefined): TemperatureInput {
  return {
    probeOn: patient?.attachments.tempProbe ?? false,
    temperatureC: patient?.vitals.temperatureC ?? 0,
  };
}

/**
 * What the channels see: a patient who is not there has nothing attached (B8-SPO-010, B8-CO2-008,
 * B8-TMP-003).
 *
 * @param patient - The latest patient snapshot, or `undefined` before the first one.
 * @param settings - The settings in force.
 * @returns The observation.
 */
export function observationOf(
  patient: PatientSnapshot | undefined,
  settings: MonitorB8SetupProfile,
): Observation {
  return {
    leads: patient?.attachments.ecgLeads ?? NO_LEADS,
    ecg1Lead: settings.ecg.ecg1Lead,
    spo2: spo2InputOf(patient, settings),
    co2: co2InputOf(patient, settings),
    temperature: temperatureInputOf(patient),
  };
}

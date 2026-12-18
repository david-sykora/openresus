import type { PatientSnapshot } from "@openresus/protocol";

import { NO_ECG_SOURCE } from "../monitoring/ecg-leads.js";
import { heightOf } from "../screen/layout.js";
import { layoutOf } from "../screen/mode-layout.js";
import { kindOfRow, monitorWavesOf } from "../screen/wave-rows.js";

import type { EcgSourceInput } from "../monitoring/ecg-leads.js";
import type { MonitoringLook } from "../monitoring/monitoring-state.js";
import type { MachineContext } from "./context.js";

/**
 * The ECG sources the patient and the device give (D3-ECG-001, D3-ECG-003): the cable and the
 * electrodes that are off, the pads on the patient and the pads cable of the device.
 *
 * @param patient - The latest snapshot, or `undefined` before the first one.
 * @param therapyCable - Whether the pads cable is plugged in.
 * @returns The sources.
 */
export function sourcesOf(
  patient: PatientSnapshot | undefined,
  therapyCable: boolean,
): EcgSourceInput {
  return patient === undefined
    ? { ...NO_ECG_SOURCE, therapyCable }
    : {
        leads: patient.attachments.ecgLeads,
        padsOnPatient: patient.attachments.pads,
        therapyCable,
      };
}

/**
 * What the channels read from the machine: the ECG look (D3-ECG-024: the height of the rows `Auto`
 * fits the QRS into) and the SpO2 and CO2 settings in force.
 *
 * @param context - The context of the machine.
 * @returns The look.
 */
export function lookOf(context: MachineContext): MonitoringLook {
  const { traineeSettings: trainee, profile, mode } = context;
  const { ecg } = trainee;
  const layout = layoutOf({
    mode,
    monitorPara: profile.manual.monitorPara,
    wave2: monitorWavesOf(profile, ecg.leadSet).wave2,
    panelOpen: false,
  });
  const heightOfKind = (kind: "ecg1" | "ecg2"): number | undefined => {
    const slot = layout.rows.find(
      (candidate) => kindOfRow(candidate.id, profile, ecg.leadSet) === kind,
    );
    return slot === undefined ? undefined : heightOf(slot.box);
  };
  return {
    sources: sourcesOf(context.patient, context.therapyCable),
    settings: ecg,
    category: trainee.category,
    patient: context.patient,
    rowHeights: [heightOfKind("ecg1") ?? 0, heightOfKind("ecg2")],
    spo2: trainee.spo2,
    co2: trainee.co2,
  };
}

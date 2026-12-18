import type {
  EcgLeads,
  ElectrodeId,
  MonitorB8SetupProfile,
  PatientSnapshot,
} from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import { beatKindOf } from "./beat-tone.js";
import { co2Message, capnogramRunning } from "./co2-channel.js";
import { leadsOff } from "./ecg-channel.js";
import { anyLimbLeadValid, firstElectrodeOff, isLeadValid } from "./ecg-leads.js";
import { hrSourceOf } from "./hr-source.js";
import { plethRunning, spo2Message, spo2Stars } from "./spo2-channel.js";
import { temperatureMessage } from "./temperature-channel.js";

import type { LeadName } from "../ecg-lead-table.js";
import type { MessageKey } from "../messages/message-catalogue.js";
import type { BeatKind } from "./hr-source.js";
import type { MonitoringState } from "./monitoring-state.js";

/** The lead-off message of each electrode (B8-ECG-041, B8-MSG-015). */
const ELECTRODE_MESSAGES: Readonly<Record<ElectrodeId, MessageKey>> = {
  RA: "leadOffRa",
  LA: "leadOffLa",
  LL: "leadOffLl",
  RL: "leadOffRl",
  V: "leadOffV",
  V1: "leadOffV1",
  V2: "leadOffV2",
  V3: "leadOffV3",
  V4: "leadOffV4",
  V5: "leadOffV5",
  V6: "leadOffV6",
};

/** The HR window (B8-ECG-020 to B8-ECG-027). */
export interface HrView {
  readonly value: number | undefined;
  /** The source label: the source in use (B8-ECG-024). */
  readonly source: BeatKind;
  /** The beat symbol of the beat source in use shows in this window (B8-ECG-027). */
  readonly heart: boolean;
}

/** The SpO2 window (B8-SPO-001 to B8-SPO-014). */
export interface Spo2View {
  readonly value: number | undefined;
  readonly pr: number | undefined;
  /** The signal indicator, 0 to 3 asterisks (B8-SPO-004). */
  readonly stars: 0 | 1 | 2 | 3;
  readonly message: MessageKey | undefined;
  readonly heart: boolean;
}

/** The CO2 window (B8-CO2-001 to B8-CO2-012). */
export interface Co2View {
  readonly etco2: number | undefined;
  readonly fi: number | undefined;
  readonly rr: number | undefined;
  readonly message: MessageKey | undefined;
}

/** The temperature window (B8-TMP-001 to B8-TMP-005). */
export interface TemperatureView {
  readonly value: number | undefined;
  /** `Measurement` is `Off`: the value field reads `Off` (B8-TMP-005). */
  readonly off: boolean;
  readonly message: MessageKey | undefined;
}

/** An ECG row (B8-ECG-010, B8-ECG-011, B8-ECG-018). */
export interface EcgRowView {
  /** The label: the lead the row shows. */
  readonly lead: LeadName;
  /** The row has no label and no trace: ECG 2 on a 3-wire cable (B8-ECG-003). */
  readonly empty: boolean;
  /** The row draws the flat line (B8-ECG-018). */
  readonly flat: boolean;
  /** The text centred in the row (B8-ECG-041, B8-ECG-042, B8-ECG-005). */
  readonly message: MessageKey | undefined;
}

/** The pleth row (B8-SPO-006). */
export interface PlethView {
  readonly flat: boolean;
}

/** The capnogram row (B8-CO2-005, B8-CO2-006). */
export interface CapnogramView {
  readonly flat: boolean;
  /** `Over scale` shows while the capnogram is above the scale (B8-CO2-006). */
  readonly message: MessageKey | undefined;
}

/** What the monitoring channels put on the screen. */
export interface MonitorView {
  readonly hr: HrView;
  readonly spo2: Spo2View;
  readonly co2: Co2View;
  readonly temperature: TemperatureView;
  /** ECG 1 and ECG 2 (B8-ECG-010). */
  readonly ecg: readonly [EcgRowView, EcgRowView];
  readonly pleth: PlethView;
  readonly capnogram: CapnogramView;
}

/** What the channels need besides their own state. */
export interface ViewInput {
  readonly state: MonitoringState;
  readonly settings: MonitorB8SetupProfile;
  readonly patient: PatientSnapshot | undefined;
}

/** The text of the ECG 1 row: lead-off texts first, then `Lead changed` (B8-ECG-041, B8-ECG-042, B8-ECG-005, OQ-1442). */
function ecgOneMessage(state: MonitoringState, leads: EcgLeads): MessageKey | undefined {
  if (!state.ecg.armed) {
    return undefined;
  }
  const electrode = firstElectrodeOff(leads);
  if (!anyLimbLeadValid(leads)) {
    return "leadsOffWave";
  }
  if (electrode !== undefined) {
    return entryOf(ELECTRODE_MESSAGES, electrode);
  }
  return state.ecg.leadChangedUntil === undefined ? undefined : "leadChanged";
}

function ecgRows(input: ViewInput, leads: EcgLeads): readonly [EcgRowView, EcgRowView] {
  const { state, settings } = input;
  const second = settings.ecg.ecg2Lead;
  return [
    {
      lead: state.ecg.shown ?? settings.ecg.ecg1Lead,
      empty: false,
      flat: state.ecg.shown === undefined,
      message: ecgOneMessage(state, leads),
    },
    {
      lead: second,
      empty: leads.set === "limb3",
      flat: !isLeadValid(leads, second),
      message: leadsOff(state.ecg, leads) ? "leadsOffWave" : undefined,
    },
  ];
}

/**
 * The picture of the monitoring channels for the screen: a pure function of the channel state, the
 * settings, the patient and the clock (B8-MSG-010).
 *
 * @param input - The channels, the settings, the patient and the time.
 * @returns What the windows and the waveform rows show.
 */
export function monitorViewOf(input: ViewInput): MonitorView {
  const { state, settings, patient } = input;
  const nowMs = state.at;
  const leads = patient?.attachments.ecgLeads ?? { set: "none", off: [] };
  const hrSource = hrSourceOf(settings.ecg.primaryHrSource, state.ecg);
  const beat = beatKindOf(state, settings);
  const { co2, spo2 } = state;
  const spo2Shown = spo2.values.spo2 !== undefined;
  const scaleMax = settings.co2.scaleMaxMmHg;
  const running = capnogramRunning(co2, nowMs);
  return {
    hr: {
      value: hrSource === "ecg" ? state.ecg.hr : spo2.values.pr,
      source: hrSource,
      heart: beat === "ecg" && state.ecg.beating,
    },
    spo2: {
      value: spo2.values.spo2,
      pr: spo2.values.pr,
      stars: spo2Stars(spo2),
      message: spo2Message(spo2),
      heart: beat === "pleth" && spo2Shown,
    },
    co2: {
      etco2: co2.values.etco2,
      fi: co2.values.fi,
      rr: co2.values.rr,
      message: co2Message(co2, nowMs),
    },
    temperature: {
      value: state.temperature.value,
      off: !settings.temperature.measurement,
      message: settings.temperature.measurement ? temperatureMessage(state.temperature) : undefined,
    },
    ecg: ecgRows(input, leads),
    pleth: { flat: !plethRunning(spo2, nowMs) },
    capnogram: {
      flat: !running,
      message: running && co2.serverEtco2 > scaleMax ? "co2OverScale" : undefined,
    },
  };
}

/**
 * The picture of a monitor that has measured nothing: dashes in every window, flat lines, no text
 * (B8-SCR-095, B8-ECG-018).
 *
 * @param settings - The settings in force, which name the leads of the rows.
 * @returns The view.
 */
export function noMonitorViewOf(settings: MonitorB8SetupProfile): MonitorView {
  return {
    hr: { value: undefined, source: "ecg", heart: false },
    spo2: { value: undefined, pr: undefined, stars: 0, message: undefined, heart: false },
    co2: { etco2: undefined, fi: undefined, rr: undefined, message: undefined },
    temperature: { value: undefined, off: !settings.temperature.measurement, message: undefined },
    ecg: [
      { lead: settings.ecg.ecg1Lead, empty: false, flat: true, message: undefined },
      { lead: settings.ecg.ecg2Lead, empty: false, flat: true, message: undefined },
    ],
    pleth: { flat: true },
    capnogram: { flat: true, message: undefined },
  };
}

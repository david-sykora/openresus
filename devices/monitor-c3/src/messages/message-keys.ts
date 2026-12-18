import type { TranslationKey } from "@openresus/i18n";

import { ECG12_TRANSMISSION_MESSAGE_MS, PACER_ACTIVE_ECG12_MS } from "../ecg12/ecg12-constants.js";

/**
 * The priority of a technical text (Kind `tech-H`, `tech-M` and `tech-L` of the message catalogue,
 * C3-MSG-008): the status/alarm line shows the highest first.
 */
export type TechnicalPriority = "high" | "medium" | "low";

/** The technical alarm texts with Use `v1`: the complete set of status/alarm line texts (C3-MSG-010). */
export const TECHNICAL_KEYS = [
  "batteryLow",
  "noBatteryInserted",
  "selftestFailed",
  "connectTherapyElectrAlarm",
  "therapyElectrodesLoose",
  "ecgElectrodeLoose",
  "ecgElectrodesLoose",
  "ecgCable4Loose",
  "ecgCable6Loose",
  "oxiCalibrating",
  "oxiSensorLoose",
  "oxiLowPerfusion",
  "co2SensorLoose",
  "nibpWeakSignal",
  "nibpNoisySignal",
  "nibpMeasurementFailed",
  "nibpCuffOverpressure",
  "nibpInflatingImpossible",
  "nibpNoSignal",
  "nibpAutoFailed",
  "noEcgCablePacerAlarm",
  "pacerCircuitOpenAlarm",
] as const;

/** A technical alarm text of the message catalogue. */
export type TechnicalKey = (typeof TECHNICAL_KEYS)[number];

/** What the catalogue says about one technical text. */
export interface TechnicalSpec {
  /** The long form in the i18n catalogue `device.monitorC3.msg.<key>` (C3-MSG-013, C3-MSG-014). */
  readonly textKey: TranslationKey;
  /** The priority (Kind column of the catalogue). */
  readonly priority: TechnicalPriority;
}

/** The technical texts by key (12-messages-and-sounds, "Message catalogue"). */
export const TECHNICAL_TEXTS: Readonly<Record<TechnicalKey, TechnicalSpec>> = {
  batteryLow: { textKey: "device.monitorC3.msg.batteryLow", priority: "high" },
  noBatteryInserted: { textKey: "device.monitorC3.msg.noBatteryInserted", priority: "high" },
  selftestFailed: { textKey: "device.monitorC3.msg.selftestFailed", priority: "high" },
  connectTherapyElectrAlarm: {
    textKey: "device.monitorC3.msg.connectTherapyElectrAlarm",
    priority: "high",
  },
  therapyElectrodesLoose: {
    textKey: "device.monitorC3.msg.therapyElectrodesLoose",
    priority: "high",
  },
  ecgElectrodeLoose: { textKey: "device.monitorC3.msg.ecgElectrodeLoose", priority: "medium" },
  ecgElectrodesLoose: { textKey: "device.monitorC3.msg.ecgElectrodesLoose", priority: "medium" },
  ecgCable4Loose: { textKey: "device.monitorC3.msg.ecgCable4Loose", priority: "medium" },
  ecgCable6Loose: { textKey: "device.monitorC3.msg.ecgCable6Loose", priority: "medium" },
  oxiCalibrating: { textKey: "device.monitorC3.msg.oxiCalibrating", priority: "low" },
  oxiSensorLoose: { textKey: "device.monitorC3.msg.oxiSensorLoose", priority: "medium" },
  oxiLowPerfusion: { textKey: "device.monitorC3.msg.oxiLowPerfusion", priority: "medium" },
  co2SensorLoose: { textKey: "device.monitorC3.msg.co2SensorLoose", priority: "high" },
  nibpWeakSignal: { textKey: "device.monitorC3.msg.nibpWeakSignal", priority: "medium" },
  nibpNoisySignal: { textKey: "device.monitorC3.msg.nibpNoisySignal", priority: "medium" },
  nibpMeasurementFailed: {
    textKey: "device.monitorC3.msg.nibpMeasurementFailed",
    priority: "medium",
  },
  nibpCuffOverpressure: {
    textKey: "device.monitorC3.msg.nibpCuffOverpressure",
    priority: "medium",
  },
  nibpInflatingImpossible: {
    textKey: "device.monitorC3.msg.nibpInflatingImpossible",
    priority: "medium",
  },
  nibpNoSignal: { textKey: "device.monitorC3.msg.nibpNoSignal", priority: "medium" },
  nibpAutoFailed: { textKey: "device.monitorC3.msg.nibpAutoFailed", priority: "medium" },
  noEcgCablePacerAlarm: {
    textKey: "device.monitorC3.msg.noEcgCablePacerAlarm",
    priority: "high",
  },
  pacerCircuitOpenAlarm: {
    textKey: "device.monitorC3.msg.pacerCircuitOpenAlarm",
    priority: "high",
  },
};

/** The priority marks drawn before a technical text (C3-ALM-005). */
export const PRIORITY_MARKS: Readonly<Record<TechnicalPriority, string>> = {
  high: "!!!",
  medium: "!!",
  low: "!",
};

/**
 * The classes of the message line, highest first (C3-MSG-017): confirmation prompts and the code
 * entry, the power-down count, and the timed notes such as the Not Implemented notice.
 */
export type LineClass = "prompt" | "status" | "info";

/** How a message-line item is drawn (C3-MSG-002, C3-SCR-038): a question or information. */
export type LineStyle = "question" | "information";

/**
 * The message-line items: the prompts, code entry and countdown of the power area (03), the notice
 * (11) and the pacer texts while the pacer runs behind monitoring mode (09, C3-PAC-090).
 */
export const LINE_KEYS = [
  "powerOff",
  "switchOffPacerPowerOff",
  "enterCode",
  "codeInvalid",
  "systemPowerDown",
  "notImplemented",
  "switchOffPacer",
  "switchPacerFix",
  "noEcgCableDemand",
  "circuitOpen",
  "pacerOff",
  "pacerActiveEcg12",
  "ecg12TransmissionSuccess",
  "ecg12TransmissionFailed",
] as const;

/** An item of the message line. */
export type LineKey = (typeof LINE_KEYS)[number];

/** What the catalogue says about one message-line item. */
export interface LineSpec {
  /** The text in the i18n catalogue `device.monitorC3.msg.<key>`. */
  readonly textKey: TranslationKey;
  /** The precedence class. */
  readonly class: LineClass;
  /** The look: `Enter code: _ _ _ _` is information although it is a prompt. */
  readonly style: LineStyle;
  /** The lifetime of a timed item in milliseconds; absent for an item that lasts while its state holds. */
  readonly durationMs?: number;
}

/** The message-line items by key (12-messages-and-sounds, "Prompts" and "Simulator notice"). */
export const LINE_ITEMS: Readonly<Record<LineKey, LineSpec>> = {
  powerOff: { textKey: "device.monitorC3.msg.powerOff", class: "prompt", style: "question" },
  switchOffPacerPowerOff: {
    textKey: "device.monitorC3.msg.switchOffPacerPowerOff",
    class: "prompt",
    style: "question",
  },
  enterCode: { textKey: "device.monitorC3.msg.enterCode", class: "prompt", style: "information" },
  codeInvalid: { textKey: "device.monitorC3.msg.codeInvalid", class: "prompt", style: "question" },
  systemPowerDown: {
    textKey: "device.monitorC3.msg.systemPowerDown",
    class: "status",
    style: "information",
  },
  notImplemented: {
    textKey: "device.monitorC3.msg.notImplemented",
    class: "info",
    style: "information",
    durationMs: 3000,
  },
  switchOffPacer: {
    textKey: "device.monitorC3.msg.switchOffPacer",
    class: "prompt",
    style: "question",
  },
  switchPacerFix: {
    textKey: "device.monitorC3.msg.switchPacerFix",
    class: "prompt",
    style: "question",
  },
  noEcgCableDemand: {
    textKey: "device.monitorC3.msg.noEcgCableDemand",
    class: "info",
    style: "information",
  },
  circuitOpen: {
    textKey: "device.monitorC3.msg.circuitOpen",
    class: "info",
    style: "information",
  },
  pacerOff: {
    textKey: "device.monitorC3.msg.pacerOff",
    class: "info",
    style: "information",
    durationMs: 3000,
  },
  pacerActiveEcg12: {
    textKey: "device.monitorC3.msg.pacerActiveEcg12",
    class: "info",
    style: "information",
    durationMs: PACER_ACTIVE_ECG12_MS,
  },
  ecg12TransmissionSuccess: {
    textKey: "device.monitorC3.msg.ecg12TransmissionSuccess",
    class: "info",
    style: "information",
    durationMs: ECG12_TRANSMISSION_MESSAGE_MS,
  },
  ecg12TransmissionFailed: {
    textKey: "device.monitorC3.msg.ecg12TransmissionFailed",
    class: "info",
    style: "information",
    durationMs: ECG12_TRANSMISSION_MESSAGE_MS,
  },
};

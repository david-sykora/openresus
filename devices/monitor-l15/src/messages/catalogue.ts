import { lookupEntry, tableOf } from "../machine/lookup.js";

/**
 * Class and message-area row of every message of the catalogue
 * (12-messages-and-sounds, "Message catalogue"). The texts live in the i18n
 * catalogue under `device.monitorL15.msg.<key>` (L15-MSG-004); this table holds
 * what the selection of the two message rows needs (L15-MSG-001, L15-MSG-003).
 */

/**
 * Precedence class of a message, most urgent first (L15-MSG-001): `prompt`
 * (AED and therapy prompts), `alarm` (alarm, fault and lead-off messages,
 * `Pacing Stopped`), `status` (mode and state lines) and `info` (transient
 * confirmations).
 */
export type MessageClass = "prompt" | "alarm" | "status" | "info";

/**
 * Where a message is drawn: `lower` (message row 2 whatever else is shown),
 * `status` (row 2 alone, row 1 when another message is shown) or `panel`
 * (inside a therapy or pacing panel or a dialog, L15-MSG-007).
 */
export type MessageRow = "lower" | "status" | "panel";

/** The class and the row of one message. */
export interface MessageSpec {
  readonly class: MessageClass;
  readonly row: MessageRow;
}

/** The catalogue by message key. */
export const MESSAGE_CATALOGUE = {
  // Therapy: AED and Manual panels
  titleAedMode: { class: "prompt", row: "panel" },
  titleManualMode: { class: "prompt", row: "panel" },
  pushAnalyze: { class: "prompt", row: "panel" },
  analyzingStandClear: { class: "prompt", row: "panel" },
  motionDetected: { class: "prompt", row: "panel" },
  shockAdvised: { class: "prompt", row: "panel" },
  chargingTo: { class: "prompt", row: "panel" },
  availableEnergy: { class: "prompt", row: "panel" },
  standClearPushShock: { class: "prompt", row: "panel" },
  pushShock: { class: "prompt", row: "panel" },
  toCancelPushSpeedDial: { class: "prompt", row: "panel" },
  energyDelivered: { class: "prompt", row: "panel" },
  noShockAdvised: { class: "prompt", row: "panel" },
  startCpr: { class: "prompt", row: "panel" },
  disarming: { class: "prompt", row: "lower" },
  selectEnergy: { class: "prompt", row: "panel" },
  energyValue: { class: "prompt", row: "panel" },
  connectElectrodes: { class: "prompt", row: "panel" },
  connectCable: { class: "prompt", row: "panel" },
  cannotCharge: { class: "prompt", row: "lower" },
  syncMode: { class: "status", row: "status" },
  cprRatio: { class: "status", row: "status" },
  cprMetronomeTitle: { class: "status", row: "panel" },
  cprAdultNoAirway: { class: "status", row: "panel" },
  cprAdultAirway: { class: "status", row: "panel" },
  cprYouthNoAirway: { class: "status", row: "panel" },
  cprYouthAirway: { class: "status", row: "panel" },
  cprStopMetronome: { class: "status", row: "panel" },
  checkForPulse: { class: "prompt", row: "panel" },
  ifNoPulsePushAnalyze: { class: "prompt", row: "panel" },
  ifNoPulseStartCpr: { class: "prompt", row: "panel" },
  ifWitnessedPushAnalyze: { class: "prompt", row: "panel" },
  // L15-AED-072 puts the prompt in the message area; the `panel` of 12-messages-and-sounds is OQ-295.
  checkPatientIfNoPulse: { class: "prompt", row: "lower" },
  advisoryMonitoring: { class: "status", row: "status" },
  enterManualMode: { class: "prompt", row: "panel" },
  manualModeDisabled: { class: "prompt", row: "lower" },
  accessDenied: { class: "prompt", row: "lower" },
  passcodeIncorrect: { class: "prompt", row: "panel" },
  // ECG, pacing and leads
  paddlesLeadsOff: { class: "alarm", row: "lower" },
  leadOff: { class: "alarm", row: "lower" },
  ecgLeadsOff: { class: "alarm", row: "lower" },
  connectEcgLeads: { class: "alarm", row: "lower" },
  switchingToLeadII: { class: "info", row: "lower" },
  switchingToPaddles: { class: "info", row: "lower" },
  demand: { class: "status", row: "status" },
  nonDemand: { class: "status", row: "status" },
  paused: { class: "status", row: "status" },
  pacerLine: { class: "status", row: "status" },
  pacingStopped: { class: "alarm", row: "lower" },
  pacingInProgress: { class: "prompt", row: "lower" },
  // Monitoring
  spo2NoSensor: { class: "alarm", row: "lower" },
  spo2Searching: { class: "status", row: "status" },
  spo2LowPerfusion: { class: "alarm", row: "lower" },
  advisoryCohb: { class: "alarm", row: "lower" },
  advisoryMethb: { class: "alarm", row: "lower" },
  nibpInitializing: { class: "info", row: "lower" },
  nibpCheckCuff: { class: "alarm", row: "lower" },
  nibpWeakPulse: { class: "alarm", row: "lower" },
  nibpMotion: { class: "alarm", row: "lower" },
  nibpTimeOut: { class: "alarm", row: "lower" },
  nibpOverpressure: { class: "alarm", row: "lower" },
  nibpAirLeak: { class: "alarm", row: "lower" },
  autoNibpCancelled: { class: "info", row: "lower" },
  co2Initializing: { class: "status", row: "status" },
  co2Autozero: { class: "status", row: "status" },
  co2LineOff: { class: "alarm", row: "lower" },
  acquiringTwelveLead: { class: "status", row: "status" },
  analyzingTwelveLead: { class: "status", row: "status" },
  noisyTwelveLead: { class: "prompt", row: "lower" },
  twelveLeadStopped: { class: "info", row: "lower" },
  twelveLeadUnavailable: { class: "info", row: "lower" },
  connectChestLeads: { class: "info", row: "lower" },
  excessiveNoiseTwelveLead: { class: "info", row: "lower" },
  // Power, printer and transmission
  batteryLow: { class: "alarm", row: "lower" },
  replaceBattery: { class: "alarm", row: "lower" },
  cannotChargeBattery: { class: "alarm", row: "lower" },
  cannotChargeBatteries: { class: "alarm", row: "lower" },
  selfTestPassed: { class: "info", row: "lower" },
  selfTestFailed: { class: "alarm", row: "lower" },
  attemptingToTransmit: { class: "status", row: "status" },
  connectingTo: { class: "status", row: "status" },
  transmittingTo: { class: "status", row: "status" },
  transmittedPercent: { class: "status", row: "status" },
  transmissionCompleted: { class: "info", row: "lower" },
  transmissionCancelled: { class: "info", row: "lower" },
  noSitesDefined: { class: "info", row: "lower" },
  // Apnea, shown by the capnography
  alarmNoBreath: { class: "alarm", row: "lower" },
} as const satisfies Readonly<Record<string, MessageSpec>>;

const SPEC_TABLE = tableOf<MessageSpec>(MESSAGE_CATALOGUE);

/** The key of a message of the catalogue. */
export type MessageKey = keyof typeof MESSAGE_CATALOGUE;

/**
 * Looks up a message of the catalogue.
 *
 * @param key - A message key.
 * @returns The class and row of the message.
 */
export function messageSpec(key: MessageKey): MessageSpec {
  return lookupEntry(SPEC_TABLE, key);
}

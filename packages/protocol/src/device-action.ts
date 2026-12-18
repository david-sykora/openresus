import { z } from "zod";

import { MAX_PACING_CURRENT_MA } from "./attachments.js";
import { SessionTimeMsSchema } from "./identifiers.js";
import { NibpFailureKindSchema } from "./nibp-failure.js";
import { ReportIdSchema, ReportKindSchema, ReportSiteSchema } from "./report.js";
import { typedObject } from "./typed-object.js";
import { NUMERIC_VITAL_SHAPE } from "./vitals.js";

import type { DeviceId } from "./identifiers.js";

/**
 * Lowest shock energy any model can select, in joules (MonitorD3, 1 J, D3 MD-10). The energies of
 * one model are narrower; the server checks them against the sending model's list
 * (`DEVICE_ACTION_LIMITS`), so MonitorL15 and MonitorC3 still refuse 1 J.
 */
export const MIN_SHOCK_ENERGY_J = 1;

/** Highest shock energy a device can select, in joules. */
export const MAX_SHOCK_ENERGY_J = 360;

/** Highest shock number of a session a device reports. */
export const MAX_SHOCK_NUMBER = 999;

/**
 * Lowest pacing rate in pulses per minute that any model accepts (MonitorC3, 30). The range of
 * one model is narrower; the server checks it against the sending model (`DEVICE_ACTION_LIMITS`).
 */
export const MIN_PACING_RATE_PPM = 30;

/**
 * Highest pacing rate in pulses per minute that any model accepts (MonitorC3, 300). The range of
 * one model is narrower; the server checks it against the sending model (`DEVICE_ACTION_LIMITS`).
 */
export const MAX_PACING_RATE_PPM = 300;

/** Lowest age of a 12-lead record, in years. */
const MIN_AGE_YEARS = 0;

/** Highest age of a 12-lead record, in years. */
const MAX_AGE_YEARS = 120;

/** Longest accepted event key, in characters. */
export const MAX_EVENT_KEY_LENGTH = 64;

// Letters, digits, dots, underscores and hyphens, starting with a letter.
const EVENT_KEY_PATTERN = /^[A-Za-z][A-Za-z0-9._-]*$/u;

// Compressions to ventilations, for example `30:2`.
const COMPRESSION_RATIO_PATTERN = /^[0-9]{1,2}:[0-9]{1,2}$/u;

/** Stable key of a logged event (never the translated label). */
export const EventKeySchema = z.string().max(MAX_EVENT_KEY_LENGTH).regex(EVENT_KEY_PATTERN);

/** Compressions to ventilations ratio as the device shows it, `C:V` with one or two digits each (`30:2`). */
export const CompressionRatioSchema = z.string().regex(COMPRESSION_RATIO_PATTERN);

/** Session time at which the device performed the action, in milliseconds. */
const at = SessionTimeMsSchema;

/**
 * What a pause of the pacer does: `quarterRate` paces at a quarter of the set rate (the PAUSE key
 * of MonitorL15) and `stopped` delivers no pulse at all (MonitorC3, C3-PAC-099).
 */
export const PacerPauseKindSchema = z.enum(["quarterRate", "stopped"]);

/** How synchronised shocks are released: on a detected QRS (`sync`) or automatically (`autoSync`, C3-SYN-017). */
export const SyncModeSchema = z.enum(["sync", "autoSync"]);

/** The patient size a CPR metronome pattern is for (C3-CPR-020). */
export const MetronomePatientSchema = z.enum(["adult", "child"]);

/** Fields of the `defibrillate` action (a shock was delivered). */
export const DefibrillatePayloadSchema = z.strictObject({
  /** Delivered energy in joules (J), 1 to 360. */
  energyJ: z.int().min(MIN_SHOCK_ENERGY_J).max(MAX_SHOCK_ENERGY_J),
  /** Whether the shock was synchronised to the QRS. */
  synchronized: z.boolean(),
  /** Number of this shock in the session, starting at 1. */
  shockNumber: z.int().min(1).max(MAX_SHOCK_NUMBER),
  at,
});

/**
 * Fields of the `pacingChanged` action. `rateBpm` is always the set rate, also while pacing is
 * paused; `paused` marks PAUSE and the server derives the effective rate (a quarter of the set
 * rate) unless `pauseKind` is `stopped`, which delivers no pulse (C3-PAC-099).
 * `overdrive` and `pauseKind` are optional, so a MonitorL15 report stays valid.
 */
export const PacingChangedPayloadSchema = z.strictObject({
  /** Whether pacing is on. */
  on: z.boolean(),
  /**
   * Set pacing rate in pulses per minute (ppm), 30 to 300: the union of the models. The range of
   * the sending model is checked by the server (MonitorL15 40 to 170, MonitorC3 30 to 300).
   */
  rateBpm: z.int().min(MIN_PACING_RATE_PPM).max(MAX_PACING_RATE_PPM),
  /**
   * Set pacing current in milliamperes (mA), 0 to 200: the union of the models. The range of the
   * sending model is checked by the server (MonitorL15 0 to 200, MonitorC3 0 to 150).
   */
  currentMa: z.int().min(0).max(MAX_PACING_CURRENT_MA),
  /** `demand` inhibits pulses on sensed beats; `nonDemand` paces at the set rate. */
  mode: z.enum(["demand", "nonDemand"]),
  /** Whether pacing is paused: the PAUSE key is held (MonitorL15) or the device does not stimulate (MonitorC3). `rateBpm` stays the set rate. */
  paused: z.boolean(),
  /**
   * Whether OVERDRIVE is selected (MonitorC3); absent for a model without it. It changes nothing
   * on the patient side.
   */
  overdrive: z.boolean().optional(),
  /** What the pause does; absent means `quarterRate`, the MonitorL15 behaviour. */
  pauseKind: PacerPauseKindSchema.optional(),
  at,
});

/**
 * Fields of the `syncChanged` action (the Sync mode was switched on or off). `mode` is only for a
 * model with more than one synchronisation mode; absent with `on: true` means `sync`.
 */
export const SyncChangedPayloadSchema = z.strictObject({
  /** Whether Sync is on. */
  on: z.boolean(),
  /** How shocks are synchronised while `on`; absent means `sync` (MonitorL15 has no other mode). */
  mode: SyncModeSchema.optional(),
  at,
});

/** Fields of the `analysisStarted` action (a new shock advisory analysis began). */
export const AnalysisStartedPayloadSchema = z.strictObject({
  at,
});

/** Fields of the `nibpFailed` action (a NIBP measurement ended with a failure, L15-NBP-006). */
export const NibpFailedPayloadSchema = z.strictObject({
  /** Why the measurement failed. */
  kind: NibpFailureKindSchema,
  at,
});

/** Fields of the `analysisDecided` action (the shock advisory analysis reached a decision). */
export const AnalysisDecidedPayloadSchema = z.strictObject({
  /** The device's decision. */
  decision: z.enum(["shock", "noShock"]),
  at,
});

/** Fields of the `nibpMeasured` action: the values the device displayed, in mmHg. */
export const NibpMeasuredPayloadSchema = z.strictObject({
  /** Displayed systolic pressure in mmHg, 0 to 250. */
  systolic: NUMERIC_VITAL_SHAPE.systolic,
  /** Displayed diastolic pressure in mmHg, 0 to 150. */
  diastolic: NUMERIC_VITAL_SHAPE.diastolic,
  /** Displayed mean pressure in mmHg, 0 to 250. */
  mean: NUMERIC_VITAL_SHAPE.mean,
  at,
});

/** Fields of the `twelveLeadAcquired` action. */
export const TwelveLeadAcquiredPayloadSchema = z.strictObject({
  /** Identifier of the 12-lead record on the device page (the record id of TL-01). */
  reportId: ReportIdSchema,
  at,
  /** Session time of the start of the 10 s window the record holds, in milliseconds. */
  windowStartMs: SessionTimeMsSchema,
  /** Age in years as entered on the device or defaulted (0 to 120). */
  ageYears: z.int().min(MIN_AGE_YEARS).max(MAX_AGE_YEARS),
  /** Whether the device defaulted the age because none was entered. */
  ageDefaulted: z.boolean(),
  /** Sex as entered on the device or defaulted. */
  sex: z.enum(["male", "female"]),
  /** Whether the device defaulted the sex because none was entered. */
  sexDefaulted: z.boolean(),
});

/** Fields of the `reportTransmitted` action. */
export const ReportTransmittedPayloadSchema = z.strictObject({
  /** Kind of the transmitted report. */
  reportKind: ReportKindSchema,
  /** Name of the receiving station (1 to 14 characters). */
  site: ReportSiteSchema,
  at,
});

/**
 * Fields of the `eventMarked` action (the operator logged an event). MonitorL15 is allowed to send
 * it (its EVENT key is not built yet, docs/ideas.md) and MonitorD3 sends it with its Event key
 * (D3 MD-19); the debriefing shows it as an item of the device.
 */
export const EventMarkedPayloadSchema = z.strictObject({
  /** Stable key of the event. */
  eventKey: EventKeySchema,
  at,
});

/**
 * Fields of the `cprMetronome` action. A running metronome states either a `ratio` or
 * `continuous: true` (continuous compressions, C3-CPR-020), see {@link hasMetronomePattern}.
 */
export const CprMetronomePayloadSchema = z.strictObject({
  /** Whether the metronome is running. */
  on: z.boolean(),
  /** Compressions to ventilations ratio, for example `30:2`; absent for continuous compressions or when it stops (MonitorC3). */
  ratio: CompressionRatioSchema.optional(),
  /** Continuous compressions without ventilations (MonitorC3); never together with `ratio`. */
  continuous: z.literal(true).optional(),
  /** The patient size of the pattern (MonitorC3); absent for a model that has one. */
  patient: MetronomePatientSchema.optional(),
  at,
});

/** Why a `cprMetronome` payload is refused. */
export const METRONOME_PATTERN_MESSAGE =
  "a running metronome states a ratio or continuous: true, never both";

/** Fields of a `cprMetronome` payload that {@link hasMetronomePattern} looks at. */
export interface MetronomePatternFields {
  readonly on: boolean;
  readonly ratio?: string | undefined;
  readonly continuous?: true | undefined;
}

/**
 * A metronome states its pattern as a ratio or as continuous compressions: "ratio xor
 * continuous". A metronome that stops (`on: false`) may state neither (C3-CPR-020) or its last
 * ratio (MonitorL15), but never `continuous` together with a ratio.
 *
 * @param fields - The fields of a `cprMetronome` payload.
 * @returns `true` when the pattern is valid.
 */
export function hasMetronomePattern(fields: MetronomePatternFields): boolean {
  const hasRatio = fields.ratio !== undefined;
  const isContinuous = fields.continuous === true;
  if (hasRatio && isContinuous) {
    return false;
  }
  return !fields.on || hasRatio || isContinuous;
}

/** The `cprMetronome` payload with the rule that it states a valid pattern (the entry of the event log). */
export const CheckedCprMetronomePayloadSchema = CprMetronomePayloadSchema.refine(
  hasMetronomePattern,
  { message: METRONOME_PATTERN_MESSAGE },
);

/** Fields of the `powerChanged` action. */
export const PowerChangedPayloadSchema = z.strictObject({
  /** Whether the device is on. */
  on: z.boolean(),
  at,
});

/**
 * An action a device reports to the server (`device:action`), discriminated by
 * `type`. `at` is the session time the device performed the action.
 */
export const DeviceActionSchema = z.discriminatedUnion("type", [
  typedObject("defibrillate", DefibrillatePayloadSchema),
  typedObject("pacingChanged", PacingChangedPayloadSchema),
  typedObject("syncChanged", SyncChangedPayloadSchema),
  typedObject("analysisStarted", AnalysisStartedPayloadSchema),
  typedObject("analysisDecided", AnalysisDecidedPayloadSchema),
  typedObject("nibpMeasured", NibpMeasuredPayloadSchema),
  typedObject("nibpFailed", NibpFailedPayloadSchema),
  typedObject("twelveLeadAcquired", TwelveLeadAcquiredPayloadSchema),
  typedObject("reportTransmitted", ReportTransmittedPayloadSchema),
  typedObject("eventMarked", EventMarkedPayloadSchema),
  typedObject("cprMetronome", CprMetronomePayloadSchema).refine(hasMetronomePattern, {
    message: METRONOME_PATTERN_MESSAGE,
  }),
  typedObject("powerChanged", PowerChangedPayloadSchema),
]);

/** What a pause of the pacer does. */
export type PacerPauseKind = z.infer<typeof PacerPauseKindSchema>;

/** How synchronised shocks are released. */
export type SyncMode = z.infer<typeof SyncModeSchema>;

/** The patient size of a CPR metronome pattern. */
export type MetronomePatient = z.infer<typeof MetronomePatientSchema>;

/** An action a device reports to the server. */
export type DeviceAction = z.infer<typeof DeviceActionSchema>;

/** The `type` of a device action. */
export type DeviceActionType = DeviceAction["type"];

/** Every v1 device action type, in the order of `DeviceActionSchema`. */
export const DEVICE_ACTION_TYPES: readonly DeviceActionType[] = DeviceActionSchema.options.map(
  (option) => option.shape.type.value,
);

/**
 * The action types MonitorC3 does not send: it has no event key. It does send `reportTransmitted`,
 * from the 12-lead `Send` softkey (FD-10).
 */
const MONITOR_C3_UNUSED_ACTIONS: readonly DeviceActionType[] = ["eventMarked"];

/**
 * The action types MonitorD3 never sends (PR-02, D3 MD-2, MD-24): the 12-lead acquisition and the
 * report transmission, which the model does not have.
 */
const MONITOR_D3_UNUSED_ACTIONS: readonly DeviceActionType[] = [
  "twelveLeadAcquired",
  "reportTransmitted",
];

/**
 * The only action types MonitorB8 sends (PR-02): it has no therapy, so no shock, pacing,
 * synchronisation, analysis, metronome, event key or report; ADR 0023 decision 5.
 */
const MONITOR_B8_SENT_ACTIONS: readonly DeviceActionType[] = [
  "nibpMeasured",
  "nibpFailed",
  "twelveLeadAcquired",
  "powerChanged",
];

/**
 * The only action types MonitorG1 sends (G1-PLT-010): it has no analysis, 12-lead, report,
 * metronome or event key.
 */
const MONITOR_G1_SENT_ACTIONS: readonly DeviceActionType[] = [
  "defibrillate",
  "syncChanged",
  "pacingChanged",
  "nibpMeasured",
  "nibpFailed",
  "powerChanged",
];

/**
 * Which action types each device model may send. The server rejects every
 * other `device:action` of a device.
 */
export const ALLOWED_DEVICE_ACTIONS: Readonly<Record<DeviceId, readonly DeviceActionType[]>> = {
  "monitor-l15": DEVICE_ACTION_TYPES,
  "monitor-c3": DEVICE_ACTION_TYPES.filter((type) => !MONITOR_C3_UNUSED_ACTIONS.includes(type)),
  "monitor-b8": DEVICE_ACTION_TYPES.filter((type) => MONITOR_B8_SENT_ACTIONS.includes(type)),
  "monitor-d3": DEVICE_ACTION_TYPES.filter((type) => !MONITOR_D3_UNUSED_ACTIONS.includes(type)),
  "monitor-g1": DEVICE_ACTION_TYPES.filter((type) => MONITOR_G1_SENT_ACTIONS.includes(type)),
};

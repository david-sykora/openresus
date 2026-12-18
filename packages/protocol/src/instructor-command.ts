import { z } from "zod";

import {
  EcgLeadsSchema,
  FlagsSchema,
  PacedVitalsSchema,
  PacingResponseSchema,
} from "./attachments.js";
import { PresetIdSchema, RhythmIdSchema, SetupProfileIdSchema } from "./catalogue-ids.js";
import { DeviceLabelSchema } from "./device-label.js";
import {
  ECG_PATHOLOGY_VALUE_MESSAGE,
  EcgPathologyValueSchema,
  isValidEcgPathologyValue,
} from "./ecg-pathology.js";
import { HemodynamicsSchema } from "./hemodynamics.js";
import { DeviceIdSchema, DeviceInstanceIdSchema } from "./identifiers.js";
import { FailNibpNowPayloadSchema, SetNextNibpFailurePayloadSchema } from "./nibp-failure.js";
import { MAX_ECG_AMPLITUDE_MV, MAX_RATE_BPM } from "./patient-rhythm.js";
import {
  AMENDMENT_MESSAGE,
  AmendEventPayloadSchema,
  AnnotateEventPayloadSchema,
  ITEM_OR_FREE_NOTE_MESSAGE,
  MarkCriterionPayloadSchema,
  RecordEventPayloadSchema,
  RetractEventPayloadSchema,
  SetCategoryNotePayloadSchema,
  hasAmendment,
  isItemOrFreeNote,
} from "./run-record.js";
import {
  FireTransitionPayloadSchema,
  GoToPhasePayloadSchema,
  SelectScenarioPayloadSchema,
  SetTransitionModePayloadSchema,
} from "./scenario-commands.js";
import { SetNextShockOutcomePayloadSchema } from "./shock-outcome.js";
import { typedObject } from "./typed-object.js";
import { PartialNumericVitalsSchema } from "./vitals.js";

/** Longest trend time of a vitals change, in milliseconds (one hour). */
export const MAX_TRANSITION_MS = 3_600_000;

/**
 * Duration over which the patient model moves a value to its target, in
 * milliseconds (0 to one hour). 0 changes the value at once.
 */
export const TransitionMsSchema = z.int().min(0).max(MAX_TRANSITION_MS);

/** Fields of the `setRhythm` command. */
export const SetRhythmPayloadSchema = z.strictObject({
  /** Catalogue key of the rhythm; the server checks it against the catalogue. */
  rhythmId: RhythmIdSchema,
  /** Rhythm rate in beats per minute (bpm); the catalogue default when absent. */
  rateBpm: z.number().min(0).max(MAX_RATE_BPM).optional(),
  /** Amplitude in millivolts (mV); the catalogue default when absent. */
  amplitudeMv: z.number().min(0).max(MAX_ECG_AMPLITUDE_MV).optional(),
  /** When `true`, the vitals stay as they are; when absent or `false`, the rhythm's default vitals apply. */
  keepVitals: z.boolean().optional(),
});

/** Fields of the `setVitals` command. */
export const SetVitalsPayloadSchema = z.strictObject({
  /** The vitals to change (each within its bounds); the others stay as they are. */
  vitals: PartialNumericVitalsSchema,
  /** Trend time in milliseconds; 0 changes the values at once. */
  transitionMs: TransitionMsSchema,
});

/** Fields of the `applyPreset` command. */
export const ApplyPresetPayloadSchema = z.strictObject({
  /** Key of the preset. */
  presetId: PresetIdSchema,
  /** Trend time in milliseconds; 0 applies the preset at once. */
  transitionMs: TransitionMsSchema,
  /**
   * When `true`, only the vitals of the preset are applied, without its heart rate: the rhythm, the
   * rate, the relative steps and the flags stay. Refused for a preset without vitals.
   */
  vitalsOnly: z.boolean().optional(),
});

/**
 * Fields of the `setHemodynamics` command (RP-05): `stable` applies the vitals of the preset
 * `normal` and `unstable` those of the preset `rosc`, without a change of the rhythm or of the heart
 * rate, as `applyPreset` with `vitalsOnly` does.
 */
export const SetHemodynamicsPayloadSchema = z.strictObject({
  /** The state to set. */
  value: HemodynamicsSchema,
  /** Trend time in milliseconds; 0 applies the vitals at once. */
  transitionMs: TransitionMsSchema,
});

/** Attachments that are either attached or not (everything except the ECG leads). */
export const SwitchAttachmentSchema = z.enum([
  "pads",
  "spo2Probe",
  "nibpCuff",
  "co2Line",
  "tempProbe",
]);

/** Fields of the `setAttachment` command for an attachment that is attached or not. */
export const SetSwitchAttachmentPayloadSchema = z.strictObject({
  /** Which attachment changes. */
  attachment: SwitchAttachmentSchema,
  /** Whether it is attached. */
  value: z.boolean(),
});

/** Fields of the `setAttachment` command for the ECG leads. */
export const SetEcgLeadsPayloadSchema = z.strictObject({
  /** The attachment is the ECG leads. */
  attachment: z.literal("ecgLeads"),
  /** The new ECG cable and electrodes that are off. */
  value: EcgLeadsSchema,
});

/** Fields of the `setAttachment` command, discriminated by `attachment`. */
export const SetAttachmentPayloadSchema = z.discriminatedUnion("attachment", [
  SetSwitchAttachmentPayloadSchema,
  SetEcgLeadsPayloadSchema,
]);

/**
 * Flags an instructor can change (`forceMeasurable` only for a perfusing rhythm, see the server). `pulsePresent` is derived by the server and
 * `cprQuality` has no instructor control in v1.
 */
export const SettableFlagsSchema = FlagsSchema.pick({
  cprInProgress: true,
  motion: true,
  ecgNoise: true,
  forceMeasurable: true,
}).partial();

/** Fields of the `setFlags` command. */
export const SetFlagsPayloadSchema = z.strictObject({
  /** The flags to change; the others stay as they are. */
  flags: SettableFlagsSchema,
});

/**
 * Fields of the `setPacingResponse` command (PM-06): the pacing response fields to change, the
 * others stay. `pacedVitals` is always the whole object. At least one field is needed, see
 * {@link CheckedSetPacingResponsePayloadSchema}.
 */
export const SetPacingResponsePayloadSchema = z.strictObject({
  /** Capture threshold in milliamperes (mA), 0 to 200. */
  captureThresholdMa: PacingResponseSchema.shape.captureThresholdMa.optional(),
  /** Whether electrical capture produces mechanical capture (a pulse). */
  mechanicalCapture: PacingResponseSchema.shape.mechanicalCapture.optional(),
  /** The vitals of a patient whose paced beats give a pulse; the whole object. */
  pacedVitals: PacedVitalsSchema.optional(),
});

/** Why a `setPacingResponse` without any field is refused. */
export const PACING_RESPONSE_CHANGE_MESSAGE =
  "setPacingResponse needs at least one of captureThresholdMa, mechanicalCapture and pacedVitals";

/**
 * Whether a `setPacingResponse` payload changes something: at least one field is given.
 *
 * @param payload - A parsed payload.
 * @returns `true` when a field is present.
 */
export function hasPacingResponseChange(payload: SetPacingResponsePayload): boolean {
  return (
    payload.captureThresholdMa !== undefined ||
    payload.mechanicalCapture !== undefined ||
    payload.pacedVitals !== undefined
  );
}

/** The payload of `setPacingResponse` with the rule that it changes something (the entry of the event log). */
export const CheckedSetPacingResponsePayloadSchema = SetPacingResponsePayloadSchema.refine(
  hasPacingResponseChange,
  { message: PACING_RESPONSE_CHANGE_MESSAGE },
);

/**
 * Fields of a command that has none (`confirmTransition`, `rejectTransition`, `endScenario`,
 * `setPatientFromPhase`, `startRun`, `endRun`, `restartCycle`, `pauseRun`, `resumeRun`,
 * `recordAnalysis`, `endSession`).
 */
export const EmptyPayloadSchema = z.strictObject({});

/** What the next shock advisory analysis decides: `shock`, `noShock`, or `auto` to leave it to the rhythm. */
export const AnalysisOverrideSchema = z.enum(["shock", "noShock", "auto"]);

/** Fields of the `setNextAnalysisOverride` command. */
export const SetNextAnalysisOverridePayloadSchema = z.strictObject({
  /** What the next shock advisory analysis decides; `auto` leaves it to the rhythm. */
  decision: AnalysisOverrideSchema,
});

/** Fields of the `setDeviceSetupProfile` command. */
export const SetDeviceSetupProfilePayloadSchema = z.strictObject({
  /** The device the profile applies to. */
  deviceInstanceId: DeviceInstanceIdSchema,
  /** Key of the setup profile. */
  profileId: SetupProfileIdSchema,
});

/** Fields of the `setDefaultSetupProfile` command. */
export const SetDefaultSetupProfilePayloadSchema = z.strictObject({
  /** The device model the default is for. */
  deviceId: DeviceIdSchema,
  /** Key of the setup profile every device of the model that has none of its own gets. */
  profileId: SetupProfileIdSchema,
});

/**
 * Battery well, 1 to 3: the number of a slot of the device's model (MonitorL15 has two wells,
 * MonitorC3 three slots). The server refuses a well the model has no slot for (CP-04).
 */
export const BatteryWellSchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);

/** Charge in percent (%), 0 to 100, or `"absent"` when there is no battery in the well. */
export const BatteryLevelPercentSchema = z.union([z.number().min(0).max(100), z.literal("absent")]);

/** Fields of the `setBattery` command. */
export const SetBatteryPayloadSchema = z.strictObject({
  /** The device whose battery changes. */
  deviceInstanceId: DeviceInstanceIdSchema,
  /** Battery well, 1 to 3 (the slot of the device's model). */
  well: BatteryWellSchema,
  /** Charge in percent (%), 0 to 100, or `"absent"` when there is no battery in the well. */
  levelPercent: BatteryLevelPercentSchema,
});

/** Fields of the `setAuxPower` command. */
export const SetAuxPowerPayloadSchema = z.strictObject({
  /** The device whose auxiliary power changes. */
  deviceInstanceId: DeviceInstanceIdSchema,
  /** Whether auxiliary power is connected. */
  on: z.boolean(),
});

/** Fields of the `setTherapyCable` command. */
export const SetTherapyCablePayloadSchema = z.strictObject({
  /** The device whose therapy cable changes. */
  deviceInstanceId: DeviceInstanceIdSchema,
  /** `true` when the therapy cable is connected and sound, `false` when it is faulty. */
  connected: z.boolean(),
});

/** Fields of the `setDeviceLabel` command. */
export const SetDeviceLabelPayloadSchema = z.strictObject({
  /** The device that is named. */
  deviceInstanceId: DeviceInstanceIdSchema,
  /** The new label, 1 to 40 characters after trimming. */
  label: DeviceLabelSchema,
});

/** Fields of the `removeDevice` command. */
export const RemoveDevicePayloadSchema = z.strictObject({
  /** The device that is removed from the session. */
  deviceInstanceId: DeviceInstanceIdSchema,
});

/**
 * A command an instructor sends (`instructor:command`), discriminated by
 * `type`. `setAttachment` is a union by `attachment` (an attached or not
 * attachment, or the ECG leads).
 */
export const InstructorCommandSchema = z.discriminatedUnion("type", [
  typedObject("setRhythm", SetRhythmPayloadSchema),
  typedObject("setVitals", SetVitalsPayloadSchema),
  typedObject("applyPreset", ApplyPresetPayloadSchema),
  typedObject("setHemodynamics", SetHemodynamicsPayloadSchema),
  z.discriminatedUnion("attachment", [
    typedObject("setAttachment", SetSwitchAttachmentPayloadSchema),
    typedObject("setAttachment", SetEcgLeadsPayloadSchema),
  ]),
  typedObject("setFlags", SetFlagsPayloadSchema),
  typedObject("setPacingResponse", SetPacingResponsePayloadSchema).refine(hasPacingResponseChange, {
    message: PACING_RESPONSE_CHANGE_MESSAGE,
  }),
  typedObject("setEcgPathology", EcgPathologyValueSchema).refine(isValidEcgPathologyValue, {
    message: ECG_PATHOLOGY_VALUE_MESSAGE,
  }),
  typedObject("selectScenario", SelectScenarioPayloadSchema),
  typedObject("confirmTransition", EmptyPayloadSchema),
  typedObject("rejectTransition", EmptyPayloadSchema),
  typedObject("fireTransition", FireTransitionPayloadSchema),
  typedObject("goToPhase", GoToPhasePayloadSchema),
  typedObject("setTransitionMode", SetTransitionModePayloadSchema),
  typedObject("endScenario", EmptyPayloadSchema),
  typedObject("setPatientFromPhase", EmptyPayloadSchema),
  typedObject("setNextAnalysisOverride", SetNextAnalysisOverridePayloadSchema),
  typedObject("setNextShockOutcome", SetNextShockOutcomePayloadSchema),
  typedObject("setNextNibpFailure", SetNextNibpFailurePayloadSchema),
  typedObject("failNibpNow", FailNibpNowPayloadSchema),
  typedObject("setDeviceSetupProfile", SetDeviceSetupProfilePayloadSchema),
  typedObject("setDefaultSetupProfile", SetDefaultSetupProfilePayloadSchema),
  typedObject("setBattery", SetBatteryPayloadSchema),
  typedObject("setAuxPower", SetAuxPowerPayloadSchema),
  typedObject("setTherapyCable", SetTherapyCablePayloadSchema),
  typedObject("startRun", EmptyPayloadSchema),
  typedObject("endRun", EmptyPayloadSchema),
  typedObject("restartCycle", EmptyPayloadSchema),
  typedObject("pauseRun", EmptyPayloadSchema),
  typedObject("resumeRun", EmptyPayloadSchema),
  typedObject("recordAnalysis", EmptyPayloadSchema),
  typedObject("setDeviceLabel", SetDeviceLabelPayloadSchema),
  typedObject("removeDevice", RemoveDevicePayloadSchema),
  typedObject("recordEvent", RecordEventPayloadSchema).refine(isItemOrFreeNote, {
    message: ITEM_OR_FREE_NOTE_MESSAGE,
  }),
  typedObject("amendEvent", AmendEventPayloadSchema).refine(hasAmendment, {
    message: AMENDMENT_MESSAGE,
  }),
  typedObject("retractEvent", RetractEventPayloadSchema),
  typedObject("annotateEvent", AnnotateEventPayloadSchema),
  typedObject("markCriterion", MarkCriterionPayloadSchema),
  typedObject("setCategoryNote", SetCategoryNotePayloadSchema),
  typedObject("endSession", EmptyPayloadSchema),
]);

/** Fields of the `setPacingResponse` command. */
export type SetPacingResponsePayload = z.infer<typeof SetPacingResponsePayloadSchema>;

/** Attachment that is attached or not. */
export type SwitchAttachment = z.infer<typeof SwitchAttachmentSchema>;

/** A command an instructor sends. */
export type InstructorCommand = z.infer<typeof InstructorCommandSchema>;

/** The `type` of an instructor command. */
export type InstructorCommandType = InstructorCommand["type"];

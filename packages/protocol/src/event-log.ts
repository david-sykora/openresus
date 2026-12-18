import { z } from "zod";

import {
  AnalysisDecidedPayloadSchema,
  AnalysisStartedPayloadSchema,
  CheckedCprMetronomePayloadSchema,
  DefibrillatePayloadSchema,
  EventMarkedPayloadSchema,
  NibpFailedPayloadSchema,
  NibpMeasuredPayloadSchema,
  PacingChangedPayloadSchema,
  PowerChangedPayloadSchema,
  ReportTransmittedPayloadSchema,
  SyncChangedPayloadSchema,
  TwelveLeadAcquiredPayloadSchema,
} from "./device-action.js";
import { EcgPathologyValueSchema } from "./ecg-pathology.js";
import { HemodynamicsSchema } from "./hemodynamics.js";
import { DeviceInstanceIdSchema, SessionTimeMsSchema } from "./identifiers.js";
import {
  ApplyPresetPayloadSchema,
  CheckedSetPacingResponsePayloadSchema,
  EmptyPayloadSchema,
  RemoveDevicePayloadSchema,
  SetAttachmentPayloadSchema,
  SetAuxPowerPayloadSchema,
  SetBatteryPayloadSchema,
  SetDefaultSetupProfilePayloadSchema,
  SetDeviceLabelPayloadSchema,
  SetDeviceSetupProfilePayloadSchema,
  SetFlagsPayloadSchema,
  SetNextAnalysisOverridePayloadSchema,
  SetRhythmPayloadSchema,
  SetTherapyCablePayloadSchema,
  SetVitalsPayloadSchema,
} from "./instructor-command.js";
import { FailNibpNowPayloadSchema, SetNextNibpFailurePayloadSchema } from "./nibp-failure.js";
import {
  AnnotateEventPayloadSchema,
  CheckedAmendEventPayloadSchema,
  CheckedRecordEventPayloadSchema,
  MarkCriterionPayloadSchema,
  RetractEventPayloadSchema,
  SelectChecklistPayloadSchema,
  SetCategoryNotePayloadSchema,
} from "./run-record.js";
import {
  ScenarioEndedPayloadSchema,
  ScenarioModeChangedPayloadSchema,
  ScenarioPatientOverriddenPayloadSchema,
  ScenarioPatientReappliedPayloadSchema,
  ScenarioPhaseEnteredPayloadSchema,
  ScenarioSelectedPayloadSchema,
  ScenarioTransitionDismissedPayloadSchema,
  ScenarioTransitionProposedPayloadSchema,
} from "./scenario-entries.js";
import { ScenarioImportedPayloadSchema } from "./scenario-import.js";
import {
  SetNextShockOutcomePayloadSchema,
  ShockOutcomeAppliedPayloadSchema,
} from "./shock-outcome.js";

/** Who caused an event: a `device`, an `instructor` or the `server` itself. */
export const EventSourceSchema = z.enum(["device", "instructor", "server"]);

/** Payload of `sessionStarted` and `sessionEnded`: none. */
export const SessionLifecyclePayloadSchema = z.strictObject({});

/**
 * Payload of the server-written `pacingCaptureChanged` entry: the derived capture of a
 * device's pacing changed. Never accepted from a client; the scenario engine replays it.
 */
export const PacingCaptureChangedPayloadSchema = z.strictObject({
  /** The device whose pacing is meant. */
  deviceInstanceId: DeviceInstanceIdSchema,
  /** Whether the pacing pulses capture the heart (electrical capture). */
  captured: z.boolean(),
  /** Whether the captured beats also give a pulse (mechanical capture); only with `captured`. */
  mechanical: z.boolean(),
});

/**
 * Payload of the `rhythmAnalysed` entry (RP-04): the rhythm was analysed. A monitor reporting the
 * start of an analysis or a delivered shock gives the source `device` (with its instance); the
 * instructor's `recordAnalysis` and `restartCycle` give `instructor`.
 */
export const RhythmAnalysedPayloadSchema = z.strictObject({
  /** Who analysed the rhythm. */
  source: z.enum(["device", "instructor"]),
  /** The monitor that reported the analysis or the shock; only with the source `device`. */
  deviceInstanceId: DeviceInstanceIdSchema.optional(),
});

/**
 * Payload of the `hemodynamicsChanged` entry (RP-05): the instructor set the hemodynamic state. The
 * server writes it, with the source `instructor`, for an accepted `setHemodynamics`; the command
 * itself is not an entry type.
 */
export const HemodynamicsChangedPayloadSchema = z.strictObject({
  /** The state the patient has from now on. */
  value: HemodynamicsSchema,
});

/** Fields every entry of the event log has, whatever its type. */
export interface EventEntryBaseShape {
  /** Sequence number of the entry in the session's log. */
  readonly seq: z.ZodNumber;
  /** Session time the event happened at. */
  readonly sessionTimeMs: typeof SessionTimeMsSchema;
  /** Who caused the event. */
  readonly source: typeof EventSourceSchema;
  /** The device the event concerns, when there is one. */
  readonly deviceInstanceId: z.ZodOptional<typeof DeviceInstanceIdSchema>;
}

/** Fields of the entry of one event type: the base fields, the `type` and the payload. */
export interface EventEntryFields<
  TType extends string,
  TPayload extends z.ZodType,
> extends EventEntryBaseShape {
  readonly type: z.ZodLiteral<TType>;
  readonly payload: TPayload;
}

/**
 * {@link EventEntryFields} as a mapped type, so it is a valid Zod object shape
 * and the inferred entry type keeps its named properties.
 */
export type EventEntryShape<TType extends string, TPayload extends z.ZodType> = {
  readonly [TKey in keyof EventEntryFields<TType, TPayload>]: EventEntryFields<
    TType,
    TPayload
  >[TKey];
};

/** Schema of the entry of one event type. */
export type EventEntryOf<TType extends string, TPayload extends z.ZodType> = z.ZodObject<
  EventEntryShape<TType, TPayload>,
  z.core.$strict
>;

/**
 * Builds the schema of the event log entry of one event type.
 *
 * @param type - The event type (the `type` of an action or command, or a session event).
 * @param payload - Schema of the payload of that type.
 * @returns A strict object schema of the entry.
 */
export function eventEntry<TType extends string, TPayload extends z.ZodType>(
  type: TType,
  payload: TPayload,
): EventEntryOf<TType, TPayload> {
  return z.strictObject({
    seq: z.int().nonnegative(),
    sessionTimeMs: SessionTimeMsSchema,
    source: EventSourceSchema,
    type: z.literal(type),
    deviceInstanceId: DeviceInstanceIdSchema.optional(),
    payload,
  });
}

/**
 * One entry of a session's event log (`event:logged`, `device:event`),
 * discriminated by `type`. The payload depends on the type: the fields of a
 * device action or instructor command without the `type`, or none for
 * `sessionStarted` and `sessionEnded`.
 */
export const EventLogEntrySchema = z.discriminatedUnion("type", [
  eventEntry("sessionStarted", SessionLifecyclePayloadSchema),
  eventEntry("sessionEnded", SessionLifecyclePayloadSchema),
  eventEntry("shockOutcomeApplied", ShockOutcomeAppliedPayloadSchema),
  eventEntry("pacingCaptureChanged", PacingCaptureChangedPayloadSchema),
  eventEntry("runPaused", SessionLifecyclePayloadSchema),
  eventEntry("runResumed", SessionLifecyclePayloadSchema),
  eventEntry("rhythmAnalysed", RhythmAnalysedPayloadSchema),
  eventEntry("hemodynamicsChanged", HemodynamicsChangedPayloadSchema),
  eventEntry("defibrillate", DefibrillatePayloadSchema),
  eventEntry("pacingChanged", PacingChangedPayloadSchema),
  eventEntry("syncChanged", SyncChangedPayloadSchema),
  eventEntry("analysisStarted", AnalysisStartedPayloadSchema),
  eventEntry("analysisDecided", AnalysisDecidedPayloadSchema),
  eventEntry("nibpMeasured", NibpMeasuredPayloadSchema),
  eventEntry("nibpFailed", NibpFailedPayloadSchema),
  eventEntry("twelveLeadAcquired", TwelveLeadAcquiredPayloadSchema),
  eventEntry("reportTransmitted", ReportTransmittedPayloadSchema),
  eventEntry("eventMarked", EventMarkedPayloadSchema),
  eventEntry("cprMetronome", CheckedCprMetronomePayloadSchema),
  eventEntry("powerChanged", PowerChangedPayloadSchema),
  eventEntry("setRhythm", SetRhythmPayloadSchema),
  eventEntry("setVitals", SetVitalsPayloadSchema),
  eventEntry("applyPreset", ApplyPresetPayloadSchema),
  eventEntry("setAttachment", SetAttachmentPayloadSchema),
  eventEntry("setFlags", SetFlagsPayloadSchema),
  eventEntry("setPacingResponse", CheckedSetPacingResponsePayloadSchema),
  eventEntry("setEcgPathology", EcgPathologyValueSchema),
  eventEntry("scenarioImported", ScenarioImportedPayloadSchema),
  eventEntry("scenarioSelected", ScenarioSelectedPayloadSchema),
  eventEntry("scenarioPhaseEntered", ScenarioPhaseEnteredPayloadSchema),
  eventEntry("scenarioTransitionProposed", ScenarioTransitionProposedPayloadSchema),
  eventEntry("scenarioTransitionDismissed", ScenarioTransitionDismissedPayloadSchema),
  eventEntry("scenarioModeChanged", ScenarioModeChangedPayloadSchema),
  eventEntry("scenarioPatientOverridden", ScenarioPatientOverriddenPayloadSchema),
  eventEntry("scenarioPatientReapplied", ScenarioPatientReappliedPayloadSchema),
  eventEntry("scenarioEnded", ScenarioEndedPayloadSchema),
  eventEntry("setNextAnalysisOverride", SetNextAnalysisOverridePayloadSchema),
  eventEntry("setNextShockOutcome", SetNextShockOutcomePayloadSchema),
  eventEntry("setNextNibpFailure", SetNextNibpFailurePayloadSchema),
  eventEntry("failNibpNow", FailNibpNowPayloadSchema),
  eventEntry("setDeviceSetupProfile", SetDeviceSetupProfilePayloadSchema),
  eventEntry("setDefaultSetupProfile", SetDefaultSetupProfilePayloadSchema),
  eventEntry("setBattery", SetBatteryPayloadSchema),
  eventEntry("setAuxPower", SetAuxPowerPayloadSchema),
  eventEntry("setTherapyCable", SetTherapyCablePayloadSchema),
  eventEntry("startRun", EmptyPayloadSchema),
  eventEntry("endRun", EmptyPayloadSchema),
  eventEntry("restartCycle", EmptyPayloadSchema),
  eventEntry("setDeviceLabel", SetDeviceLabelPayloadSchema),
  eventEntry("removeDevice", RemoveDevicePayloadSchema),
  eventEntry("recordEvent", CheckedRecordEventPayloadSchema),
  eventEntry("amendEvent", CheckedAmendEventPayloadSchema),
  eventEntry("retractEvent", RetractEventPayloadSchema),
  eventEntry("annotateEvent", AnnotateEventPayloadSchema),
  eventEntry("selectChecklist", SelectChecklistPayloadSchema),
  eventEntry("markCriterion", MarkCriterionPayloadSchema),
  eventEntry("setCategoryNote", SetCategoryNotePayloadSchema),
  eventEntry("endSession", EmptyPayloadSchema),
]);

/** Origin of an event. */
export type EventSource = z.infer<typeof EventSourceSchema>;

/** One entry of the event log. */
export type EventLogEntry = z.infer<typeof EventLogEntrySchema>;

/** The `type` of an event log entry. */
export type EventLogEntryType = EventLogEntry["type"];

/** Every `type` an event log entry can have, in the order of the schema. */
export const EVENT_LOG_ENTRY_TYPES: readonly EventLogEntryType[] = EventLogEntrySchema.options.map(
  (option) => option.shape.type.value,
);

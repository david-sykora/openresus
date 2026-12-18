import { z } from "zod";

import {
  ChecklistIdSchema,
  PhaseIdSchema,
  ScenarioIdSchema,
  SetupProfileIdSchema,
} from "./catalogue-ids.js";
import { DeviceLabelSchema } from "./device-label.js";
import {
  DeviceIdSchema,
  DeviceInstanceIdSchema,
  SessionCodeSchema,
  SessionIdSchema,
} from "./identifiers.js";
import { AnalysisOverrideSchema } from "./instructor-command.js";
import { RunStateSchema } from "./run.js";
import { TransitionModeSchema } from "./scenario-model.js";

/**
 * Lifecycle state of a session: `idle` (created, not started), `running`,
 * `paused`, `ended` (terminal).
 *
 * `paused` is reserved: nothing sets it (a paused run is `RunState.phase`, the session
 * stays `running`); a session-level pause is a later idea (docs/ideas.md). The SQL CHECK of
 * `sessions.status` accepts it.
 */
export const SessionStatusSchema = z.enum(["idle", "running", "paused", "ended"]);

/** Lifecycle state of a session. */
export type SessionStatus = z.infer<typeof SessionStatusSchema>;

/**
 * Device models a session accepts: at least one, each at most once. Used by
 * the create request and by the session info responses.
 */
export const AllowedDevicesSchema = z
  .array(DeviceIdSchema)
  .min(1)
  .refine((devices) => new Set(devices).size === devices.length, {
    message: "device ids must be unique",
  });

/** Non-empty list of distinct device model identifiers. */
export type AllowedDevices = z.infer<typeof AllowedDevicesSchema>;

/** One device of a session as the clients see it. */
export const SessionDeviceSchema = z.strictObject({
  deviceInstanceId: DeviceInstanceIdSchema,
  deviceId: DeviceIdSchema,
  connected: z.boolean(),
  /** The label the instructor gave the device; `null` lets the client show its default. */
  label: DeviceLabelSchema.nullable(),
  /** The setup profile the server last sent to the device; `null` when it sent none. */
  setupProfileId: SetupProfileIdSchema.nullable(),
});

/** A device taking part in a session, whether its socket is connected and its label. */
export type SessionDevice = z.infer<typeof SessionDeviceSchema>;

/**
 * The device actions a scenario can need that a monitor model may lack (NT-10), in the order the
 * texts and `lockedDevices` list them: shock, sync, pacing, analysis, 12-lead (NT-14).
 */
export const SCENARIO_DEVICE_ACTIONS = [
  "defibrillate",
  "syncChanged",
  "pacingChanged",
  "analysisStarted",
  "twelveLeadAcquired",
] as const;

/** One device action a scenario can wait for. */
export const ScenarioDeviceActionSchema = z.enum(SCENARIO_DEVICE_ACTIONS);

/** One device action a scenario can wait for. */
export type ScenarioDeviceAction = z.infer<typeof ScenarioDeviceActionSchema>;

/**
 * A model that cannot run the scenario the session has (MP-07): the picker shows it disabled with
 * the missing actions in words, and `session:join` refuses it (MP-06).
 */
export const LockedDeviceSchema = z.strictObject({
  /** The model that cannot run the chosen scenario. */
  deviceId: DeviceIdSchema,
  /** What the scenario needs and the model cannot send, in the order of {@link SCENARIO_DEVICE_ACTIONS}. */
  missingActions: z.array(ScenarioDeviceActionSchema).min(1),
});

/** A model locked by the scenario and what it lacks. */
export type LockedDevice = z.infer<typeof LockedDeviceSchema>;

/**
 * The small scenario summary of `session:state`: which scenario runs, in which phase, how
 * it proceeds and whether it ended or the patient was changed by hand. The devices receive it and
 * nothing else of the scenario; the instructors get the whole view as `scenario:progress`.
 */
export const SessionScenarioSchema = z.strictObject({
  scenarioId: ScenarioIdSchema,
  /** The current phase. */
  phaseId: PhaseIdSchema,
  /** Position of the current phase, 0-based. */
  phaseIndex: z.int().nonnegative(),
  /** Number of phases of the scenario. */
  phaseCount: z.int().positive(),
  /** How a matching transition proceeds. */
  mode: TransitionModeSchema,
  /** The scenario has ended; the instructor drives the patient. */
  ended: z.boolean(),
  /** The patient was changed by hand in the current phase. */
  overridden: z.boolean(),
});

/** The small scenario summary of `session:state`. */
export type SessionScenario = z.infer<typeof SessionScenarioSchema>;

/**
 * Payload of the `session:state` event: the session status, its run, its
 * devices (those the instructor has not removed), the override of the next
 * shock advisory decision, the selected checklist and the summary of its
 * scenario. The session has no monitor model (ADR 0028): the participants
 * choose it by joining.
 */
export const SessionStateSchema = z.strictObject({
  status: SessionStatusSchema,
  /** The training run: its phase and the session times of its start, end and current cycle. */
  run: RunStateSchema,
  devices: z.array(SessionDeviceSchema),
  /** What the next shock advisory decision is forced to; `auto` when nothing is pending. */
  nextAnalysisOverride: AnalysisOverrideSchema,
  /** The evaluation checklist selected for the run; `null` when none is. */
  checklistId: ChecklistIdSchema.nullable(),
  /**
   * The setup profile a joining device of each model gets when it has none of its own.
   * A model without an entry has no session default.
   */
  defaultSetupProfiles: z.partialRecord(DeviceIdSchema, SetupProfileIdSchema),
  /** The scenario of the session; `null` in the manual mode. */
  scenario: SessionScenarioSchema.nullable(),
});

/** Current state of a session as broadcast to its clients. */
export type SessionState = z.infer<typeof SessionStateSchema>;

/**
 * Full session information for an instructor (`GET /api/sessions/:id`) and for
 * the acknowledgement of a join. It never contains the instructor token.
 */
export const SessionInfoSchema = z.strictObject({
  sessionId: SessionIdSchema,
  sessionCode: SessionCodeSchema,
  status: SessionStatusSchema,
  allowedDevices: AllowedDevicesSchema,
});

/** Full session information. */
export type SessionInfo = z.infer<typeof SessionInfoSchema>;

/**
 * Information a device may read before joining (`GET /api/sessions/:code/public`).
 * An unknown code is answered with a `notFound` `ApiError` body instead.
 */
export const SessionPublicInfoSchema = z.strictObject({
  allowedDevices: AllowedDevicesSchema,
  status: SessionStatusSchema,
  /**
   * The allowed models that cannot run the chosen scenario, in the order of `allowedDevices`, so
   * that `/d/<code>` shows them disabled (MP-07). Empty without a scenario.
   */
  lockedDevices: z.array(LockedDeviceSchema),
});

/** Public session information for a joining device. */
export type SessionPublicInfo = z.infer<typeof SessionPublicInfoSchema>;

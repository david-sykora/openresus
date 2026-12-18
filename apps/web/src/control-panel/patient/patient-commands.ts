import { PresetIdSchema } from "@openresus/protocol";
import type {
  EcgPathologyValue,
  InstructorCommand,
  PartialNumericVitals,
  PresetId,
  RhythmSummary,
  ShockOutcome,
} from "@openresus/protocol";

import { sendInstructorCommand } from "./send-command.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { ChangeTimeMs } from "./change-time.js";

/** Callbacks used while sending patient commands. */
export interface PatientCommandHandlers {
  readonly setBusy: (busy: boolean) => void;
  readonly onRefusal: () => void;
}

function toPresetId(value: string): PresetId | undefined {
  const parsed = PresetIdSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

/**
 * Sends `setRhythm` without `keepVitals`, so the default vitals of the rhythm apply at once
 * (PC-06).
 */
export function sendRhythmCommand(
  client: InstructorSessionClient,
  rhythm: RhythmSummary,
  rateBpm: number | undefined,
  handlers: PatientCommandHandlers,
): void {
  const command: InstructorCommand =
    rateBpm === undefined
      ? { type: "setRhythm", rhythmId: rhythm.id }
      : { type: "setRhythm", rhythmId: rhythm.id, rateBpm };
  void sendInstructorCommand(client, command, handlers.setBusy, () => {
    handlers.onRefusal();
  });
}

/** Sends `applyPreset` with the change time, for the trend buttons. */
export function sendPresetCommand(
  client: InstructorSessionClient,
  presetId: string,
  transitionMs: ChangeTimeMs,
  handlers: PatientCommandHandlers,
): void {
  const id = toPresetId(presetId);
  if (id === undefined) {
    return;
  }
  void sendInstructorCommand(
    client,
    { type: "applyPreset", presetId: id, transitionMs },
    handlers.setBusy,
    () => {
      handlers.onRefusal();
    },
  );
}

/** Sends coalesced `setVitals` with the change time (CF-11). */
export async function sendVitalsCommand(
  client: InstructorSessionClient,
  vitals: PartialNumericVitals,
  transitionMs: ChangeTimeMs,
  handlers: PatientCommandHandlers,
): Promise<boolean> {
  const result = await sendInstructorCommand(
    client,
    { type: "setVitals", vitals, transitionMs },
    handlers.setBusy,
    () => {
      handlers.onRefusal();
    },
  );
  return result.ok;
}

/** The two states of the "Stable | Unstable" control (US-01, RP-05). */
export type StabilityKind = "stable" | "unstable";

/**
 * Sends `setHemodynamics` for "Stable" or "Unstable": the vitals of the preset `normal` or `rosc`
 * move over the change time, the rhythm and the heart rate stay, and the server keeps the state for
 * every panel (US-01, RP-05).
 */
export function sendStabilityCommand(
  client: InstructorSessionClient,
  kind: StabilityKind,
  transitionMs: ChangeTimeMs,
  handlers: PatientCommandHandlers,
): void {
  void sendInstructorCommand(
    client,
    { type: "setHemodynamics", value: kind, transitionMs },
    handlers.setBusy,
    () => {
      handlers.onRefusal();
    },
  );
}

/** Sends `setFlags` with `forceMeasurable` from "Force value" or "Back to automatic" (VO-03). */
export function sendForceMeasurableCommand(
  client: InstructorSessionClient,
  forced: boolean,
  handlers: PatientCommandHandlers,
): void {
  void sendInstructorCommand(
    client,
    { type: "setFlags", flags: { forceMeasurable: forced } },
    handlers.setBusy,
    () => {
      handlers.onRefusal();
    },
  );
}

/** The artefacts of the patient the desk can switch (DV-06). */
export type ArtefactFlag = "motion" | "ecgNoise";

/**
 * Sends `setFlags` for one artefact, from the checkboxes of "Advanced" (DV-06, MX-45).
 *
 * @returns Whether the session accepted it.
 */
export async function sendArtefactCommand(
  client: InstructorSessionClient,
  flag: ArtefactFlag,
  value: boolean,
  handlers: PatientCommandHandlers,
): Promise<boolean> {
  const result = await sendInstructorCommand(
    client,
    { type: "setFlags", flags: flag === "motion" ? { motion: value } : { ecgNoise: value } },
    handlers.setBusy,
    () => {
      handlers.onRefusal();
    },
  );
  return result.ok;
}

/**
 * Sends `setNextShockOutcome` to arm the outcome of the next shock, or `null` to disarm it (SO-08).
 * The control has its own busy flag: a patient command in flight does not block it.
 */
export function sendNextShockOutcomeCommand(
  client: InstructorSessionClient,
  outcome: ShockOutcome | null,
  setBusy: (busy: boolean) => void,
  onRefusal: () => void,
): void {
  void sendInstructorCommand(client, { type: "setNextShockOutcome", outcome }, setBusy, onRefusal);
}

/**
 * Sends `setEcgPathology` from the "Myocardial ischemia" card (IC-02..IC-05). The card has its own
 * busy flag, so a patient command in flight does not block it.
 *
 * @returns Whether the session accepted the command.
 */
export async function sendEcgPathologyCommand(
  client: InstructorSessionClient,
  value: EcgPathologyValue,
  setBusy: (busy: boolean) => void,
  onRefusal: () => void,
): Promise<boolean> {
  const result = await sendInstructorCommand(
    client,
    { type: "setEcgPathology", ...value },
    setBusy,
    onRefusal,
  );
  return result.ok;
}

import type {
  EcgPathologyValue,
  PartialNumericVitals,
  RhythmSummary,
  ShockOutcome,
} from "@openresus/protocol";

import {
  sendArtefactCommand,
  sendEcgPathologyCommand,
  sendForceMeasurableCommand,
  sendNextShockOutcomeCommand,
  sendPresetCommand,
  sendRhythmCommand,
  sendStabilityCommand,
  sendVitalsCommand,
} from "./patient-commands.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { ChangeTimeMs } from "./change-time.js";
import type { ArtefactFlag, PatientCommandHandlers, StabilityKind } from "./patient-commands.js";

/** What the run screen reads when a control is used. */
export interface PatientActionsInput {
  readonly client: () => InstructorSessionClient;
  /** The panel is usable and no command is in flight. */
  readonly idle: () => boolean;
  /** The current change time (MD-05). */
  readonly changeTime: () => ChangeTimeMs;
  readonly handlers: () => PatientCommandHandlers;
  /** The panel is usable and no `setNextShockOutcome` is in flight. */
  readonly shockIdle: () => boolean;
  /** Sets the busy flag of the "after the next shock" control. */
  readonly setShockBusy: (busy: boolean) => void;
  /** Sets the busy flag of the "Myocardial ischemia" card. */
  readonly setEcgBusy: (busy: boolean) => void;
  /** Forgets the text of an earlier refusal. */
  readonly clearRefusal: () => void;
}

/** The commands the controls of the run screen send. */
export interface PatientActions {
  readonly onSetRhythm: (rhythm: RhythmSummary, rateBpm: number | undefined) => void;
  readonly onApplyPreset: (presetId: string, transitionMs: ChangeTimeMs) => void;
  readonly onSetStability: (kind: StabilityKind) => void;
  readonly onForceMeasurable: (forced: boolean) => void;
  /** Sends `setFlags` for an artefact of the patient; resolves to whether the session accepted it (DV-06). */
  readonly onSetArtefact: (flag: ArtefactFlag, value: boolean) => Promise<boolean>;
  readonly onSendVitals: (vitals: PartialNumericVitals) => Promise<boolean>;
  readonly onSetNextShock: (outcome: ShockOutcome | null) => void;
  readonly onSetEcgPathology: (value: EcgPathologyValue) => Promise<boolean>;
}

/**
 * Builds the functions the controls call. Every command except the coalesced vitals goes out only
 * while the panel is idle (US-01, VO-03).
 *
 * @param input - The client and what the commands read.
 * @returns The actions.
 */
export function createPatientActions(input: PatientActionsInput): PatientActions {
  const whenIdle = (send: () => void): void => {
    if (input.idle()) {
      input.clearRefusal();
      send();
    }
  };
  return {
    onSetRhythm: (rhythm: RhythmSummary, rateBpm: number | undefined): void => {
      whenIdle(() => {
        sendRhythmCommand(input.client(), rhythm, rateBpm, input.handlers());
      });
    },
    onApplyPreset: (presetId: string, transitionMs: ChangeTimeMs): void => {
      whenIdle(() => {
        sendPresetCommand(input.client(), presetId, transitionMs, input.handlers());
      });
    },
    onSetStability: (kind: StabilityKind): void => {
      whenIdle(() => {
        sendStabilityCommand(input.client(), kind, input.changeTime(), input.handlers());
      });
    },
    onForceMeasurable: (forced: boolean): void => {
      whenIdle(() => {
        sendForceMeasurableCommand(input.client(), forced, input.handlers());
      });
    },
    onSetArtefact: (flag: ArtefactFlag, value: boolean): Promise<boolean> => {
      // The checkbox keeps its own pending state, so an artefact is sent also while another command is in flight.
      input.clearRefusal();
      return sendArtefactCommand(input.client(), flag, value, input.handlers());
    },
    onSetNextShock: (outcome: ShockOutcome | null): void => {
      if (input.shockIdle()) {
        input.clearRefusal();
        sendNextShockOutcomeCommand(input.client(), outcome, input.setShockBusy, () => {
          input.handlers().onRefusal();
        });
      }
    },
    onSetEcgPathology: (value: EcgPathologyValue): Promise<boolean> => {
      // The card disables its selects while a command is in flight; the coalesced ST value always goes out.
      input.clearRefusal();
      return sendEcgPathologyCommand(input.client(), value, input.setEcgBusy, () => {
        input.handlers().onRefusal();
      });
    },
    onSendVitals: (vitals: PartialNumericVitals): Promise<boolean> => {
      // Coalesce already waited; always send so a prior busy state cannot drop it.
      input.clearRefusal();
      return sendVitalsCommand(input.client(), vitals, input.changeTime(), input.handlers());
    },
  };
}

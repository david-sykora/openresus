import { effectiveModeOf } from "./pacer-state.js";

import type { ActiveMessage, MessageSelectionState } from "../messages/index.js";
import type { MachineContext } from "./context.js";
import type { DialogLabel, PacerMode } from "./pacer-context.js";
import type { MachineSnapshot } from "./snapshot.js";

/**
 * What the screen needs to know about the pacer (13-statechart, `pacer`; 15-screen-catalogue,
 * SC-050 to SC-053): which dialog shows, what its fields say and the pacer line in the message
 * rows. Pure functions of the machine state.
 */

/** The ID of a pacing dialog screen of the screen catalogue: `Rate`, `Current`, paused. */
export type PacingDialogScreenId = "SC-050" | "SC-051" | "SC-052";

/** The ID of the screen of the pacer line (SC-053). */
export type PacerLineScreenId = "SC-053";

/** The three fields of the dialog header and of the pacer line (L15-PAC-026, L15-PAC-028). */
export interface PacerFields {
  /** The effective mode: the setting, or `nonDemand` while the ECG source is lost (L15-PAC-015). */
  readonly mode: PacerMode;
  /** The set rate in pulses per minute; it stays the set rate while PAUSE is held. */
  readonly rateBpm: number;
  /** PAUSE is held: the rate field reads `Paused <n> PPM` (L15-PAC-018). */
  readonly paused: boolean;
  /** The set current in milliamperes. */
  readonly currentMa: number;
}

/** The pacing dialog: its screen, its label and the fields of the header (L15-PAC-026, L15-PAC-027). */
export interface PacingDialogView extends PacerFields {
  readonly screen: PacingDialogScreenId;
  /** The parameter the value box shows. */
  readonly label: DialogLabel;
}

/**
 * The fields of the pacer.
 *
 * @param context - The machine context.
 * @returns The mode, the rate, PAUSE and the current.
 */
export function pacerFieldsOf(context: MachineContext): PacerFields {
  const { pacer } = context;
  return {
    mode: effectiveModeOf(context),
    rateBpm: pacer.rateBpm,
    paused: pacer.paused,
    currentMa: pacer.currentMa,
  };
}

/** SC-052 while PAUSE is held, else SC-050 for `Rate` and SC-051 for `Current`. */
function dialogScreenOf(paused: boolean, label: DialogLabel): PacingDialogScreenId {
  if (paused) {
    return "SC-052";
  }
  return label === "rate" ? "SC-050" : "SC-051";
}

/**
 * The pacing dialog that shows (SC-050 to SC-052): the pacer is on and its dialog is open. It
 * shows under an open menu and under the Manual panels, which the dialog and the pacer do not
 * share (PC33).
 *
 * @param snapshot - The state of the machine.
 * @returns The dialog; `undefined` when the pacer is off or the dialog is closed.
 */
export function selectPacingDialog(snapshot: MachineSnapshot): PacingDialogView | undefined {
  if (!snapshot.matches({ on: { pacer: { on: { view: "dialog" } } } })) {
    return undefined;
  }
  const { context } = snapshot;
  const fields = pacerFieldsOf(context);
  const label = context.pacer.dialogLabel;
  return { ...fields, screen: dialogScreenOf(fields.paused, label), label };
}

/**
 * Whether the pacer line stands in the message rows (L15-PAC-028): the pacer is on and the dialog
 * is closed, also behind the `Connect electrodes` and `Connect cable` panels (OQ-159).
 *
 * @param snapshot - The state of the machine.
 * @returns `true` while the line shows.
 */
export function pacerLineShows(snapshot: MachineSnapshot): boolean {
  return (
    snapshot.matches({ on: { pacer: { on: { view: "line" } } } }) ||
    snapshot.matches({ on: { pacer: { on: { view: "noElectrodes" } } } })
  );
}

/**
 * The screen of the pacing view that has no panel of its own: the pacing dialog (SC-050 to
 * SC-052) or the home screen with the pacer line (SC-053).
 *
 * @param snapshot - The state of the machine.
 * @returns The screen; `undefined` when the pacer shows neither.
 */
export function pacingScreenOf(
  snapshot: MachineSnapshot,
): PacingDialogScreenId | PacerLineScreenId | undefined {
  const dialog = selectPacingDialog(snapshot);
  if (dialog !== undefined) {
    return dialog.screen;
  }
  return snapshot.matches({ on: { pacer: { on: { view: "line" } } } }) ? "SC-053" : undefined;
}

/**
 * The pacer line as a message of the status class (SC-053). It is the oldest message of its class
 * (`seq` 0): the line stands from the start of pacing and the messages that come while pacing are
 * newer (L15-MSG-003, OQ-110).
 */
function pacerLineMessage(context: MachineContext): ActiveMessage {
  const { mode, rateBpm, paused, currentMa } = pacerFieldsOf(context);
  return {
    key: "pacerLine",
    params: { mode, rate: rateBpm, paused: Number(paused), current: currentMa },
    expiresAtMs: undefined,
    seq: 0,
  };
}

/**
 * The active messages the two message rows are chosen from: the messages of the messages region
 * and, while the pacer line shows, the pacer line (L15-PAC-028, L15-PAC-034). The line follows the
 * rate, the current, PAUSE and the mode at every frame, so it is derived and not stored.
 *
 * @param snapshot - The state of the machine.
 * @returns The set of active messages.
 */
export function selectMessageState(snapshot: MachineSnapshot): MessageSelectionState {
  const active = snapshot.context.messages.active.filter((message) => message.key !== "pacerLine");
  return pacerLineShows(snapshot)
    ? { active: [...active, pacerLineMessage(snapshot.context)] }
    : { active };
}

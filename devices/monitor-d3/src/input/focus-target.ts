import type { MonitorD3Mode, MonitorD3SetupProfile } from "@openresus/protocol";

import type { DialogState } from "../dialogs/dialog-types.js";
import type { MonitorD3Event } from "../machine/events.js";
import type { TraineeSettings } from "../machine/trainee-settings.js";
import type { PacerFacts } from "../pacer/pacer-facts.js";
import type { TherapyFacts } from "../therapy/therapy-facts.js";

/** The id of a focus target, for example `patientCategory`. */
export type FocusTargetId = string;

/** A value of an editable field: a number or a word of its list. */
export type FieldValue = string | number;

/**
 * The generic model of an editable field (D3-CTL-054): a press on the focused target enters edit,
 * a detent steps through the ordered values, a press applies the value and leaves edit. The values
 * are an ordered list, so one model serves the patient category, a list of choices and a number.
 */
export interface EditableField {
  /** The values in order; clockwise is the next value or the larger number. */
  readonly values: readonly FieldValue[];
  /** The value in force; edit starts on it. */
  readonly current: FieldValue;
  /** The event that applies a confirmed value (for the patient category `category.set`, D3-PWR-081). */
  readonly apply: (value: FieldValue) => MonitorD3Event;
  /** A detent beyond either end of the list goes round to the other end: the pacer mode, whose two choices a detent in either direction switches (D3-PAC-023). The other fields stop at the ends. */
  readonly wraps?: boolean;
}

/**
 * A numeric field whose detents apply at once (the pacer rate and output, D3-PAC-020, D3-PAC-024):
 * a press on the focused field puts it in edit, each detent raises or lowers the value by a step,
 * clamped to its limits (no wrap), the next press ends the edit, and any other input ends it with
 * the value reached. A detent that changes nothing at a limit has no effect and plays no tone.
 */
export interface LiveField {
  /** The value in force. */
  readonly current: number;
  /** The value one detent from the current one, at a limit the current one itself (no wrap). */
  readonly next: (delta: -1 | 1) => number;
  /** The event that applies a value at once. */
  readonly apply: (value: number) => MonitorD3Event;
}

/**
 * One element of the screen that the navigation knob can reach (D3-CTL-053, D3-CTL-054). The input
 * pipeline works only on a list of them; it knows nothing else about the screen. `cursor-targets.ts`
 * builds the list of the real targets.
 */
export interface FocusTarget {
  readonly id: FocusTargetId;
  /** A disabled target is skipped by the knob and takes no press. */
  readonly enabled: boolean;
  /**
   * The event a press on the focused target raises, when it is not an editable field. A target
   * whose owner has not built its function yet (`lead`, `gain`, the pacer fields) has none: a press
   * does nothing and plays no tone (OQ-2407).
   */
  readonly select?: MonitorD3Event;
  /** Present for an editable field: its values and its apply event. */
  readonly field?: EditableField;
  /** Present for a numeric field whose detents apply at once; a target has a `field` or a `live` field, not both. */
  readonly live?: LiveField;
}

/** What a target source and a soft-key source read of the device (a pure view of the machine state). */
export interface TargetView {
  /** The mode the device runs in. */
  readonly mode: MonitorD3Mode;
  /** What the trainee changed. */
  readonly settings: TraineeSettings;
  /** The profile in force. */
  readonly profile: MonitorD3SetupProfile;
  /** The dialog that is open, or `undefined`: it sets the soft-key slots (D3-SCR-081). */
  readonly dialog: DialogState | undefined;
  /** A NIBP measurement runs: `Initial Pressure` is greyed (D3-NBP-032). */
  readonly nibpMeasuring: boolean;
  /** The alarms run: the lamp test is over (D3-ALM-009); until then the Alarm Pause key has no effect (D3-ALM-142). */
  readonly alarmsRunning: boolean;
  /** The alarm state is `off`: `Alm Volume` is greyed (D3-ALM-152). */
  readonly alarmsOff: boolean;
  /** What the therapy keys and the soft keys of Manual Defib mode read (D3-CTL-040 to D3-CTL-042, D3-MAN-056). */
  readonly therapy: TherapyFacts;
  /** What the pacer fields and the soft keys of Pacer mode read (D3-PAC-018 to D3-PAC-027); `undefined` outside Pacer mode. */
  readonly pacer: PacerFacts | undefined;
}

/**
 * Builds the list of focus targets, in the order of the knob, from what the machine shows. It is a
 * pure function of the machine state (D3-CTL-053). The device builds it in
 * `cursor/cursor-targets.ts` (D3-SCR-061); tests inject their own.
 */
export type TargetSource = (view: TargetView) => readonly FocusTarget[];

/** A target source with no target, for tests that want the main screen without elements. */
export const NO_TARGETS: TargetSource = () => [];

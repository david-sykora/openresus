import type { SelectionEvent } from "../machine/events.js";

/** The id of a focus target, for example `patientBox` or `key.home`. */
export type FocusTargetId = string;

/** A rectangle in logical px of the 1280 x 1024 screen (B8-SCR-001). */
export interface TargetRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * One element of the screen that a touch or the knob can reach (B8-CTL-021, B8-CTL-033). The
 * input pipeline works only on a list of them; it knows nothing else about the screen.
 */
export interface FocusTarget {
  readonly id: FocusTargetId;
  readonly rect: TargetRect;
  /** A disabled target takes no touch and the knob skips it (OQ-1068). */
  readonly enabled: boolean;
  /**
   * Whether the knob visits the target. The time box and the icon slot take touches but are not in
   * the knob order of B8-SCR-088.
   */
  readonly knob: boolean;
  /**
   * The id that takes the focus when the target is pressed, when it is not the target's own: the
   * halves of a spinner focus the spinner, and the rows of an open list and the area outside it
   * leave the focus on the list's field.
   */
  readonly focusAs?: FocusTargetId;
  /** The machine event its selection raises: a release on it, or a knob press while it is focused. */
  readonly select: SelectionEvent;
}

/**
 * Builds the list of focus targets, in the order of the knob, from what the machine shows. It is a
 * pure function of the machine state (B8-CTL-033). `mainScreenTargets` builds the main
 * screen; the menu bar, the menus and the 12-lead view add theirs.
 */
export type TargetSource<TView> = (view: TView) => readonly FocusTarget[];

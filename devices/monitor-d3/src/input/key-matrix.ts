import type { KeyId } from "../machine/events.js";

/** Whether an input acts in a state or does nothing at all (D3-CTL-023). */
export type InputActivity = "active" | "inactive";

/**
 * The columns of the control matrix of 01: the power states and the four modes. `off` covers `off`
 * and `noPower`.
 */
export type MatrixColumn =
  "off" | "starting" | "monitor" | "manual" | "aed" | "pacer" | "shuttingDown";

/** The columns in the order of the matrix. */
export const MATRIX_COLUMNS: readonly MatrixColumn[] = [
  "off",
  "starting",
  "monitor",
  "manual",
  "aed",
  "pacer",
  "shuttingDown",
];

/** An input of the matrix besides the mode knob (03): a key, a soft key or the navigation knob. */
export type MatrixInput = KeyId | "navKnob.rotate" | "navKnob.press";

/** One row of the matrix: the activity of an input in each column. */
export type MatrixRow = Readonly<Record<MatrixColumn, InputActivity>>;

/** A row that is active in the listed columns and inactive in the others. */
function activeIn(...columns: readonly MatrixColumn[]): MatrixRow {
  const has = (column: MatrixColumn): InputActivity =>
    columns.includes(column) ? "active" : "inactive";
  return {
    off: has("off"),
    starting: has("starting"),
    monitor: has("monitor"),
    manual: has("manual"),
    aed: has("aed"),
    pacer: has("pacer"),
    shuttingDown: has("shuttingDown"),
  };
}

/** The active modes of an input that works in every mode. */
const EVERY_MODE: readonly MatrixColumn[] = ["monitor", "manual", "aed", "pacer"];

/** The active modes of an input that is inactive in AED mode. */
const NOT_AED: readonly MatrixColumn[] = ["monitor", "manual", "pacer"];

/**
 * The control matrix of 01 (D3-CTL-023, D3-CTL-024, D3-CTL-030 to D3-CTL-042, D3-CTL-050 to
 * D3-CTL-053): per input and column `active` or `inactive`. An inactive input does nothing at all:
 * no tone, notice, indicator change, menu or focus change. In `off`, `noPower`, `starting` and
 * `shuttingDown` only the mode knob acts, so every row is inactive there. The soft keys are active
 * wherever a label may be shown; a blank label is inactive (D3-CTL-022).
 */
export const KEY_MATRIX: Readonly<Record<MatrixInput, MatrixRow>> = {
  lead: activeIn(...NOT_AED),
  gain: activeIn(...EVERY_MODE),
  nibp: activeIn(...NOT_AED),
  alarmPause: activeIn(...NOT_AED),
  event: activeIn(...EVERY_MODE),
  menu: activeIn(...NOT_AED),
  energyDown: activeIn("manual"),
  energyUp: activeIn("manual"),
  charge: activeIn("manual"),
  shock: activeIn("manual", "aed"),
  soft1: activeIn(...EVERY_MODE),
  soft2: activeIn(...EVERY_MODE),
  soft3: activeIn(...EVERY_MODE),
  "navKnob.rotate": activeIn(...EVERY_MODE),
  "navKnob.press": activeIn(...EVERY_MODE),
};

/** The inputs of the matrix in the order of the specification. */
export const MATRIX_INPUTS: readonly MatrixInput[] = [
  "navKnob.rotate",
  "navKnob.press",
  "lead",
  "gain",
  "nibp",
  "alarmPause",
  "event",
  "menu",
  "soft1",
  "soft2",
  "soft3",
  "energyDown",
  "energyUp",
  "charge",
  "shock",
];

/**
 * The activity of an input in a column.
 *
 * @param input - The input.
 * @param column - The state column.
 * @returns `active` or `inactive`.
 */
export function activityOf(input: MatrixInput, column: MatrixColumn): InputActivity {
  const { [input]: row } = KEY_MATRIX;
  const { [column]: activity } = row;
  return activity;
}

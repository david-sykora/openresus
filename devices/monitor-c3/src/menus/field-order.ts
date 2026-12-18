import type { MonitorC3Mode } from "@openresus/protocol";

/**
 * A field of the monitoring view that the jog dial can highlight: the curve fields 1 to 4 and the
 * parameter fields 1 to 5 (C3-SCR-046). The pairing with a signal is the view's.
 */
export type FieldId =
  | "curve1"
  | "curve2"
  | "curve3"
  | "curve4"
  | "parameter1"
  | "parameter2"
  | "parameter3"
  | "parameter4"
  | "parameter5";

/** The order of the highlight in monitoring mode: curve fields 1-4, then parameter fields 1-5 (C3-SCR-046). */
export const MONITORING_FIELD_ORDER: readonly FieldId[] = [
  "curve1",
  "curve2",
  "curve3",
  "curve4",
  "parameter1",
  "parameter2",
  "parameter3",
  "parameter4",
  "parameter5",
];

/** The order in AED, manual and pacer mode: curve fields 1-2, then parameter fields 1-5; the panel is never highlighted (C3-SCR-100). */
export const THERAPY_FIELD_ORDER: readonly FieldId[] = [
  "curve1",
  "curve2",
  "parameter1",
  "parameter2",
  "parameter3",
  "parameter4",
  "parameter5",
];

/**
 * The highlight order of a mode.
 *
 * @param mode - The device mode.
 * @returns Four curve fields in monitoring mode, two in the therapy modes (C3-SCR-046, C3-SCR-100).
 */
export function fieldOrderOf(mode: MonitorC3Mode): readonly FieldId[] {
  return mode === "monitoring" ? MONITORING_FIELD_ORDER : THERAPY_FIELD_ORDER;
}

/**
 * Moves the field highlight by one detent: the first detent in either direction highlights
 * curve field 1, clockwise (`+1`) goes to the next field, counter-clockwise to the previous one,
 * both wrapping (C3-SCR-046, C3-SCR-100, C3-CTL-039, OQ-505).
 *
 * @param order - The highlight order of the mode.
 * @param current - The field highlighted now, or `undefined` when none is.
 * @param delta - The detent: `1` clockwise, `-1` counter-clockwise.
 * @returns The field to highlight.
 */
export function stepField(
  order: readonly FieldId[],
  current: FieldId | undefined,
  delta: 1 | -1,
): FieldId {
  const first = order[0] ?? "curve1";
  const index = current === undefined ? -1 : order.indexOf(current);
  if (index < 0) {
    return first;
  }
  return order[(index + delta + order.length) % order.length] ?? first;
}

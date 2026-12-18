import type { PatientSnapshot } from "@openresus/protocol";

/**
 * What the SpO2 and NIBP channels offer about a forced measurement (VO-03): nothing, the button
 * that forces it, or the chip and the button that gives it back to the automatic rule.
 */
export type ForceMeasurableMode = "hidden" | "offer" | "forced";

/**
 * Decides what the channels offer. Only a perfusing rhythm can be forced; the button is offered while
 * the patient has no pulse, the chip while the flag is set (VO-03).
 *
 * @param snapshot - The last patient snapshot, or `undefined` before the first.
 * @returns `forced` for a perfusing rhythm with the flag, `offer` for a perfusing rhythm without a
 *   pulse, otherwise `hidden`.
 */
export function forceMeasurableMode(
  snapshot: Pick<PatientSnapshot, "rhythm" | "flags"> | undefined,
): ForceMeasurableMode {
  if (snapshot?.rhythm.category !== "perfusing") {
    return "hidden";
  }
  if (snapshot.flags.forceMeasurable) {
    return "forced";
  }
  return snapshot.flags.pulsePresent ? "hidden" : "offer";
}

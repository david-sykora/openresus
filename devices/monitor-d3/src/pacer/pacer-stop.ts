/**
 * Why pacing stopped: the key `Stop Pacing`, the pads cable unplugged, the pads off the patient,
 * the valid cable ECG lost in `Demand Mode`, or the mode knob leaving Pacer mode (D3-PAC-030,
 * D3-PAC-047, D3-PAC-048, D3-PAC-045, D3-PAC-007).
 */
export type PacerStopCause = "user" | "padsCable" | "pads" | "ecg" | "modeLeft";

/** A stop of running pacing with the clock time at which it happened. */
export interface PacerStop {
  readonly cause: PacerStopCause;
  readonly atMs: number;
}

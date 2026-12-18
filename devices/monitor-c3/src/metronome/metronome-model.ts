import type { MonitorC3SetupProfile } from "@openresus/protocol";

/**
 * The modes of the CPR metronome (C3-CPR-001): the five patterns of the menu, named like the values
 * of the autostart setting (C3-SET-110, C3-SET-113).
 */
export type MetronomeMode = Exclude<MonitorC3SetupProfile["metronome"]["autostartManual"], "off">;

/** The modes in the order of the setup values. */
export const METRONOME_MODES: readonly MetronomeMode[] = [
  "adult30to2",
  "adultContinuous",
  "child30to2",
  "child15to2",
  "childContinuous",
];

/**
 * The states of the region `metronome` (13-statechart, "metronome"): off, the compression tones,
 * the ventilation phase of a ratio cycle and the pause at ready.
 */
export type MetronomePhase = "off" | "compressions" | "ventilation" | "paused";

/** Everything the region `metronome` remembers for a mission (13-statechart, region `metronome`). */
export interface MetronomeState {
  readonly phase: MetronomePhase;
  /** The mode that runs or waits in the pause; `undefined` while the metronome is off. */
  readonly mode: MetronomeMode | undefined;
  /** The compression of the cycle that sounded last, from 1 (CP13 to CP17). */
  readonly compression: number;
}

/**
 * The metronome part of a switch-on: off, whatever the previous mission did (C3-PWR-008,
 * C3-CPR-021).
 *
 * @returns The fresh state.
 */
export function freshMetronome(): MetronomeState {
  return { phase: "off", mode: undefined, compression: 1 };
}

/**
 * The metronome runs: the region is in `met.compressions` or `met.ventilation`. The QRS and pulse
 * tone are silent then (C3-CPR-013, C3-ECG-034) and the monitoring line offers `Metr. off`
 * (C3-CPR-023).
 *
 * @param state - The state of the region.
 * @returns `true` while compression or ventilation tones sound.
 */
export function isMetronomeRunning(state: MetronomeState): boolean {
  return state.phase === "compressions" || state.phase === "ventilation";
}

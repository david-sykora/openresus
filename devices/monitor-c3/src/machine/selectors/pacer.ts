import { lozengeOn, stimOf } from "../../pacer/pacer-markers.js";
import { drawnModeOf, menuViewOf } from "../menu-view.js";

import type { StimState } from "../../pacer/pacer-markers.js";
import type { PacerPanel, PacerTherapy } from "../../pacer/pacer-model.js";
import type { MachineSnapshot } from "../snapshot.js";

/** What the pacer panel shows (09 "Pacer panel"); the pacer panel draws it (C3-PAC-009). */
export interface PacerDisplay {
  readonly panel: PacerPanel;
  readonly therapy: PacerTherapy;
  /** Line 2 of the left column: `FIX` or `DEMAND` (OVERDRIVE is DEMAND with line 3, C3-PAC-010). */
  readonly mode: "fix" | "demand";
  /** Line 3 `(OVERDRIVE)` is shown (C3-PAC-010). */
  readonly overdrive: boolean;
  readonly intensityMa: number;
  readonly frequency: number;
  /** The field whose box is filled and whose value the jog dial changes (C3-PAC-019, C3-PAC-025). */
  readonly selected: "intensity" | "frequency" | undefined;
  /** The picture of the electrode placement is shown (C3-PAC-003). */
  readonly placement: boolean;
}

/** What the curves show of the pacer, in pacer and in monitoring mode (C3-PAC-041 to C3-PAC-046, C3-PAC-091). */
export interface PacerMarkers {
  readonly stim: StimState;
  /** The large lozenge stands in curve field 1. */
  readonly lozenge: boolean;
  /** The times of the delivered pulses for the spikes and the small lozenges, oldest first. */
  readonly pulseTimesMs: readonly number[];
}

/**
 * The pacer panel as a function of the machine state: `undefined` while another screen is on
 * display. While the manual panel switches in from pacer mode the panel stays as it was at the
 * Manual key, frozen and without input (OQ-807, C3-MAN-004).
 *
 * @param snapshot - The state of the machine.
 * @returns The display, or `undefined` when no pacer panel is drawn.
 */
export function pacerDisplayOf(snapshot: MachineSnapshot): PacerDisplay | undefined {
  const { context } = snapshot;
  if (drawnModeOf(context) !== "pacer") {
    return undefined;
  }
  const view = menuViewOf(context).pacer;
  return {
    panel: view.panel,
    therapy: view.therapy,
    mode: view.mode === "fix" ? "fix" : "demand",
    overdrive: view.mode === "overdrive",
    intensityMa: view.intensityMa,
    frequency: view.frequency,
    selected:
      view.panel === "editIntensity"
        ? "intensity"
        : view.panel === "editFrequency"
          ? "frequency"
          : undefined,
    placement: view.panel === "placement",
  };
}

/**
 * The markers of the pacer on the curves at a time: `STIM`, the large lozenge and the pulse times
 * (C3-PAC-041 to C3-PAC-046, C3-PAC-091). They stand in every mode while the pacer runs.
 *
 * @param snapshot - The state of the machine.
 * @param nowMs - The clock time.
 * @returns The markers.
 */
export function pacerMarkersOf(snapshot: MachineSnapshot, nowMs: number): PacerMarkers {
  const { pacer } = snapshot.context;
  return {
    stim: stimOf(pacer, nowMs),
    lozenge: lozengeOn(pacer, nowMs),
    pulseTimesMs: pacer.pulses.map((pulse) => pulse.atMs),
  };
}

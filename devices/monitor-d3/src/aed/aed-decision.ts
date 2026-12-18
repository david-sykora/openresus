import { DEFAULT_DECISION_SETTINGS, decideShock } from "@openresus/device-sdk/shock-advisory";
import type { DecisionOverride } from "@openresus/device-sdk/shock-advisory";

import type { TherapyInput } from "../therapy/therapy-model.js";

/** What an analysis decided at its end (D3-AED-034). */
export interface AedDecision {
  /** A shock is advised. */
  readonly shock: boolean;
  /** The decision came from the forced decision (`basis` `override`, D3-AED-044). */
  readonly forced: boolean;
  /** The forced decision was used: the copy of the device returns to `auto` (D3-AED-034). */
  readonly consumed: boolean;
}

/**
 * The decision of an analysis (D3-AED-034): the shared shock advisory decision with the default
 * settings on the rhythm of the latest patient snapshot and the forced decision of the instructor.
 * Without any snapshot the decision is `noShock` and a forced decision is not used (as MonitorC3,
 * OQ-2456).
 *
 * @param input - The latest patient snapshot.
 * @param override - The device's copy of the forced decision.
 * @returns The decision.
 */
export function decideAnalysis(input: TherapyInput, override: DecisionOverride): AedDecision {
  const { patient } = input;
  if (patient === undefined) {
    return { shock: false, forced: false, consumed: false };
  }
  const decision = decideShock(patient.rhythm, patient, DEFAULT_DECISION_SETTINGS, override);
  return {
    shock: decision.shock,
    forced: decision.basis === "override",
    consumed: decision.overrideConsumed,
  };
}

/**
 * Whether the shared decision on the current snapshot, without any override, advises a shock: the
 * continued analysis in `shockAdvised`, `charging` and `charged` and the monitoring in `nsaMonitor`
 * evaluate it on every snapshot (D3-AED-043, D3-AED-070).
 *
 * @param input - The latest patient snapshot.
 * @returns `true` for a shockable rhythm; `false` without a snapshot.
 */
export function isShockAdvised(input: TherapyInput): boolean {
  const { patient } = input;
  return (
    patient !== undefined &&
    decideShock(patient.rhythm, patient, DEFAULT_DECISION_SETTINGS, "auto").shock
  );
}

/** Which of the pads cable and the pads a state waits for. */
export type Electrodes = "usable" | "connectCable" | "applyPads";

/**
 * The electrodes (D3-AED-020): the cable is checked first, then the pads.
 *
 * @param input - The cable and the pads.
 * @returns `connectCable` without the cable, `applyPads` with the cable but without the pads, else `usable`.
 */
export function electrodesOf(input: TherapyInput): Electrodes {
  if (!input.therapyCable) {
    return "connectCable";
  }
  return input.padsOn ? "usable" : "applyPads";
}

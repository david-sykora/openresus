import type { LineKey, TechnicalKey } from "../messages/message-keys.js";
import type { PacerState } from "./pacer-model.js";

/** The technical texts of the pacer: in every mode, as information, no tone (C3-PAC-061, C3-PAC-089, MD-2). */
export const PACER_TECHNICAL_KEYS: readonly TechnicalKey[] = [
  "noEcgCablePacerAlarm",
  "pacerCircuitOpenAlarm",
];

/** The message-line items of the pacer while it runs behind monitoring mode (C3-PAC-090, OQ-750). */
export const PACER_LINE_KEYS: readonly LineKey[] = [
  "switchOffPacer",
  "switchPacerFix",
  "noEcgCableDemand",
  "circuitOpen",
  "pacerOff",
];

/** The texts the pacer wants on the status/alarm line and the message line. */
export interface PacerTexts {
  readonly technical: readonly TechnicalKey[];
  readonly line: readonly LineKey[];
}

/** The technical texts a state calls for. */
function technicalOf(state: PacerState): readonly TechnicalKey[] {
  const { therapy } = state;
  const noEcg: readonly TechnicalKey[] =
    therapy === "ecgPrompt" || therapy === "ecgPaused" ? ["noEcgCablePacerAlarm"] : [];
  return therapy === "circuitOpen" ? [...noEcg, "pacerCircuitOpenAlarm"] : noEcg;
}

/** The message-line items a state calls for in monitoring mode. */
function lineOf(state: PacerState): readonly LineKey[] {
  const { therapy } = state;
  const items: readonly (readonly [boolean, LineKey])[] = [
    [therapy === "ecgPrompt", "switchPacerFix"],
    [state.prompt?.kind === "defib", "switchOffPacer"],
    [therapy === "circuitOpen", "circuitOpen"],
    [therapy === "ecgPaused", "noEcgCableDemand"],
    [state.note, "pacerOff"],
  ];
  return items.filter(([wanted]) => wanted).map(([, key]) => key);
}

/**
 * The texts of the pacer for a state: `No ECG cable (Pacer)` while the FIX prompt or the ECG-loss
 * stop lasts and `Pacer circuit open` while the circuit is open, in every mode (C3-PAC-061,
 * C3-PAC-089); in monitoring mode, where the pacer panel is not drawn, the prompts of the pacer,
 * `Circuit open - Check pacer electrodes`, `No ECG cable in DEMAND mode` and `Pacer off` in the
 * message line (C3-PAC-090). `Pacing` and `Pause` are not shown there.
 *
 * @param state - The state of the region.
 * @returns The texts the state calls for.
 */
export function wantedTexts(state: PacerState): PacerTexts {
  return {
    technical: technicalOf(state),
    line: state.panel === "hidden" ? lineOf(state) : [],
  };
}

import type { TechnicalKey } from "../messages/message-keys.js";
import type { TherapyInput } from "./therapy-effects.js";
import type { TherapyState } from "./therapy-model.js";

/** The technical texts the therapy region owns (C3-MAN-010, C3-MAN-063). */
export const THERAPY_TEXT_KEYS: readonly TechnicalKey[] = [
  "connectTherapyElectrAlarm",
  "therapyElectrodesLoose",
];

/**
 * The technical texts the defibrillation modes want on the status/alarm line while their panel is drawn:
 * `Connect therapy electr.` with the pads not plugged into the device (MA33, MA34, C3-MAN-063,
 * SC-135), `Therapy electrodes loose` with the pads plugged in and off the patient after they had
 * contact (MA31, C3-MAN-010, OQ-768). AED mode asks for the same two texts (C3-AED-026,
 * C3-AED-028, C3-ALM-005).
 *
 * @param state - The state of the region `therapy`.
 * @param input - What the step looks at.
 * @returns The keys of the texts that must be on the line.
 */
export function wantedTherapyTexts(
  state: TherapyState,
  input: TherapyInput,
): readonly TechnicalKey[] {
  const panelDrawn =
    (state.phase !== undefined && state.phase !== "entering") ||
    (state.aed !== undefined && state.phase === undefined);
  if (!panelDrawn) {
    return [];
  }
  if (!input.cableConnected) {
    return ["connectTherapyElectrAlarm"];
  }
  return !input.padsOn && state.padsContact ? ["therapyElectrodesLoose"] : [];
}

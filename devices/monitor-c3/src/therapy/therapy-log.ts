import { appliedModeText, selectedModeText } from "../sync/sync-report.js";

import type { SyncMode } from "../sync/sync-model.js";

/** The impedance of every shock entry: the simulated adult value of OQ-672. */
export const SIMULATED_IMPEDANCE_OHM = 75;

/** `Defibrillator activated (Man.)` when manual mode is entered (MA05, C3-MAN-058). */
export const ACTIVATED_TEXT = "Defibrillator activated (Man.)";

/** `Defibrillator activated (AED)` when AED mode is entered (AE01 to AE03, C3-AED-009). */
export const AED_ACTIVATED_TEXT = "Defibrillator activated (AED)";

/** `ECG analysis started` at every new analysis (AE11, AE12, AE34, C3-AED-033). */
export const ANALYSIS_STARTED_TEXT = "ECG analysis started";

/**
 * The entry of the result of an analysis (AE15 to AE18, C3-AED-042): the
 * result after a colon and a space (OQ-804).
 *
 * @param shock - A shock is recommended.
 * @returns The text.
 */
export function analysisResultText(shock: boolean): string {
  return `ECG analysis result: ${shock ? "Shock recommended" : "Shock not recommended"}`;
}

/**
 * The entry of a delivered AED shock (AE25, C3-AED-049, C3-AED-076): the selected and the
 * delivered energy, which are the same, and the simulated impedance with the mode `AED`.
 *
 * @param energyJ - The AED energy.
 * @returns The text.
 */
export function aedShockText(energyJ: number): string {
  return `Shock ${String(energyJ)} J (${String(energyJ)} J), ${String(SIMULATED_IMPEDANCE_OHM)} Ohm (AED)`;
}

/** `Defibrillator deactivated` when manual mode is left (MA27 to MA29, MA36, C3-MAN-058). */
export const DEACTIVATED_TEXT = "Defibrillator deactivated";

/**
 * The entry of an energy change (MA06, MA10, MA15, MA16, C3-MAN-025).
 *
 * @param energyJ - The new energy.
 * @returns The text.
 */
export function energySelectionText(energyJ: number): string {
  return `Energy selection ${String(energyJ)} J`;
}

/**
 * The entry of a delivered shock (MA20, C3-MAN-041): selected and delivered energy, the simulated
 * impedance with the mode `Man.` and the sync mode selected and applied (C3-SYN-012, OQ-780).
 *
 * @param energyJ - The energy.
 * @param selected - The stored sync mode.
 * @param synchronized - The shock was released on a QRS, so the applied mode is `Sync`.
 * @returns The text.
 */
export function shockText(energyJ: number, selected: SyncMode, synchronized: boolean): string {
  return `Shock ${String(energyJ)} J (${String(energyJ)} J), ${String(SIMULATED_IMPEDANCE_OHM)} Ohm (Man.); sync mode selected: ${selectedModeText(selected)}, applied:${appliedModeText(synchronized)}`;
}

/**
 * The entry of a shock that was not delivered (MA22, C3-MAN-040, OQ-780).
 *
 * @param energyJ - The energy.
 * @returns The text.
 */
export function noShockText(energyJ: number): string {
  return `No shock ${String(energyJ)} J (${String(energyJ)} J), ${String(SIMULATED_IMPEDANCE_OHM)} Ohm (Man.)`;
}

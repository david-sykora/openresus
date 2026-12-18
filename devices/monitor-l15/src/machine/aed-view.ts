import { nextShockEnergyJ } from "../therapy/index.js";
import { PICTURE_FLASH_MS } from "./constants.js";
import { isFlashOn } from "./flash.js";

import type { MachineContext } from "./context.js";
import type { MachineSnapshot } from "./snapshot.js";

/**
 * What the screen needs to know about the AED states: which panel shows, the countdown of the CPR
 * interval and the energy of the next shock (06-aed, "Panels"). Pure functions of the machine
 * state and the time.
 */

/** The AED panel that shows, named as the state of the AED protocol that shows it. */
export type AedPanelId =
  | "connectCable"
  | "connectElectrodes"
  | "pushAnalyze"
  | "analyzing"
  | "motion"
  | "shockAdvised"
  | "chargeComplete"
  | "charged"
  | "disarming"
  | "energyDelivered"
  | "noShockAdvised"
  | "cprStart"
  | "cprCountdown"
  | "pulseCheck";

/** The ID of an AED panel screen of the screen catalogue (SC-020 to SC-034). */
export type AedScreenId =
  | "SC-020"
  | "SC-021"
  | "SC-022"
  | "SC-023"
  | "SC-024"
  | "SC-025"
  | "SC-026"
  | "SC-027"
  | "SC-028"
  | "SC-029"
  | "SC-030"
  | "SC-031"
  | "SC-032"
  | "SC-033"
  | "SC-034";

/** The screen of every panel; the countdown of the initial CPR has its own, see {@link aedScreenOf}. */
const AED_SCREENS: ReadonlyMap<AedPanelId, AedScreenId> = new Map<AedPanelId, AedScreenId>([
  ["connectCable", "SC-020"],
  ["connectElectrodes", "SC-021"],
  ["pushAnalyze", "SC-022"],
  ["analyzing", "SC-023"],
  ["motion", "SC-024"],
  ["shockAdvised", "SC-025"],
  ["chargeComplete", "SC-026"],
  ["charged", "SC-027"],
  ["disarming", "SC-028"],
  ["energyDelivered", "SC-029"],
  ["noShockAdvised", "SC-030"],
  ["cprStart", "SC-031"],
  ["cprCountdown", "SC-032"],
  ["pulseCheck", "SC-034"],
]);

const AED_PANELS: readonly AedPanelId[] = [...AED_SCREENS.keys()];

/**
 * The AED panel that shows (layer 3 of "Panel resolution").
 *
 * @param snapshot - The state of the machine.
 * @returns The panel; `undefined` outside the AED protocol.
 */
export function selectAedPanel(snapshot: MachineSnapshot): AedPanelId | undefined {
  return AED_PANELS.find((panel) => snapshot.matches({ on: { therapy: { aed: panel } } }));
}

/**
 * Whether the countdown of the CPR interval shows the bottom line `If you witnessed the arrest,
 * push ANALYZE` (SC-033, L15-AED-050, L15-AED-051): the interval is the initial CPR, except that
 * after a first analysis of no shock, which has no way to end it early to shock.
 *
 * @param context - The context of the machine.
 * @returns True during the initial CPR that can be ended by ANALYZE.
 */
export function initialCprPrompt(context: MachineContext): boolean {
  return context.therapy.cprReason === "initial" && !context.therapy.noShockAfterCpr;
}

/**
 * The screen of the catalogue that shows an AED panel. The analysis panel shows at the press of
 * ANALYZE, which is within the 0.2 s of L15-AED-013.
 *
 * @param panel - The panel.
 * @param context - The context of the machine.
 * @returns The ID of the screen, `SC-020` to `SC-034`.
 */
export function aedScreenOf(panel: AedPanelId, context: MachineContext): AedScreenId {
  return panel === "cprCountdown" && initialCprPrompt(context)
    ? "SC-033"
    : (AED_SCREENS.get(panel) ?? "SC-020");
}

/**
 * Whether a flashing part of an AED panel is on at a time: the triangle of the charged panel from
 * the charged tone on, the pads and the arrow of the connect panels from the panel appeared
 * (L15-AED-017, OQ-133).
 *
 * @param context - The context of the machine.
 * @param panel - The panel that shows.
 * @param nowMs - Clock time in milliseconds.
 * @returns True during the on phases, which start with the panel.
 */
export function aedPictureFlashOn(
  context: MachineContext,
  panel: AedPanelId,
  nowMs: number,
): boolean {
  const startedAtMs =
    panel === "charged" ? (context.therapy.chargedAtMs ?? 0) : context.therapy.panelSinceMs;
  return isFlashOn(PICTURE_FLASH_MS, PICTURE_FLASH_MS, startedAtMs, nowMs);
}

/**
 * The countdown of the CPR interval as `m:ss` (SC-032): the remaining time to the end of the
 * interval, rounded up to a whole second so that `0:00` shows from the end on.
 *
 * @param context - The context of the machine.
 * @param nowMs - Clock time in milliseconds.
 * @returns The text, for example `2:00` at the start; `0:00` without an interval.
 */
export function cprCountdownText(context: MachineContext, nowMs: number): string {
  const { cprEndAtMs } = context.therapy;
  const seconds =
    cprEndAtMs === undefined ? 0 : Math.max(0, Math.ceil((cprEndAtMs - nowMs) / 1000));
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes)}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * The energy of the next shock for the energy tile in the AED mode (L15-AED-003).
 *
 * @param context - The context of the machine.
 * @returns The energy in joules.
 */
export function aedEnergyJ(context: MachineContext): number {
  return nextShockEnergyJ(context.setup.aed.energyProtocolJ, context.aedLevel, context.afterShock);
}

/**
 * Whether the screen is dimmed for the discharge at the start of `aed.energyDelivered`
 * (L15-AED-018, L15-MAN-021).
 *
 * @param context - The context of the machine.
 * @param nowMs - Clock time in milliseconds.
 * @param dimMs - The length of the dim in milliseconds.
 * @returns True within `dimMs` of the shock.
 */
export function aedDischargeDim(context: MachineContext, nowMs: number, dimMs: number): boolean {
  const { shockAtMs } = context.therapy;
  return shockAtMs !== undefined && nowMs - shockAtMs < dimMs;
}

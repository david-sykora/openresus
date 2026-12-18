import { chargeFraction, storedEnergyJ } from "./charge.js";
import { PICTURE_FLASH_MS } from "./constants.js";
import { isFlashOn } from "./flash.js";

import type { MachineContext } from "./context.js";
import type { MachineSnapshot } from "./snapshot.js";

/**
 * What the screen needs to know about the Manual therapy states: which panel
 * shows, how far the charge is and which parts flash (07-manual-therapy,
 * "Panels"). Pure functions of the machine state and the time.
 */

/** The Manual panel that shows, named as the state of the Manual mode that shows it. */
export type TherapyPanelId =
  | "energySelect"
  | "charging"
  | "charged"
  | "discharge"
  | "energyDelivered"
  | "connectElectrodes"
  | "connectCable";

/** The ID of a Manual panel screen of the screen catalogue (SC-040 to SC-046) or the blank screen of the synchronised discharge (SC-047). */
export type TherapyScreenId =
  "SC-040" | "SC-041" | "SC-042" | "SC-043" | "SC-044" | "SC-045" | "SC-046" | "SC-047";

const MANUAL_PANELS: readonly TherapyPanelId[] = [
  "energySelect",
  "charging",
  "charged",
  "discharge",
  "energyDelivered",
  "connectElectrodes",
  "connectCable",
];

/**
 * The panel of the pacer's `noElectrodes` view: `Connect electrodes` for the pads, `Connect cable`
 * for the therapy cable (PC21, PC26; SC-045, SC-046).
 */
function pacerPanel(snapshot: MachineSnapshot): TherapyPanelId | undefined {
  if (!snapshot.matches({ on: { pacer: { on: { view: "noElectrodes" } } } })) {
    return undefined;
  }
  return snapshot.context.pacer.cause === "cable" ? "connectCable" : "connectElectrodes";
}

/**
 * The Manual panel that shows (layer 3 of "Panel resolution"): the panel of the Manual state, or,
 * when that shows none, the `noElectrodes` panel of the pacer. The pacer's panel is hidden while
 * the energy dialog is open and comes back after it.
 *
 * @param snapshot - The state of the machine.
 * @returns The panel; `undefined` when the therapy region and the pacer show none.
 */
export function selectTherapyPanel(snapshot: MachineSnapshot): TherapyPanelId | undefined {
  return (
    MANUAL_PANELS.find((panel) => snapshot.matches({ on: { therapy: { manual: panel } } })) ??
    pacerPanel(snapshot)
  );
}

/**
 * The screen of the catalogue that shows a Manual panel.
 *
 * @param panel - The panel.
 * @returns The ID of the screen, `SC-040` to `SC-046`.
 */
export function therapyScreenOf(panel: TherapyPanelId): TherapyScreenId {
  switch (panel) {
    case "energySelect":
      return "SC-040";
    case "charging":
      return "SC-041";
    case "charged":
      return "SC-042";
    case "discharge":
      return "SC-043";
    case "energyDelivered":
      return "SC-044";
    case "connectElectrodes":
      return "SC-045";
    case "connectCable":
      return "SC-046";
  }
}

/** The state of the charge as the charging panel shows it. */
export interface ChargeProgress {
  /** The energy charged to, in joules. */
  readonly targetJ: number;
  /** The stored energy, rounded down to whole joules (L15-MAN-012). */
  readonly storedJ: number;
  /** The share of the bar that is filled, 0 to 1. */
  readonly fraction: number;
}

/**
 * The progress of the charge at a time (L15-MAN-010, L15-MAN-012).
 *
 * @param context - The context of the machine.
 * @param nowMs - Clock time in milliseconds.
 * @returns The target, the stored energy and the filled share; empty before a charge started.
 */
export function chargeProgress(context: MachineContext, nowMs: number): ChargeProgress {
  const { chargeStartedAtMs, chargeTargetJ, chargeDurationMs } = context.therapy;
  const elapsedMs = chargeStartedAtMs === undefined ? 0 : nowMs - chargeStartedAtMs;
  return {
    targetJ: chargeTargetJ,
    storedJ: storedEnergyJ(chargeTargetJ, chargeDurationMs, elapsedMs),
    fraction: chargeFraction(chargeDurationMs, elapsedMs),
  };
}

/**
 * Whether a flashing part of a panel is on at a time: the triangle of the
 * charged panel from the charge complete, the pads and the arrow of the connect
 * panels from the panel appeared (L15-MAN-014, OQ-133).
 *
 * @param context - The context of the machine.
 * @param panel - The panel that shows.
 * @param nowMs - Clock time in milliseconds.
 * @returns True during the on phases, which start with the panel.
 */
export function pictureFlashOn(
  context: MachineContext,
  panel: TherapyPanelId,
  nowMs: number,
): boolean {
  const startedAtMs =
    panel === "charged" ? (context.therapy.chargedAtMs ?? 0) : context.therapy.panelSinceMs;
  return isFlashOn(PICTURE_FLASH_MS, PICTURE_FLASH_MS, startedAtMs, nowMs);
}

/**
 * Whether the battery tiles are grey and the energy tile empty (L15-MAN-027).
 *
 * @param context - The context of the machine.
 * @param nowMs - Clock time in milliseconds.
 * @returns True for the first 1.0 s of `Energy delivered`.
 */
export function tilesGrey(context: MachineContext, nowMs: number): boolean {
  const { greyUntilMs } = context.therapy;
  return greyUntilMs !== undefined && nowMs < greyUntilMs;
}

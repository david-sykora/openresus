import type { Translator } from "@openresus/i18n";

import type {
  ChargeButtonKind,
  DefibrillationStatus,
  NibpButtonKind,
  NibpLabelKind,
  NibpReading,
  NibpStatusKind,
  PacingStatusKind,
} from "../machine/index.js";

/**
 * The text of a missing number: the en dash (G1-SCR-036). It is not a catalogue text, because it is
 * the same in every language.
 */
export const MISSING_VALUE = "–";

/** The glyph of a stepper button that lowers a value: the minus sign U+2212 (G1-SCR-036). */
export const STEPPER_DOWN_GLYPH = "−";

/** The glyph of a stepper button that raises a value (G1-SCR-036). */
export const STEPPER_UP_GLYPH = "+";

/**
 * A whole number for the screen: no decimals and no thousands separator (G1-SCR-036), or the en dash
 * for a missing value.
 *
 * @param value - The number, or `undefined` for a missing value.
 * @returns The text of the number.
 */
export function wholeNumberText(value: number | undefined): string {
  return value === undefined ? MISSING_VALUE : String(Math.round(value));
}

/**
 * The text of the defibrillation status line (G1-SCR-034).
 *
 * @param i18n - The translator of the screen.
 * @param status - What the line says.
 * @returns The text in the language of the translator.
 */
export function defibrillationStatusText(i18n: Translator, status: DefibrillationStatus): string {
  switch (status.kind) {
    case "ready":
      return i18n.t("device.monitorG1.defi.status.ready");
    case "charging":
      return i18n.t("device.monitorG1.defi.status.charging", {
        value: wholeNumberText(status.percent),
      });
    case "disarmed":
      return i18n.t("device.monitorG1.defi.status.disarmed");
    case "shock":
      return i18n.t("device.monitorG1.defi.status.shock", {
        energy: wholeNumberText(status.energyJ),
      });
    case "shockSync":
      return i18n.t("device.monitorG1.defi.status.shockSync", {
        energy: wholeNumberText(status.energyJ),
      });
    case "noQrs":
      return i18n.t("device.monitorG1.defi.status.noQrs");
    case "noPads":
      return i18n.t("device.monitorG1.defi.status.noPads");
    case "empty":
      return "";
  }
}

/** The text of the charge button: `Charge` or `Disarm` (G1-SCR-034). */
export function chargeButtonText(i18n: Translator, kind: ChargeButtonKind): string {
  return kind === "charge"
    ? i18n.t("device.monitorG1.defi.charge")
    : i18n.t("device.monitorG1.defi.disarm");
}

/** The text of the NIBP status line (G1-SCR-033). */
export function nibpStatusText(i18n: Translator, kind: NibpStatusKind): string {
  switch (kind) {
    case "idle":
      return i18n.t("device.monitorG1.nibp.status.idle");
    case "inflating":
      return i18n.t("device.monitorG1.nibp.status.inflating");
    case "measuring":
      return i18n.t("device.monitorG1.nibp.status.measuring");
    case "done":
      return i18n.t("device.monitorG1.nibp.status.done");
    case "failed":
      return i18n.t("device.monitorG1.nibp.status.failed");
    case "noCuff":
      return i18n.t("device.monitorG1.nibp.status.noCuff");
  }
}

/** The text of the NIBP button: `Measure BP` or `Cancel` (G1-SCR-033). */
export function nibpButtonText(i18n: Translator, kind: NibpButtonKind): string {
  return kind === "start"
    ? i18n.t("device.monitorG1.nibp.start")
    : i18n.t("device.monitorG1.nibp.cancel");
}

/** The label above the NIBP value: `mmHg` or `Cuff mmHg` (G1-SCR-033). */
export function nibpLabelText(i18n: Translator, kind: NibpLabelKind): string {
  return kind === "value"
    ? i18n.t("device.monitorG1.nibp.label")
    : i18n.t("device.monitorG1.nibp.labelCuff");
}

/**
 * The number of the NIBP value block: the cuff pressure while a measurement runs, `sys/dia` of the
 * result, or `–/–` (G1-NBP-006, G1-NBP-007, G1-NBP-012).
 */
export function nibpNumberText(i18n: Translator, reading: NibpReading): string {
  switch (reading.kind) {
    case "cuff":
      return wholeNumberText(reading.mmHg);
    case "result":
      return `${wholeNumberText(reading.systolic)}/${wholeNumberText(reading.diastolic)}`;
    case "none":
      return i18n.t("device.monitorG1.nibp.noValue");
  }
}

/** The mean pressure line `Mean (N)` (G1-SCR-033). */
export function nibpMeanText(i18n: Translator, mean: number): string {
  return i18n.t("device.monitorG1.nibp.mean", { value: wholeNumberText(mean) });
}

/**
 * The state text of the pacing block: `Off`, `● Running` or, while the pads are missing, the
 * `Attach the pads` of the defibrillation block (G1-SCR-035).
 */
export function pacingStateText(i18n: Translator, kind: PacingStatusKind): string {
  switch (kind) {
    case "off":
      return i18n.t("device.monitorG1.pace.stateOff");
    case "running":
      return i18n.t("device.monitorG1.pace.stateOn");
    case "noPads":
      return i18n.t("device.monitorG1.defi.status.noPads");
  }
}

/** The text of the pacing start and stop button (G1-SCR-035). */
export function pacingButtonText(i18n: Translator, on: boolean): string {
  return on ? i18n.t("device.monitorG1.pace.stop") : i18n.t("device.monitorG1.pace.start");
}

import type { Translator } from "@openresus/i18n";

import { isPacerStopped } from "../patient/pacing/pacer-mode.js";

import type { CaptureState, PacingRow } from "../patient/pacing/pacing-readout.js";

/** What the header's pacing chip shows (PS-03, MX-34). */
export interface PacingIndicatorView {
  /** First line, "Pacing · captured". */
  readonly line: string;
  /** Second line, "70/min · 80 mA", with "+1" for each further pacing device. */
  readonly values: string;
  /** The full text, which is the accessible name when the lines are cut. */
  readonly name: string;
}

/**
 * The indicator for the pacing devices: the first one, "+N" for the others, and the patient's
 * capture. A paused pacer says "paused" instead of the capture; a stopped one (MonitorC3) says
 * "Pacing stopped" (PS-03, CC-07).
 *
 * @param rows - The connected devices whose pacer is on, in session order.
 * @param capture - The capture of the patient.
 * @param t - Translator.
 * @returns The texts; `undefined` while no device paces.
 */
export function pacingIndicator(
  rows: readonly PacingRow[],
  capture: CaptureState,
  t: Translator["t"],
): PacingIndicatorView | undefined {
  const lead = rows[0];
  if (lead === undefined) {
    return undefined;
  }
  const others = rows.length - 1;
  let state = t("controlPanel.shell.pacingCaptured");
  if (lead.pacer.paused) {
    state = t("controlPanel.shell.pacingPaused");
  } else if (capture === "none") {
    state = t("controlPanel.shell.pacingNoCapture");
  }
  const own = t("controlPanel.shell.pacingValues", {
    rate: lead.pacer.rateBpm,
    current: lead.pacer.currentMa,
  });
  const values =
    others > 0 ? t("controlPanel.shell.pacingMore", { values: own, count: others }) : own;
  // A stopped pacer (MonitorC3) delivers no pulse: the whole first line says so (CC-07).
  const line = isPacerStopped(lead.pacer)
    ? t("controlPanel.shell.pacingStopped")
    : t("controlPanel.shell.pacingLine", { state });
  return { line, values, name: t("controlPanel.shell.pacingName", { line, values }) };
}

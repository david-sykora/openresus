import type { Translator } from "@openresus/i18n";
import type { MonitorPacerView } from "@openresus/protocol";

import { isPacerStopped, pacerModeWord } from "../patient/pacing/pacer-mode.js";

/** Translates one key. */
type Translate = Translator["t"];

/**
 * The text of the pacer badge of the status strip. A MonitorL15 reads "PACER 70/80", with a "P"
 * while paused (PS-04). A model with FIX, DEMAND and OVERDRIVE reads its mode word, the rate and
 * the current, and "stopped" while the pause delivers no pulse (CC-06).
 *
 * @param t - Translator.
 * @param pacer - The pacer of the status view.
 */
export function pacerBadgeText(t: Translate, pacer: MonitorPacerView): string {
  const values = { rate: pacer.rateBpm, current: pacer.currentMa };
  if (pacer.overdrive === undefined) {
    return t(
      pacer.paused ? "controlPanel.device.status.pacerPaused" : "controlPanel.device.status.pacer",
      values,
    );
  }
  const mode = pacerModeWord(t, pacer);
  return t(
    isPacerStopped(pacer)
      ? "controlPanel.device.status.pacerModeStopped"
      : "controlPanel.device.status.pacerMode",
    { ...values, mode },
  );
}

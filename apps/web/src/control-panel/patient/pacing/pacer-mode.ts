import type { Translator } from "@openresus/i18n";
import type { MonitorPacerView } from "@openresus/protocol";

/** Translates one key. */
type Translate = Translator["t"];

/**
 * Whether the pacer is stopped: it is paused and delivers no pulse (MonitorC3, C3-PAC-099). A
 * MonitorL15 pause at a quarter of the rate is not stopped.
 *
 * @param pacer - The pacer of the status view.
 */
export function isPacerStopped(pacer: MonitorPacerView): boolean {
  return pacer.paused && pacer.pauseKind === "stopped";
}

/**
 * The mode word of a pacer. A model that reports `overdrive` has the modes FIX, DEMAND and
 * OVERDRIVE (CC-06, CC-07); the others have "Demand" and "Non-Demand".
 *
 * @param t - Translator.
 * @param pacer - The pacer of the status view.
 */
export function pacerModeWord(t: Translate, pacer: MonitorPacerView): string {
  if (pacer.overdrive === undefined) {
    return pacer.demand
      ? t("controlPanel.patient.pacing.modeDemand")
      : t("controlPanel.patient.pacing.modeNonDemand");
  }
  if (pacer.overdrive) {
    return t("controlPanel.patient.pacing.modeOverdrive");
  }
  return pacer.demand
    ? t("controlPanel.patient.pacing.modeC3Demand")
    : t("controlPanel.patient.pacing.modeFix");
}

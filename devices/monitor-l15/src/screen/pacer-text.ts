import type { Translator } from "@openresus/i18n";

/**
 * The texts of the fields of the pacer line and of the pacing dialog header (L15-PAC-026,
 * L15-PAC-028): the mode, the rate with `Paused` while PAUSE is held, and the current.
 */

/**
 * The mode field.
 *
 * @param i18n - The translator.
 * @param mode - `nonDemand` for `Non-Demand`; every other value gives `Demand`.
 * @returns `Demand` or `Non-Demand`.
 */
export function pacerModeText(i18n: Translator, mode: string | number): string {
  return mode === "nonDemand"
    ? i18n.t("device.monitorL15.msg.nonDemand")
    : i18n.t("device.monitorL15.msg.demand");
}

/**
 * The rate in front of the unit: the set rate, or `Paused <n>` while PAUSE is held (L15-PAC-018).
 *
 * @param i18n - The translator.
 * @param rateBpm - The set rate.
 * @param paused - PAUSE is held; any value but `false` and 0 counts as held.
 * @returns For example `60` or `Paused 80`.
 */
export function pacerRateText(
  i18n: Translator,
  rateBpm: string | number,
  paused: boolean | string | number,
): string {
  const held = paused !== false && paused !== 0 && paused !== "";
  return held ? `${i18n.t("device.monitorL15.msg.paused")} ${String(rateBpm)}` : String(rateBpm);
}

/**
 * The rate field of the dialog header (`60 PPM`, `Paused 80 PPM`).
 *
 * @param i18n - The translator.
 * @param rateBpm - The set rate.
 * @param paused - PAUSE is held.
 * @returns The field text.
 */
export function pacerRateField(i18n: Translator, rateBpm: number, paused: boolean): string {
  return i18n.t("device.monitorL15.screen.pacing.ratePpm", {
    rate: pacerRateText(i18n, rateBpm, paused),
  });
}

/**
 * The current field of the dialog header and the value box (`70 mA`).
 *
 * @param i18n - The translator.
 * @param currentMa - The set current.
 * @returns The field text.
 */
export function pacerCurrentField(i18n: Translator, currentMa: number): string {
  return i18n.t("device.monitorL15.screen.pacing.currentMa", { current: currentMa });
}

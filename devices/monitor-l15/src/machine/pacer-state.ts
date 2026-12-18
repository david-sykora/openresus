import { PACER_LED_DARK_MS } from "./constants.js";
import { signalOf } from "./monitoring-signals.js";
import { escapeIntervalMs } from "./pacer-timing.js";
import { sessionTimeOf } from "./session-time.js";

import type { MachineContext } from "./context.js";
import type { SendActionEffect } from "./effects.js";
import type { PacerContext, PacerMode, PacingReport } from "./pacer-context.js";

/**
 * Pure questions on the pacer: the effective mode, the escape interval and the values that
 * `pacingChanged` and the status report (L15-PAC-016).
 */

/**
 * Whether the ECG source of channel 1 is lost, as far as the pacer must act on it (PC14, PC15).
 * The `ecg` region sets `sourceLost` after the 0.6 s of a lead that came off; no leads and `Paddles`
 * without pads count at once, so the pacer does not report a mode that the next step corrects.
 *
 * @param context - The machine context.
 * @returns `true` when the pacer cannot sense and falls back to `Non-Demand`.
 */
export function ecgLostNow(context: MachineContext): boolean {
  const kind = signalOf(context).kind;
  return context.monitoring.ecg.sourceLost || kind === "paddlesOff" || kind === "noLeads";
}

/**
 * The mode the pacer works in: the setting, or `nonDemand` while the ECG source is lost (L15-PAC-015).
 *
 * @param context - The machine context.
 * @returns The effective mode.
 */
export function effectiveModeOf(context: MachineContext): PacerMode {
  return context.pacer.modeSetting === "demand" && !ecgLostNow(context) ? "demand" : "nonDemand";
}

/**
 * The escape interval of the pacer now.
 *
 * @param pacer - The pacer context.
 * @returns The interval in milliseconds.
 */
export function intervalOf(pacer: PacerContext): number {
  return escapeIntervalMs(pacer.rateBpm, pacer.paused);
}

/**
 * The values that `pacingChanged` and the status report: the set rate, the effective mode and
 * `paused` only while the pacer is on.
 *
 * @param context - The machine context.
 * @returns The report.
 */
export function pacingReportOf(context: MachineContext): PacingReport {
  const { pacer } = context;
  return {
    on: pacer.on,
    rateBpm: pacer.rateBpm,
    currentMa: pacer.currentMa,
    mode: effectiveModeOf(context),
    paused: pacer.on && pacer.paused,
  };
}

/**
 * Whether two reports carry the same values.
 *
 * @param first - A report.
 * @param second - Another report, or `undefined` when none was sent yet.
 * @returns `true` when nothing differs.
 */
export function sameReport(first: PacingReport, second: PacingReport | undefined): boolean {
  return (
    second?.on === first.on &&
    first.rateBpm === second.rateBpm &&
    first.currentMa === second.currentMa &&
    first.mode === second.mode &&
    first.paused === second.paused
  );
}

/**
 * The action `pacingChanged` for a report (L15-PAC-016).
 *
 * @param context - The machine context, for the clock.
 * @param report - The values to report.
 * @returns The effect that sends the action.
 */
export function pacingChangedEffect(
  context: MachineContext,
  report: PacingReport,
): SendActionEffect {
  return {
    type: "sendAction",
    action: { type: "pacingChanged", ...report, at: sessionTimeOf(context.clock) },
  };
}

/**
 * Whether the PACER LED is lit at an instant (L15-CTL-085, L15-PAC-013): steady while the pacer is
 * on, dark for 80 ms from each delivered pulse.
 *
 * @param pacerOn - The pacer is on.
 * @param pulseAtMs - Clock time of the last delivered pulse; `undefined` when there was none.
 * @param nowMs - Clock time in milliseconds.
 * @returns `true` when the LED is lit.
 */
export function pacerLedLit(
  pacerOn: boolean,
  pulseAtMs: number | undefined,
  nowMs: number,
): boolean {
  const dark =
    pulseAtMs !== undefined && nowMs >= pulseAtMs && nowMs < pulseAtMs + PACER_LED_DARK_MS;
  return pacerOn && !dark;
}

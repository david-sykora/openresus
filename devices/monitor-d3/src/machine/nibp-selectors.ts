import type { NibpFailureKind, MonitorD3NibpStatus } from "@openresus/protocol";

import { nibpFactsOfState, nibpStatusOf } from "../nibp/nibp-signals.js";
import { nibpViewOf } from "../nibp/nibp-view.js";

import type { NibpSettings } from "../nibp/nibp-settings.js";
import type { NibpFacts } from "../nibp/nibp-signals.js";
import type { NibpView } from "../nibp/nibp-view.js";
import type { ContextHolder } from "./context-holder.js";

/** The NIBP settings in force (D3-PWR-091): what `NIBP Setup` changed since switch-on. */
export function nibpSettingsOf(snapshot: ContextHolder): NibpSettings {
  return snapshot.context.traineeSettings.nibp;
}

/**
 * What the alarm system needs from the NIBP: whether a measurement runs, the last result with its
 * time, and the active condition with its message key and start time. The selector raises no alarm.
 *
 * @param snapshot - The state of the machine.
 * @returns The facts.
 */
export function nibpFactsOf(snapshot: ContextHolder): NibpFacts {
  return nibpFactsOfState(snapshot.context.nibp);
}

/**
 * What `nibpBlock` shows at a time (D3-NBP-001 to D3-NBP-005).
 *
 * @param snapshot - The state of the machine.
 * @param nowMs - The session clock.
 * @returns The view.
 */
export function nibpBlockViewOf(snapshot: ContextHolder, nowMs: number): NibpView {
  const { nibp, wallOffsetMs } = snapshot.context;
  return nibpViewOf(nibp, nibpSettingsOf(snapshot), nowMs, wallOffsetMs);
}

/**
 * The NIBP part of the status.
 *
 * @param snapshot - The state of the machine.
 * @returns Whether a measurement runs and `Interval` in minutes, `null` for `Manual`.
 */
export function nibpStatusPartOf(snapshot: ContextHolder): MonitorD3NibpStatus {
  return nibpStatusOf(snapshot.context.nibp, nibpSettingsOf(snapshot));
}

/**
 * The failure the instructor armed for the next measurement, or `undefined` (D3-NBP-040).
 *
 * @param snapshot - The state of the machine.
 * @returns The kind.
 */
export function armedNibpFailureOf(snapshot: ContextHolder): NibpFailureKind | undefined {
  return snapshot.context.nextNibpFailure;
}

import { pacingDashesHr } from "../monitoring/index.js";
import { unchanged } from "./pacer-result.js";
import { ecgSourceOnChannel1, senseMarkerAtMs, withSenseMarker } from "./sync-sensing.js";

import type { MachineContext } from "./context.js";
import type { MachineEvent } from "./events.js";
import type { PacerResult } from "./pacer-result.js";

/**
 * What the pacer adds to the monitoring while it is on: the sense bar at each sensed QRS
 * (L15-PAC-029) and the dashes in the HR area (L15-PAC-017). Pure steps of the machine context.
 */

/**
 * PC17, L15-PAC-029: a QRS complex that channel 1 senses gets a sense bar at its R peak, also at
 * 0 mA. Nothing is sensed without an ECG source on channel 1 (OQ-341).
 *
 * @param context - The machine context.
 * @param event - The event; only `qrs.detected` records a bar.
 * @returns The step.
 */
export function senseQrsForBar(context: MachineContext, event: MachineEvent): PacerResult {
  if (event.type !== "qrs.detected" || !ecgSourceOnChannel1(context)) {
    return unchanged(context);
  }
  const senseMarkersMs = withSenseMarker(
    context.pacer.senseMarkersMs,
    senseMarkerAtMs(event),
    context.clock.now(),
  );
  return { pacer: { ...context.pacer, senseMarkersMs }, effects: [] };
}

/**
 * L15-PAC-017, OQ-160: at an HR update the HR area dashes when the current is above 0 and is
 * numeric again when it is 0. The dashes start with the next update after the current is first raised.
 *
 * @param context - The machine context.
 * @returns The step.
 */
export function updateHrDashes(context: MachineContext): PacerResult {
  const hrDashed = pacingDashesHr(context.pacer.on, context.pacer.currentMa);
  return hrDashed === context.pacer.hrDashed
    ? unchanged(context)
    : { pacer: { ...context.pacer, hrDashed }, effects: [] };
}

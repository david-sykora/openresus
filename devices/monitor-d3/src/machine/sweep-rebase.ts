import { layoutOf } from "../screen/mode-layout.js";
import { PX_PER_MM, TRACE_BAND_WIDTH } from "../screen/wave-layout.js";
import { kindOfRow, monitorWavesOf, speedOf } from "../screen/wave-rows.js";

import type { RowId } from "../screen/mode-layout.js";
import type { MachineContext, RowOrigins } from "./context.js";

/** The write position of a row in px from the left edge of the trace band. */
function positionOf(nowMs: number, originMs: number, speedMmPerS: number): number {
  const travelled = ((nowMs - originMs) * speedMmPerS * PX_PER_MM) / 1000;
  return travelled % TRACE_BAND_WIDTH;
}

/**
 * The row origins after a change of a `Sweep` (D3-ECG-026, D3-SPO-010, D3-CO2-010, OQ-2424): the
 * change applies at once, and the time origin of each row whose speed changed is moved so that its
 * write position stays where it is and the trace runs at the new speed from there. The other rows
 * keep their origin.
 *
 * @param context - The context before the change.
 * @param next - The context after the change.
 * @returns The new origins; `undefined` when no row changed its speed.
 */
export function rebasedRowOrigins(
  context: MachineContext,
  next: MachineContext,
): RowOrigins | undefined {
  const nowMs = context.clock.now();
  const { profile, mode } = next;
  const { leadSet } = next.traineeSettings.ecg;
  const layout = layoutOf({
    mode,
    monitorPara: profile.manual.monitorPara,
    wave2: monitorWavesOf(profile, leadSet).wave2,
    panelOpen: false,
  });
  const speedsOf = (state: MachineContext, id: RowId): number =>
    speedOf(kindOfRow(id, profile, leadSet), {
      settings: state.traineeSettings.ecg,
      spo2: state.traineeSettings.spo2,
      co2: state.traineeSettings.co2,
    });
  const changed = layout.rows.filter(
    (row) =>
      kindOfRow(row.id, profile, leadSet) !== "empty" &&
      speedsOf(context, row.id) !== speedsOf(next, row.id),
  );
  if (changed.length === 0) {
    return undefined;
  }
  const moved = changed.map((row): readonly [RowId, number] => {
    const { [row.id]: origin } = context.rowOrigins;
    const position = positionOf(
      nowMs,
      origin ?? context.missionStartedAt,
      speedsOf(context, row.id),
    );
    return [row.id, nowMs - (position * 1000) / (speedsOf(next, row.id) * PX_PER_MM)];
  });
  return { ...context.rowOrigins, ...Object.fromEntries(moved) };
}

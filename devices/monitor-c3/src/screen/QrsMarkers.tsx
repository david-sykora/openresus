import { For, Show, createMemo } from "solid-js";

import { sweepPeriodMs, sweepSpeedPxPerMs, writePositionPx } from "@openresus/device-sdk/sweep";
import type { SweepConfig } from "@openresus/device-sdk/sweep";

import { QrsMarkerSymbol } from "./symbols/EcgSymbols.js";

import type { PixelRect } from "./geometry.js";
import type { Component } from "solid-js";

/** The markers stand in the bottom rows of the upper curve field: y +89..+93 of a 94 px field (C3-ECG-008). */
const MARKER_TOP_OFFSET = 89;

/** Props of {@link QrsMarkers}. */
export interface QrsMarkersProps {
  readonly rect: PixelRect;
  readonly colour: string;
  /** The times of the centres of the QRS complexes that carry a marker (C3-ECG-008). */
  readonly marks: readonly number[];
  /** The sweep of the curve field: its origin, speed, width and erase gap. */
  readonly sweep: SweepConfig;
  /** The time now on the injected clock. */
  readonly nowMs: number;
}

/**
 * Where a marker stands on the sweep and whether it is still on it: it appears where the trace of
 * its moment is written and is erased by the erase gap on the next sweep like the trace
 * (C3-ECG-008, C3-PAC-045).
 *
 * @param sweep - The sweep of the curve field: its origin, speed, width and erase gap.
 * @param nowMs - The time now on the injected clock.
 * @param at - The moment the marker belongs to.
 * @returns The screen x of the column of the marker, or `undefined` while it is not on the sweep.
 */
export function visibleMarkerX(sweep: SweepConfig, nowMs: number, at: number): number | undefined {
  const age = nowMs - at;
  const erasedAfterMs =
    sweepPeriodMs(sweep) - (sweep.eraseGapPx + sweep.lineWidth) / sweepSpeedPxPerMs(sweep);
  if (at < sweep.originMs || age < 0 || age >= erasedAfterMs) {
    return undefined;
  }
  return sweep.rect.x + writePositionPx(sweep, at);
}

/** The QRS markers of the upper ECG curve field: filled triangles under the complexes (C3-ECG-008). */
export const QrsMarkers: Component<QrsMarkersProps> = (props) => (
  <g data-testid="qrs-markers">
    <For each={props.marks}>
      {(at) => {
        const x = createMemo(() => visibleMarkerX(props.sweep, props.nowMs, at));
        return (
          <Show when={x()}>
            {(left) => (
              <QrsMarkerSymbol
                x={0}
                y={props.rect.y + MARKER_TOP_OFFSET}
                centreX={Math.floor(left()) + 0.5}
                colour={props.colour}
              />
            )}
          </Show>
        );
      }}
    </For>
  </g>
);

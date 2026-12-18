import { For, Show, createMemo } from "solid-js";

import { entryOf } from "../../lookup.js";
import { QrsMarkerSymbol } from "../symbols/EcgSymbols.js";
import { SCREEN_THEME } from "../theme.js";
import { frozenGridOf, noHistoryGrid, resampleWindow } from "./ecg12-frozen.js";
import { ECG12_LEAD_II_CELL, ECG12_MARKER_TOP } from "./ecg12-layout.js";
import { NoSignalLine } from "./Ecg12NoSignal.js";

import type { ScreenModel } from "../screen-model.js";
import type { ScreenPalette } from "../theme.js";
import type { FrozenGrid } from "./ecg12-frozen.js";
import type { Component } from "solid-js";

/** Props of {@link Ecg12Frozen}. */
export interface Ecg12FrozenProps {
  readonly model: ScreenModel;
}

/**
 * The frozen grid of the saved window (C3-L12-026, C3-L12-031, C3-L12-035): the window re-sampled
 * once, drawn in time order from x 48 and x 368 with the gain and the low pass in force, its
 * stretches without signal as the no-signal line and its QRS markers under lead II. Without a saved
 * window (the history covered nothing, OQ-845) every cell shows the no-signal line (OQ-847).
 */
export const Ecg12Frozen: Component<Ecg12FrozenProps> = (props) => {
  const theme = (): ScreenPalette => entryOf(SCREEN_THEME, props.model.palette());
  const resampled = createMemo(() => {
    const window = props.model.ecg12Sources.window();
    return window === undefined ? undefined : { window, drawn: resampleWindow(window) };
  });
  const gain = createMemo(() => props.model.ecg12().gain);
  const lowPassHz = createMemo(() => props.model.ecg12().lowPassHz);
  const grid = createMemo<FrozenGrid>(() => {
    const saved = resampled();
    return saved === undefined
      ? noHistoryGrid()
      : frozenGridOf(saved.window, saved.drawn, gain(), lowPassHz());
  });
  return (
    <g data-testid="ecg12-frozen">
      <For each={grid().cells}>
        {(frozen) => (
          <g data-testid="ecg12-trace" data-lead={frozen.cell.lead}>
            <For each={frozen.runs}>
              {(points) => (
                <polyline
                  points={points}
                  fill="none"
                  stroke={theme().ecg}
                  stroke-width="1"
                  stroke-linejoin="round"
                  shape-rendering="geometricPrecision"
                />
              )}
            </For>
            <NoSignalLine
              cell={frozen.cell}
              palette={props.model.palette()}
              cover={[]}
              dots={frozen.dots}
            />
          </g>
        )}
      </For>
      <Show when={props.model.view().setup.ecg.qrsMarker}>
        <g data-testid="ecg12-qrs-markers">
          <For each={grid().markers}>
            {(x) => (
              <g data-testid="ecg12-qrs-marker">
                <QrsMarkerSymbol
                  x={0}
                  y={ECG12_LEAD_II_CELL.rect.y + ECG12_MARKER_TOP}
                  centreX={Math.floor(x) + 0.5}
                  colour={theme().ecg}
                />
              </g>
            )}
          </For>
        </g>
      </Show>
    </g>
  );
};

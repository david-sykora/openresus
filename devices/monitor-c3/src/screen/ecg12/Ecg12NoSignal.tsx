import { For } from "solid-js";

import { entryOf } from "../../lookup.js";
import { SCREEN_THEME } from "../theme.js";
import { ECG12_BASELINE_Y } from "./ecg12-layout.js";

import type { PaletteName, ScreenPalette } from "../theme.js";
import type { Ecg12Cell } from "./ecg12-layout.js";
import type { ColumnRun } from "./ecg12-overlay.js";
import type { Component } from "solid-js";

/** Props of {@link NoSignalLine}. */
export interface NoSignalLineProps {
  readonly cell: Ecg12Cell;
  readonly palette: PaletteName;
  /** The columns where the solid line of the sweep is covered in the cell colour before the dots are drawn (the preview only). */
  readonly cover: readonly ColumnRun[];
  /** The columns of the dots. */
  readonly dots: readonly ColumnRun[];
}

/**
 * The no-signal line of a cell (C3-L12-019, C3-SCR-033, OQ-847): a 1 px line of 2 px dots and 2 px
 * gaps at the baseline, in `ecg`. On the sweep the dots stand on a cover in the cell colour that
 * hides the solid line the sampler leaves there (it returns 0 where the lead has no signal).
 */
export const NoSignalLine: Component<NoSignalLineProps> = (props) => {
  const theme = (): ScreenPalette => entryOf(SCREEN_THEME, props.palette);
  const top = (): number => props.cell.rect.y + ECG12_BASELINE_Y;
  return (
    <g data-testid="ecg12-no-signal" data-lead={props.cell.lead}>
      <For each={props.cover}>
        {(run) => (
          <rect
            data-testid="ecg12-no-signal-cover"
            x={run.x}
            y={top() - 1}
            width={run.width}
            height={2}
            fill={theme().background}
          />
        )}
      </For>
      <For each={props.dots}>
        {(run) => (
          <rect
            data-testid="ecg12-no-signal-dot"
            x={run.x}
            y={top()}
            width={run.width}
            height={1}
            fill={theme().ecg}
          />
        )}
      </For>
    </g>
  );
};

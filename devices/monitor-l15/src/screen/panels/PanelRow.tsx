import { Show } from "solid-js";

import { PANEL } from "../panel-layout.js";
import { MENU_COLOURS } from "../theme.js";

import type { Component } from "solid-js";

/** Props of {@link PanelRow}. */
export interface PanelRowProps {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Selected rows are white with a black 2 px frame (L15-SCR-051). */
  readonly selected: boolean;
  /** Fill of an unselected row; the body colour when absent. */
  readonly fill?: string | undefined;
}

/** The background of one row: body colour with a 1 px row line, or white with a 2 px frame when selected. */
export const PanelRow: Component<PanelRowProps> = (props) => (
  <Show
    when={props.selected}
    fallback={
      <g data-testid="row">
        <rect
          x={props.x}
          y={props.y}
          width={props.width}
          height={props.height}
          fill={props.fill ?? MENU_COLOURS.body}
        />
        <rect
          x={props.x}
          y={props.y + props.height - PANEL.rowLine}
          width={props.width}
          height={PANEL.rowLine}
          fill={MENU_COLOURS.rowLine}
        />
      </g>
    }
  >
    <rect
      x={props.x + 1}
      y={props.y + 1}
      width={props.width - 2}
      height={props.height - 2}
      fill={MENU_COLOURS.selectedRow}
      stroke={MENU_COLOURS.frame}
      stroke-width={PANEL.frame}
      data-testid="selected-row"
    />
  </Show>
);

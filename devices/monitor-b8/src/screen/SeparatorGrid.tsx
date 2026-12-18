import { For } from "solid-js";

import { separatorsOf } from "./separator-grid.js";
import { SCREEN_THEME } from "./theme.js";

import type { Component } from "solid-js";

/** Props of {@link SeparatorGrid}. */
export interface SeparatorGridProps {
  /** A menu panel is open: the lines under it are not drawn (B8-SCR-009, B8-SCR-052). */
  readonly panelOpen: boolean;
}

/**
 * The grid of single 2 px lines in `windowFrame` that separates the parameter windows and the
 * lower slots (B8-SCR-009, B8-SCR-046, B8-SCR-047). It is drawn under the windows, so the focus
 * outline and the alarm boxes stay on top of it.
 */
export const SeparatorGrid: Component<SeparatorGridProps> = (props) => (
  <g data-testid="separator-grid">
    <For each={separatorsOf(props.panelOpen)}>
      {(segment) => (
        <rect
          data-testid={`separator-${segment.id}`}
          x={segment.box.left}
          y={segment.box.top}
          width={segment.box.width}
          height={segment.box.height}
          fill={SCREEN_THEME.windowFrame}
        />
      )}
    </For>
  </g>
);

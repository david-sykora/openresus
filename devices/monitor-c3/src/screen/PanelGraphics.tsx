import { Match, Show, Switch } from "solid-js";

import { CHARGE_BAR, PIE_CENTRE, PIE_RADIUS, PROGRESS_BAR } from "./therapy-layout.js";

import type { PieDisplay } from "../machine/index.js";
import type { PanelColours } from "./PanelBoxes.js";
import type { Component } from "solid-js";

/** Props of {@link Pie}. */
export interface PieProps {
  readonly pie: PieDisplay;
  readonly colours: PanelColours;
}

/** The point on the circle at a share of the turn, clockwise from 12 o'clock. */
function pointOnPie(share: number): string {
  const angle = 2 * Math.PI * share;
  const x = PIE_CENTRE.x + PIE_RADIUS * Math.sin(angle);
  const y = PIE_CENTRE.y - PIE_RADIUS * Math.cos(angle);
  return `${x.toFixed(2)} ${y.toFixed(2)}`;
}

/** The path of the elapsed sector, clockwise from 12 o'clock (C3-AED-017). */
function sectorPath(fraction: number): string {
  const { x, y } = PIE_CENTRE;
  const large = fraction > 0.5 ? 1 : 0;
  return `M ${String(x)} ${String(y)} L ${String(x)} ${String(y - PIE_RADIUS)} A ${String(PIE_RADIUS)} ${String(PIE_RADIUS)} 0 ${String(large)} 1 ${pointOnPie(fraction)} Z`;
}

/**
 * The pie chart of the CPR interval (C3-MAN-012, C3-AED-017): the outline in the text colour; once
 * the CPR timer has started a radius line at 12 o'clock and the elapsed sector clockwise, a full
 * disc at and beyond the interval. The interior is the panel colour.
 */
export const Pie: Component<PieProps> = (props) => (
  <g data-testid="pie" data-started={String(props.pie.started)}>
    <Switch>
      <Match when={props.pie.started && props.pie.fraction >= 1}>
        <circle
          cx={PIE_CENTRE.x}
          cy={PIE_CENTRE.y}
          r={PIE_RADIUS}
          fill={props.colours.text}
          data-testid="pie-sector"
        />
      </Match>
      <Match when={props.pie.started && props.pie.fraction > 0}>
        <path
          d={sectorPath(props.pie.fraction)}
          fill={props.colours.text}
          data-testid="pie-sector"
        />
      </Match>
    </Switch>
    <circle
      cx={PIE_CENTRE.x}
      cy={PIE_CENTRE.y}
      r={PIE_RADIUS - 0.5}
      fill="none"
      stroke={props.colours.text}
      stroke-width={1}
    />
    <Show when={props.pie.started}>
      <line
        x1={PIE_CENTRE.x}
        y1={PIE_CENTRE.y}
        x2={PIE_CENTRE.x}
        y2={PIE_CENTRE.y - PIE_RADIUS}
        stroke={props.colours.text}
        stroke-width={1}
        data-testid="pie-radius"
      />
    </Show>
  </g>
);

/** Props of {@link ChargeBar}. */
export interface ChargeBarProps {
  readonly fraction: number;
  readonly colours: PanelColours;
}

/** The charge bar: an outlined bar that fills from the bottom in the text colour (C3-AED-016, C3-MAN-011). */
export const ChargeBar: Component<ChargeBarProps> = (props) => {
  const innerHeight = (): number => CHARGE_BAR.height - 2;
  const filled = (): number => Math.round(innerHeight() * props.fraction);
  return (
    <g data-testid="charge-bar" data-filled={filled()}>
      <rect
        x={CHARGE_BAR.x + 0.5}
        y={CHARGE_BAR.y + 0.5}
        width={CHARGE_BAR.width - 1}
        height={CHARGE_BAR.height - 1}
        fill="none"
        stroke={props.colours.text}
        stroke-width={1}
      />
      <Show when={filled() > 0}>
        <rect
          x={CHARGE_BAR.x + 1}
          y={CHARGE_BAR.y + 1 + innerHeight() - filled()}
          width={CHARGE_BAR.width - 2}
          height={filled()}
          fill={props.colours.text}
          data-testid="charge-bar-fill"
        />
      </Show>
    </g>
  );
};

/** Props of {@link ProgressBar}. */
export interface ProgressBarProps {
  /** The filled twelfths, from 0 to 12. */
  readonly steps: number;
  /** The number of steps of the whole bar. */
  readonly of: number;
  readonly colours: PanelColours;
}

/**
 * The analysis progress bar: an outlined bar that fills from the left in twelfths in the text
 * colour, from the start of an analysis to its decision (C3-AED-019).
 */
export const ProgressBar: Component<ProgressBarProps> = (props) => {
  const innerWidth = (): number => PROGRESS_BAR.width - 2;
  const filled = (): number => Math.round((innerWidth() * props.steps) / props.of);
  return (
    <g data-testid="analysis-progress" data-steps={props.steps}>
      <rect
        x={PROGRESS_BAR.x + 0.5}
        y={PROGRESS_BAR.y + 0.5}
        width={PROGRESS_BAR.width - 1}
        height={PROGRESS_BAR.height - 1}
        fill="none"
        stroke={props.colours.text}
        stroke-width={1}
      />
      <Show when={filled() > 0}>
        <rect
          x={PROGRESS_BAR.x + 1}
          y={PROGRESS_BAR.y + 1}
          width={filled()}
          height={PROGRESS_BAR.height - 2}
          fill={props.colours.text}
          data-testid="analysis-progress-fill"
        />
      </Show>
    </g>
  );
};

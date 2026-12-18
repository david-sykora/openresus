import controls from "./Controls.module.css";
import { regionAttributes } from "./regions.js";
import { STEPPER_DOWN_GLYPH, STEPPER_UP_GLYPH, wholeNumberText } from "./screen-texts.js";

import type { RegionName, StageLayout } from "./layout-model.js";
import type { Component } from "solid-js";

/** The regions of one well of the `Pacing` block (the rate well or the current well). */
export interface PacingWellRegions {
  readonly well: RegionName;
  readonly label: RegionName;
  readonly down: RegionName;
  readonly value: RegionName;
  readonly up: RegionName;
}

/** The rate well (G1-STG-026, G1-STG-036). */
export const RATE_WELL: PacingWellRegions = {
  well: "pace.rateWell",
  label: "pace.rateLabel",
  down: "pace.rateDown",
  value: "pace.rateValue",
  up: "pace.rateUp",
};

/** The current well (G1-STG-026, G1-STG-036). */
export const CURRENT_WELL: PacingWellRegions = {
  well: "pace.curWell",
  label: "pace.curLabel",
  down: "pace.curDown",
  value: "pace.curValue",
  up: "pace.curUp",
};

/** Props of {@link PacingWell}. */
export interface PacingWellProps {
  readonly layout: StageLayout;
  readonly regions: PacingWellRegions;
  /** The label of the well. */
  readonly label: string;
  /** The accessible names of the `−` and `+` buttons. */
  readonly downName: string;
  readonly upName: string;
  /** The set value. */
  readonly value: number;
  /** Called with the direction of a pressed stepper button. */
  readonly onStep: (direction: "down" | "up") => void;
}

/**
 * A well of the `Pacing` block: a label, a value and the stepper buttons `−` and `+`. It draws
 * what it is given and reports the presses (UI-41).
 */
export const PacingWell: Component<PacingWellProps> = (props) => {
  return (
    <div
      class={controls["paceWell"]}
      {...regionAttributes(props.layout, props.regions.well, "pace.block")}
    >
      <span
        class={controls["paceLabel"]}
        {...regionAttributes(props.layout, props.regions.label, props.regions.well)}
      >
        {props.label}
      </span>
      <button
        type="button"
        class={controls["paceStep"]}
        aria-label={props.downName}
        {...regionAttributes(props.layout, props.regions.down, props.regions.well)}
        onClick={() => {
          props.onStep("down");
        }}
      >
        {STEPPER_DOWN_GLYPH}
      </button>
      <span
        class={controls["paceValue"]}
        {...regionAttributes(props.layout, props.regions.value, props.regions.well)}
      >
        {wholeNumberText(props.value)}
      </span>
      <button
        type="button"
        class={controls["paceStep"]}
        aria-label={props.upName}
        {...regionAttributes(props.layout, props.regions.up, props.regions.well)}
        onClick={() => {
          props.onStep("up");
        }}
      >
        {STEPPER_UP_GLYPH}
      </button>
    </div>
  );
};

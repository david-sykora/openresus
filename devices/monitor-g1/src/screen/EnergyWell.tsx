import controls from "./Controls.module.css";
import { regionAttributes } from "./regions.js";
import { STEPPER_DOWN_GLYPH, STEPPER_UP_GLYPH, wholeNumberText } from "./screen-texts.js";

import type { ScreenPartProps } from "./screen-props.js";
import type { Component } from "solid-js";

/** Props of {@link EnergyWell}. */
export interface EnergyWellProps extends ScreenPartProps {
  /** The selected energy in joules. */
  readonly energyJ: number;
  /** The stepper buttons are enabled only in the phase `idle` (G1-DEF-002). */
  readonly enabled: boolean;
}

/**
 * The energy well of the `Defibrillation` block (G1-STG-025, G1-STG-035): the label `Energy`, the
 * value `N J` and the stepper buttons `−` and `+` with their accessible names. The buttons are
 * disabled while a charge grows or is held (G1-DEF-002); the machine takes the energy steps.
 */
export const EnergyWell: Component<EnergyWellProps> = (props) => {
  return (
    <div
      class={controls["energyWell"]}
      {...regionAttributes(props.layout, "defi.well", "defi.block")}
    >
      <button
        type="button"
        class={controls["energyStep"]}
        aria-label={props.i18n.t("device.monitorG1.defi.energyDown")}
        disabled={!props.enabled}
        {...regionAttributes(props.layout, "defi.energyDown", "defi.well")}
        onClick={() => {
          props.send({ type: "energy.step", direction: "down" });
        }}
      >
        {STEPPER_DOWN_GLYPH}
      </button>
      <span
        class={controls["energyLabel"]}
        {...regionAttributes(props.layout, "defi.energyLabel", "defi.well")}
      >
        {props.i18n.t("device.monitorG1.defi.energyLabel")}
      </span>
      <span
        class={controls["energyValue"]}
        {...regionAttributes(props.layout, "defi.energyValue", "defi.well")}
      >
        {props.i18n.t("device.monitorG1.defi.energyValue", {
          energy: wholeNumberText(props.energyJ),
        })}
      </span>
      <button
        type="button"
        class={controls["energyStep"]}
        aria-label={props.i18n.t("device.monitorG1.defi.energyUp")}
        disabled={!props.enabled}
        {...regionAttributes(props.layout, "defi.energyUp", "defi.well")}
        onClick={() => {
          props.send({ type: "energy.step", direction: "up" });
        }}
      >
        {STEPPER_UP_GLYPH}
      </button>
    </div>
  );
};

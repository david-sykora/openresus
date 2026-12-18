import { createUniqueId } from "solid-js";

import { defibrillationViewOf } from "../machine/index.js";
import controls from "./Controls.module.css";
import { EnergyWell } from "./EnergyWell.js";
import { regionAttributes } from "./regions.js";
import { chargeButtonText, defibrillationStatusText } from "./screen-texts.js";
import { SyncToggle } from "./SyncToggle.js";

import type { ScreenPartProps } from "./screen-props.js";
import type { Component } from "solid-js";

/**
 * The `Defibrillation` block (G1-STG-025, G1-STG-035): a section landmark with the title, the SYNC
 * toggle, the energy well with its two stepper buttons, `Charge` (`Disarm` while a charge is held) with
 * the charge bar, `SHOCK` and the status line. It renders the phase of the machine and sends the
 * presses (UI-41); the block and every control keep their rectangles in every phase (G1-DEF-016).
 */
export const DefibrillationBlock: Component<ScreenPartProps> = (props) => {
  const titleId = createUniqueId();
  const view = (): ReturnType<typeof defibrillationViewOf> => defibrillationViewOf(props.context);
  const barWidth = (): number =>
    Math.round((props.layout.regions["defi.chargeBar"].width * view().chargePercent) / 100);
  return (
    <section
      class={controls["defiBlock"]}
      aria-labelledby={titleId}
      {...regionAttributes(props.layout, "defi.block")}
    >
      <span
        id={titleId}
        class={controls["defiTitle"]}
        {...regionAttributes(props.layout, "defi.title", "defi.block")}
      >
        {props.i18n.t("device.monitorG1.defi.title")}
      </span>
      <SyncToggle {...props} />
      <EnergyWell {...props} energyJ={view().energyJ} enabled={view().energyEnabled} />
      <button
        type="button"
        class={controls["charge"]}
        disabled={!view().chargeEnabled}
        {...regionAttributes(props.layout, "defi.charge", "defi.block")}
        onClick={() => {
          props.send({ type: "charge.press" });
        }}
      >
        {chargeButtonText(props.i18n, view().chargeKind)}
        <span
          class={controls["chargeBar"]}
          aria-hidden="true"
          style={{ width: `${String(barWidth())}px` }}
        />
      </button>
      <button
        type="button"
        class={controls["shock"]}
        disabled={!view().shockEnabled}
        {...regionAttributes(props.layout, "defi.shock", "defi.block")}
        onClick={() => {
          props.send({ type: "shock.press" });
        }}
      >
        {props.i18n.t("device.monitorG1.defi.shock")}
      </button>
      <span
        class={controls["defiStatus"]}
        {...regionAttributes(props.layout, "defi.status", "defi.block")}
      >
        {defibrillationStatusText(props.i18n, view().status)}
      </span>
    </section>
  );
};

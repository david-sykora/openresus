import { defibrillationViewOf } from "../machine/index.js";
import controls from "./Controls.module.css";
import { regionAttributes } from "./regions.js";

import type { ScreenPartProps } from "./screen-props.js";
import type { Component } from "solid-js";

/**
 * The SYNC toggle (G1-SCR-021): pressed while SYNC is on, `SYNC off` or `SYNC on`. It is enabled
 * in every phase (G1-SYN-002).
 */
export const SyncToggle: Component<ScreenPartProps> = (props) => {
  const on = (): boolean => defibrillationViewOf(props.context).syncOn;
  return (
    <button
      type="button"
      class={controls["sync"]}
      aria-pressed={on()}
      {...regionAttributes(props.layout, "defi.sync", "defi.block")}
      onClick={() => {
        props.send({ type: "sync.toggle" });
      }}
    >
      {on()
        ? props.i18n.t("device.monitorG1.defi.syncOn")
        : props.i18n.t("device.monitorG1.defi.syncOff")}
    </button>
  );
};

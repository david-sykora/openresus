import { Show } from "solid-js";

import type { SessionDevice } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { useServices } from "../../services/services-context.js";
import { deviceTitle } from "../shell/device-title.js";
import { modelNamer } from "./default-monitor-model.js";
import styles from "./monitor-status.module.css";
import { CheckCircleIcon, SpinnerArcIcon, WarningTriangleIcon } from "./setup-icons.js";
import spinner from "./setup-spinner.module.css";

import type { Component } from "solid-js";

/** Props of {@link StatusBlock}. */
export interface StatusBlockProps {
  readonly device: SessionDevice;
}

/**
 * "waiting to connect" with the rotating spinner (SX-57): a quarter-circle arc, one turn a second,
 * still under `prefers-reduced-motion: reduce`. No colour carries the state; the word does. It is a
 * status region.
 */
export const WaitingStatus: Component = () => {
  const { t } = useTranslator();
  return (
    <p class={styles["waiting"]} role="status">
      <SpinnerArcIcon class={spinner["turn"]} size={18} />
      <span>{t("controlPanel.shell.waiting")}</span>
    </p>
  );
};

/**
 * The status block of one device (SX-60): the check circle and "connected", or the warning triangle
 * and "disconnected", and the model with the short device id. What the device shows is said in the
 * scenario section (SX-65, SX-68). A status region in the text colour with a 2 px frame.
 */
export const StatusBlock: Component<StatusBlockProps> = (props) => {
  const translator = useTranslator();
  const { t } = translator;
  const services = useServices();
  return (
    <div
      class={styles["block"]}
      role="status"
      data-state={props.device.connected ? "connected" : "lost"}
    >
      <Show when={props.device.connected} fallback={<WarningTriangleIcon class={styles["icon"]} />}>
        <CheckCircleIcon class={styles["icon"]} />
      </Show>
      <div class={styles["text"]}>
        <span class={styles["word"]}>
          {props.device.connected
            ? t("controlPanel.shell.connected")
            : t("controlPanel.shell.disconnected")}
        </span>
        <span class={styles["name"]}>
          {deviceTitle(props.device, modelNamer(translator, services.devices))}
        </span>
      </div>
    </div>
  );
};

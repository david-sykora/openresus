import { Show, createUniqueId } from "solid-js";

import { useTranslator } from "../../../i18n/translator-context.js";
import { IconButton } from "../../../ui/IconButton.js";
import { SlidersIcon } from "../../../ui/run-icons.js";
import styles from "./sensors.module.css";

import type { SensorControls, SensorDialogName } from "./use-sensor-controls.js";
import type { Component } from "solid-js";

/** Props of {@link AdvancedButton}. */
export interface AdvancedButtonProps {
  readonly sensors: SensorControls;
  /** The dialog the icon opens. */
  readonly dialog: SensorDialogName;
  /** What the settings belong to, "HR": the accessible name is "Advanced: HR" (MX-67). */
  readonly name: string;
}

/**
 * The sliders icon beside the name of a channel or of the pads card (MX-67): the compact
 * `IconButton` (32 x 28 px, a 44 px target) named "Advanced: <name>". While the controls are
 * disabled it is disabled and described by "Available after the device connects", and no dialog
 * opens (MX-68).
 */
export const AdvancedButton: Component<AdvancedButtonProps> = (props) => {
  const { t } = useTranslator();
  const reasonId = createUniqueId();
  return (
    <>
      <IconButton
        size="compact"
        label={t("controlPanel.device.advancedOf", { name: props.name })}
        disabled={props.sensors.disabled()}
        describedBy={props.sensors.disabled() ? reasonId : undefined}
        onClick={() => {
          props.sensors.open(props.dialog);
        }}
      >
        <SlidersIcon size={18} />
      </IconButton>
      <Show when={props.sensors.disabled()}>
        <span id={reasonId} class={styles["reason"]}>
          {t("controlPanel.device.afterConnect")}
        </span>
      </Show>
    </>
  );
};

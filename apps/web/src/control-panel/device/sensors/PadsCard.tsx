import { Show, createEffect, createSignal, untrack } from "solid-js";

import { useTranslator } from "../../../i18n/translator-context.js";
import { SensorSwitch } from "../../../ui/SensorSwitch.js";
import { createPendingToggle } from "../../pending-toggle.js";
import { AdvancedButton } from "./AdvancedButton.js";
import styles from "./sensors.module.css";

import type { SensorControls } from "./use-sensor-controls.js";
import type { Component } from "solid-js";

/** Props of {@link PadsCard}. */
export interface PadsCardProps {
  readonly sensors: SensorControls;
}

/**
 * The pads card beside the channels (MX-66): the switch "attached" / "not attached" that sends
 * `setAttachment pads` with an optimistic state, the title "Pads" and the sliders icon
 * that opens "Defibrillation pads". The card is absent while no monitor of the session can shock or
 * pace (NT-04). While the controls are disabled the switch is described by the reason (MX-68).
 */
export const PadsCard: Component<PadsCardProps> = (props) => {
  const { t } = useTranslator();
  const [inFlight, setInFlight] = createSignal(false);
  const toggle = untrack(() =>
    createPendingToggle({
      clock: props.sensors.client.clock,
      snapshotSeq: () => props.sensors.client.snapshot()?.seq ?? 0,
      send: async (wanted) => {
        setInFlight(true);
        try {
          return await props.sensors.setAttachment("pads", wanted);
        } finally {
          setInFlight(false);
        }
      },
      // The command already reported the refusal to the desk, which tells the assistive technology.
      onRefusal: () => undefined,
    }),
  );
  createEffect(() => {
    toggle.onSnapshotSeq(props.sensors.client.snapshot()?.seq ?? 0);
  });
  const attached = (): boolean => props.sensors.attachments()?.pads === true;
  const shown = (): boolean => toggle.wanted() ?? attached();
  const stateWord = (): string =>
    t(shown() ? "controlPanel.device.padsAttached" : "controlPanel.device.padsDetached");
  return (
    <Show when={props.sensors.padsShown()}>
      <div class={styles["pads"]} role="group" aria-label={t("controlPanel.device.pads")}>
        <SensorSwitch
          label={stateWord()}
          checked={shown()}
          pending={inFlight()}
          disabled={props.sensors.disabled()}
          stateText={
            props.sensors.disabled()
              ? t("controlPanel.device.afterConnect")
              : t("controlPanel.device.padsState", { state: stateWord() })
          }
          onChange={() => {
            toggle.press(attached());
          }}
        />
        <div class={styles["padsRow"]}>
          <span class={styles["padsTitle"]}>{t("controlPanel.device.pads")}</span>
          <AdvancedButton
            sensors={props.sensors}
            dialog="pads"
            name={t("controlPanel.device.padsDialog.title")}
          />
        </div>
      </div>
    </Show>
  );
};

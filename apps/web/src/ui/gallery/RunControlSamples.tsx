import { createSignal, untrack } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../Button.js";
import { IconButton } from "../IconButton.js";
import { SlidersIcon } from "../run-icons.js";
import { SensorSwitch } from "../SensorSwitch.js";
import styles from "./Gallery.module.css";

import type { Component } from "solid-js";

/** Props of {@link LiveSensor}. */
interface LiveSensorProps {
  readonly label: string;
  readonly initial: boolean;
}

/** A sensor switch that the sample can operate. */
const LiveSensor: Component<LiveSensorProps> = (props) => {
  const { t } = useTranslator();
  const [on, setOn] = createSignal(untrack(() => props.initial));
  return (
    <SensorSwitch
      label={props.label}
      checked={on()}
      stateText={
        on()
          ? t("controlPanel.ui.gallery.run.sensorStateOn")
          : t("controlPanel.ui.gallery.run.sensorStateOff")
      }
      onChange={setOn}
    />
  );
};

/** The sensor switches on, off, pending, disabled, with a long label and the placeholder (MX-03). */
export const RunSensorSamples: Component = () => {
  const { t } = useTranslator();
  const ignore = (): void => {
    // Pending and disabled samples are pictures of a state: nothing can change them.
  };
  return (
    <div class={styles["paperBlock"]}>
      <h3 class={styles["subheading"]}>{t("controlPanel.ui.gallery.run.runSensors")}</h3>
      <div class={styles["sensorRow"]}>
        <LiveSensor label={t("controlPanel.ui.gallery.run.sensorEcg")} initial={true} />
        <LiveSensor label={t("controlPanel.ui.gallery.run.sensorTemperature")} initial={false} />
        <SensorSwitch
          label={t("controlPanel.ui.gallery.run.sensorSpo2")}
          checked={true}
          pending
          stateText={t("controlPanel.ui.gallery.run.sensorStatePending")}
          onChange={ignore}
        />
        <SensorSwitch
          label={t("controlPanel.ui.gallery.run.sensorCuff")}
          checked={false}
          disabled
          stateText={t("controlPanel.ui.gallery.run.sensorStateDisabled")}
          onChange={ignore}
        />
        <LiveSensor label={t("controlPanel.ui.gallery.run.sensorLong")} initial={true} />
        <SensorSwitch variant="placeholder" label={t("controlPanel.ui.gallery.run.sensorNone")} />
      </div>
    </div>
  );
};

/** The chips: plain, with a dot and a chevron, attention, mono and a cut label (MX-04). */
export const RunChipSamples: Component = () => {
  const { t } = useTranslator();
  return (
    <div class={styles["paperBlock"]}>
      <h3 class={styles["subheading"]}>{t("controlPanel.ui.gallery.run.runChips")}</h3>
      <div class={styles["chipRow"]}>
        <Button variant="chip" label={t("controlPanel.ui.gallery.run.chipPlain")} />
        <Button
          variant="chip"
          tone="neutral"
          label={t("controlPanel.ui.gallery.run.chipNeutral")}
        />
        <Button variant="chip" tone="ok" chevron label={t("controlPanel.ui.gallery.run.chipOk")} />
        <Button
          variant="chip"
          attention
          chevron
          label={t("controlPanel.ui.gallery.run.chipAttention")}
        />
        <Button variant="chip" mono label={t("controlPanel.ui.gallery.run.chipMono")} />
        <div class={styles["chipBox"]}>
          <Button
            variant="chip"
            tone="ok"
            chevron
            label={t("controlPanel.ui.gallery.run.chipLong")}
          />
        </div>
      </div>
    </div>
  );
};

/** The compact icon button with the sliders icon beside a channel name (MX-07). */
export const RunCompactSamples: Component = () => {
  const { t } = useTranslator();
  const ignore = (): void => {
    // The sample only shows the button.
  };
  return (
    <div class={styles["paperBlock"]}>
      <h3 class={styles["subheading"]}>{t("controlPanel.ui.gallery.run.runCompact")}</h3>
      <div class={styles["chipRow"]}>
        <IconButton
          size="compact"
          label={t("controlPanel.ui.gallery.run.compactLabel")}
          onClick={ignore}
        >
          <SlidersIcon size={18} />
        </IconButton>
      </div>
    </div>
  );
};

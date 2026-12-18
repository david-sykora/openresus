import { For, Show } from "solid-js";

import { useTranslator } from "../../../i18n/translator-context.js";
import { classNames } from "../../../ui/class-names.js";
import { isPacerStopped, pacerModeWord } from "./pacer-mode.js";
import styles from "./pacing.module.css";

import type { CaptureState, PacingRow } from "./pacing-readout.js";
import type { Component } from "solid-js";

/** Props of {@link PacingReadout} (PS-01). */
export interface PacingReadoutProps {
  /** The devices whose pacer is on. */
  readonly rows: readonly PacingRow[];
  readonly capture: CaptureState;
}

/** Props of one readout row. */
interface ReadoutRowProps {
  readonly row: PacingRow;
}

const ReadoutRow: Component<ReadoutRowProps> = (props) => {
  const { t } = useTranslator();
  const mode = (): string => pacerModeWord(t, props.row.pacer);
  return (
    <li
      class={classNames([styles["readoutRow"], props.row.connected ? undefined : styles["muted"]])}
    >
      <span>
        {t("controlPanel.patient.pacing.readout", {
          device: props.row.name,
          mode: mode(),
          rate: props.row.pacer.rateBpm,
          current: props.row.pacer.currentMa,
        })}
      </span>
      <Show when={props.row.pacer.paused}>
        <span class={styles["badge"]}>
          {isPacerStopped(props.row.pacer)
            ? t("controlPanel.patient.pacing.stopped")
            : t("controlPanel.patient.pacing.paused")}
        </span>
      </Show>
      <Show when={!props.row.connected}>
        <span>{t("controlPanel.shell.disconnected")}</span>
      </Show>
    </li>
  );
};

function captureText(t: ReturnType<typeof useTranslator>["t"], capture: CaptureState): string {
  switch (capture) {
    case "mechanical":
      return t("controlPanel.patient.pacing.captureMechanical");
    case "electrical":
      return t("controlPanel.patient.pacing.captureElectrical");
    case "none":
      return t("controlPanel.patient.pacing.captureNone");
    default: {
      const unexpected: never = capture;
      return unexpected;
    }
  }
}

/**
 * One line per pacing device and the capture line of the patient. The capture line is a polite live
 * region; its accent colour marks the captured states only (PS-01).
 */
export const PacingReadout: Component<PacingReadoutProps> = (props) => {
  const { t } = useTranslator();
  return (
    <>
      <Show
        when={props.rows.length > 0}
        fallback={<p class={styles["nobody"]}>{t("controlPanel.patient.pacing.nobody")}</p>}
      >
        <ul class={styles["readout"]}>
          <For each={props.rows}>{(row) => <ReadoutRow row={row} />}</For>
        </ul>
      </Show>
      <p
        class={classNames([
          styles["capture"],
          props.capture === "none" ? undefined : styles["captured"],
        ])}
        role="status"
        aria-live="polite"
      >
        {captureText(t, props.capture)}
      </p>
    </>
  );
};

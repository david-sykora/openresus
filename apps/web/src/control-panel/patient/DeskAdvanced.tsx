import { Show, createUniqueId } from "solid-js";

import type { Flags, PresetSummary } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import styles from "./desk-advanced.module.css";
import { DeskCheckbox } from "./DeskCheckbox.js";
import { TrendButtons } from "./TrendButtons.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { ChangeTimeMs } from "./change-time.js";
import type { ArtefactFlag } from "./patient-commands.js";
import type { Component, JSX } from "solid-js";

/** Props of {@link DeskAdvanced}. */
export interface DeskAdvancedProps {
  readonly client: InstructorSessionClient;
  readonly presets: readonly PresetSummary[];
  readonly flags: Flags | undefined;
  readonly changeTime: ChangeTimeMs;
  /** The panel is joined. */
  readonly enabled: boolean;
  /** A patient command is in flight. */
  readonly busy: boolean;
  /** SpO2 and the pressure are measured without a pulse (VO-03). */
  readonly forced: boolean;
  readonly onApplyPreset: (presetId: string, transitionMs: ChangeTimeMs) => void;
  /** Sends `setFlags` for one artefact; resolves to whether the session accepted it. */
  readonly onSetArtefact: (flag: ArtefactFlag, value: boolean) => Promise<boolean>;
  /** Gives a forced measurement back to the automatic rule. */
  readonly onForceMeasurable: (forced: boolean) => void;
  readonly onRefusal: () => void;
}

/** Props of {@link Row}. */
interface RowProps {
  readonly title: string;
  readonly children: JSX.Element;
}

/** One row of the panel: its title and its controls. */
const Row: Component<RowProps> = (props) => {
  const titleId = createUniqueId();
  return (
    <section class={styles["row"]} aria-labelledby={titleId}>
      <h3 id={titleId} class={styles["title"]}>
        {props.title}
      </h3>
      <div class={styles["controls"]}>{props.children}</div>
    </section>
  );
};

/** The two artefacts of the patient (DV-06): motion and electrical noise. */
const Artefacts: Component<DeskAdvancedProps> = (props) => {
  const { t } = useTranslator();
  return (
    <Row title={t("controlPanel.patient.artefacts")}>
      <DeskCheckbox
        label={t("controlPanel.patient.motion")}
        confirmed={props.flags?.motion === true}
        disabled={!props.enabled}
        client={props.client}
        send={(value) => props.onSetArtefact("motion", value)}
        onRefusal={props.onRefusal}
      />
      <DeskCheckbox
        label={t("controlPanel.patient.ecgNoise")}
        confirmed={props.flags?.ecgNoise === true}
        disabled={!props.enabled}
        client={props.client}
        send={(value) => props.onSetArtefact("ecgNoise", value)}
        onRefusal={props.onRefusal}
      />
    </Row>
  );
};

/**
 * The panel under the header of the desk that "Advanced" opens (MX-45): "Shock" with "▼ Deepen
 * shock" and "▲ Ease shock" (the presets `worsening` and `improving` with the change time),
 * "Artefacts" with the checkboxes "Patient motion" and "Electrical noise" (DV-06) and, while the
 * measurement of SpO2 and the pressure is forced, "Measurement" with "forced", its line and "Back
 * to automatic" (VO-03). Every control is disabled while the panel is not joined (MX-49).
 */
export const DeskAdvanced: Component<DeskAdvancedProps> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={styles["panel"]}>
      <Row title={t("controlPanel.patient.shock")}>
        <TrendButtons
          presets={props.presets}
          changeTime={props.changeTime}
          disabled={!props.enabled}
          busy={props.busy}
          onApply={props.onApplyPreset}
        />
      </Row>
      <Artefacts {...props} />
      <Show when={props.forced}>
        <Row title={t("controlPanel.patient.measurement")}>
          <span class={styles["chip"]}>{t("controlPanel.patient.forced")}</span>
          <span class={styles["line"]}>{t("controlPanel.patient.forcedLine")}</span>
          <Button
            variant="outline"
            label={t("controlPanel.patient.forceOff")}
            disabled={!props.enabled}
            busy={props.busy}
            onClick={() => {
              props.onForceMeasurable(false);
            }}
          />
        </Row>
      </Show>
    </div>
  );
};

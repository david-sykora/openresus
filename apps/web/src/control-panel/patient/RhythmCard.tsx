import { Show, createUniqueId } from "solid-js";

import type { Hemodynamics, RhythmSummary } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { rhythmName } from "../shell/message-keys.js";
import styles from "./rhythm-card.module.css";
import { StabilityControl } from "./StabilityControl.js";

import type { StabilityKind } from "./patient-commands.js";
import type { Component, JSX } from "solid-js";

/** Props of {@link RhythmCard} (MX-29). */
export interface RhythmCardProps {
  /** The rhythm of the patient; `undefined` until the first snapshot or while the catalogue is unknown. */
  readonly rhythm: RhythmSummary | undefined;
  /** `snapshot.hemodynamics`; `null` selects nothing (RP-05). */
  readonly hemodynamics: Hemodynamics | null;
  readonly disabled: boolean;
  readonly busy: boolean;
  readonly onSetStability: (kind: StabilityKind) => void;
  /** What sits at the end of the name row: the button "Change" below 700 px. */
  readonly action?: JSX.Element;
  /** What sits at the end of the state row, or alone at the bottom of the card without one: "Advanced" below 700 px. */
  readonly footer?: JSX.Element;
}

/** Props of the row with the state control. */
interface StateRowProps {
  readonly value: Hemodynamics | null;
  readonly disabled: boolean;
  readonly busy: boolean;
  readonly onSet: (kind: StabilityKind) => void;
  readonly footer?: JSX.Element | undefined;
}

/** "State" with Stable / Unstable; the control carries its own accessible name. */
const StateRow: Component<StateRowProps> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={styles["state"]}>
      <span class={styles["stateCaption"]} aria-hidden="true">
        {t("controlPanel.patient.stateCaption")}
      </span>
      <StabilityControl
        value={props.value}
        disabled={props.disabled}
        busy={props.busy}
        onSet={props.onSet}
      />
      <Show when={props.footer}>
        <span class={styles["stateFooter"]}>{props.footer}</span>
      </Show>
    </div>
  );
};

/** Props of the pulse line. */
interface PulseProps {
  readonly perfusing: boolean;
}

/** "Patient has a pulse" in the ok colour or "No pulse" in the danger colour; the words carry it (UI-32). */
const Pulse: Component<PulseProps> = (props) => {
  const { t } = useTranslator();
  return (
    <p class={props.perfusing ? styles["pulseOk"] : styles["pulseNo"]}>
      {props.perfusing ? t("controlPanel.patient.hasPulse") : t("controlPanel.patient.noPulse")}
    </p>
  );
};

/**
 * "Patient rhythm": the label, the rhythm name bold and large (it wraps, never cut), whether the
 * patient has a pulse and, for a perfusing rhythm, "State" with Stable / Unstable (selection, bound
 * to `snapshot.hemodynamics`, RP-05). While the rhythm is unknown only the name placeholder shows
 * (MX-29).
 */
export const RhythmCard: Component<RhythmCardProps> = (props) => {
  const { t } = useTranslator();
  const labelId = createUniqueId();
  const name = (): string => {
    const summary = props.rhythm;
    return summary === undefined
      ? t("controlPanel.patient.dash")
      : (rhythmName(t, summary.labelKey) ?? summary.id);
  };
  return (
    <section class={styles["card"]} aria-labelledby={labelId}>
      <div class={styles["head"]}>
        <div class={styles["identity"]}>
          <p id={labelId} class={styles["label"]}>
            {t("controlPanel.patient.rhythmCard")}
          </p>
          <p class={styles["name"]}>{name()}</p>
        </div>
        <Show when={props.action}>{props.action}</Show>
      </div>
      <Show when={props.rhythm}>
        {(rhythm) => (
          <>
            <Pulse perfusing={rhythm().category === "perfusing"} />
            <Show when={rhythm().category === "perfusing"}>
              <StateRow
                value={props.hemodynamics}
                disabled={props.disabled}
                busy={props.busy}
                onSet={props.onSetStability}
                footer={props.footer}
              />
            </Show>
          </>
        )}
      </Show>
      <Show when={props.footer !== undefined && props.rhythm?.category !== "perfusing"}>
        <div class={styles["footer"]}>{props.footer}</div>
      </Show>
    </section>
  );
};

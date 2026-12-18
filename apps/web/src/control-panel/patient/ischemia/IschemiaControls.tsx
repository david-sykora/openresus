import { Show } from "solid-js";

import { EcgPathologyPresetSchema, EcgPathologyStageSchema } from "@openresus/protocol";
import type { EcgPathology, EcgPathologyValue } from "@openresus/protocol";

import { useTranslator } from "../../../i18n/translator-context.js";
import { Stepper } from "../../../ui/Stepper.js";
import { patternGroups, stLabel, stValueText, stageGroups } from "./ischemia-labels.js";
import { stControlOf, valueOfChosenPreset, valueOfStage } from "./ischemia-model.js";
import styles from "./ischemia.module.css";
import { IschemiaSelect } from "./IschemiaSelect.js";

import type { IschemiaSt } from "./use-ischemia-st.js";
import type { Component } from "solid-js";

/** Id of the hint under the controls, for `aria-describedby`. */
const HINT_ID = "ischemia-card-hint";

/** Props of {@link IschemiaControls} (IC-02..IC-04, IC-06, IC-07). */
export interface IschemiaControlsProps {
  /** The pathology of the snapshot; `undefined` before the first snapshot. */
  readonly pathology: EcgPathology | undefined;
  /** The current rhythm does not show the pathology (IC-06). */
  readonly hidden: boolean;
  /** The panel is not joined, or there is no snapshot yet. */
  readonly disabled: boolean;
  /** A `setEcgPathology` is in flight. */
  readonly busy: boolean;
  /** The ST value of the stepper. */
  readonly st: IschemiaSt;
  /** Sends `setEcgPathology` for a choice of a select. */
  readonly onSet: (value: EcgPathologyValue) => void;
}

/** The pathology the selects show before the first snapshot. */
const NONE: EcgPathologyValue = { preset: "none", stMm: null, stage: null };

/** Props of {@link StepperField}. */
interface StepperFieldProps {
  readonly preset: EcgPathology["preset"];
  readonly disabled: boolean;
  readonly describedBy: string | undefined;
  readonly st: IschemiaSt;
}

/** The ST value of a preset that has one (IC-03). */
const StepperField: Component<StepperFieldProps> = (props) => {
  const translator = useTranslator();
  return (
    <Show when={stControlOf(props.preset)}>
      {(control) => (
        <Show when={props.st.shown()}>
          {(value) => {
            const label = (): string =>
              stLabel(translator.t, control().range.direction, control().lead);
            return (
              <div class={styles["field"]}>
                <span class={styles["label"]} aria-hidden="true">
                  {label()}
                </span>
                <Stepper
                  label={label()}
                  value={value()}
                  min={control().range.minMm}
                  max={control().range.maxMm}
                  step={control().range.stepMm}
                  format={(mm) => stValueText(translator, mm)}
                  disabled={props.disabled}
                  describedBy={props.describedBy}
                  onChange={props.st.change}
                />
              </div>
            );
          }}
        </Show>
      )}
    </Show>
  );
};

/**
 * The controls of the expanded card: "Pattern", the ST value of presets that have one, "Stage" for
 * STEMI presets and the hint for a rhythm that does not show the pathology.
 */
export const IschemiaControls: Component<IschemiaControlsProps> = (props) => {
  const { t } = useTranslator();
  const current = (): EcgPathologyValue => props.pathology ?? NONE;
  const describedBy = (): string | undefined => (props.hidden ? HINT_ID : undefined);
  const stage = (): EcgPathologyValue["stage"] => current().stage;
  return (
    <>
      <IschemiaSelect
        id="ischemia-pattern"
        label={t("controlPanel.patient.ischemia.pattern")}
        value={current().preset}
        groups={patternGroups(t)}
        disabled={props.disabled}
        busy={props.busy}
        describedBy={describedBy()}
        onPick={(chosen) => {
          const preset = EcgPathologyPresetSchema.safeParse(chosen);
          if (preset.success) {
            props.onSet(valueOfChosenPreset(preset.data, current()));
          }
        }}
      />
      <StepperField
        preset={current().preset}
        disabled={props.disabled}
        describedBy={describedBy()}
        st={props.st}
      />
      <Show when={stage()}>
        {(shown) => (
          <IschemiaSelect
            id="ischemia-stage"
            label={t("controlPanel.patient.ischemia.stageLabel")}
            value={shown()}
            groups={stageGroups(t)}
            disabled={props.disabled}
            busy={props.busy}
            describedBy={describedBy()}
            onPick={(chosen) => {
              const picked = EcgPathologyStageSchema.safeParse(chosen);
              if (picked.success) {
                props.onSet(valueOfStage(current(), picked.data));
              }
            }}
          />
        )}
      </Show>
      <Show when={props.hidden}>
        <p id={HINT_ID} class={styles["hint"]}>
          {t("controlPanel.patient.ischemia.notShown")}
        </p>
      </Show>
    </>
  );
};

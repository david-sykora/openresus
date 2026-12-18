import { For, Show } from "solid-js";

import type { PacingResponse } from "@openresus/protocol";

import { useTranslator } from "../../../i18n/translator-context.js";
import { Button } from "../../../ui/Button.js";
import { Stepper } from "../../../ui/Stepper.js";
import { ToggleButton } from "../../../ui/ToggleButton.js";
import { DIASTOLIC_BOUNDS, SPO2_BOUNDS, SYSTOLIC_BOUNDS } from "../vital-math.js";
import { THRESHOLD_BOUNDS, THRESHOLD_STEP_MA } from "./pacing-form.js";
import styles from "./pacing.module.css";

import type { VitalBounds } from "../vital-math.js";
import type { PacedVitalKey } from "./pacing-form.js";
import type { PacingFormState } from "./use-pacing-form.js";
import type { Component } from "solid-js";

/** Props of {@link PacingControls} (PS-02). */
export interface PacingControlsProps {
  readonly state: PacingFormState;
  /** The panel is joined. */
  readonly enabled: boolean;
  /** The rhythm of the patient can capture mechanically; otherwise the switch is off and locked. */
  readonly mechanicalPossible: boolean;
}

/** Props of {@link ControlRow}. */
interface ControlRowProps {
  readonly label: string;
  readonly unit: string;
  readonly value: number;
  readonly bounds: VitalBounds;
  readonly disabled: boolean;
  readonly onChange: (value: number) => void;
}

const ControlRow: Component<ControlRowProps> = (props) => (
  <div class={styles["row"]}>
    <span class={styles["rowLabel"]}>
      {props.label} <span class={styles["unit"]}>{props.unit}</span>
    </span>
    <Stepper
      label={props.label}
      value={props.value}
      min={props.bounds.min}
      max={props.bounds.max}
      step={props.bounds.step}
      disabled={props.disabled}
      onChange={props.onChange}
    />
  </div>
);

/** The thresholds' grid and bounds, as the same shape the vital steppers use. */
const THRESHOLD: VitalBounds = { ...THRESHOLD_BOUNDS, step: THRESHOLD_STEP_MA };

interface PacedVitalSpec {
  readonly key: PacedVitalKey;
  readonly bounds: VitalBounds;
}

const PACED_VITALS: readonly PacedVitalSpec[] = [
  { key: "systolic", bounds: SYSTOLIC_BOUNDS },
  { key: "diastolic", bounds: DIASTOLIC_BOUNDS },
  { key: "spo2", bounds: SPO2_BOUNDS },
];

/** Props of {@link PacedVitalRows}. */
interface PacedVitalRowsProps {
  readonly form: PacingResponse;
  readonly state: PacingFormState;
  readonly disabled: boolean;
}

const PacedVitalRows: Component<PacedVitalRowsProps> = (props) => {
  const { t } = useTranslator();
  const label = (key: PacedVitalKey): string => {
    switch (key) {
      case "systolic":
        return t("controlPanel.patient.pacing.systolic");
      case "diastolic":
        return t("controlPanel.patient.pacing.diastolic");
      case "spo2":
        return t("controlPanel.patient.pacing.spo2");
      default: {
        const unexpected: never = key;
        return unexpected;
      }
    }
  };
  const unit = (key: PacedVitalKey): string =>
    key === "spo2"
      ? t("controlPanel.patient.pacing.spo2Unit")
      : t("controlPanel.patient.pacing.systolicUnit");
  return (
    <div
      class={styles["values"]}
      role="group"
      aria-label={t("controlPanel.patient.pacing.pacedVitals")}
    >
      <p class={styles["subheading"]} aria-hidden="true">
        {t("controlPanel.patient.pacing.pacedVitals")}
      </p>
      <For each={PACED_VITALS}>
        {(spec) => (
          <ControlRow
            label={label(spec.key)}
            unit={unit(spec.key)}
            value={props.form.pacedVitals[spec.key]}
            bounds={spec.bounds}
            disabled={props.disabled}
            onChange={(value) => {
              props.state.setPacedVital(spec.key, value);
            }}
          />
        )}
      </For>
    </div>
  );
};

/** The id of the line that says why mechanical capture cannot be switched. */
const NO_MECHANICAL_ID = "pacing-no-mechanical";

/** Props of {@link MechanicalRow}. */
interface MechanicalRowProps {
  readonly pressed: boolean;
  /** The rhythm of the patient can capture mechanically. */
  readonly possible: boolean;
  readonly disabled: boolean;
  readonly onChange: (pressed: boolean) => void;
}

/** The switch "Mechanical capture", with the line that says why it is locked (PM-03). */
const MechanicalRow: Component<MechanicalRowProps> = (props) => {
  const { t } = useTranslator();
  return (
    <>
      <div class={styles["row"]}>
        <ToggleButton
          label={t("controlPanel.patient.pacing.mechanical")}
          pressed={props.pressed}
          disabled={props.disabled || !props.possible}
          describedBy={props.possible ? undefined : NO_MECHANICAL_ID}
          onChange={props.onChange}
        />
      </div>
      <Show when={!props.possible}>
        <p id={NO_MECHANICAL_ID} class={styles["nobody"]}>
          {t("controlPanel.patient.pacing.mechanicalNever")}
        </p>
      </Show>
    </>
  );
};

/**
 * The capture threshold, mechanical capture and the paced vitals (shown while mechanical capture is
 * on), with "Cancel" and "Apply". "Apply" is the only primary action (PS-02, UI-26). In a rhythm
 * that never captures mechanically the switch is locked off and a line says why (PM-03).
 */
export const PacingControls: Component<PacingControlsProps> = (props) => {
  const { t } = useTranslator();
  const locked = (): boolean => !props.enabled || props.state.sending();
  const mechanical = (form: PacingResponse): boolean =>
    props.mechanicalPossible && form.mechanicalCapture;
  return (
    <Show when={props.state.form()}>
      {(form) => (
        <div class={styles["controls"]}>
          <ControlRow
            label={t("controlPanel.patient.pacing.threshold")}
            unit={t("controlPanel.patient.pacing.thresholdUnit")}
            value={form().captureThresholdMa}
            bounds={THRESHOLD}
            disabled={locked()}
            onChange={props.state.setThreshold}
          />
          <MechanicalRow
            pressed={mechanical(form())}
            possible={props.mechanicalPossible}
            disabled={locked()}
            onChange={props.state.setMechanical}
          />
          <Show when={mechanical(form())}>
            <PacedVitalRows form={form()} state={props.state} disabled={locked()} />
          </Show>
          <Show when={props.state.refusal()}>
            {(text) => (
              <p class={styles["error"]} role="status" aria-live="polite">
                {text()}
              </p>
            )}
          </Show>
          <div class={styles["actions"]}>
            <Button
              label={t("controlPanel.patient.pacing.cancel")}
              variant="secondary"
              disabled={!props.enabled || !props.state.dirty()}
              onClick={props.state.cancel}
            />
            <Button
              label={t("controlPanel.patient.pacing.apply")}
              variant="primary"
              disabled={!props.enabled || !props.state.dirty()}
              busy={props.state.sending()}
              onClick={props.state.apply}
            />
          </div>
        </div>
      )}
    </Show>
  );
};

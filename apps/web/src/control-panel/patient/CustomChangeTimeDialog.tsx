import { Show, createSignal, untrack } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { Dialog } from "../../ui/Dialog.js";
import { Stepper } from "../../ui/Stepper.js";
import {
  CHANGE_TIME_STEP_MS,
  MAX_CHANGE_TIME_MS,
  changeTimeFrom,
  changeTimeMinutes,
  changeTimeSeconds,
} from "./change-time.js";
import styles from "./patient.module.css";

import type { ChangeTimeMs } from "./change-time.js";
import type { Component, JSX } from "solid-js";

/** Props of {@link CustomChangeTimeDialog}. */
export interface CustomChangeTimeDialogProps {
  readonly open: boolean;
  /** The change time in force; the dialog starts with it. */
  readonly value: ChangeTimeMs;
  /** Called with the chosen change time after "OK". */
  readonly onConfirm: (value: ChangeTimeMs) => void;
  /** Called by "Cancel", ×, Escape and after "OK". */
  readonly onClose: () => void;
}

const SECONDS_PER_STEP = CHANGE_TIME_STEP_MS / 1000;
const MAX_MINUTES = MAX_CHANGE_TIME_MS / 60_000;

/** Props of {@link UnitField}. */
interface UnitFieldProps {
  readonly unit: string;
  readonly children: JSX.Element;
}

/** A stepper with its unit above it; the stepper carries the accessible name. */
const UnitField: Component<UnitFieldProps> = (props) => {
  return (
    <div class={styles["customField"]}>
      <span class={styles["customUnit"]} aria-hidden="true">
        {props.unit}
      </span>
      {props.children}
    </div>
  );
};

/** The two steppers and the buttons; created when the dialog opens, so it starts fresh. */
const CustomChangeTimeForm: Component<CustomChangeTimeDialogProps> = (props) => {
  const { t } = useTranslator();
  // The form starts with the value in force when it opens; later changes of it are not followed.
  const start = untrack(() => props.value);
  const [minutes, setMinutes] = createSignal(changeTimeMinutes(start));
  const [seconds, setSeconds] = createSignal(changeTimeSeconds(start));
  const chosen = (): ChangeTimeMs | undefined => changeTimeFrom(minutes(), seconds());
  return (
    <div class={styles["customChange"]}>
      <div class={styles["customChangeRow"]}>
        <UnitField unit={t("controlPanel.patient.changeCustomUnitMinutes")}>
          <Stepper
            label={t("controlPanel.patient.changeCustomUnitMinutes")}
            value={minutes()}
            min={0}
            max={MAX_MINUTES}
            onChange={(value) => {
              setMinutes(value);
              if (value === MAX_MINUTES) {
                setSeconds(0);
              }
            }}
          />
        </UnitField>
        <UnitField unit={t("controlPanel.patient.changeCustomUnitSeconds")}>
          <Stepper
            label={t("controlPanel.patient.changeCustomUnitSeconds")}
            value={seconds()}
            min={0}
            max={minutes() === MAX_MINUTES ? 0 : 60 - SECONDS_PER_STEP}
            step={SECONDS_PER_STEP}
            onChange={setSeconds}
          />
        </UnitField>
      </div>
      <div class={styles["customChangeActions"]}>
        <Button
          variant="secondary"
          label={t("controlPanel.patient.changeCustomCancel")}
          onClick={() => {
            props.onClose();
          }}
        />
        <Button
          variant="primary"
          label={t("controlPanel.patient.changeCustomOk")}
          disabled={chosen() === undefined}
          onClick={() => {
            const value = chosen();
            if (value !== undefined) {
              props.onConfirm(value);
              props.onClose();
            }
          }}
        />
      </div>
    </div>
  );
};

/**
 * "Custom change duration": minutes (0-60) and seconds (0-55 in steps of 5) for the duration of a
 * change; "OK" is off while the value is not valid and "Cancel" keeps the previous choice (MD-05).
 */
export const CustomChangeTimeDialog: Component<CustomChangeTimeDialogProps> = (props) => {
  const { t } = useTranslator();
  return (
    <Dialog
      open={props.open}
      presentation="adaptive"
      title={t("controlPanel.patient.changeCustomTitle")}
      titleId="patient-custom-change-title"
      closeLabel={t("controlPanel.shell.close")}
      onClose={props.onClose}
    >
      <Show when={props.open}>
        <CustomChangeTimeForm {...props} />
      </Show>
    </Dialog>
  );
};

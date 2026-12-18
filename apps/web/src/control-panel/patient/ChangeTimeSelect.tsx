import { createSignal } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Select } from "../../ui/Select.js";
import {
  CURRENT_CUSTOM_VALUE,
  CUSTOM_CHANGE_TIME_VALUE,
  changeTimeOptions,
  selectedChangeTimeValue,
} from "./change-time-options.js";
import { isChangeTimeMs, parseChangeTimeMs } from "./change-time.js";
import { CustomChangeTimeDialog } from "./CustomChangeTimeDialog.js";
import styles from "./desk.module.css";

import type { ChangeTimeMs } from "./change-time.js";
import type { Component } from "solid-js";

/** Props of {@link ChangeTimeSelect}. */
export interface ChangeTimeSelectProps {
  readonly changeTime: ChangeTimeMs;
  /** The panel is not joined or a command is in flight. */
  readonly disabled: boolean;
  readonly onChangeTime: (value: ChangeTimeMs) => void;
}

/**
 * "Change over": the change time as a select "Immediate / 30 s / 1 min / 2 min / Custom…" (MX-39,
 * MD-05). "Custom…" opens the dialog for any duration; the custom time in force shows as "3:30 ✎".
 * Choosing "Custom…" leaves the shown choice as it was until the dialog confirms a time.
 */
export const ChangeTimeSelect: Component<ChangeTimeSelectProps> = (props) => {
  const { t } = useTranslator();
  const [customOpen, setCustomOpen] = createSignal(false);
  const [resync, setResync] = createSignal(0);
  return (
    <>
      <span class={styles["changeTime"]}>
        <span class={styles["changeTimeLabel"]} aria-hidden="true">
          {t("controlPanel.patient.changeTime")}
        </span>
        <Select
          id="patient-change-time"
          label={t("controlPanel.patient.changeTime")}
          labelHidden
          value={selectedChangeTimeValue(props.changeTime)}
          options={changeTimeOptions(t, props.changeTime)}
          disabled={props.disabled}
          resync={resync()}
          onChange={(value) => {
            if (value === CUSTOM_CHANGE_TIME_VALUE) {
              setCustomOpen(true);
              setResync(resync() + 1);
            } else if (value !== CURRENT_CUSTOM_VALUE && isChangeTimeMs(value)) {
              props.onChangeTime(parseChangeTimeMs(value));
            }
          }}
        />
      </span>
      <CustomChangeTimeDialog
        open={customOpen()}
        value={props.changeTime}
        onConfirm={(value) => {
          props.onChangeTime(value);
        }}
        onClose={() => {
          setCustomOpen(false);
        }}
      />
    </>
  );
};

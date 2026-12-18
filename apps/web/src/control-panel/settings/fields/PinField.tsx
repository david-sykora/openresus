import { classNames } from "../../../ui/class-names.js";
import styles from "./fields.module.css";

import type { FieldControlInput } from "./field-control-input.js";
import type { Component } from "solid-js";

/**
 * A passcode: the digits are shown as dots, the keyboard is numeric and the browser is told not to
 * remember the value. The value is never logged. A recording blocks the field (AR-05).
 */
export const PinField: Component<FieldControlInput> = (props) => {
  return (
    <input
      id={props.id}
      type="password"
      inputmode="numeric"
      autocomplete="off"
      data-analytics-block=""
      class={classNames([styles["textInput"], styles["pin"]])}
      aria-label={props.label}
      aria-describedby={props.describedBy}
      aria-invalid={props.invalid}
      disabled={props.disabled}
      value={typeof props.value === "string" ? props.value : ""}
      onInput={(event) => {
        props.onChange(event.currentTarget.value);
      }}
    />
  );
};

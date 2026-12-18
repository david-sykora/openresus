import styles from "./fields.module.css";

import type { FieldControlInput } from "./field-control-input.js";
import type { Component } from "solid-js";

/**
 * A free text field. An empty text is `null` for a field that accepts `null`
 * (for example the default site), and the empty string otherwise. A recording masks the text (AR-05).
 */
export const TextField: Component<FieldControlInput> = (props) => {
  return (
    <input
      id={props.id}
      type="text"
      class={styles["textInput"]}
      data-analytics-mask=""
      aria-label={props.label}
      aria-describedby={props.describedBy}
      aria-invalid={props.invalid}
      disabled={props.disabled}
      value={typeof props.value === "string" ? props.value : ""}
      onInput={(event) => {
        const text = event.currentTarget.value;
        props.onChange(text === "" && props.nullable ? null : text);
      }}
    />
  );
};

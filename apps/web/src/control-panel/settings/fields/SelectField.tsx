import { Select } from "../../../ui/Select.js";
import { choiceOptions, choiceText, choiceValueOf } from "./choice-options.js";

import type { FieldControlInput } from "./field-control-input.js";
import type { Component } from "solid-js";

/** A field with a longer closed list: a select. */
export const SelectField: Component<FieldControlInput> = (props) => {
  return (
    <Select
      id={props.id}
      label={props.label}
      labelHidden
      value={choiceText(props.value)}
      options={choiceOptions(props.choices)}
      disabled={props.disabled}
      invalid={props.invalid}
      describedBy={props.describedBy}
      onChange={(text) => {
        const chosen = choiceValueOf(props.choices, text);
        if (chosen !== undefined) {
          props.onChange(chosen);
        }
      }}
    />
  );
};

import { SegmentedControl } from "../../../ui/SegmentedControl.js";
import { choiceOptions, choiceText, choiceValueOf } from "./choice-options.js";

import type { FieldControlInput } from "./field-control-input.js";
import type { Component } from "solid-js";

/** A field with a short closed list: a segmented control. */
export const SegmentedField: Component<FieldControlInput> = (props) => {
  return (
    <SegmentedControl
      label={props.label}
      labelHidden
      value={choiceText(props.value)}
      options={choiceOptions(props.choices)}
      disabled={props.disabled}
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

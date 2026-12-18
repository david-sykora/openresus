import { Show, createEffect, createSignal, untrack } from "solid-js";

import { useTranslator } from "../../../i18n/translator-context.js";
import { Button } from "../../../ui/Button.js";
import { Stepper } from "../../../ui/Stepper.js";
import { decimalsOfStep } from "../field-schema.js";
import styles from "./fields.module.css";

import type { FieldControlInput } from "./field-control-input.js";
import type { Component } from "solid-js";

/** The value a number field holds when it is switched off (CC-10). */
const OFF_VALUE = "off";

/**
 * A number field: a stepper bounded by the schema's range and step. A field with a decimal step
 * shows the digits of its step (`36.0`) and moves by that step. A field whose schema also accepts
 * `off` has a switch beside the stepper (CC-10): switching it on keeps the stepper disabled and
 * writes `off`; switching it off writes the number the field had before.
 */
export const NumberField: Component<FieldControlInput> = (props) => {
  const { t } = useTranslator();
  const [lastNumber, setLastNumber] = createSignal(untrack(() => props.bounds.min));
  createEffect(() => {
    if (typeof props.value === "number") {
      setLastNumber(props.value);
    }
  });
  const off = (): boolean => props.value === OFF_VALUE;
  const decimals = (): number => decimalsOfStep(props.bounds.step);
  return (
    <div class={styles["row"]}>
      <Stepper
        label={props.label}
        value={typeof props.value === "number" ? props.value : lastNumber()}
        min={props.bounds.min}
        max={props.bounds.max}
        step={props.bounds.step}
        disabled={props.disabled || off()}
        describedBy={props.describedBy}
        format={(value) => (decimals() === 0 ? String(value) : value.toFixed(decimals()))}
        onChange={(value) => {
          // The stepper adds the step to a floating point number; the field keeps its own digits.
          props.onChange(decimals() === 0 ? value : Number(value.toFixed(decimals())));
        }}
      />
      <Show when={props.acceptsOff}>
        <Button
          label={t("controlPanel.settings.numberOff")}
          accessibleName={`${props.label}: ${t("controlPanel.settings.numberOff")}`}
          variant="secondary"
          pressed={off()}
          disabled={props.disabled}
          invalid={props.invalid}
          onClick={() => {
            props.onChange(off() ? lastNumber() : OFF_VALUE);
          }}
        />
      </Show>
    </div>
  );
};

import { useTranslator } from "../../../i18n/translator-context.js";
import { Button } from "../../../ui/Button.js";

import type { FieldControlInput } from "./field-control-input.js";
import type { Component } from "solid-js";

/** A boolean field: one button that shows its state as a word and in `aria-pressed`. */
export const ToggleField: Component<FieldControlInput> = (props) => {
  const { t } = useTranslator();
  const on = (): boolean => props.value === true;
  const word = (): string =>
    on() ? t("controlPanel.ui.toggle.on") : t("controlPanel.ui.toggle.off");
  return (
    <Button
      id={props.id}
      label={word()}
      accessibleName={`${props.label} ${word()}`}
      variant="secondary"
      pressed={on()}
      disabled={props.disabled}
      invalid={props.invalid}
      describedBy={props.describedBy}
      onClick={() => {
        props.onChange(!on());
      }}
    />
  );
};

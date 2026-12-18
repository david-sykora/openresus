import { useTranslator } from "../i18n/translator-context.js";
import { Button } from "./Button.js";

import type { Component } from "solid-js";

/** Props of {@link ToggleButton}. */
export interface ToggleButtonProps {
  /** Name of the setting, for example "Mains". The state word is added. */
  readonly label: string;
  /** Whether the toggle is on. */
  readonly pressed: boolean;
  /** Called with the next state. */
  readonly onChange: (pressed: boolean) => void;
  /** Greyed and not activatable. */
  readonly disabled?: boolean;
  /** Id of the element that describes the toggle, for example a hint. */
  readonly describedBy?: string | undefined;
}

/**
 * A toggle that shows its state as a word (ON, OFF) as well as `aria-pressed`.
 */
export const ToggleButton: Component<ToggleButtonProps> = (props) => {
  const { t } = useTranslator();
  const text = (): string => {
    const word = props.pressed ? t("controlPanel.ui.toggle.on") : t("controlPanel.ui.toggle.off");
    return `${props.label} ${word}`;
  };
  return (
    <Button
      label={text()}
      variant="secondary"
      pressed={props.pressed}
      disabled={props.disabled === true}
      describedBy={props.describedBy}
      onClick={() => {
        props.onChange(!props.pressed);
      }}
    />
  );
};

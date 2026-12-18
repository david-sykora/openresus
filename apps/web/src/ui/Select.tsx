import { For, Show, createEffect } from "solid-js";

import { classNames } from "./class-names.js";
import { ChevronDownIcon, GlobeIcon } from "./paper-icons.js";
import styles from "./Select.module.css";

import type { Component } from "solid-js";

/** One choice of a {@link Select}. */
export interface SelectOption {
  /** Value reported to `onChange`. */
  readonly value: string;
  /** Visible label. */
  readonly label: string;
}

/** How a {@link Select} looks: `globe` is the language select of the paper header (LK-05). */
export type SelectVariant = "default" | "globe";

/** Props of {@link Select}. */
export interface SelectProps {
  /** Id of the control, so the label is associated with it. */
  readonly id: string;
  /** Visible label. It is also the accessible name. */
  readonly label: string;
  /** The selected value. */
  readonly value: string;
  /** Choices, in order. */
  readonly options: readonly SelectOption[];
  /** Called with the newly selected value. */
  readonly onChange: (value: string) => void;
  /** Greyed. The choice cannot be changed. */
  readonly disabled?: boolean;
  /** Draws the error border and sets `aria-invalid`. */
  readonly invalid?: boolean;
  /** Hides the label visually; it stays the accessible name. For a compact header control. */
  readonly labelHidden?: boolean;
  /** Takes the full width of its container. */
  readonly block?: boolean;
  /**
   * `globe`: transparent, no border, 44 px high, a globe icon at the left and a chevron at the right
   * (both hidden from assistive technology), sized by its longest option. It is meant to be used
   * with `labelHidden`. The default is the ordinary select.
   */
  readonly variant?: SelectVariant;
  /** Id of the element that describes the select, for example a hint. */
  readonly describedBy?: string | undefined;
  /**
   * Counts up when the shown choice must be applied to the native select again although `value`
   * did not change, for example after a change that was refused.
   */
  readonly resync?: number;
}

/**
 * A native select. The chosen option is its text, and the error state is a word
 * on the border colour.
 */
export const Select: Component<SelectProps> = (props) => {
  let select: HTMLSelectElement | undefined;
  // The option list is replaced when the choices change. A browser then keeps
  // the first option, so the chosen value is applied again after that paint
  // (als-training must stick when profiles arrive after the default).
  createEffect(() => {
    const next = props.value;
    // Read options so Solid tracks list replacement; the browser resets to the
    // first option when <option> nodes are replaced, so re-apply `value` after
    // that paint (als-training must stick when profiles arrive later).
    const optionCount = props.options.length;
    const revision = props.resync ?? 0;
    if (select !== undefined && optionCount >= 0 && revision >= 0) {
      select.value = next;
    }
  });
  return (
    <div class={classNames([styles["field"], props.block === true ? styles["block"] : undefined])}>
      <label
        class={props.labelHidden === true ? styles["hiddenLabel"] : styles["label"]}
        for={props.id}
      >
        {props.label}
      </label>
      <span class={props.variant === "globe" ? styles["globeBox"] : styles["plainBox"]}>
        <Show when={props.variant === "globe"}>
          <GlobeIcon size={18} class={styles["globeIcon"]} />
        </Show>
        <select
          ref={(element) => {
            select = element;
          }}
          id={props.id}
          class={classNames([
            styles["control"],
            props.variant === "globe" ? styles["globe"] : undefined,
            props.invalid === true ? styles["invalid"] : undefined,
          ])}
          value={props.value}
          disabled={props.disabled === true}
          aria-invalid={props.invalid === true}
          aria-describedby={props.describedBy}
          onChange={(event) => {
            props.onChange(event.currentTarget.value);
          }}
        >
          <For each={props.options}>
            {(option) => <option value={option.value}>{option.label}</option>}
          </For>
        </select>
        <Show when={props.variant === "globe"}>
          <ChevronDownIcon size={16} class={styles["chevronIcon"]} />
        </Show>
      </span>
    </div>
  );
};

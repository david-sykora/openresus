import { Show } from "solid-js";

import { classNames } from "./class-names.js";
import { SearchIcon } from "./paper-icons.js";
import styles from "./TextField.module.css";

import type { Component } from "solid-js";

/** How a {@link TextField} draws its text. */
export type TextFieldVariant = "text" | "mono" | "code" | "search";

/** Props of {@link TextField}. */
export interface TextFieldProps {
  /** Id of the control, so the label is associated with it. */
  readonly id: string;
  /** Visible label. It is also the accessible name. */
  readonly label: string;
  /** The text of the field. */
  readonly value: string;
  /**
   * `text` is the ordinary field; `mono` is the field of a code: bold monospace text at the title
   * size with 0.3 em letter spacing and `--control-lg` height. `code` is the paper field of a
   * training code (LK-03): a 2 px `--color-field-border`, `--color-paper` surface, 1.625 rem bold
   * monospace capitals with 0.18 em letter spacing, `--control-lg` high; `invalid` thickens the
   * border to 3 px in `--color-error` without moving the text. The case of the value is never changed
   * by CSS. The `code` field also asks the keyboard for no autocorrection, a text layout and a "go" key
   * (LL-06). `search` is the paper search field (SX-34): a box with a 2 px `--color-field-border`
   * on `--color-paper`, a magnifier before the text, `--control-lg` high, the ink ring around the box
   * while the text has the focus; it shows `placeholder` and asks the keyboard for a search key.
   */
  readonly variant: TextFieldVariant;
  /** Called with the new text on every input. */
  readonly onInput: (value: string) => void;
  /** Called when Enter is pressed in the field. */
  readonly onSubmit?: () => void;
  /** Hides the label visually; it stays the accessible name. */
  readonly labelHidden?: boolean;
  /** Draws the error border and sets `aria-invalid`. */
  readonly invalid?: boolean;
  /** Greyed. The text cannot be changed. */
  readonly disabled?: boolean;
  /** Asks a touch keyboard for capitals (a session code). */
  readonly capitals?: boolean;
  /** Id of the element that describes the field, for example an error message. */
  readonly describedBy?: string | undefined;
  /** The hint shown while the field is empty; the `search` field only. It never replaces the label. */
  readonly placeholder?: string | undefined;
  /**
   * Marks the input with `data-analytics-mask`, so that a session recording leaves out what is typed
   * (AR-05). Set it for a field that holds a session code or free text.
   */
  readonly analyticsMask?: boolean;
}

/** The label is invisible when asked for; above a code field it is the paper label. */
function labelClass(hidden: boolean, variant: TextFieldVariant): string | undefined {
  if (hidden) {
    return styles["hiddenLabel"];
  }
  return variant === "code" || variant === "search" ? styles["codeLabel"] : styles["label"];
}

/** The input of the field; the `search` variant puts it into a box with a magnifier. */
const FieldInput: Component<TextFieldProps> = (props) => {
  return (
    <input
      id={props.id}
      class={classNames([
        props.variant === "search" ? styles["searchInput"] : styles["control"],
        props.variant === "mono" ? styles["mono"] : undefined,
        props.variant === "code" ? styles["code"] : undefined,
        props.invalid === true ? styles["invalid"] : undefined,
      ])}
      value={props.value}
      disabled={props.disabled === true}
      placeholder={props.placeholder}
      data-analytics-mask={props.analyticsMask === true ? "" : undefined}
      autocomplete="off"
      autocapitalize={props.capitals === true ? "characters" : undefined}
      autocorrect={props.variant === "code" ? "off" : undefined}
      enterkeyhint={enterKeyHint(props.variant)}
      inputmode={inputMode(props.variant)}
      spellcheck={false}
      aria-invalid={props.invalid === true}
      aria-describedby={props.describedBy}
      onInput={(event) => {
        props.onInput(event.currentTarget.value);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" && props.onSubmit !== undefined) {
          event.preventDefault();
          props.onSubmit();
        }
      }}
    />
  );
};

/** The key the touch keyboard offers instead of "return": "go" for a code, "search" for a search field. */
function enterKeyHint(variant: TextFieldVariant): "go" | "search" | undefined {
  switch (variant) {
    case "code":
      return "go";
    case "search":
      return "search";
    case "text":
    case "mono":
      return undefined;
    default: {
      const unexpected: never = variant;
      return unexpected;
    }
  }
}

/** The keyboard layout of the touch keyboard: plain text for a code, a search layout for a search field. */
function inputMode(variant: TextFieldVariant): "text" | "search" | undefined {
  switch (variant) {
    case "code":
      return "text";
    case "search":
      return "search";
    case "text":
    case "mono":
      return undefined;
    default: {
      const unexpected: never = variant;
      return unexpected;
    }
  }
}

/**
 * A single-line text field in the look of the design system: `--color-bg` surface, hairline,
 * `--radius-sm`, a label in `--font-size-label` above it. It takes the width of its column,
 * and in a row it takes the width the other items leave.
 */
export const TextField: Component<TextFieldProps> = (props) => {
  return (
    <div class={styles["field"]}>
      <label class={labelClass(props.labelHidden === true, props.variant)} for={props.id}>
        {props.label}
      </label>
      <Show when={props.variant === "search"} fallback={<FieldInput {...props} />}>
        <div class={styles["searchBox"]}>
          <SearchIcon class={styles["searchIcon"]} />
          <FieldInput {...props} />
        </div>
      </Show>
    </div>
  );
};

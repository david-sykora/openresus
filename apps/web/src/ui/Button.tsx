import { Show } from "solid-js";

import styles from "./Button.module.css";
import { classNames } from "./class-names.js";
import { ChevronDownIcon, SpinnerIcon } from "./paper-icons.js";

import type { Component, JSX } from "solid-js";

/** Visual weight of a {@link Button}. */
export type ButtonVariant =
  "primary" | "accent" | "secondary" | "quiet" | "danger" | "raised" | "ink" | "outline" | "chip";

/** The colour of the leading dot of a `chip` button: a state that is also in its label (UI-32). */
export type ChipTone = "ok" | "neutral" | "danger";

/** A static sample of a state the gallery shows without a pointer. */
export type ButtonSample = "focus" | "pressed";

/** Props of {@link Button}. */
export interface ButtonProps {
  /** Visible label. It is also the accessible name. */
  readonly label: string;
  /** Optional id, used when another component anchors to this button. */
  readonly id?: string;
  /**
   * Visual weight. Primary and accent targets are 56 px; every other target is at least 44 px.
   * Accent is the single main action of the landing and setup pages, in the accent colours.
   * Ink is the paper button (LK-02): the text colour as the surface, 56 px high, no border; a busy
   * one shows a spinner before its label. Outline is the paper secondary button (SX-18): a 2 px
   * border in the text colour on the page, 44 px high, for an action beside an ink one. Chip is
   * the pill of the run-screen header (MX-04): at least 44 px high, an optional leading dot (`tone`),
   * the label cut with an ellipsis and an optional trailing `chevron`; `attention` and `mono` are
   * for it too.
   */
  readonly variant: ButtonVariant;
  /** Greyed and not activatable. */
  readonly disabled?: boolean;
  /** A request is in flight. The button is disabled and exposes `aria-busy`. */
  readonly busy?: boolean;
  /**
   * Whether a busy `ink` button shows its spinner. With `false` it only disables and exposes
   * `aria-busy`, so its size and label stay as they are (LL-07). The default is `true`.
   */
  readonly spinner?: boolean;
  /** Draws the label in bold. */
  readonly emphasis?: boolean;
  /** Full width with a dashed border, for an add action. */
  readonly dashed?: boolean;
  /** Takes the full width of its container. */
  readonly block?: boolean;
  /** At least 64 px tall with the label at the title size, for the main action of a screen. */
  readonly large?: boolean;
  /**
   * A secondary control inside a dense card: 36 px tall, with a 44 px hit area made by a pseudo
   * element. Only for `secondary`, `quiet` and `danger`.
   */
  readonly compact?: boolean;
  /** Accessible name when it should say more than the visible label. */
  readonly accessibleName?: string;
  /** Id of the element that describes the button, for example why it is disabled. */
  readonly describedBy?: string | undefined;
  /** Draws the error border and sets `aria-invalid`. */
  readonly invalid?: boolean;
  /** Sets `aria-pressed` when the button toggles. Omit it for a normal button. */
  readonly pressed?: boolean;
  /** Paints the focus ring or the pressed colours without a real interaction (the gallery). */
  readonly sample?: ButtonSample;
  /** `chip` only: the colour of the leading dot. Without it the chip has no dot. */
  readonly tone?: ChipTone;
  /** `chip` only: a trailing chevron, for a chip that opens a panel. */
  readonly chevron?: boolean;
  /** `chip` only: a 2 px danger border and a danger dot (a monitor that was lost). */
  readonly attention?: boolean;
  /** `chip` only: the label in the monospaced face with letter spacing, for the training code (UI-33). */
  readonly mono?: boolean;
  /** An icon before the label (decoration, hidden from assistive technology); `outline` only (SX-58). */
  readonly leadingIcon?: JSX.Element;
  /** An icon after the label (decoration, hidden from assistive technology); `outline` only (SX-60). */
  readonly trailingIcon?: JSX.Element;
  /** `aria-expanded`, when the button opens or closes a region; `outline` only (SX-60). */
  readonly expanded?: boolean;
  /** `aria-controls`: the id of the region the button opens or closes. */
  readonly controls?: string;
  /** 48 px high instead of 44 px; `outline` only (SX-60). */
  readonly tall?: boolean;
  /** Called on activation. */
  readonly onClick?: () => void;
}

function variantClass(variant: ButtonVariant): string | undefined {
  switch (variant) {
    case "primary":
      return styles["primary"];
    case "accent":
      return styles["accent"];
    case "secondary":
      return styles["secondary"];
    case "quiet":
      return styles["quiet"];
    case "danger":
      return styles["danger"];
    case "ink":
      return styles["ink"];
    case "outline":
      return styles["outline"];
    case "chip":
      return styles["chip"];
    case "raised":
      return undefined;
    default: {
      const unexpected: never = variant;
      return unexpected;
    }
  }
}

/** The class of an option that is switched on by its prop. */
function flagClass(on: boolean | undefined, className: string | undefined): string | undefined {
  return on === true ? className : undefined;
}

function sampleClass(sample: ButtonSample | undefined): string | undefined {
  switch (sample) {
    case "focus":
      return styles["focusSample"];
    case "pressed":
      return styles["pressedSample"];
    case undefined:
      return undefined;
    default: {
      const unexpected: never = sample;
      return unexpected;
    }
  }
}

/**
 * A labelled button. Primary actions are 56 px tall, bold, in the selected
 * colours; every button is at least 44 px, shows a focus ring, and keeps its
 * meaning in text.
 */
export const Button: Component<ButtonProps> = (props) => {
  const onClick = (): void => {
    props.onClick?.();
  };
  return (
    <button
      type="button"
      id={props.id}
      class={classNames([
        styles["button"],
        variantClass(props.variant),
        sampleClass(props.sample),
        flagClass(props.emphasis, styles["emphasis"]),
        flagClass(props.dashed, styles["dashed"]),
        flagClass(props.block, styles["block"]),
        flagClass(props.large, styles["large"]),
        flagClass(props.compact, styles["compact"]),
        flagClass(props.tall, styles["tall"]),
      ])}
      data-attention={props.attention === true ? "" : undefined}
      data-mono={props.mono === true ? "" : undefined}
      disabled={props.disabled === true || props.busy === true}
      aria-busy={props.busy === true ? true : undefined}
      aria-label={props.accessibleName}
      aria-describedby={props.describedBy}
      aria-pressed={props.pressed}
      aria-expanded={props.expanded}
      aria-controls={props.controls}
      aria-invalid={props.invalid}
      onClick={onClick}
    >
      <Show when={props.busy === true && props.variant === "ink" && props.spinner !== false}>
        <SpinnerIcon class={styles["spinner"]} />
      </Show>
      <Show when={props.leadingIcon}>
        {(icon) => (
          <span class={styles["icon"]} aria-hidden="true">
            {icon()}
          </span>
        )}
      </Show>
      <Show when={props.variant === "chip"} fallback={props.label}>
        <Show when={props.attention === true ? "danger" : props.tone}>
          {(tone) => <span aria-hidden="true" data-tone={tone()} />}
        </Show>
        <span>{props.label}</span>
        <Show when={props.chevron === true}>
          <ChevronDownIcon size={16} />
        </Show>
      </Show>
      <Show when={props.trailingIcon}>
        {(icon) => (
          <span class={styles["icon"]} aria-hidden="true">
            {icon()}
          </span>
        )}
      </Show>
    </button>
  );
};

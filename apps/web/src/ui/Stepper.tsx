import { Show, createSignal, onMount } from "solid-js";

import { useTranslator } from "../i18n/translator-context.js";
import { parseStepperEntry } from "./roving-index.js";
import styles from "./Stepper.module.css";

import type { Component } from "solid-js";

/** Props of {@link Stepper}. */
export interface StepperProps {
  /** Accessible name of the value. */
  readonly label: string;
  /** Current number; a whole number unless `step` has a fraction. */
  readonly value: number;
  /** Smallest accepted value. The minus button disables on it. */
  readonly min: number;
  /** Largest accepted value. The plus button disables on it. */
  readonly max: number;
  /** How far the buttons and arrow keys move the value, and the grid of a typed entry. Defaults to 1. */
  readonly step?: number;
  /** Called with the next value. */
  readonly onChange: (value: number) => void;
  /** Greyed. Nothing can be changed. */
  readonly disabled?: boolean;
  /** Id of the element that describes the stepper, for example a hint. */
  readonly describedBy?: string | undefined;
  /**
   * Text of the value in the value button and in its accessible name, for example a number with a
   * decimal and a unit. Defaults to `String(value)`. The typed entry still takes whole numbers.
   */
  readonly format?: (value: number) => string;
}

/** Props of the value button, which opens the typed entry. */
interface ValueButtonProps extends StepperProps {
  /** Opens the entry with the current value. */
  readonly onEdit: () => void;
}

/** Props of the typed entry that replaces the value button. */
interface EntryProps {
  readonly draft: string;
  /** The keyboard a touch screen offers: digits, or digits with a decimal separator. */
  readonly inputMode: "numeric" | "decimal";
  readonly onDraft: (value: string) => void;
  readonly onCommit: () => void;
  readonly onCancel: () => void;
}

function step(props: StepperProps, direction: number): void {
  const next = props.value + direction * (props.step ?? 1);
  if (next >= props.min && next <= props.max) {
    props.onChange(next);
  }
}

function onGroupKey(props: StepperProps, event: KeyboardEvent): void {
  if (props.disabled === true || event.target instanceof HTMLInputElement) {
    return;
  }
  if (event.key === "ArrowUp" || event.key === "ArrowRight") {
    event.preventDefault();
    step(props, 1);
  } else if (event.key === "ArrowDown" || event.key === "ArrowLeft") {
    event.preventDefault();
    step(props, -1);
  }
}

function commitEntry(props: StepperProps, text: string): void {
  const step = props.step ?? 1;
  const parsed = parseStepperEntry(text, props.min, props.max, step);
  // A whole step is checked by the remainder of whole numbers; a fractional one was placed on its
  // grid by the parser.
  if (parsed !== undefined && (!Number.isInteger(step) || (parsed - props.min) % step === 0)) {
    props.onChange(parsed);
  }
}

/**
 * The typed entry: it takes the focus with its text selected when it opens, so a typed number
 * replaces the value, and it commits on Enter and when it loses the focus, for example to "OK" of
 * the dialog around it, once: the blur after Enter or Escape finds the entry closed. Escape cancels
 * it.
 */
const Entry: Component<EntryProps> = (props) => {
  const { t } = useTranslator();
  let field: HTMLInputElement | undefined;
  onMount(() => {
    field?.focus();
    field?.select();
  });
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === "Enter") {
      props.onCommit();
    } else if (event.key === "Escape") {
      // Cancels the entry only; a dialog around the stepper stays open.
      event.preventDefault();
      props.onCancel();
    }
  };
  return (
    <input
      ref={(element) => {
        field = element;
      }}
      class={styles["entry"]}
      aria-label={t("controlPanel.ui.stepper.entry")}
      inputMode={props.inputMode}
      value={props.draft}
      onInput={(event) => {
        props.onDraft(event.currentTarget.value);
      }}
      onKeyDown={onKeyDown}
      onBlur={() => {
        props.onCommit();
      }}
    />
  );
};

const ValueButton: Component<ValueButtonProps> = (props) => {
  const { t } = useTranslator();
  const text = (): string => props.format?.(props.value) ?? String(props.value);
  return (
    <button
      type="button"
      class={styles["control"]}
      disabled={props.disabled}
      aria-label={t("controlPanel.ui.stepper.value", { value: text() })}
      onClick={() => {
        props.onEdit();
      }}
    >
      {text()}
    </button>
  );
};

/** Props of one end of a {@link Stepper}. */
interface EndButtonProps {
  /** Accessible name. */
  readonly label: string;
  /** Visible glyph. */
  readonly glyph: string;
  /** Greyed. */
  readonly disabled: boolean;
  /** Steps when the button is pressed. */
  readonly onStep: () => void;
}

const EndButton: Component<EndButtonProps> = (props) => {
  return (
    <button
      type="button"
      class={styles["control"]}
      disabled={props.disabled}
      aria-label={props.label}
      onClick={() => {
        props.onStep();
      }}
    >
      {props.glyph}
    </button>
  );
};

/**
 * Minus, the value and plus. Arrow keys step; the value button opens a typed entry, which commits
 * on Enter and when it loses the focus.
 */
export const Stepper: Component<StepperProps> = (props) => {
  const { t } = useTranslator();
  const [editing, setEditing] = createSignal(false);
  const [draft, setDraft] = createSignal("");
  return (
    <div
      class={styles["group"]}
      role="group"
      aria-label={props.label}
      aria-describedby={props.describedBy}
      onKeyDown={(event) => {
        onGroupKey(props, event);
      }}
    >
      <EndButton
        label={t("controlPanel.ui.stepper.decrease")}
        glyph={t("controlPanel.ui.stepper.minus")}
        disabled={props.disabled === true || props.value <= props.min}
        onStep={() => {
          step(props, -1);
        }}
      />
      <Show
        when={editing()}
        fallback={
          <ValueButton
            {...props}
            onEdit={() => {
              setDraft(String(props.value));
              setEditing(true);
            }}
          />
        }
      >
        <Entry
          draft={draft()}
          inputMode={Number.isInteger(props.step ?? 1) ? "numeric" : "decimal"}
          onDraft={setDraft}
          onCommit={() => {
            if (editing()) {
              commitEntry(props, draft());
              setEditing(false);
            }
          }}
          onCancel={() => {
            setEditing(false);
          }}
        />
      </Show>
      <EndButton
        label={t("controlPanel.ui.stepper.increase")}
        glyph={t("controlPanel.ui.stepper.plus")}
        disabled={props.disabled === true || props.value >= props.max}
        onStep={() => {
          step(props, 1);
        }}
      />
    </div>
  );
};

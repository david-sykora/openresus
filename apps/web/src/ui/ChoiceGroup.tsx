import { Index, Show, createUniqueId } from "solid-js";

import styles from "./ChoiceGroup.module.css";
import { classNames } from "./class-names.js";
import { CheckIcon } from "./paper-icons.js";
import { itemAt, nextRovingIndex } from "./roving-index.js";

import type { Component } from "solid-js";

/** How many equal columns a {@link ChoiceGroup} has. */
export type ChoiceColumns = 1 | 2 | 3 | 4 | 5;

/**
 * The height of the options. `regular` follows the width (48 px on a phone, 44 px from `--split`);
 * `comfortable` is 48 px and `tall` 52 px at every width (SX-61, SX-65).
 */
export type ChoiceHeight = "regular" | "comfortable" | "tall";

/** One choice of a {@link ChoiceGroup}. */
export interface ChoiceOption {
  /** Value reported to `onChange` and `onIntent`. */
  readonly value: string;
  /** Visible label. It is also the accessible name. */
  readonly label: string;
  /**
   * A second, muted line under the label (SX-34). It is part of the option's name for assistive
   * technology; an option that has one is drawn as a row (see `rows`).
   */
  readonly description?: string | undefined;
  /** Greyed, skipped by the arrow keys and never chosen. */
  readonly disabled?: boolean;
  /** Id of the element that describes the option, for example why it is disabled. */
  readonly describedBy?: string | undefined;
}

/** Props of {@link ChoiceGroup}. */
export interface ChoiceGroupProps {
  /** Name of the group. It is shown above the options unless `labelHidden` is set. */
  readonly label: string;
  /** Hides the label visually; it stays the accessible name. */
  readonly labelHidden?: boolean | undefined;
  /** The choices, in order. */
  readonly options: readonly ChoiceOption[];
  /** The chosen value. */
  readonly value: string;
  /** Called with the newly chosen value. */
  readonly onChange: (value: string) => void;
  /**
   * Called with the value of an option when the pointer enters it or it receives the focus, once
   * per option, before anything is chosen. A page that loads something for the chosen option uses
   * it to start early. It changes nothing else.
   */
  readonly onIntent?: ((value: string) => void) | undefined;
  /** Columns of the grid below `--split`. */
  readonly columns: ChoiceColumns;
  /** Columns of the grid from `--split`. */
  readonly columnsSplit: ChoiceColumns;
  /**
   * Columns of the grid from `--wide`; without it the grid of `--split` stays. A group of long labels
   * uses it to stay 2 x 2 until each of four options is wide enough for its check icon and its label.
   */
  readonly columnsWide?: ChoiceColumns | undefined;
  /**
   * Compact options: 6 px of side padding and a 4 px gap between the check icon and the label, so a
   * label such as a model name fits one option of a four-column grid.
   */
  readonly compact?: boolean | undefined;
  /**
   * A dense label: the caption size (12 px) instead of 15 px, so a model name stays on one line in an
   * option about 100 px wide (one of five columns, or one of three on a phone). Meant for `compact`.
   */
  readonly dense?: boolean | undefined;
  /**
   * Full-width rows (SX-34): the label and the muted `description` stand left-aligned beside the check
   * icon and the option is at least 68 px high. A one-option group of this kind is a single row.
   */
  readonly rows?: boolean | undefined;
  /** The height of the options at every width; `regular` when absent. */
  readonly height?: ChoiceHeight | undefined;
  /**
   * One row with the label on the left and the options on the right (SX-78): the label is regular
   * weight and wraps, the options keep a fixed width (160 px, 200 px from `--split`), a gap of 6 px, a
   * height of 44 px at every width and no check icon, so a short label such as "mmHg" fits one option.
   * The chosen option is still filled and bold. Meant for two options.
   */
  readonly inline?: boolean | undefined;
  /**
   * A muted note after the label, for example the measurement in brackets (`(capnometry)`). It is
   * part of the accessible name of the group.
   */
  readonly labelNote?: string | undefined;
  /**
   * Text for assistive technology only, added to the chosen option ("Selected"), for a group whose
   * only option reads as a state of the page.
   */
  readonly selectedText?: string | undefined;
}

/** The class of the grid below `--split`. */
function columnClass(columns: ChoiceColumns): string | undefined {
  switch (columns) {
    case 1:
      return styles["columns1"];
    case 2:
      return styles["columns2"];
    case 3:
      return styles["columns3"];
    case 4:
      return styles["columns4"];
    case 5:
      return styles["columns5"];
    default: {
      const unexpected: never = columns;
      return unexpected;
    }
  }
}

/** The class of the grid from `--split`. */
function splitClass(columns: ChoiceColumns): string | undefined {
  switch (columns) {
    case 1:
      return styles["split1"];
    case 2:
      return styles["split2"];
    case 3:
      return styles["split3"];
    case 4:
      return styles["split4"];
    case 5:
      return styles["split5"];
    default: {
      const unexpected: never = columns;
      return unexpected;
    }
  }
}

/** The class of the grid from `--wide`, if the group has one. */
function wideClass(columns: ChoiceColumns | undefined): string | undefined {
  switch (columns) {
    case undefined:
      return undefined;
    case 1:
      return styles["wide1"];
    case 2:
      return styles["wide2"];
    case 3:
      return styles["wide3"];
    case 4:
      return styles["wide4"];
    case 5:
      return styles["wide5"];
    default: {
      const unexpected: never = columns;
      return unexpected;
    }
  }
}

/** The class of a fixed option height. */
function heightClass(height: ChoiceHeight | undefined): string | undefined {
  switch (height) {
    case "comfortable":
      return styles["comfortable"];
    case "tall":
      return styles["tall"];
    case "regular":
    case undefined:
      return undefined;
    default: {
      const unexpected: never = height;
      return unexpected;
    }
  }
}

/** The options an arrow key can reach. */
function enabledOptions(options: readonly ChoiceOption[]): readonly ChoiceOption[] {
  return options.filter((option) => option.disabled !== true);
}

/** The option that takes the tab stop: the chosen one when it is usable, else the first usable one. */
function tabStop(options: readonly ChoiceOption[], value: string): string | undefined {
  const usable = enabledOptions(options);
  const chosen = usable.find((option) => option.value === value);
  return (chosen ?? itemAt(usable, 0))?.value;
}

/** The value of the radio that has the focus inside `group`, if any. */
function focusedValue(group: HTMLElement): string | undefined {
  const active = document.activeElement;
  return active instanceof HTMLElement && group.contains(active)
    ? active.dataset["choice"]
    : undefined;
}

/** Moves the focus to the radio of `value` inside `group`. */
function focusChoice(group: HTMLElement, value: string): void {
  for (const radio of group.querySelectorAll<HTMLElement>("[role='radio']")) {
    if (radio.dataset["choice"] === value) {
      radio.focus();
    }
  }
}

/**
 * The key handler of the group: arrows choose the next or previous usable option and move the
 * focus to it, wrapping at the ends; Home and End go to the first and the last usable option. A group
 * with fewer than two usable options has nowhere to move, so a key does nothing.
 */
function keyHandler(props: ChoiceGroupProps): (event: KeyboardEvent) => void {
  return (event) => {
    const group = event.currentTarget;
    const usable = enabledOptions(props.options);
    if (!(group instanceof HTMLElement) || usable.length < 2) {
      return;
    }
    const from = focusedValue(group) ?? props.value;
    const current = Math.max(
      usable.findIndex((option) => option.value === from),
      0,
    );
    const next = nextRovingIndex(current, usable.length, event.key);
    const option = next === undefined ? undefined : itemAt(usable, next);
    if (option === undefined) {
      return;
    }
    event.preventDefault();
    props.onChange(option.value);
    focusChoice(group, option.value);
  };
}

/** Reports the intent for an option once: the first time the pointer enters it or it takes the focus. */
function createAnnouncer(
  onIntent: () => ((value: string) => void) | undefined,
): (value: string) => void {
  const intended = new Set<string>();
  return (value) => {
    if (!intended.has(value)) {
      intended.add(value);
      onIntent()?.(value);
    }
  };
}

/** Props of {@link OptionButton}. */
interface OptionButtonProps {
  readonly option: ChoiceOption;
  /** The group the option belongs to: the chosen value, the layout and the handlers. */
  readonly group: ChoiceGroupProps;
  readonly announce: (value: string) => void;
}

/** One option of a group: a radio button with the check icon while chosen, its label and its description. */
const OptionButton: Component<OptionButtonProps> = (props) => {
  const chosen = (): boolean => props.option.value === props.group.value;
  return (
    <button
      type="button"
      class={styles["option"]}
      role="radio"
      aria-checked={chosen()}
      aria-describedby={props.option.describedBy}
      data-choice={props.option.value}
      tabIndex={tabStop(props.group.options, props.group.value) === props.option.value ? 0 : -1}
      disabled={props.option.disabled === true}
      onClick={() => {
        props.group.onChange(props.option.value);
      }}
      onPointerEnter={() => {
        props.announce(props.option.value);
      }}
      onFocus={() => {
        props.announce(props.option.value);
      }}
    >
      <Show when={chosen() && props.group.inline !== true}>
        <CheckIcon size={16} class={styles["check"]} />
      </Show>
      <Show when={props.option.description} fallback={<span>{props.option.label}</span>}>
        {(description) => (
          <span class={styles["rowText"]}>
            <span class={styles["rowLabel"]}>{props.option.label}</span>
            <span class={styles["rowDescription"]}>{description()}</span>
          </span>
        )}
      </Show>
      <Show when={chosen() ? props.group.selectedText : undefined}>
        {(text) => <span class={styles["hiddenLabel"]}>{text()}</span>}
      </Show>
    </button>
  );
};

/**
 * A radio group in the paper look (LK-04): a grid of equal columns of outlined options, the chosen
 * one filled with a check icon and a bold label, so the choice never rests on colour alone. The
 * group is a `radiogroup` named by its label; each option is a button with `role="radio"`. One
 * option is in the tab order (the chosen one); arrows, Home and End move the choice and the focus,
 * and disabled options are skipped and cannot be chosen. A group of long labels can be `compact` (and `dense`)
 * and change its columns again from `--wide` (`columnsWide`). `height` fixes the option height at every width.
 * An `inline` group of two options stands beside its label in one row (SX-78).
 */
export const ChoiceGroup: Component<ChoiceGroupProps> = (props) => {
  const labelId = createUniqueId();
  const announce = createAnnouncer(() => props.onIntent);
  return (
    <div
      class={classNames([styles["group"], props.inline === true ? styles["inline"] : undefined])}
    >
      <span
        id={labelId}
        class={props.labelHidden === true ? styles["hiddenLabel"] : styles["label"]}
      >
        {props.label}
        <Show when={props.labelNote}>
          {(note) => (
            <>
              {" "}
              <span class={styles["labelNote"]}>{note()}</span>
            </>
          )}
        </Show>
      </span>
      <div
        class={classNames([
          styles["options"],
          columnClass(props.columns),
          splitClass(props.columnsSplit),
          wideClass(props.columnsWide),
          props.compact === true ? styles["compact"] : undefined,
          props.dense === true ? styles["dense"] : undefined,
          props.rows === true ? styles["rows"] : undefined,
          heightClass(props.height),
        ])}
        role="radiogroup"
        aria-labelledby={labelId}
        onKeyDown={keyHandler(props)}
      >
        <Index each={props.options}>
          {(option) => <OptionButton option={option()} group={props} announce={announce} />}
        </Index>
      </div>
    </div>
  );
};

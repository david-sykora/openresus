import { For, Show } from "solid-js";

import { classNames } from "./class-names.js";
import { itemAt, nextRovingIndex } from "./roving-index.js";
import styles from "./SegmentedControl.module.css";

import type { Component, JSX } from "solid-js";

/** One choice of a {@link SegmentedControl}. */
export interface SegmentOption {
  /** Value reported to `onChange`. */
  readonly value: string;
  /** Visible label. */
  readonly label: string;
  /** Optional icon drawn before the label. */
  readonly icon?: JSX.Element;
  /** Greyed and skipped by the arrow keys; the other options still work. */
  readonly disabled?: boolean;
}

/** One action button of the `actions` group of a {@link SegmentedControl}. */
export interface SegmentAction {
  /** Visible label. It is also the accessible name. */
  readonly label: string;
  /** Called on activation. */
  readonly onClick: () => void;
  /** Greyed and not activatable. */
  readonly disabled?: boolean;
}

/** Props of {@link SegmentedControl}. */
export interface SegmentedControlProps {
  /** Accessible name of the group. */
  readonly label: string;
  /** The selected value. */
  readonly value: string;
  /** Choices, in order. */
  readonly options: readonly SegmentOption[];
  /** Called with the newly selected value. */
  readonly onChange: (value: string) => void;
  /** Greyed. No choice can be changed. */
  readonly disabled?: boolean;
  /**
   * Hides the legend visually; it stays the accessible name. Used in the
   * 60 px header so the control clears the edges.
   */
  readonly labelHidden?: boolean;
  /** Fits the group into `--control-sm` height, 36 px. */
  readonly compact?: boolean;
  /** Id of the element that describes the group, for example a hint. */
  readonly describedBy?: string | undefined;
  /**
   * Turns the group into a tab list of equal-width tabs: the group has `role="tablist"`,
   * the options `role="tab"` with the ids of {@link segmentTabId}, only the selected tab is in the
   * tab order, and an arrow key moves the selection and the focus. The panel the tabs switch
   * carries the id of {@link segmentPanelId} for the same value. Without it nothing changes.
   */
  readonly tabsId?: string | undefined;
  /**
   * Called with the value of an option when the pointer enters it or it receives the focus, before
   * anything is chosen. A tab list that shows a picture uses it to fetch the picture of a tab the
   * visitor is about to choose (LN-22). It changes nothing else.
   */
  readonly onIntent?: ((value: string) => void) | undefined;
  /**
   * A group of action buttons in the same joined look beside the options. None of them is ever
   * selected. The group has `role="group"`; it is named like the control when there are no
   * options.
   */
  readonly actions?: readonly SegmentAction[];
}

/**
 * Id of the tab of `value` in a segmented control with `tabsId`.
 *
 * @param tabsId - The `tabsId` of the control.
 * @param value - The option value.
 */
export function segmentTabId(tabsId: string, value: string): string {
  return `${tabsId}-tab-${value}`;
}

/**
 * Id of the panel a segmented control with `tabsId` switches.
 *
 * @param tabsId - The `tabsId` of the control.
 */
export function segmentPanelId(tabsId: string): string {
  return `${tabsId}-panel`;
}

/** Selects the option the key points at and returns its value, if there is one. */
function moveSelection(props: SegmentedControlProps, key: string): string | undefined {
  const usable = props.options.filter((option) => option.disabled !== true);
  const index = usable.findIndex((option) => option.value === props.value);
  const next = nextRovingIndex(Math.max(index, 0), usable.length, key);
  const option = next === undefined ? undefined : itemAt(usable, next);
  if (option !== undefined) {
    props.onChange(option.value);
  }
  return option?.value;
}

/** Moves the focus to the tab of `value` inside the tab list `list`. */
function focusTab(list: EventTarget | null, tabsId: string, value: string | undefined): void {
  if (!(list instanceof HTMLElement) || value === undefined) {
    return;
  }
  const id = segmentTabId(tabsId, value);
  for (const tab of list.querySelectorAll("button")) {
    if (tab.id === id) {
      tab.focus();
    }
  }
}

/** The attributes that make a button a radio (default) or a tab (`tabsId`). */
function optionAttributes(
  props: SegmentedControlProps,
  option: SegmentOption,
): JSX.ButtonHTMLAttributes<HTMLButtonElement> {
  const selected = option.value === props.value;
  if (props.tabsId === undefined) {
    return { role: "radio", "aria-checked": selected };
  }
  return {
    id: segmentTabId(props.tabsId, option.value),
    role: "tab",
    "aria-selected": selected,
    "aria-controls": segmentPanelId(props.tabsId),
    tabIndex: selected ? 0 : -1,
  };
}

/** The legend is visible only above a plain control; the other looks name the group invisibly. */
function legendClass(hidden: boolean): string | undefined {
  return hidden ? styles["legendHidden"] : styles["legend"];
}

/** Props of {@link ActionGroup}. */
interface ActionGroupProps {
  readonly props: SegmentedControlProps;
  readonly actions: readonly SegmentAction[];
}

/** The `actions` group: joined buttons in the look of the options, none selected. */
const ActionGroup: Component<ActionGroupProps> = (group) => {
  return (
    <div
      class={styles["actions"]}
      role="group"
      aria-label={group.props.options.length > 0 ? undefined : group.props.label}
    >
      <For each={group.actions}>
        {(action) => (
          <button
            type="button"
            class={styles["option"]}
            disabled={group.props.disabled === true || action.disabled === true}
            onClick={action.onClick}
          >
            <span>{action.label}</span>
          </button>
        )}
      </For>
    </div>
  );
};

/** The key handler of the option strip: arrows move the selection and, in a tab list, the focus. */
function keyHandler(props: SegmentedControlProps): (event: KeyboardEvent) => void {
  return (event) => {
    const next = nextRovingIndex(0, props.options.length, event.key);
    if (props.disabled === true || next === undefined) {
      return;
    }
    event.preventDefault();
    const chosen = moveSelection(props, event.key);
    if (props.tabsId !== undefined) {
      focusTab(event.currentTarget, props.tabsId, chosen);
    }
  };
}

/**
 * A single-choice group. Arrow keys move the selection; the chosen option is a
 * word. Options may show a small outline icon before the label.
 * With `tabsId` it is a tab list of equal-width tabs instead of a radio group.
 */
export const SegmentedControl: Component<SegmentedControlProps> = (props) => {
  return (
    <div
      class={classNames([
        styles["group"],
        props.compact === true ? styles["groupCompact"] : undefined,
        props.tabsId === undefined ? undefined : styles["groupTabs"],
      ])}
    >
      <span
        class={legendClass(
          props.labelHidden === true || props.compact === true || props.tabsId !== undefined,
        )}
      >
        {props.label}
      </span>
      <Show when={props.options.length > 0 || props.actions === undefined}>
        <div
          class={styles["options"]}
          role={props.tabsId === undefined ? "radiogroup" : "tablist"}
          aria-label={props.label}
          aria-describedby={props.describedBy}
          onKeyDown={keyHandler(props)}
        >
          <For each={props.options}>
            {(option) => (
              <button
                type="button"
                class={styles["option"]}
                {...optionAttributes(props, option)}
                disabled={props.disabled === true || option.disabled === true}
                onClick={() => {
                  props.onChange(option.value);
                }}
                onPointerEnter={() => {
                  props.onIntent?.(option.value);
                }}
                onFocus={() => {
                  props.onIntent?.(option.value);
                }}
              >
                <Show when={option.icon}>
                  {(icon) => <span class={styles["icon"]}>{icon()}</span>}
                </Show>
                <span>{option.label}</span>
              </button>
            )}
          </For>
        </div>
      </Show>
      <Show when={props.actions}>
        {(actions) => <ActionGroup props={props} actions={actions()} />}
      </Show>
    </div>
  );
};

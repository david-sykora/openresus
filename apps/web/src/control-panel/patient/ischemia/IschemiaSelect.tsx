import { For, Show, createEffect, createSignal } from "solid-js";

import styles from "./ischemia.module.css";

import type { IschemiaChoice, IschemiaGroup } from "./ischemia-labels.js";
import type { Component } from "solid-js";

/** Props of {@link IschemiaSelect} (IC-02, IC-04, IC-07). */
export interface IschemiaSelectProps {
  /** Id of the select, so the visible label is associated with it. */
  readonly id: string;
  /** Visible label; it is the accessible name. */
  readonly label: string;
  /** The value the snapshot has. */
  readonly value: string;
  /** The choices; a group without a label is not wrapped in an `optgroup`. */
  readonly groups: readonly IschemiaGroup[];
  /** The panel is not joined. */
  readonly disabled: boolean;
  /** A `setEcgPathology` is in flight: disabled and `aria-busy`. */
  readonly busy: boolean;
  /** Id of the element that describes the select, for example the hint. */
  readonly describedBy: string | undefined;
  /** Called with the chosen value. */
  readonly onPick: (value: string) => void;
}

/** Props of {@link ChoiceOptions}. */
interface ChoiceOptionsProps {
  readonly choices: readonly IschemiaChoice[];
  readonly selected: string;
}

const ChoiceOptions: Component<ChoiceOptionsProps> = (props) => (
  <For each={props.choices}>
    {(choice) => (
      <option value={choice.value} selected={choice.value === props.selected}>
        {choice.label}
      </option>
    )}
  </For>
);

/** Props of {@link GroupOptions}. */
interface GroupOptionsProps {
  readonly group: IschemiaGroup;
  readonly selected: string;
}

const GroupOptions: Component<GroupOptionsProps> = (props) => (
  <Show
    when={props.group.label}
    fallback={<ChoiceOptions choices={props.group.choices} selected={props.selected} />}
  >
    {(label) => (
      <optgroup label={label()}>
        <ChoiceOptions choices={props.group.choices} selected={props.selected} />
      </optgroup>
    )}
  </Show>
);

/**
 * A native select with a visible label, as "AFTER THE NEXT SHOCK": it shows what the snapshot says,
 * also after a refused choice, and is disabled with `aria-busy` while a command is in flight.
 */
export const IschemiaSelect: Component<IschemiaSelectProps> = (props) => {
  const [resync, setResync] = createSignal(0);
  let select: HTMLSelectElement | undefined;
  // The options are replaced when the language changes, and a refused choice leaves the browser
  // showing what the user picked: show what the snapshot says again.
  createEffect(() => {
    const shown = props.value;
    if (select !== undefined && props.groups.length >= 0 && resync() >= 0) {
      select.value = shown;
    }
  });
  return (
    <div class={styles["field"]}>
      <label class={styles["label"]} for={props.id}>
        {props.label}
      </label>
      <select
        ref={(element) => {
          select = element;
        }}
        id={props.id}
        class={styles["select"]}
        aria-busy={props.busy}
        aria-describedby={props.describedBy}
        disabled={props.disabled || props.busy}
        onChange={(event) => {
          props.onPick(event.currentTarget.value);
          setResync((count) => count + 1);
        }}
      >
        <For each={props.groups}>
          {(group) => <GroupOptions group={group} selected={props.value} />}
        </For>
      </select>
    </div>
  );
};

import { Index, Show } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { classNames } from "../../ui/class-names.js";
import { Select } from "../../ui/Select.js";
import { groupLabel } from "./field-view.js";
import styles from "./settings.module.css";

import type { FormModel } from "./field-view.js";
import type { GroupSummary } from "./setup-form-model.js";
import type { Component } from "solid-js";

/** Props of {@link GroupNav}. */
export interface GroupNavProps {
  readonly model: FormModel;
  readonly groups: readonly GroupSummary[];
  readonly selected: string;
  /** The group list becomes a select above the fields. */
  readonly compact: boolean;
  readonly onSelect: (group: string) => void;
}

function nameOf(props: GroupNavProps, group: GroupSummary): string {
  return groupLabel(props.model, group.id);
}

/** The text of a group in the compact select: name, field count and, when there are, the changes. */
function compactLabel(props: GroupNavProps, group: GroupSummary): string {
  const { t } = props.model.translator;
  const line = t("controlPanel.settings.groupLine", {
    name: nameOf(props, group),
    count: group.fieldCount,
  });
  return group.changeCount === 0
    ? line
    : `${line} · ${t("controlPanel.settings.changes", { count: group.changeCount })}`;
}

/** Props of one entry of the group list. */
interface GroupEntryProps {
  readonly props: GroupNavProps;
  readonly group: GroupSummary;
}

/** One entry of the group list: name, field count and, when the draft changes it, "N changes". */
const GroupEntry: Component<GroupEntryProps> = (entry) => {
  const { t } = useTranslator();
  return (
    <li>
      <button
        type="button"
        class={classNames([
          styles["groupButton"],
          entry.group.id === entry.props.selected ? styles["groupSelected"] : undefined,
        ])}
        aria-current={entry.group.id === entry.props.selected ? "true" : undefined}
        onClick={() => {
          entry.props.onSelect(entry.group.id);
        }}
      >
        <span class={styles["groupName"]}>{nameOf(entry.props, entry.group)}</span>
        <span class={styles["groupMeta"]}>
          <span>{String(entry.group.fieldCount)}</span>
          <Show when={entry.group.changeCount > 0}>
            <span class={styles["groupChanges"]}>
              {t("controlPanel.settings.changes", { count: entry.group.changeCount })}
            </span>
          </Show>
        </span>
      </button>
    </li>
  );
};

/**
 * The group list: the groups of the device in descriptor order, with their field count and the
 * number of changes. A navigation list with `aria-current` on the selected group, or a select when
 * the pane is compact.
 */
export const GroupNav: Component<GroupNavProps> = (props) => {
  const { t } = useTranslator();
  return (
    <Show
      when={!props.compact}
      fallback={
        <Select
          id="settings-group-select"
          block
          label={t("controlPanel.settings.groupSelect")}
          value={props.selected}
          options={props.groups.map((group) => ({
            value: group.id,
            label: compactLabel(props, group),
          }))}
          onChange={props.onSelect}
        />
      }
    >
      <nav class={styles["groupNav"]} aria-label={t("controlPanel.settings.groups")}>
        <ul class={styles["groupList"]}>
          <Index each={props.groups}>
            {(group) => <GroupEntry props={props} group={group()} />}
          </Index>
        </ul>
      </nav>
    </Show>
  );
};

import type { TranslationKey } from "@openresus/i18n";

import { entryOf } from "../lookup.js";
import { priorityControlId } from "./alarm-controls.js";
import { GROUP_KEYS_X, PRIORITY_LIST_X } from "./alarm-geometry.js";
import { FACTORY_PRIORITY_GROUP, rowsOfGroup } from "./alarm-priority-rows.js";
import { choiceControl, buttonControl, tabOf } from "./controls.js";

import type { FixedPriority } from "../alarm/alarm-catalogue.js";
import type { PriorityGroup } from "./alarm-priority-rows.js";
import type { ChoiceText, MenuScene, TabDefinition } from "./menu-definition.js";

/**
 * The `Alarm Priorities` tab of `Alarms Setup` (B8-ALM-167, B8-ALM-168, OQ-1248, OQ-1480): the group
 * keys at the left and the list of the selected group at the right, each row a field with its alarm
 * as the label and a drop-down list of the allowed priorities.
 */

/** The ids of the three group keys. */
export const GROUP_KEY_IDS = {
  ecg: "group.ecg",
  invasive: "group.invasive",
  other: "group.other",
} as const;

/** The text of a priority (the choices of the setup editor, B8-SET-212 to B8-SET-223). */
const PRIORITY_CHOICES: Readonly<Record<FixedPriority, ChoiceText>> = {
  high: { kind: "key", key: "device.monitorB8.setup.choice.priority.high" },
  medium: { kind: "key", key: "device.monitorB8.setup.choice.priority.medium" },
  low: { kind: "key", key: "device.monitorB8.setup.choice.priority.low" },
};

/**
 * The group that is selected in a scene.
 *
 * @param scene - The scene.
 * @returns `ecg` or `other` (the factory group until a key selects another).
 */
export function selectedGroup(scene: MenuScene): PriorityGroup {
  return scene.group === "other" ? "other" : FACTORY_PRIORITY_GROUP;
}

/** The id of the key of the selected group. */
export function selectedGroupKeyId(scene: MenuScene): string {
  return selectedGroup(scene) === "other" ? GROUP_KEY_IDS.other : GROUP_KEY_IDS.ecg;
}

function groupKey(
  id: string,
  row: number,
  labelKey: TranslationKey,
  group: PriorityGroup | undefined,
): ReturnType<typeof buttonControl> {
  return buttonControl(id, { x: GROUP_KEYS_X, row }, labelKey, {
    chevron: false,
    ...(group === undefined ? {} : { outcome: { kind: "group", group } }),
  });
}

/**
 * The tab `Alarm Priorities` for a scene.
 *
 * @param scene - The scene: the group that is selected.
 * @returns The tab.
 */
export function alarmPrioritiesTab(scene: MenuScene): TabDefinition {
  const rows = rowsOfGroup(selectedGroup(scene)).map((row, index) =>
    choiceControl(
      "list",
      priorityControlId(row.field),
      { x: PRIORITY_LIST_X, row: index },
      row.labelKey,
      row.allowed.map((priority) => entryOf(PRIORITY_CHOICES, priority)),
    ),
  );
  return tabOf("alarmPriorities", "device.monitorB8.menu.tab.alarmPriorities", [
    groupKey(GROUP_KEY_IDS.ecg, 0, "device.monitorB8.menu.button.groupEcg", "ecg"),
    groupKey(GROUP_KEY_IDS.invasive, 1, "device.monitorB8.menu.button.groupInvasive", undefined),
    groupKey(GROUP_KEY_IDS.other, 2, "device.monitorB8.menu.button.groupOther", "other"),
    ...rows,
  ]);
}

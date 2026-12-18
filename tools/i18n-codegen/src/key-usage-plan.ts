import type { DynamicKeyPrefix, KeyUsagePlan } from "./key-usage.js";

/** Repository-relative path of this file, named by the problems of the plan. */
const PLAN_FILE = "tools/i18n-codegen/src/key-usage-plan.ts";

/**
 * The prefixes the code of this repository completes at runtime with a value it holds (an id, a
 * kind, a key of a model), so the whole key is in no source file. Every entry names the file that
 * builds the key. Add an entry only for a template the code really builds; a key that is simply
 * not used is deleted instead.
 */
const DYNAMIC_PREFIXES: readonly DynamicKeyPrefix[] = [
  {
    prefix: "physiology.rhythm.",
    reason:
      "apps/web/src/control-panel/scenario/rhythm-text.ts and debriefing/formatter-support.ts build it from the rhythm id (kebab case to camel case)",
  },
  {
    prefix: "physiology.preset.",
    reason:
      "apps/web/src/control-panel/debriefing/formatter-support.ts builds it from the preset id (kebab case to camel case)",
  },
  {
    prefix: "controlPanel.settings.battery.",
    reason:
      "apps/web/src/control-panel/settings/fields/BatteryField.tsx builds it from the battery kind",
  },
  {
    prefix: "controlPanel.settings.error.",
    reason:
      "apps/web/src/control-panel/settings/FieldRow.tsx builds it from the kind of the field error",
  },
  {
    prefix: "controlPanel.settings.saveError.",
    reason:
      "apps/web/src/control-panel/settings/SettingsFooter.tsx builds it from the kind of the save error",
  },
  {
    prefix: "controlPanel.scenario.picker.category.",
    reason:
      "apps/web/src/control-panel/preparation/CategoryCard.tsx builds it from the scenario category",
  },
  {
    prefix: "controlPanel.debriefing.timeline.lane.",
    reason:
      "apps/web/src/control-panel/debriefing/TimelineCard.tsx builds it from the key of the lane",
  },
  {
    prefix: "controlPanel.debriefing.entry.",
    reason:
      "packages/timeline/src/fold-device-state.ts builds it from the name of the device state label",
  },
  {
    prefix: "controlPanel.setupProfiles.builtin.",
    reason:
      "packages/protocol/src/setup-profile-registry.ts builds it from the profile id (BUILTIN_SETUP_PROFILE_NAME_KEY_PREFIX)",
  },
  {
    prefix: "controlPanel.events.item.",
    reason:
      "packages/protocol/src/event-catalogue.ts requires the label key of an event item to be this prefix and its id (EVENT_ITEM_LABEL_KEY_PREFIX)",
  },
  {
    prefix: "device.monitorL15.msg.",
    reason:
      "devices/monitor-l15/src/screen/message-text.ts builds it from the key of the screen message",
  },
  {
    prefix: "device.monitorC3.menu.main.",
    reason:
      "devices/monitor-c3/src/menus/main-menu.ts builds it from the id of the main menu entry",
  },
  {
    prefix: "device.monitorC3.menu.entry.",
    reason: "devices/monitor-c3/src/menus/main-menu.ts builds it from the id of the submenu entry",
  },
];

/** The plan of this repository: the apps, the devices and the packages are searched. */
export const KEY_USAGE_PLAN: KeyUsagePlan = {
  planFile: PLAN_FILE,
  sourceDirectories: ["apps", "devices", "packages"],
  dynamicPrefixes: DYNAMIC_PREFIXES,
};

import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { limitSettingOf } from "../alarm/alarm-settings.js";
import { AUDIO_OFF_GROUPS } from "../alarm/audio-off-groups.js";
import { LIMIT_FIELDS } from "../alarm/limit-ranges.js";
import { audibleVisualTab } from "./alarm-audible-page.js";
import { alarmEntries, applyAlarmChange } from "./alarm-controls.js";
import { alarmLimitsTab } from "./alarm-limits-page.js";
import { alarmPrioritiesTab, selectedGroupKeyId } from "./alarm-priorities-page.js";
import { menuOf, tabOf } from "./controls.js";
import { IDLE_MENU_SCENE } from "./idle-scene.js";
import { changed } from "./menu-values.js";
import { ALARMS_SETUP_ID } from "./panel-ids.js";

import type { LimitField, LimitSetting } from "../alarm/alarm-settings.js";
import type {
  MenuDefinition,
  MenuScene,
  PanelValues,
  ValueChange,
  ValueOutcome,
} from "./menu-definition.js";

/** The limits of every parameter alarm, for the bars (B8-ALM-163, B8-ALM-164). */
export function limitsOf(settings: MonitorB8SetupProfile): ReadonlyMap<LimitField, LimitSetting> {
  return new Map(
    LIMIT_FIELDS.map((field): readonly [LimitField, LimitSetting] => [
      field,
      limitSettingOf(settings, field),
    ]),
  );
}

/** The values the alarm menus show: every spinner, list and check box of the alarm settings, the audio-off radio group, the selected group key and the limits (B8-ALM-188). */
export function alarmValuesOf(settings: MonitorB8SetupProfile, scene: MenuScene): PanelValues {
  return {
    numbers: new Map([
      ...alarmEntries(settings, scene),
      ["audioOffGroup", Math.max(AUDIO_OFF_GROUPS.indexOf(settings.alarms.audioOffGroup), 0)],
    ]),
    active: new Set([selectedGroupKeyId(scene)]),
    limits: limitsOf(settings),
  };
}

function apply(settings: MonitorB8SetupProfile, change: ValueChange): ValueOutcome {
  return applyAlarmChange(settings, change) ?? changed(settings);
}

/**
 * The `Alarms Setup` menu for a scene (B8-ALM-160 to B8-ALM-172): the five tabs `Alarm Limits`,
 * `Alarm Priorities`, `Arrhythmia`, `Audible & Visual` and `Pause Monitoring`; `Arrhythmia` and
 * `Pause Monitoring` show the Not Implemented notice and keep the selected tab (B8-ALM-161). The
 * panel opens at `Alarm Limits`, and from the icon slot at `Audible & Visual` (B8-ALM-087).
 *
 * @param scene - The settings in force, `Undo Settings` and the group of `Alarm Priorities`.
 * @returns The menu.
 */
export function alarmsSetupMenuFor(scene: MenuScene): MenuDefinition {
  return menuOf({
    id: ALARMS_SETUP_ID,
    titleKey: "device.monitorB8.menu.title.alarmsSetup",
    tabs: [
      alarmLimitsTab(scene),
      alarmPrioritiesTab(scene),
      tabOf("arrhythmia", "device.monitorB8.menu.tab.arrhythmia", [], true),
      audibleVisualTab(),
      tabOf("pauseMonitoring", "device.monitorB8.menu.tab.pauseMonitoring", [], true),
    ],
    valuesOf: alarmValuesOf,
    apply,
    adapt: alarmsSetupMenuFor,
  });
}

/** The `Alarms Setup` menu before the first scene. */
export const ALARMS_SETUP_MENU: MenuDefinition = alarmsSetupMenuFor(IDLE_MENU_SCENE);

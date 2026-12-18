import type { TranslationKey } from "@openresus/i18n";

import { limitSettingOf } from "../alarm/alarm-settings.js";
import { LIMIT_FIELDS } from "../alarm/limit-ranges.js";
import { entryOf } from "../lookup.js";
import { limitControlId } from "./alarm-controls.js";
import {
  BARS_PER_ROW,
  BAR_FIRST_X,
  BAR_PITCH_X,
  BAR_ROW_PITCH,
  BAR_SIZE,
  LIMIT_BUTTONS_ROW,
  LIMIT_BUTTONS_X,
  LIMIT_BUTTON_PITCH_X,
  LIMIT_BUTTON_SIZE,
  NEXT_PAGE_SIZE,
  NEXT_PAGE_X,
} from "./alarm-geometry.js";
import { buttonControl, tabOf } from "./controls.js";
import { barControl, placed } from "./display-controls.js";

import type { LimitField } from "../alarm/alarm-settings.js";
import type { Place } from "./controls.js";
import type {
  ControlDefinition,
  MenuScene,
  OpenOutcome,
  TabDefinition,
} from "./menu-definition.js";

/**
 * The `Alarm Limits` tab of `Alarms Setup` (B8-ALM-162 to B8-ALM-166): a bar for every parameter
 * alarm that is on, seven per row, and the buttons below (OQ-1247, OQ-1479).
 */

/** The label of each bar (B8-ALM-162, OQ-1247). */
const BAR_LABELS: Readonly<Record<LimitField, TranslationKey>> = {
  hr: "device.monitorB8.menu.alarm.bar.hr",
  hrCritical: "device.monitorB8.menu.alarm.bar.hrCritical",
  spo2: "device.monitorB8.menu.alarm.bar.spo2",
  spo2Critical: "device.monitorB8.menu.alarm.bar.spo2Critical",
  prSpo2: "device.monitorB8.menu.alarm.bar.prSpo2",
  nibpSys: "device.monitorB8.menu.alarm.bar.nibpSys",
  nibpMean: "device.monitorB8.menu.alarm.bar.nibpMean",
  nibpDia: "device.monitorB8.menu.alarm.bar.nibpDia",
  etco2: "device.monitorB8.menu.alarm.bar.etco2",
  rrCo2: "device.monitorB8.menu.alarm.bar.rrCo2",
  t1: "device.monitorB8.menu.alarm.bar.t1",
};

function target(menu: string, submenu: string | undefined, field: LimitField): OpenOutcome {
  return {
    kind: "open",
    menu,
    submenu,
    tab: menu === "ecg" ? "hrPrAlarms" : "alarms",
    focus: limitControlId(field, "high"),
  };
}

/**
 * The alarm tab each bar opens (B8-ALM-165, OQ-1479): the ECG bars the table `HR/PR Alarms`, the
 * SpO2 and PR bars the SpO2 tab `Alarms`, and so on, with the focus on the high limit of the alarm.
 */
export const BAR_TARGETS: Readonly<Record<LimitField, OpenOutcome>> = {
  hr: target("ecg", "ecg", "hr"),
  hrCritical: target("ecg", "ecg", "hrCritical"),
  spo2: target("spo2", "spo2", "spo2"),
  spo2Critical: target("spo2", "spo2", "spo2Critical"),
  prSpo2: target("spo2", "spo2", "prSpo2"),
  nibpSys: target("nibp", undefined, "nibpSys"),
  nibpMean: target("nibp", undefined, "nibpMean"),
  nibpDia: target("nibp", undefined, "nibpDia"),
  etco2: target("co2", "co2", "etco2"),
  rrCo2: target("co2", "co2", "rrCo2"),
  t1: target("temperature", "t1", "t1"),
};

/** The alarms that have a bar: those that are on, in the order of B8-ALM-162. */
export function barFields(scene: MenuScene): readonly LimitField[] {
  return LIMIT_FIELDS.filter((field) => limitSettingOf(scene.settings, field).enabled);
}

/** The id of the bar of an alarm. */
export function barId(field: LimitField): string {
  return `bar.${field}`;
}

/** Where the bar at a position of the list stands: seven per row (B8-ALM-162). */
function barPlace(index: number): Place {
  return {
    x: BAR_FIRST_X + (index % BARS_PER_ROW) * BAR_PITCH_X,
    row: Math.floor(index / BARS_PER_ROW) * BAR_ROW_PITCH,
  };
}

/** `Auto Limits`, `Default Limits` and `Undo Settings`: 145 x 58 px, 5 px apart from x 95 (B8-ALM-166). */
function limitKeys(scene: MenuScene, row: number): readonly ControlDefinition[] {
  return [
    placed(
      buttonControl(
        "autoLimits",
        { x: LIMIT_BUTTONS_X, row },
        "device.monitorB8.menu.button.autoLimits",
        {
          chevron: false,
          outcome: { kind: "event", event: { type: "alarmLimits.auto" } },
        },
      ),
      LIMIT_BUTTON_SIZE,
    ),
    placed(
      buttonControl(
        "defaultLimits",
        { x: LIMIT_BUTTONS_X + LIMIT_BUTTON_PITCH_X, row },
        "device.monitorB8.menu.button.defaultLimits",
        { chevron: false, outcome: { kind: "event", event: { type: "alarmLimits.default" } } },
      ),
      LIMIT_BUTTON_SIZE,
    ),
    placed(
      buttonControl(
        "undoSettings",
        { x: LIMIT_BUTTONS_X + 2 * LIMIT_BUTTON_PITCH_X, row },
        "device.monitorB8.menu.button.undoSettings",
        {
          chevron: false,
          enabled: scene.undoAvailable,
          outcome: { kind: "event", event: { type: "alarmLimits.undo" } },
        },
      ),
      LIMIT_BUTTON_SIZE,
    ),
  ];
}

/**
 * The tab `Alarm Limits` for a scene.
 *
 * @param scene - The settings in force and whether `Undo Settings` can be used.
 * @returns The tab.
 */
export function alarmLimitsTab(scene: MenuScene): TabDefinition {
  const bars = barFields(scene).map((field, index) =>
    barControl(
      barId(field),
      barPlace(index),
      BAR_SIZE,
      field,
      entryOf(BAR_LABELS, field),
      entryOf(BAR_TARGETS, field),
    ),
  );
  const row = LIMIT_BUTTONS_ROW;
  return tabOf("alarmLimits", "device.monitorB8.menu.tab.alarmLimits", [
    ...bars,
    ...limitKeys(scene, row),
    placed(
      buttonControl("nextPage", { x: NEXT_PAGE_X, row }, undefined, {
        glyph: "next",
        chevron: false,
        enabled: false,
      }),
      NEXT_PAGE_SIZE,
    ),
  ]);
}

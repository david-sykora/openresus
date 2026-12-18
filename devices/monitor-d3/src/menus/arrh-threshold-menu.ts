import type { TranslationKey } from "@openresus/i18n";

import {
  ASYSTOLE_DELAY_RANGE,
  BRADY_RANGE,
  MULTIF_WINDOW_RANGE,
  NO_ALARM_FACTORY,
  PAUSE_TIMES_S,
  PVCS_COUNT_RANGE,
  PVCS_HIGH_RANGE,
  TACHY_RANGE,
  VBRD_RATE_RANGE,
  VTACH_RATE_RANGE,
  rateFactoryOf,
  thresholdsInForce,
  withThreshold,
} from "../monitoring/arrhythmia-settings.js";
import { ARRH_THRESHOLD_MENU, ecgSettingsEvent } from "./ecg-setup-menu.js";

import type { ThresholdKey, ThresholdRange } from "../monitoring/arrhythmia-settings.js";
import type {
  DropDownItem,
  MenuColumn,
  MenuDefinition,
  MenuView,
  NumericItem,
} from "./menu-types.js";

/**
 * `Arrh. Threshold` (D3-ECG-093, D3-ECG-094): twelve items in two columns of six. `Asystole Delay`,
 * `V-Tach Rate`, `Vbrd Rate`, `Extreme Tachy` and `Extreme Brady` are settable and apply at once;
 * the other seven show their factory value and a press shows the notice (OQ-2164, OQ-2426).
 */

/** The place of an item in the grid. */
interface Place {
  readonly id: string;
  readonly column: MenuColumn;
  readonly row: number;
  readonly label: TranslationKey;
}

/** A settable numeric item: the value of the category in force, applied at the press (D3-ECG-094). */
function settable(
  place: Place,
  range: ThresholdRange,
  key: ThresholdKey,
  valueOf: (view: MenuView) => number,
): NumericItem {
  return {
    kind: "numeric",
    ...place,
    ...range,
    current: valueOf,
    apply: (view, value) =>
      ecgSettingsEvent(view, withThreshold(view.settings.ecg, key, value, view.settings.category)),
  };
}

/** A numeric item that feeds no alarm: it shows its factory value and a press shows the notice. */
function fixed(
  place: Place,
  range: ThresholdRange,
  valueOf: (view: MenuView) => number,
): NumericItem {
  return {
    kind: "numeric",
    ...place,
    ...range,
    current: valueOf,
    apply: (view) => ecgSettingsEvent(view, view.settings.ecg),
    notice: true,
  };
}

/** `Pause Time` (D3-ECG-093): `1.5`, `2.0`, `2.5` s; it feeds no alarm and shows its factory value. */
const PAUSE_TIME_ITEM: DropDownItem = {
  kind: "dropdown",
  id: "pauseTime",
  column: 1,
  row: 3,
  label: "device.monitorD3.menu.arrhThreshold.pauseTime",
  choices: [
    { value: PAUSE_TIMES_S[0] ?? 1.5, label: "device.monitorD3.menu.arrhThreshold.pause15" },
    { value: PAUSE_TIMES_S[1] ?? 2, label: "device.monitorD3.menu.arrhThreshold.pause20" },
    { value: PAUSE_TIMES_S[2] ?? 2.5, label: "device.monitorD3.menu.arrhThreshold.pause25" },
  ],
  current: () => NO_ALARM_FACTORY.pauseTimeS,
  apply: (view) => ecgSettingsEvent(view, view.settings.ecg),
  notice: true,
};

/** `Arrh. Threshold` (D3-ECG-093): the knob goes down the left column, then the right one, then `Previous Menu` and `Exit`. */
export const ARRH_THRESHOLD_DEFINITION: MenuDefinition = {
  id: ARRH_THRESHOLD_MENU,
  titleKey: "device.monitorD3.menu.arrhThreshold.title",
  footer: "previousExit",
  order: "columns",
  items: [
    fixed(
      { id: "pvcsHigh", column: 0, row: 0, label: "device.monitorD3.menu.arrhThreshold.pvcsHigh" },
      PVCS_HIGH_RANGE,
      () => NO_ALARM_FACTORY.pvcsHigh,
    ),
    settable(
      {
        id: "asystoleDelay",
        column: 0,
        row: 1,
        label: "device.monitorD3.menu.arrhThreshold.asystoleDelay",
      },
      ASYSTOLE_DELAY_RANGE,
      "asystoleDelayS",
      (view) => view.settings.ecg.thresholds.asystoleDelayS,
    ),
    fixed(
      { id: "tachy", column: 0, row: 2, label: "device.monitorD3.menu.arrhThreshold.tachy" },
      TACHY_RANGE,
      (view) => rateFactoryOf(view.settings.category).tachyBpm,
    ),
    settable(
      {
        id: "extremeTachy",
        column: 0,
        row: 3,
        label: "device.monitorD3.menu.arrhThreshold.extremeTachy",
      },
      TACHY_RANGE,
      "extremeTachy",
      (view) => thresholdsInForce(view.settings.ecg, view.settings.category).extremeTachyBpm,
    ),
    fixed(
      { id: "brady", column: 0, row: 4, label: "device.monitorD3.menu.arrhThreshold.brady" },
      BRADY_RANGE,
      (view) => rateFactoryOf(view.settings.category).bradyBpm,
    ),
    settable(
      {
        id: "extremeBrady",
        column: 0,
        row: 5,
        label: "device.monitorD3.menu.arrhThreshold.extremeBrady",
      },
      BRADY_RANGE,
      "extremeBrady",
      (view) => thresholdsInForce(view.settings.ecg, view.settings.category).extremeBradyBpm,
    ),
    fixed(
      {
        id: "multifWindow",
        column: 1,
        row: 0,
        label: "device.monitorD3.menu.arrhThreshold.multifWindow",
      },
      MULTIF_WINDOW_RANGE,
      () => NO_ALARM_FACTORY.multifWindow,
    ),
    settable(
      {
        id: "vtachRate",
        column: 1,
        row: 1,
        label: "device.monitorD3.menu.arrhThreshold.vtachRate",
      },
      VTACH_RATE_RANGE,
      "vtachRateBpm",
      (view) => view.settings.ecg.thresholds.vtachRateBpm,
    ),
    fixed(
      {
        id: "vtachPvcs",
        column: 1,
        row: 2,
        label: "device.monitorD3.menu.arrhThreshold.vtachPvcs",
      },
      PVCS_COUNT_RANGE,
      () => NO_ALARM_FACTORY.vtachPvcs,
    ),
    PAUSE_TIME_ITEM,
    settable(
      { id: "vbrdRate", column: 1, row: 4, label: "device.monitorD3.menu.arrhThreshold.vbrdRate" },
      VBRD_RATE_RANGE,
      "vbrdRateBpm",
      (view) => view.settings.ecg.thresholds.vbrdRateBpm,
    ),
    fixed(
      { id: "vbrdPvcs", column: 1, row: 5, label: "device.monitorD3.menu.arrhThreshold.vbrdPvcs" },
      PVCS_COUNT_RANGE,
      () => NO_ALARM_FACTORY.vbrdPvcs,
    ),
  ],
};

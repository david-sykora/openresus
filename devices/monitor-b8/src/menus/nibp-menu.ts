import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { AUTO_INITIAL_PRESSURE_MMHG, CYCLE_TIMES_MIN } from "../nibp/nibp-constants.js";
import { cycleText } from "../nibp/nibp-format.js";
import { nibpAlarmsTab } from "./alarm-column-tabs.js";
import { withAlarmApply, withAlarmValues } from "./alarm-controls.js";
import {
  buttonControl,
  checkboxControl,
  choiceControl,
  menuOf,
  selectionControl,
  tabOf,
} from "./controls.js";
import {
  LEFT_COLUMN_X,
  RIGHT_COLUMN_X,
  changed,
  indexIn,
  noticeOnly,
  plainChoices,
  valuesOfEntries,
  NO_ALARM_SCENE,
} from "./menu-values.js";

import type { NibpSettings } from "../nibp/nibp-constants.js";
import type {
  ChoiceText,
  ControlDefinition,
  MenuDefinition,
  MenuScene,
  PanelValues,
  ValueChange,
  ValueOutcome,
} from "./menu-definition.js";

type DisplayFormat = NibpSettings["displayFormat"];

/** The values of `Completed NIBP Volume`: 0 (silent) to 10 like `Beat Volume` (B8-NBP-072). */
export const COMPLETED_VOLUMES: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** The values of `Display Format` in the order of the list (B8-NBP-073). */
export const DISPLAY_FORMATS: readonly DisplayFormat[] = ["sysDiaMean", "meanSysDia"];

/** The sizes of the list `Cuff Size`: `Adult`, `Child`, `Infant` (B8-NBP-074). */
const CUFF_SIZE_CHOICES: readonly ChoiceText[] = [
  { kind: "key", key: "device.monitorB8.menu.choice.cuffAdult" },
  { kind: "key", key: "device.monitorB8.menu.choice.cuffChild" },
  { kind: "key", key: "device.monitorB8.menu.choice.cuffInfant" },
];

/** The two orders of the values in the window, as the list `Display Format` offers them (B8-NBP-073). */
const DISPLAY_FORMAT_CHOICES: readonly ChoiceText[] = [
  { kind: "key", key: "device.monitorB8.menu.choice.sysDiaMean" },
  { kind: "key", key: "device.monitorB8.menu.choice.meanSysDia" },
];

/** The index of `Adult`, the only size that is modelled (B8-NBP-074, MD-7). */
const CUFF_ADULT_INDEX = 0;

/** The range and the step of `Init. Pressure` in mmHg (B8-NBP-076). */
export const INIT_PRESSURE_MIN_MMHG = 100;
export const INIT_PRESSURE_MAX_MMHG = 250;
export const INIT_PRESSURE_STEP_MMHG = 5;

/** The values of the spinner `Init. Pressure`: 100 to 250 in steps of 5 (B8-NBP-076). */
export const INIT_PRESSURES_MMHG: readonly number[] = Array.from(
  { length: (INIT_PRESSURE_MAX_MMHG - INIT_PRESSURE_MIN_MMHG) / INIT_PRESSURE_STEP_MMHG + 1 },
  (_, index) => INIT_PRESSURE_MIN_MMHG + index * INIT_PRESSURE_STEP_MMHG,
);

/** The state below the line of the NIBP Auto key: nothing while it is off, `ON` while it is on (B8-NBP-012, OQ-1451). */
const AUTO_STATES: readonly ChoiceText[] = [
  { kind: "text", text: "" },
  { kind: "key", key: "device.monitorB8.menu.choice.nibpAutoOn" },
];

/** The id of the NIBP Auto key, the manual and the STAT button. */
export const NIBP_AUTO_ID = "nibpAuto";
export const NIBP_MANUAL_ID = "nibpManual";
export const NIBP_STAT_ID = "nibpStat";

/** The left column of `Setup`: the NIBP Auto key (rows 0 and 1), `Cycle Time` (row 2), `Completed NIBP Volume` (row 4), `Display Format` (row 5); row 3 stays empty (B8-NBP-070). */
function leftControls(scene: MenuScene): readonly ControlDefinition[] {
  return [
    selectionControl(
      NIBP_AUTO_ID,
      { x: LEFT_COLUMN_X, row: 0 },
      scene.nibp.cycling
        ? "device.monitorB8.menu.button.stopCycling"
        : "device.monitorB8.menu.button.startCycling",
      AUTO_STATES,
      { kind: "event", event: { type: "nibp.autoKey" } },
      { heading: "device.monitorB8.menu.field.nibpAuto", icon: "stopwatch" },
    ),
    choiceControl(
      "list",
      "cycleTime",
      { x: LEFT_COLUMN_X, row: 2 },
      "device.monitorB8.menu.field.cycleTime",
      plainChoices(CYCLE_TIMES_MIN.map(cycleText)),
    ),
    choiceControl(
      "volume",
      "completedVolume",
      { x: LEFT_COLUMN_X, row: 4 },
      "device.monitorB8.menu.field.completedNibpVolume",
      plainChoices(COMPLETED_VOLUMES),
    ),
    choiceControl(
      "list",
      "displayFormat",
      { x: LEFT_COLUMN_X, row: 5 },
      "device.monitorB8.menu.field.displayFormat",
      DISPLAY_FORMAT_CHOICES,
    ),
  ];
}

/** The right column of `Setup`: the cuff symbol with `Start Manual NIBP` (row 0) and `Start STAT` (row 1), `Cuff Size` (row 4), `Auto Initial Inflate` (row 5), `Init. Pressure` (row 6); rows 2 and 3 stay empty (B8-NBP-070). */
function rightControls(scene: MenuScene): readonly ControlDefinition[] {
  return [
    buttonControl(
      NIBP_MANUAL_ID,
      { x: RIGHT_COLUMN_X, row: 0 },
      scene.nibp.measuring
        ? "device.monitorB8.menu.button.cancelNibp"
        : "device.monitorB8.menu.button.startManualNibp",
      {
        chevron: false,
        icon: "cuff",
        outcome: { kind: "event", event: { type: "nibp.startKey" } },
      },
    ),
    buttonControl(
      NIBP_STAT_ID,
      { x: RIGHT_COLUMN_X, row: 1 },
      scene.nibp.stat
        ? "device.monitorB8.menu.button.stopStat"
        : "device.monitorB8.menu.button.startStat",
      { chevron: false, outcome: { kind: "event", event: { type: "nibp.statKey" } } },
    ),
    choiceControl(
      "list",
      "cuffSize",
      { x: RIGHT_COLUMN_X, row: 4 },
      "device.monitorB8.menu.field.cuffSize",
      CUFF_SIZE_CHOICES,
      { symbol: "asterisk" },
    ),
    checkboxControl(
      "autoInitialInflate",
      { x: RIGHT_COLUMN_X, row: 5 },
      "device.monitorB8.menu.field.autoInitialInflate",
    ),
    choiceControl(
      "spinner",
      "initPressure",
      { x: RIGHT_COLUMN_X, row: 6 },
      "device.monitorB8.menu.field.initPressure",
      plainChoices(INIT_PRESSURES_MMHG),
      { enabled: !scene.settings.nibp.autoInitialInflate },
    ),
  ];
}

/** The controls of the `Setup` tab for a scene: the labels follow the state, `Init. Pressure` is greyed while `Auto Initial Inflate` is checked (B8-NBP-012, B8-NBP-075). */
function setupControls(scene: MenuScene): readonly ControlDefinition[] {
  return [...leftControls(scene), ...rightControls(scene)];
}

/** The pressure the spinner shows: the initial pressure of the cuff size while `Auto Initial Inflate` is checked, the setting otherwise (B8-NBP-075). */
function shownInitPressure(settings: MonitorB8SetupProfile): number {
  return settings.nibp.autoInitialInflate
    ? AUTO_INITIAL_PRESSURE_MMHG
    : settings.nibp.initPressureMmHg;
}

function valuesOf(settings: MonitorB8SetupProfile, scene: MenuScene): PanelValues {
  const { nibp } = settings;
  const running = new Set<string>();
  if (scene.nibp.measuring) {
    running.add(NIBP_MANUAL_ID);
  }
  if (scene.nibp.cycling) {
    running.add(NIBP_AUTO_ID);
  }
  if (scene.nibp.stat) {
    running.add(NIBP_STAT_ID);
  }
  return {
    ...valuesOfEntries([
      [NIBP_AUTO_ID, scene.nibp.cycling ? 1 : 0],
      ["cycleTime", indexIn(CYCLE_TIMES_MIN, nibp.cycleTimeMin)],
      ["completedVolume", nibp.completedVolume],
      ["displayFormat", indexIn(DISPLAY_FORMATS, nibp.displayFormat)],
      ["cuffSize", CUFF_ADULT_INDEX],
      ["autoInitialInflate", nibp.autoInitialInflate ? 1 : 0],
      ["initPressure", indexIn(INIT_PRESSURES_MMHG, shownInitPressure(settings))],
    ]),
    active: running,
  };
}

function withNibp(settings: MonitorB8SetupProfile, nibp: Partial<NibpSettings>): ValueOutcome {
  return changed({ ...settings, nibp: { ...settings.nibp, ...nibp } });
}

/** `Completed NIBP Volume`: the value applies to the next result and the tone plays once at it (B8-NBP-072, B8-SND-014). */
function applyVolume(settings: MonitorB8SetupProfile, value: number): ValueOutcome {
  const volume = COMPLETED_VOLUMES.at(value);
  return volume === undefined
    ? changed(settings)
    : { ...withNibp(settings, { completedVolume: volume }), nibpVolume: volume };
}

/**
 * `Auto Initial Inflate`: checking it greys `Init. Pressure`, which then shows 135; unchecking it
 * enables the spinner with that value (B8-NBP-075, OQ-1447).
 */
function applyAutoInflate(settings: MonitorB8SetupProfile, value: number): ValueOutcome {
  return value === 0
    ? withNibp(settings, {
        autoInitialInflate: false,
        initPressureMmHg: AUTO_INITIAL_PRESSURE_MMHG,
      })
    : withNibp(settings, { autoInitialInflate: true });
}

/** A list or spinner that picks a value by its index: the cycle time, the display format and `Init. Pressure`. */
function applyPicked(settings: MonitorB8SetupProfile, change: ValueChange): ValueOutcome {
  const { value } = change;
  switch (change.control) {
    case "cycleTime": {
      const cycleTimeMin = CYCLE_TIMES_MIN.at(value);
      return cycleTimeMin === undefined ? changed(settings) : withNibp(settings, { cycleTimeMin });
    }
    case "displayFormat": {
      const displayFormat = DISPLAY_FORMATS.at(value);
      return displayFormat === undefined
        ? changed(settings)
        : withNibp(settings, { displayFormat });
    }
    default: {
      const initPressureMmHg = INIT_PRESSURES_MMHG.at(value);
      return initPressureMmHg === undefined
        ? changed(settings)
        : withNibp(settings, { initPressureMmHg });
    }
  }
}

function apply(settings: MonitorB8SetupProfile, change: ValueChange): ValueOutcome {
  switch (change.control) {
    case "cycleTime":
    case "displayFormat":
    case "initPressure":
      return applyPicked(settings, change);
    case "completedVolume":
      return applyVolume(settings, change.value);
    case "cuffSize":
      return change.value === CUFF_ADULT_INDEX ? changed(settings) : noticeOnly(settings);
    case "autoInitialInflate":
      return applyAutoInflate(settings, change.value);
    default:
      return changed(settings);
  }
}

/** The menu for a scene: the controls of `Setup` with the labels of the NIBP state, and the tab `Alarms` (B8-ALM-183). */
function menuFor(scene: MenuScene): MenuDefinition {
  return menuOf({
    id: "nibp",
    titleKey: "device.monitorB8.menu.title.nibp",
    tabs: [
      tabOf("setup", "device.monitorB8.menu.tab.setup", setupControls(scene)),
      nibpAlarmsTab(scene),
    ],
    valuesOf: withAlarmValues(valuesOf),
    apply: withAlarmApply(apply),
    adapt: menuFor,
  });
}

/** The scene of a monitor that has not measured: the factory settings, nothing running. */
const IDLE_SCENE: MenuScene = {
  leadSet: "none",
  settings: monitorB8FactoryProfile,
  nibp: { measuring: false, cycling: false, stat: false },
  ...NO_ALARM_SCENE,
};

/**
 * The `Non-Invasive Blood Pressure` menu (B8-NBP-070 to B8-NBP-077): the tabs `Setup` and `Alarms`
 * (the alarm columns of B8-ALM-183). `Setup` has, left, the NIBP Auto key with `Cycle Time`, `Completed
 * NIBP Volume` and `Display Format`; right, `Start Manual NIBP`, `Start STAT`, `Cuff Size`,
 * `Auto Initial Inflate` and `Init. Pressure`. The labels and the active look follow the NIBP state
 * of the scene; `Child` and `Infant` show the notice and `Adult` stays.
 */
export const NIBP_MENU: MenuDefinition = menuFor(IDLE_SCENE);

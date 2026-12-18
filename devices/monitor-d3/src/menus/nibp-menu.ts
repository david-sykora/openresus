import { ADULT_PRESSURE, PEDIATRIC_PRESSURE } from "../nibp/nibp-constants.js";
import { NIBP_INTERVALS } from "../nibp/nibp-settings.js";
import { closingRun, runItem, submenuItem } from "./menu-items.js";
import { PARA_ALARM_NIBP_MENU } from "./para-alarm-menu.js";
import { NIBP_SETUP_MENU } from "./shell-menus.js";

import type { MonitorD3Event } from "../machine/events.js";
import type { InitialPressureRange } from "../nibp/nibp-constants.js";
import type { NibpInterval, NibpSettings } from "../nibp/nibp-settings.js";
import type {
  DropDownItem,
  MenuChoice,
  MenuDefinition,
  NumericItem,
  MenuView,
} from "./menu-types.js";

/**
 * The menu `NIBP Setup` of 04 as a menu definition (D3-NBP-050, D3-NBP-051): `Initial Pressure`,
 * `Interval` and `NIBP STAT` on the left, `Para. Alarm >>` on the right, `Exit` across the bottom
 * (OQ-2441). The range of `Initial Pressure` depends on the category, which the panel engine keeps
 * in the definition: `Ped` opens the same menu with its own range, as `CO2 Setup` does for the
 * unit.
 */

/** The id of `NIBP Setup` for the paediatric category (the same panel as {@link NIBP_SETUP_MENU}). */
export const NIBP_SETUP_PED_MENU = "nibpSetupPed";

/** The id of the `NIBP Setup` panel for the patient category in force (D3-NBP-030). */
export function nibpSetupMenuOf(category: "adult" | "pediatric"): string {
  return category === "pediatric" ? NIBP_SETUP_PED_MENU : NIBP_SETUP_MENU;
}

/** The event that replaces the NIBP settings of the trainee settings (D3-PWR-091). */
function nibpSettingsEvent(view: MenuView, nibp: NibpSettings): MonitorD3Event {
  return { type: "trainee.settingsChanged", settings: { ...view.settings, nibp } };
}

/** `Initial Pressure` of a category (D3-NBP-030): steps of 10 mmHg with the knob, stopping at both ends; greyed while a measurement runs (D3-NBP-032). */
function initialPressureItem(range: InitialPressureRange): NumericItem {
  return {
    kind: "numeric",
    id: "initialPressure",
    column: 0,
    row: 0,
    label: "device.monitorD3.menu.nibpSetup.initialPressure",
    min: range.min,
    max: range.max,
    step: range.step,
    current: (view) => view.settings.nibp.initialPressureMmHg,
    apply: (view, value) =>
      nibpSettingsEvent(view, { ...view.settings.nibp, initialPressureMmHg: value }),
    disabled: (view) => view.nibpMeasuring,
  };
}

/** The label of each `Interval` choice (D3-NBP-051). */
const INTERVAL_LABELS: ReadonlyMap<NibpInterval, MenuChoice["label"]> = new Map<
  NibpInterval,
  MenuChoice["label"]
>([
  ["manual", "device.monitorD3.setup.choices.interval.manual"],
  [1, "device.monitorD3.setup.choices.interval.1"],
  [2, "device.monitorD3.setup.choices.interval.2"],
  [2.5, "device.monitorD3.setup.choices.interval.2p5"],
  [3, "device.monitorD3.setup.choices.interval.3"],
  [5, "device.monitorD3.setup.choices.interval.5"],
  [10, "device.monitorD3.setup.choices.interval.10"],
  [15, "device.monitorD3.setup.choices.interval.15"],
  [20, "device.monitorD3.setup.choices.interval.20"],
  [30, "device.monitorD3.setup.choices.interval.30"],
  [60, "device.monitorD3.setup.choices.interval.60"],
  [90, "device.monitorD3.setup.choices.interval.90"],
  [120, "device.monitorD3.setup.choices.interval.120"],
  [180, "device.monitorD3.setup.choices.interval.180"],
  [240, "device.monitorD3.setup.choices.interval.240"],
  [480, "device.monitorD3.setup.choices.interval.480"],
]);

/** The choices of `Interval`: `Manual` and the fifteen intervals, labelled as the setup form labels them (D3-NBP-051). */
const INTERVAL_CHOICES: readonly MenuChoice[] = NIBP_INTERVALS.flatMap((interval) => {
  const label = INTERVAL_LABELS.get(interval);
  return label === undefined ? [] : [{ value: interval, label }];
});

/** The `Interval` of a menu value, or `undefined` for a value that is not one of the 16 (D3-NBP-051). */
function intervalOf(value: string | number): NibpInterval | undefined {
  return NIBP_INTERVALS.find((interval) => interval === value);
}

/** `Interval` (D3-NBP-051, D3-SET-140): `Manual` and 15 times; applies at once from the next start. */
const INTERVAL_ITEM: DropDownItem = {
  kind: "dropdown",
  id: "interval",
  column: 0,
  row: 1,
  label: "device.monitorD3.menu.nibpSetup.interval",
  choices: INTERVAL_CHOICES,
  current: (view) => view.settings.nibp.interval,
  apply: (view, value) => {
    const interval = intervalOf(value);
    return nibpSettingsEvent(
      view,
      interval === undefined ? view.settings.nibp : { ...view.settings.nibp, interval },
    );
  },
};

/** `NIBP STAT` (D3-NBP-015, D3-NBP-016): starts STAT, or ends it while it runs; the panel closes (OQ-2441). */
const STAT_ITEM = runItem("stat", 0, 2, "device.monitorD3.menu.nibpSetup.stat", () =>
  closingRun({ type: "nibp.stat" }),
);

function definitionOf(id: string, range: InitialPressureRange): MenuDefinition {
  return {
    id,
    titleKey: "device.monitorD3.menu.nibpSetup.title",
    footer: "exit",
    order: "rows",
    items: [
      initialPressureItem(range),
      INTERVAL_ITEM,
      STAT_ITEM,
      submenuItem(
        "paraAlarm",
        1,
        0,
        "device.monitorD3.menu.nibpSetup.paraAlarm",
        PARA_ALARM_NIBP_MENU,
      ),
    ],
  };
}

/** `NIBP Setup` for `Adu`: `Initial Pressure` 80 to 280 mmHg (D3-NBP-030). */
export const NIBP_SETUP_DEFINITION: MenuDefinition = definitionOf(NIBP_SETUP_MENU, ADULT_PRESSURE);

/** `NIBP Setup` for `Ped`: `Initial Pressure` 80 to 210 mmHg (D3-NBP-030). */
export const NIBP_SETUP_PED_DEFINITION: MenuDefinition = definitionOf(
  NIBP_SETUP_PED_MENU,
  PEDIATRIC_PRESSURE,
);

import type { MonitorD3Mode } from "@openresus/protocol";

import { isCategoryLocked } from "../aed/aed-model.js";
import { entryOf } from "../lookup.js";
import { co2SetupMenuOf } from "../menus/co2-menu.js";
import { nibpSetupMenuOf } from "../menus/nibp-menu.js";
import {
  ECG_SETUP_MENU,
  CO2_SETUP_MENU,
  NIBP_SETUP_MENU,
  PR_SETUP_MENU,
  SPO2_SETUP_MENU,
} from "../menus/shell-menus.js";
import {
  ECG_FILTERS,
  GAIN_ORDER,
  ecg1ChoicesOf,
  ecg2ChoicesOf,
  withEcg1,
  withEcg2,
  withFilter,
} from "../monitoring/ecg-settings.js";
import { PACER_MODES } from "../pacer/pacer-model.js";
import { steppedOutput, steppedRate } from "../pacer/pacer-values.js";
import { layoutOf } from "../screen/mode-layout.js";
import { kindOfRow, monitorWavesOf } from "../screen/wave-rows.js";

import type {
  EditableField,
  FocusTarget,
  TargetSource,
  TargetView,
} from "../input/focus-target.js";
import type { MonitorD3Event } from "../machine/events.js";
import type { PatientCategory } from "../machine/trainee-settings.js";
import type { EcgFilter, EcgGain, EcgSettings } from "../monitoring/ecg-settings.js";
import type { PacerFacts } from "../pacer/pacer-facts.js";
import type { BlockId, RowId, ScreenLayout } from "../screen/mode-layout.js";
import type { CursorId } from "./cursor-boxes.js";

/**
 * The focus targets of the main screen in the order of D3-SCR-061 and the cursor home of
 * D3-SCR-062, built from the mode, the settings in force and the profile (D3-CTL-053, D3-CTL-055).
 */

/** The panel each parameter block opens on a knob press (MN06, D3-SCR-065). */
const BLOCK_MENUS: Readonly<Record<BlockId, string>> = {
  ecgBlock: ECG_SETUP_MENU,
  spo2Block: SPO2_SETUP_MENU,
  prBlock: PR_SETUP_MENU,
  co2Block: CO2_SETUP_MENU,
  nibpBlock: NIBP_SETUP_MENU,
};

const CATEGORY_VALUES: readonly PatientCategory[] = ["adult", "pediatric"];

/** The patient category: a press puts it in edit, a detent switches between `Adu` and `Ped`, a press confirms (D3-PWR-081). */
function categoryField(category: PatientCategory): EditableField {
  return {
    values: CATEGORY_VALUES,
    current: category,
    apply: (value) => ({
      type: "category.set",
      category: value === "pediatric" ? "pediatric" : "adult",
    }),
  };
}

/** The pacer mode: a press puts it in edit, a detent in either direction shows the other mode, a press confirms (D3-PAC-023). */
function pacerModeTarget(facts: PacerFacts): FocusTarget {
  return {
    id: "pacerMode",
    enabled: true,
    field: {
      values: PACER_MODES,
      current: facts.mode,
      wraps: true,
      apply: (value) => ({ type: "pacer.setMode", mode: value === "fixed" ? "fixed" : "demand" }),
    },
  };
}

/** The pacer rate: each detent applies at once, a press ends the edit (D3-PAC-020, D3-PAC-021). */
function pacerRateTarget(facts: PacerFacts): FocusTarget {
  return {
    id: "pacerRate",
    enabled: true,
    live: {
      current: facts.rate,
      next: (delta) => steppedRate(facts.rate, delta),
      apply: (value) => ({ type: "pacer.setRate", rate: value }),
    },
  };
}

/** The pacer output: each detent applies at once by `pacer.outputStep`, a press ends the edit (D3-PAC-020, D3-PAC-022). */
function pacerOutputTarget(facts: PacerFacts): FocusTarget {
  return {
    id: "pacerOutput",
    enabled: true,
    live: {
      current: facts.output,
      next: (delta) => steppedOutput(facts.output, facts.outputStep, delta),
      apply: (value) => ({ type: "pacer.setOutput", output: value }),
    },
  };
}

/** The event that replaces the ECG settings of the trainee settings (D3-PWR-091). */
function ecgEvent(view: TargetView, ecg: EcgSettings): MonitorD3Event {
  return { type: "trainee.settingsChanged", settings: { ...view.settings, ecg } };
}

/** Whether a word is one of the gains. */
function isGain(value: string | number): value is EcgGain {
  return GAIN_ORDER.some((gain) => gain === value);
}

/** Whether a word is one of the filters. */
function isFilter(value: string | number): value is EcgFilter {
  return ECG_FILTERS.some((filter) => filter === value);
}

/** A gain label: a press puts it in edit, a detent steps through the gains without wrap, a press confirms (D3-ECG-023). */
function gainTarget(
  id: "ecg1Gain" | "ecg2Gain",
  view: TargetView,
  apply: (ecg: EcgSettings, gain: EcgGain) => EcgSettings,
): FocusTarget {
  const { ecg } = view.settings;
  return {
    id,
    enabled: true,
    field: {
      values: GAIN_ORDER,
      current: id === "ecg1Gain" ? ecg.gain1 : ecg.gain2,
      apply: (value) => ecgEvent(view, isGain(value) ? apply(ecg, value) : ecg),
    },
  };
}

/** The ECG1 lead label: the choices of the mode, no wrap; a press confirms (D3-ECG-008). */
function ecg1LeadTarget(view: TargetView): FocusTarget {
  const { ecg } = view.settings;
  const choices = ecg1ChoicesOf(ecg.leadSet, view.mode);
  return {
    id: "ecg1Lead",
    enabled: true,
    field: {
      values: choices,
      current: ecg.ecg1,
      apply: (value): MonitorD3Event => {
        const choice = choices.find((candidate) => candidate === value);
        return ecgEvent(view, choice === undefined ? ecg : withEcg1(ecg, choice));
      },
    },
  };
}

/** The ECG1 filter label: `Monitor`, `Therapy`, `Diagnostic`; with `Pads` the knob does not stop on it (D3-ECG-030, D3-ECG-031). */
function ecg1FilterTarget(view: TargetView): FocusTarget {
  const { ecg } = view.settings;
  return {
    id: "ecg1Filter",
    enabled: ecg.ecg1 !== "pads",
    field: {
      values: ECG_FILTERS,
      current: ecg.filter,
      apply: (value) => ecgEvent(view, isFilter(value) ? withFilter(ecg, value) : ecg),
    },
  };
}

/** The ECG2 lead label: a cable lead other than the ECG1 lead (D3-ECG-010). */
function ecg2LeadTarget(view: TargetView): FocusTarget {
  const { ecg } = view.settings;
  const values = ecg2ChoicesOf(ecg);
  return {
    id: "ecg2Lead",
    enabled: true,
    field: {
      values,
      current: ecg.ecg2,
      apply: (value) =>
        ecgEvent(view, withEcg2(ecg, values.find((lead) => lead === value) ?? ecg.ecg2)),
    },
  };
}

/** The layout the main screen has with no panel open. */
export function mainLayoutOf(view: TargetView): ScreenLayout {
  return layoutOf({
    mode: view.mode,
    monitorPara: view.profile.manual.monitorPara,
    wave2: monitorWavesOf(view.profile, view.settings.ecg.leadSet).wave2,
    panelOpen: false,
  });
}

/** The id of the row that shows ECG2, if a row does (D3-SCR-061). */
export function ecg2RowOf(view: TargetView, layout: ScreenLayout): RowId | undefined {
  return layout.rows.find(
    (row) => kindOfRow(row.id, view.profile, view.settings.ecg.leadSet) === "ecg2",
  )?.id;
}

/**
 * The panel a block opens: `CO2 Setup` has the scale list of the unit of the profile in force
 * (D3-CO2-011, D3-CO2-012), `NIBP Setup` the `Initial Pressure` range of the category in force
 * (D3-NBP-030).
 */
function blockMenuOf(id: BlockId, view: TargetView): string {
  switch (id) {
    case "co2Block":
      return co2SetupMenuOf(view.profile.co2.unit);
    case "nibpBlock":
      return nibpSetupMenuOf(view.settings.category);
    case "ecgBlock":
    case "spo2Block":
    case "prBlock":
      return entryOf(BLOCK_MENUS, id);
  }
}

/** A block opens its setup panel on a press (MN06). */
function blockTarget(id: BlockId, view: TargetView): FocusTarget {
  return { id, enabled: true, select: { type: "panel.open", menu: blockMenuOf(id, view) } };
}

/** The date and time: a press shows the notice (MN07, D3-SCR-065). */
function dateTimeTarget(): FocusTarget {
  return { id: "dateTime", enabled: true, select: { type: "notice.show" } };
}

/** The ECG1 label slots: the lead and the filter are not in AED mode (D3-SCR-061). */
function ecg1Targets(view: TargetView): readonly FocusTarget[] {
  const gain = gainTarget("ecg1Gain", view, (ecg, value) => ({ ...ecg, gain1: value }));
  return view.mode === "aed" ? [gain] : [ecg1LeadTarget(view), gain, ecg1FilterTarget(view)];
}

/** The targets of the elements below the top row, in the order of D3-SCR-061. */
function bodyTargets(view: TargetView, layout: ScreenLayout): readonly FocusTarget[] {
  if (view.mode === "aed") {
    return [];
  }
  const pacer =
    view.mode === "pacer" && view.pacer !== undefined
      ? [pacerModeTarget(view.pacer), pacerRateTarget(view.pacer), pacerOutputTarget(view.pacer)]
      : [];
  const ecg2 =
    ecg2RowOf(view, layout) === undefined || view.mode !== "monitor"
      ? []
      : [
          ecg2LeadTarget(view),
          gainTarget("ecg2Gain", view, (ecg, value) => ({ ...ecg, gain2: value })),
        ];
  return [...pacer, ...ecg2, ...layout.blocks.map((block) => blockTarget(block.id, view))];
}

/**
 * The focus targets of the main screen (D3-SCR-061): Monitor category, date and time, ECG1 lead,
 * gain and filter, ECG2 lead and gain, the blocks; Manual Defib the same without ECG2; AED the
 * category and the ECG1 gain; Pacer the ECG1 labels, the three pacer fields, then the blocks.
 *
 * @param view - The mode, the settings in force and the profile.
 * @returns The targets in the order of the knob.
 */
export const DEVICE_TARGETS: TargetSource = (view) => {
  const layout = mainLayoutOf(view);
  const top: readonly FocusTarget[] = [
    {
      id: "category",
      // D3-AED-063: while the AED charges or is about to, the knob does not stop on the category.
      enabled: !isCategoryLocked(view.therapy.aedPhase),
      field: categoryField(view.settings.category),
    },
    ...(view.mode === "aed" ? [] : [dateTimeTarget()]),
  ];
  return [...top, ...ecg1Targets(view), ...bodyTargets(view, layout)];
};

/** The cursor home of a mode (D3-SCR-062): the category, the ECG1 lead slot, the ECG1 gain slot, or `pacerRate`. */
export function homeIdOf(mode: MonitorD3Mode): CursorId {
  switch (mode) {
    case "monitor":
      return "category";
    case "manual":
      return "ecg1Lead";
    case "aed":
      return "ecg1Gain";
    case "pacer":
      return "pacerRate";
  }
}

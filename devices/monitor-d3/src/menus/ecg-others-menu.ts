import { filterOf } from "../monitoring/ecg-settings.js";
import { ECG_OTHERS_MENU, ecgSettingsEvent } from "./ecg-setup-menu.js";
import { noticeLeaf } from "./menu-items.js";

import type { DropDownItem, MenuDefinition, MenuView, NumericItem } from "./menu-types.js";

/** The ECG `Others` panel (D3-ECG-103, D3-ECG-104, D3-ECG-080, D3-ECG-081, D3-ECG-034, D3-ECG-070). */

/** Whether the filter in use is `Diagnostic`: the notch field and `Calibrate` work only then (D3-ECG-034, D3-ECG-104). */
function isDiagnostic(view: MenuView): boolean {
  return filterOf(view.settings.ecg) === "diagnostic";
}

/** `Paced` (D3-ECG-080, D3-ECG-081): `No`, `Yes`; greyed in Pacer mode. */
const PACED_ITEM: DropDownItem = {
  kind: "dropdown",
  id: "paced",
  column: 0,
  row: 0,
  label: "device.monitorD3.menu.ecgOthers.paced",
  choices: [
    { value: "no", label: "device.monitorD3.menu.common.no" },
    { value: "yes", label: "device.monitorD3.menu.common.yes" },
  ],
  current: (view) => (view.settings.ecg.paced ? "yes" : "no"),
  apply: (view, value) => ecgSettingsEvent(view, { ...view.settings.ecg, paced: value === "yes" }),
  disabled: (view) => view.mode === "pacer",
};

/** `QRS Volume` 0 to 10 (D3-ECG-070): a change applies from the next beat. */
export const QRS_VOLUME_ITEM: NumericItem = {
  kind: "numeric",
  id: "qrsVolume",
  column: 0,
  row: 1,
  label: "device.monitorD3.menu.ecgOthers.qrsVolume",
  min: 0,
  max: 10,
  step: 1,
  current: (view) => view.settings.ecg.qrsVolume,
  apply: (view, value) => ecgSettingsEvent(view, { ...view.settings.ecg, qrsVolume: value }),
};

/** `Notch Filter` (D3-ECG-034): `On`, `Off` with `Diagnostic`; greyed and `On` with `Monitor` and `Therapy`. */
const NOTCH_ITEM: DropDownItem = {
  kind: "dropdown",
  id: "notchFilter",
  column: 0,
  row: 2,
  label: "device.monitorD3.menu.ecgOthers.notchFilter",
  choices: [
    { value: "on", label: "device.monitorD3.menu.common.on" },
    { value: "off", label: "device.monitorD3.menu.common.off" },
  ],
  current: (view) => (isDiagnostic(view) && !view.settings.ecg.notchOn ? "off" : "on"),
  apply: (view, value) => ecgSettingsEvent(view, { ...view.settings.ecg, notchOn: value === "on" }),
  disabled: (view) => !isDiagnostic(view),
};

/**
 * `Others` of the ECG menu (D3-ECG-103): `Paced`, `QRS Volume`, `Notch Filter`, `Calibrate`, then
 * `Previous Menu` and `Exit`. `Calibrate` is greyed unless the filter is `Diagnostic`; then it shows
 * the notice (D3-ECG-104).
 */
export const ECG_OTHERS_DEFINITION: MenuDefinition = {
  id: ECG_OTHERS_MENU,
  titleKey: "device.monitorD3.menu.ecgOthers.title",
  footer: "previousExit",
  order: "columns",
  items: [
    PACED_ITEM,
    QRS_VOLUME_ITEM,
    NOTCH_ITEM,
    {
      ...noticeLeaf("calibrate", 0, 3, "device.monitorD3.menu.ecgOthers.calibrate"),
      disabled: (view) => !isDiagnostic(view),
    },
  ],
};

import type { TranslationKey } from "@openresus/i18n";

import {
  METRONOME_OFF_LABEL_KEY,
  METRONOME_OFF_SLOT,
  metronomeMenuOf,
} from "../metronome/metronome-menu.js";
import { contextRowsOf } from "../monitoring/context-menus.js";
import { QRS_SOFTKEY_MENU, QRS_VOLUMES, speakerLevelOf } from "../monitoring/qrs-tone.js";
import { syncMenuOf } from "../sync/sync-menu.js";
import { aedInstruction, aedSoftkeys } from "./aed-hooks.js";
import { NO_AREA_HOOKS } from "./area-hooks.js";
import { ecg12Softkeys } from "./ecg12-softkeys.js";
import { MAIN_MENU_ITEMS, mainMenuEntries } from "./main-menu.js";
import { manualChangesLabels, manualInstruction, manualSoftkeys } from "./manual-hooks.js";
import { nibpSoftkeys } from "./nibp-softkeys.js";
import { pacerChangesLabels, pacerInstruction, pacerSoftkeys } from "./pacer-hooks.js";
import { BLANK_LABEL } from "./softkey-label.js";

import type { Volume } from "../sound/gain.js";
import type { AreaHooks, FieldText, InstructionText, MenuView } from "./area-hooks.js";
import type { FieldId } from "./field-order.js";
import type { SoftkeyLabel } from "./softkey-label.js";
import type { SoftkeySlot } from "./softkey-menu.js";

/** The softkey `NIBP` of the monitoring line (C3-SCR-044). */
const NIBP_SLOT: SoftkeySlot = 6;

/** The softkey `D-ECG` of the monitoring line (C3-SCR-044). */
const ECG12_SLOT: SoftkeySlot = 5;

function text(textKey: TranslationKey): SoftkeyLabel {
  return { kind: "text", textKey };
}

function monitoringLine(
  volume: Volume,
  enabled: boolean,
  metronomeOff: boolean,
): readonly SoftkeyLabel[] {
  return [
    {
      kind: "text",
      textKey: "device.monitorC3.softkey.qrsPt",
      speaker: speakerLevelOf(volume),
      ...(enabled ? {} : { greyed: true }),
    },
    text("device.monitorC3.softkey.views"),
    text("device.monitorC3.softkey.trend"),
    text("device.monitorC3.softkey.ltEcg"),
    text("device.monitorC3.softkey.ecg12"),
    text("device.monitorC3.softkey.nibp"),
    metronomeOff ? text(METRONOME_OFF_LABEL_KEY) : BLANK_LABEL,
  ];
}

function lineKey(volume: Volume, enabled: boolean, metronomeOff: boolean): string {
  return `${String(volume)}:${String(enabled)}:${String(metronomeOff)}`;
}

/** The lines of the monitoring mode for every volume, enabled and not: the same list is returned for the same inputs, so that the screen does not redraw labels that did not change. */
const MONITORING_LINES: ReadonlyMap<string, readonly SoftkeyLabel[]> = new Map(
  QRS_VOLUMES.flatMap((volume) =>
    [true, false].flatMap((enabled) =>
      [true, false].map((metronomeOff): readonly [string, readonly SoftkeyLabel[]] => [
        lineKey(volume, enabled, metronomeOff),
        monitoringLine(volume, enabled, metronomeOff),
      ]),
    ),
  ),
);

/**
 * The softkey line of the monitoring mode (C3-SCR-044): `QRS/PT` with the speaker symbol of the
 * applied volume, greyed while the setup field `qrsPulseTone.enabled` is off (C3-ECG-023,
 * C3-ECG-025), `Views`, `Trend`, `LT-ECG`, `D-ECG`, `NIBP` and the seventh position, which reads `Metr.
 * off` while the metronome runs and is empty otherwise (C3-CPR-023, OQ-716).
 *
 * @param volume - The applied QRS volume.
 * @param enabled - `qrsPulseTone.enabled`.
 * @param metronomeOff - The metronome runs, so softkey 7 reads `Metr. off`.
 * @returns The seven labels.
 */
export function monitoringSoftkeys(
  volume: Volume,
  enabled: boolean,
  metronomeOff = false,
): readonly SoftkeyLabel[] {
  return (
    MONITORING_LINES.get(lineKey(volume, enabled, metronomeOff)) ??
    monitoringLine(volume, enabled, metronomeOff)
  );
}

/** The curve field that shows the CO2 curve: curve field 4, and curve field 2 in the pacer view (C3-ECG-005). */
function isCo2Curve(field: FieldId, view: MenuView): boolean {
  return (
    (field === "curve4" && view.mode === "monitoring") ||
    (field === "curve2" && view.mode === "pacer")
  );
}

/**
 * The texts the CO2 channel draws in its fields while no sensor has been on since switch-on:
 * `No Sensor` after the label of the CO2 curve and `No` / `Sensor` in the value position of the CO2
 * field (C3-CO2-001, C3-MSG-020).
 */
function co2Texts(field: FieldId, view: MenuView): readonly FieldText[] {
  if (view.channels.co2Phase !== "noSensor") {
    return [];
  }
  if (isCo2Curve(field, view)) {
    return [{ place: "afterLabel", textKey: "device.monitorC3.msg.co2NoSensorCurve" }];
  }
  return field === "parameter5"
    ? [{ place: "valuePosition", textKey: "device.monitorC3.msg.co2NoSensorField" }]
    : [];
}

/**
 * The labels of a mode: an open pacer prompt (order 4, also in monitoring mode), the pacer mode
 * (orders 5 and 6), the open 12-lead ECG (order 9), the NIBP user interface before the monitoring line
 * (order 11), the line of manual mode (order 8) and the line of AED mode (order 7).
 */
function modeSoftkeysOf(view: MenuView): readonly SoftkeyLabel[] {
  if (view.mode === "pacer" || view.pacer.promptForm !== undefined) {
    return pacerSoftkeys(view.pacer);
  }
  if (view.ecg12 !== "closed") {
    return ecg12Softkeys(view.ecg12);
  }
  if (view.mode === "aed") {
    return aedSoftkeys(view.therapy.aed);
  }
  if (view.mode === "manual") {
    return manualSoftkeys(view.therapy);
  }
  return view.nibp.ui === "closed"
    ? monitoringSoftkeys(
        view.channels.qrsVolume,
        view.setup.qrsPulseTone.enabled,
        view.metronome.running,
      )
    : nibpSoftkeys(view.nibp);
}

/** The instruction line of the panel: AED, manual and pacer mode give their texts; monitoring mode has none (C3-MSG-019). */
function instructionTextOf(view: MenuView): InstructionText | undefined {
  switch (view.mode) {
    case "aed":
      return aedInstruction(view.therapy.aed);
    case "manual":
      return manualInstruction(view.therapy);
    case "pacer":
      return pacerInstruction(view.pacer);
    case "monitoring":
      return undefined;
  }
}

/**
 * `NIBP` in monitoring mode opens the user interface, which changes every label (UI35, NB01),
 * `D-ECG` opens the preview, which does the same, unless the pacer is active and the press only
 * shows the refusal (UI35, DG01, DG02, C3-SCR-058), and `Metr. off` removes its own label while the
 * NIBP interface is closed (UI35, C3-CPR-023).
 */
function monitoringChangesLabels(view: MenuView, slot: SoftkeySlot): boolean {
  const nibpClosed = view.nibp.ui === "closed";
  return (
    slot === NIBP_SLOT ||
    (slot === ECG12_SLOT && nibpClosed && view.pacer.therapy === "inactive") ||
    (slot === METRONOME_OFF_SLOT && view.metronome.running && nibpClosed)
  );
}

/**
 * The softkeys that change the labels: in monitoring mode `NIBP`, `D-ECG` and `Metr. off`, in manual
 * mode `Cancel`, `100` and `200` while a charge is held, in pacer mode those of the panel.
 */
function softkeyChangesLabels(view: MenuView, slot: SoftkeySlot): boolean {
  if (view.mode === "pacer" || view.pacer.promptForm !== undefined) {
    return pacerChangesLabels(view.pacer, slot);
  }
  if (view.mode === "manual") {
    return manualChangesLabels(view.therapy, slot);
  }
  return view.mode === "monitoring" && monitoringChangesLabels(view, slot);
}

/**
 * The hooks of every area of the device: the monitoring channels (the context menus of the ECG,
 * pleth, CO2, HR, SpO2 and PR fields, the QRS softkey menu, the labels of the monitoring mode and
 * the CO2 texts), the NIBP (the context menu of the NIBP field, the labels of the user interface,
 * which replace those of the monitoring mode while it is open, and the `NIBP` softkey that changes
 * the labels), the manual mode (the labels, the instruction line and the softkeys that change the
 * labels), the metronome (its softkey menu in AED and manual mode and the `Metr. off` label of the
 * monitoring line), the sync mode (its softkey menu in manual mode), the AED mode (its labels and
 * its instruction line), the pacer (its labels, its instruction line and its prompts, which replace
 * the labels of monitoring mode while they are open) and the main menu (its 13 items and their
 * submenu entries, every entry a Not Implemented notice).
 */
export const DEVICE_AREA_HOOKS: AreaHooks = {
  ...NO_AREA_HOOKS,
  contextMenu: contextRowsOf,
  mainMenu: MAIN_MENU_ITEMS,
  subMenu: mainMenuEntries,
  softkeyMenus: (view) => [
    QRS_SOFTKEY_MENU,
    metronomeMenuOf(view.metronome),
    syncMenuOf(view.sync),
  ],
  modeSoftkeys: modeSoftkeysOf,
  instructionText: instructionTextOf,
  curveAreaText: co2Texts,
  changesLabels: softkeyChangesLabels,
};

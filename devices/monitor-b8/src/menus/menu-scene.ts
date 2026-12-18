import { nibpSignalsOf } from "../nibp/nibp-signals.js";

import type { MachineContext } from "../machine/context.js";
import type { MenuDefinition, MenuLookup, MenuScene } from "./menu-definition.js";

/**
 * What the live menus read besides the settings: the cable on the patient, which decides the lead
 * lists of the `ECG` menu (B8-ECG-003), and the NIBP state, which decides the labels of the NIBP
 * buttons (B8-NBP-012). Before the first snapshot there is no cable. The alarm pages also read
 * `Apnea (CO2)`, whether `Undo Settings` can be used and the group of `Alarm Priorities`.
 *
 * @param context - The settings in force and the latest patient snapshot.
 * @returns The scene.
 */
export function sceneOf(
  context: Pick<
    MachineContext,
    "settings" | "patient" | "nibp" | "apneaAlarmOn" | "limitUndo" | "panel"
  >,
): MenuScene {
  return {
    leadSet: context.patient?.attachments.ecgLeads.set ?? "none",
    settings: context.settings,
    nibp: nibpSignalsOf(context.nibp),
    apneaAlarmOn: context.apneaAlarmOn,
    undoAvailable: context.limitUndo !== undefined,
    group: context.panel?.group,
  };
}

/**
 * The menu of the live scene: a menu that adapts to it is rebuilt, any other is as it is.
 *
 * @param menu - The menu of the lookup.
 * @param scene - The scene.
 * @returns The menu to show.
 */
export function liveMenu(menu: MenuDefinition, scene: MenuScene): MenuDefinition {
  return menu.adapt?.(scene) ?? menu;
}

/**
 * A lookup that finds the menus of the live scene.
 *
 * @param lookup - The menus of the device.
 * @param scene - The scene.
 * @returns The lookup.
 */
export function liveMenus(lookup: MenuLookup, scene: MenuScene): MenuLookup {
  return (id) => {
    const menu = lookup(id);
    return menu === undefined ? undefined : liveMenu(menu, scene);
  };
}

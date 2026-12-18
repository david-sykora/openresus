import { findControl, tabRowCount, pageOf } from "../menus/menu-pages.js";
import { keyFocusId } from "../menus/panel-ids.js";
import { listTargets, panelTargets } from "../menus/panel-targets.js";
import {
  CO2_WINDOW,
  HR_WINDOW,
  ICON_SLOT,
  NIBP_WINDOW,
  PATIENT_BOX,
  SPO2_WINDOW,
  TEMPERATURE_WINDOW,
  TIME_BOX,
} from "../screen/layout.js";
import { KEY_SPECS, keyBox } from "../screen/menu-bar-layout.js";
import { KEY_EVENTS } from "./menu-bar.js";
import { twelveLeadListTargets, twelveLeadTargets } from "./twelve-lead-targets.js";

import type { FocusTarget, FocusTargetId, TargetRect } from "../input/focus-target.js";
import type { ScreenBox } from "../screen/layout.js";
import type { TwelveLeadScreenView } from "../twelve-lead/twelve-lead-view.js";
import type { WindowId } from "./events.js";
import type { TargetView } from "./target-view.js";

/** The id of the patient box (B8-SCR-026, B8-SCR-088). */
export const PATIENT_BOX_ID: FocusTargetId = "patientBox";

/** The id of the time box (B8-SCR-026). */
export const TIME_BOX_ID: FocusTargetId = "timeBox";

/** The id of the icon slot of the alarm area (B8-SCR-020). */
export const ICON_SLOT_ID: FocusTargetId = "iconSlot";

/** The id of the Home key (B8-SCR-049), which closes the panel while a list is open (UI11). */
export const HOME_KEY_ID: FocusTargetId = keyFocusId("home");

/**
 * The id of the target of a parameter window.
 *
 * @param window - The window.
 * @returns `window.hr`, `window.spo2`, `window.co2`, `window.temp` or `window.nibp`.
 */
export function windowTargetId(window: WindowId): FocusTargetId {
  return `window.${window}`;
}

function rectOf(box: ScreenBox): TargetRect {
  return { x: box.left, y: box.top, width: box.width, height: box.height };
}

/** The windows with their boxes, in the knob order: upper windows top to bottom, then the lower ones left to right (B8-SCR-088). */
const WINDOW_BOXES: readonly (readonly [WindowId, ScreenBox])[] = [
  ["hr", HR_WINDOW],
  ["spo2", SPO2_WINDOW],
  ["co2", CO2_WINDOW],
  ["temp", TEMPERATURE_WINDOW],
  ["nibp", NIBP_WINDOW],
];

/** The keys of the main menu bar as focus targets, left to right (B8-SCR-049 to B8-SCR-061). */
function keyTargets(knob: boolean): readonly FocusTarget[] {
  return KEY_SPECS.map((spec): FocusTarget => ({
    id: keyFocusId(spec.id),
    rect: rectOf(keyBox(spec)),
    enabled: true,
    knob,
    select: KEY_EVENTS[spec.id],
  }));
}

/**
 * The focus targets of the main screen in the order of the knob (B8-SCR-088): the patient box, the
 * upper windows top to bottom, the lower windows left to right (not the empty slots), the keys of
 * the menu bar left to right; the time box and the icon slot take touches but are not visited by
 * the knob. A touch on a message box, on a waveform field or on an empty slot reaches no target and
 * has no effect (B8-SCR-020, B8-SCR-036, B8-SCR-044).
 *
 * @param knob - Whether the knob visits the targets; it does not while a menu panel is open
 *   (B8-SCR-082), when the same targets stay touchable (B8-SCR-090).
 * @returns The targets.
 */
export function mainScreenTargets(knob = true): readonly FocusTarget[] {
  return [
    {
      id: PATIENT_BOX_ID,
      rect: rectOf(PATIENT_BOX),
      enabled: true,
      knob,
      select: { type: "notice.show" },
    },
    ...WINDOW_BOXES.map(([window, box]): FocusTarget => ({
      id: windowTargetId(window),
      rect: rectOf(box),
      enabled: true,
      knob,
      select: { type: "window.open", window },
    })),
    ...keyTargets(knob),
    {
      id: TIME_BOX_ID,
      rect: rectOf(TIME_BOX),
      enabled: true,
      knob: false,
      select: { type: "notice.show" },
    },
    {
      id: ICON_SLOT_ID,
      rect: rectOf(ICON_SLOT),
      enabled: true,
      knob: false,
      select: { type: "alarmsSetup.open" },
    },
  ];
}

/**
 * The focus targets while the 12-lead view is open (B8-L12-005, B8-L12-026): the view, whose
 * rectangle takes no touch outside its keys, fields and rows, and the main screen, which stays
 * touchable where the view does not cover it, as it does beside a menu panel (B8-SCR-090); while
 * the list `Gender` is open only its rows and the Home key take input and a touch elsewhere closes
 * it.
 */
function twelveLeadScreenTargets(view: TwelveLeadScreenView): readonly FocusTarget[] {
  if (view.settings?.mode === "list") {
    return twelveLeadListTargets(
      mainScreenTargets(false).filter((entry) => entry.id === HOME_KEY_ID),
    );
  }
  return [...twelveLeadTargets(view), ...mainScreenTargets(false)];
}

/**
 * The focus targets of the screen as the machine shows it (B8-CTL-033, B8-CTL-035, B8-CTL-036): the
 * main screen without a panel; with a panel the knob visits the panel only (tabs, content, exit key)
 * and the main screen stays touchable (B8-SCR-090); while a list is open only its rows, its scroll
 * arrows and the Home key take input and a touch elsewhere closes it (B8-SCR-087, UI11).
 *
 * @param view - What the machine shows.
 * @returns The targets in the order of the knob.
 */
export function screenTargets(view: TargetView): readonly FocusTarget[] {
  const { panel, twelveLead } = view;
  if (twelveLead !== undefined) {
    return twelveLeadScreenTargets(twelveLead);
  }
  const menu = panel === undefined ? undefined : view.menus(panel.menu);
  if (panel === undefined || menu === undefined) {
    return mainScreenTargets();
  }
  const control = panel.mode === "list" ? findControl(menu, panel, panel.control) : undefined;
  if (control?.kind === "list") {
    const home = mainScreenTargets(false).filter((target) => target.id === HOME_KEY_ID);
    return listTargets(control, panel, tabRowCount(pageOf(menu, panel)), home);
  }
  return [...panelTargets(menu, panel), ...mainScreenTargets(false)];
}

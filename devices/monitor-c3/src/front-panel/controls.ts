import type { LayoutElement } from "@openresus/device-sdk";
import type { TranslationKey } from "@openresus/i18n";

import { deviceLayout } from "../layout.generated.js";

import type { KeyName } from "../machine/index.js";

const { elements } = deviceLayout;

/** One key or softkey of the front panel: its machine name, its layout element and its accessible name. */
export interface FrontControl {
  /** The suffix of its `press.<key>` and `release.<key>` events (C3-CTL-053). */
  readonly key: KeyName;
  /** The layout element that places the hotspot (C3-CTL-002). */
  readonly element: LayoutElement;
  /** Translation key of the accessible name. */
  readonly labelKey: TranslationKey;
}

/**
 * The 20 keys and softkeys of the front panel (C3-CTL-002), in the order of the groups of
 * C3-CTL-001: the On/Off key, the defibrillation keys, the operating mode keys, Back and Home,
 * the Alarm and Event keys and the seven softkeys. The jog dial is not in the list, it is a rotary
 * control ({@link DIAL_ELEMENT}). The connectors, the printer and the card reader have no hotspot
 * (C3-CTL-009).
 */
export const FRONT_CONTROLS: readonly FrontControl[] = [
  { key: "on", element: elements.button_on, labelKey: "device.monitorC3.control.on" },
  { key: "aed", element: elements.button_aed, labelKey: "device.monitorC3.control.aed" },
  { key: "manual", element: elements.button_manual, labelKey: "device.monitorC3.control.manual" },
  {
    key: "analyse",
    element: elements.button_analyse,
    labelKey: "device.monitorC3.control.analyse",
  },
  { key: "charge", element: elements.button_charge, labelKey: "device.monitorC3.control.charge" },
  { key: "shock", element: elements.button_shock, labelKey: "device.monitorC3.control.shock" },
  {
    key: "monitor",
    element: elements.button_monitor,
    labelKey: "device.monitorC3.control.monitor",
  },
  { key: "pacer", element: elements.button_pacer, labelKey: "device.monitorC3.control.pacer" },
  {
    key: "browser",
    element: elements.button_browser,
    labelKey: "device.monitorC3.control.browser",
  },
  { key: "back", element: elements.button_back, labelKey: "device.monitorC3.control.back" },
  { key: "home", element: elements.button_home, labelKey: "device.monitorC3.control.home" },
  { key: "alarm", element: elements.button_bell, labelKey: "device.monitorC3.control.alarm" },
  { key: "event", element: elements.button_event, labelKey: "device.monitorC3.control.event" },
  { key: "soft1", element: elements.button_a1, labelKey: "device.monitorC3.control.softkey1" },
  { key: "soft2", element: elements.button_a2, labelKey: "device.monitorC3.control.softkey2" },
  { key: "soft3", element: elements.button_a3, labelKey: "device.monitorC3.control.softkey3" },
  { key: "soft4", element: elements.button_a4, labelKey: "device.monitorC3.control.softkey4" },
  { key: "soft5", element: elements.button_a5, labelKey: "device.monitorC3.control.softkey5" },
  { key: "soft6", element: elements.button_a6, labelKey: "device.monitorC3.control.softkey6" },
  { key: "soft7", element: elements.button_a7, labelKey: "device.monitorC3.control.softkey7" },
];

/** The jog dial: rotate and press (C3-CTL-040, C3-CTL-051). */
export const DIAL_ELEMENT: LayoutElement = elements.button_enter;

/** Translation key of the accessible name of the jog dial. */
export const DIAL_LABEL_KEY: TranslationKey = "device.monitorC3.control.jogDial";

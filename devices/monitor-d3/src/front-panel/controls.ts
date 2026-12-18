import type { LayoutElement } from "@openresus/device-sdk";
import type { TranslationKey } from "@openresus/i18n";

import { deviceLayout } from "../layout.generated.js";

import type { KeyId, ModePosition, MonitorD3Event } from "../machine/index.js";

const { elements } = deviceLayout;

/** One control of the front: its layout element, its accessible name and the events its hotspot sends. */
export interface FrontControl {
  /** The layout element that places the hotspot (D3-CTL-012). */
  readonly element: LayoutElement;
  /** Translation key of the accessible name (D3-CTL-014). */
  readonly labelKey: TranslationKey;
  /** Sent when the control goes down, if any. */
  readonly down?: MonitorD3Event;
  /** Sent when the control comes up, if any. */
  readonly up?: MonitorD3Event;
  /** Sent when the control is clicked, if any. */
  readonly click?: MonitorD3Event;
}

/**
 * A key or soft key: `press.<id>` at the pointer down and `release.<id>` at the pointer up, as
 * separate events (D3-CTL-020).
 *
 * @param element - The layout element of the key.
 * @param key - The key id of the events.
 * @param labelKey - Translation key of the accessible name.
 * @returns The control.
 */
function keyControl(element: LayoutElement, key: KeyId, labelKey: TranslationKey): FrontControl {
  return { element, labelKey, down: { type: `press.${key}` }, up: { type: `release.${key}` } };
}

/**
 * A position label of the mode knob: a click turns the knob to that position (D3-CTL-060).
 *
 * @param element - The layout element of the label.
 * @param position - The position of the knob.
 * @param labelKey - Translation key of the accessible name.
 * @returns The control.
 */
function modeLabelControl(
  element: LayoutElement,
  position: ModePosition,
  labelKey: TranslationKey,
): FrontControl {
  return { element, labelKey, click: { type: "modeKnob.turn", position } };
}

/**
 * The 20 controls of the front (D3-CTL-014), in the order of the specification: the keys of the left
 * edge and of the key row, the navigation knob, the mode knob with its five position labels, the
 * energy, Charge and Shock keys and the three soft keys. The five indicators have no entry
 * (D3-CTL-013). The navigation knob is drawn as a rotary control that sends `navKnob.press` for its
 * `click` and one `navKnob.rotateCw` or `navKnob.rotateCcw` per detent (D3-CTL-050, D3-CTL-051).
 * The body of the mode knob has no events here: the view draws it as a `ModeKnob`,
 * which turns one detent per wheel event, per 45 degrees of drag and per arrow key and sends nothing
 * for a click (D3-CTL-061, D3-CTL-062, D3-CTL-064).
 */
export const FRONT_CONTROLS: readonly FrontControl[] = [
  keyControl(elements.lead, "lead", "device.monitorD3.frontPanel.lead"),
  keyControl(elements.gain, "gain", "device.monitorD3.frontPanel.gain"),
  keyControl(elements.nibp, "nibp", "device.monitorD3.frontPanel.nibp"),
  keyControl(elements.alarmPause, "alarmPause", "device.monitorD3.frontPanel.alarmPause"),
  keyControl(elements.event, "event", "device.monitorD3.frontPanel.event"),
  keyControl(elements.menu, "menu", "device.monitorD3.frontPanel.menu"),
  {
    element: elements.navKnob,
    labelKey: "device.monitorD3.frontPanel.navKnob",
    click: { type: "navKnob.press" },
  },
  { element: elements.modeKnob, labelKey: "device.monitorD3.frontPanel.modeKnob" },
  modeLabelControl(elements.modeKnobManual, "manual", "device.monitorD3.frontPanel.modeKnobManual"),
  modeLabelControl(
    elements.modeKnobMonitor,
    "monitor",
    "device.monitorD3.frontPanel.modeKnobMonitor",
  ),
  modeLabelControl(elements.modeKnobOff, "off", "device.monitorD3.frontPanel.modeKnobOff"),
  modeLabelControl(elements.modeKnobPacer, "pacer", "device.monitorD3.frontPanel.modeKnobPacer"),
  modeLabelControl(elements.modeKnobAed, "aed", "device.monitorD3.frontPanel.modeKnobAed"),
  keyControl(elements.energyDown, "energyDown", "device.monitorD3.frontPanel.energyDown"),
  keyControl(elements.energyUp, "energyUp", "device.monitorD3.frontPanel.energyUp"),
  keyControl(elements.charge, "charge", "device.monitorD3.frontPanel.charge"),
  keyControl(elements.shock, "shock", "device.monitorD3.frontPanel.shock"),
  keyControl(elements.soft1, "soft1", "device.monitorD3.frontPanel.soft1"),
  keyControl(elements.soft2, "soft2", "device.monitorD3.frontPanel.soft2"),
  keyControl(elements.soft3, "soft3", "device.monitorD3.frontPanel.soft3"),
];

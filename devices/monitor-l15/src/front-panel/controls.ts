import type { LayoutElement } from "@openresus/device-sdk";
import type { TranslationKey } from "@openresus/i18n";

import { deviceLayout } from "../layout.generated.js";

import type { ControlId } from "../machine/index.js";

const { elements } = deviceLayout;

/** One control of the front panel: its machine ID, its layout element and its accessible name. */
export interface FrontControl {
  readonly id: ControlId;
  /** The layout element that places the hotspot (01-controls, "Front panel controls"). */
  readonly element: LayoutElement;
  /** Translation key of the accessible name. */
  readonly labelKey: TranslationKey;
  /** Requirement of the control. */
  readonly requirement: string;
}

/**
 * The 26 hotspot controls of the front panel (L15-CTL-001 to L15-CTL-043,
 * L15-CTL-070 for the decorative connectors, which have no hotspot). The speed
 * dial is not in the list, it is a rotary control (L15-CTL-050).
 */
export const FRONT_CONTROLS: readonly FrontControl[] = [
  {
    id: "on",
    element: elements.power_button_outline,
    labelKey: "device.monitorL15.control.on",
    requirement: "L15-CTL-001",
  },
  {
    id: "energyUp",
    element: elements.energy_select_up_button_outline,
    labelKey: "device.monitorL15.control.energyUp",
    requirement: "L15-CTL-002",
  },
  {
    id: "energyDown",
    element: elements.energy_select_down_button_outline,
    labelKey: "device.monitorL15.control.energyDown",
    requirement: "L15-CTL-002",
  },
  {
    id: "charge",
    element: elements.charge_button_outline,
    labelKey: "device.monitorL15.control.charge",
    requirement: "L15-CTL-003",
  },
  {
    id: "shock",
    element: elements.shock_button_outline,
    labelKey: "device.monitorL15.control.shock",
    requirement: "L15-CTL-004",
  },
  {
    id: "cpr",
    element: elements.cpr_button_outline,
    labelKey: "device.monitorL15.control.cpr",
    requirement: "L15-CTL-005",
  },
  {
    id: "analyze",
    element: elements.analyze_button_outline,
    labelKey: "device.monitorL15.control.analyze",
    requirement: "L15-CTL-006",
  },
  {
    id: "lead",
    element: elements.lead_button_outline,
    labelKey: "device.monitorL15.control.lead",
    requirement: "L15-CTL-007",
  },
  {
    id: "size",
    element: elements.size_button_outline,
    labelKey: "device.monitorL15.control.size",
    requirement: "L15-CTL-008",
  },
  {
    id: "sync",
    element: elements.sync_button_outline,
    labelKey: "device.monitorL15.control.sync",
    requirement: "L15-CTL-009",
  },
  {
    id: "pacer",
    element: elements.pacer_button_outline,
    labelKey: "device.monitorL15.control.pacer",
    requirement: "L15-CTL-020",
  },
  {
    id: "rateUp",
    element: elements.rate_select_up_button_outline,
    labelKey: "device.monitorL15.control.rateUp",
    requirement: "L15-CTL-021",
  },
  {
    id: "rateDown",
    element: elements.rate_select_down_button_outline,
    labelKey: "device.monitorL15.control.rateDown",
    requirement: "L15-CTL-021",
  },
  {
    id: "currentUp",
    element: elements.current_select_up_button_outline,
    labelKey: "device.monitorL15.control.currentUp",
    requirement: "L15-CTL-022",
  },
  {
    id: "currentDown",
    element: elements.current_select_down_button_outline,
    labelKey: "device.monitorL15.control.currentDown",
    requirement: "L15-CTL-022",
  },
  {
    id: "pause",
    element: elements.pause_button_outline,
    labelKey: "device.monitorL15.control.pause",
    requirement: "L15-CTL-023",
  },
  {
    id: "nibp",
    element: elements.nibp_button_outline,
    labelKey: "device.monitorL15.control.nibp",
    requirement: "L15-CTL-030",
  },
  {
    id: "alarms",
    element: elements.alarms_button_outline,
    labelKey: "device.monitorL15.control.alarms",
    requirement: "L15-CTL-031",
  },
  {
    id: "options",
    element: elements.options_button_outline,
    labelKey: "device.monitorL15.control.options",
    requirement: "L15-CTL-032",
  },
  {
    id: "event",
    element: elements.event_button_outline,
    labelKey: "device.monitorL15.control.event",
    requirement: "L15-CTL-033",
  },
  {
    id: "home",
    element: elements.home_button_outline,
    labelKey: "device.monitorL15.control.home",
    requirement: "L15-CTL-034",
  },
  {
    id: "brightness",
    element: elements.brightness_button_outline,
    labelKey: "device.monitorL15.control.brightness",
    requirement: "L15-CTL-036",
  },
  {
    id: "twelveLead",
    element: elements["12lead_button_outline"],
    labelKey: "device.monitorL15.control.twelveLead",
    requirement: "L15-CTL-040",
  },
  {
    id: "transmit",
    element: elements.transmit_button_outline,
    labelKey: "device.monitorL15.control.transmit",
    requirement: "L15-CTL-041",
  },
  {
    id: "eventSummary",
    element: elements.event_summary_button_outline,
    labelKey: "device.monitorL15.control.eventSummary",
    requirement: "L15-CTL-042",
  },
  {
    id: "print",
    element: elements.print_button_outline,
    labelKey: "device.monitorL15.control.print",
    requirement: "L15-CTL-043",
  },
];

/** The layout element of the speed dial (L15-CTL-035, L15-CTL-050). */
export const DIAL_ELEMENT: LayoutElement = elements.speed_dial_outline;

/** Translation key of the accessible name of the speed dial. */
export const DIAL_LABEL_KEY: TranslationKey = "device.monitorL15.control.speedDial";

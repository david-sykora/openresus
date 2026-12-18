import type { AlarmSettings } from "../alarm/alarm-settings.js";
import type { MonitorD3Event } from "../machine/events.js";
import type { Co2Settings } from "../monitoring/co2-settings.js";
import type { Spo2Settings } from "../monitoring/spo2-settings.js";
import type { MenuView } from "./menu-types.js";

/** The events through which the SpO2 and CO2 menus replace the trainee settings as a whole (D3-PWR-091). */

/**
 * The event that replaces the SpO2 settings of the trainee settings.
 *
 * @param view - What the menu reads of the device.
 * @param spo2 - The new SpO2 settings.
 * @returns The event.
 */
export function spo2SettingsEvent(view: MenuView, spo2: Spo2Settings): MonitorD3Event {
  return { type: "trainee.settingsChanged", settings: { ...view.settings, spo2 } };
}

/**
 * The event that replaces the CO2 settings of the trainee settings.
 *
 * @param view - What the menu reads of the device.
 * @param co2 - The new CO2 settings.
 * @returns The event.
 */
export function co2SettingsEvent(view: MenuView, co2: Co2Settings): MonitorD3Event {
  return { type: "trainee.settingsChanged", settings: { ...view.settings, co2 } };
}

/**
 * The event that replaces the alarm settings of the trainee settings (the `Para. Alarm` table and
 * the lead-off levels of `Alarm Setup`, D3-ALM-007, D3-PWR-091).
 *
 * @param view - What the menu reads of the device.
 * @param alarms - The new alarm settings.
 * @returns The event.
 */
export function alarmSettingsEvent(view: MenuView, alarms: AlarmSettings): MonitorD3Event {
  return { type: "trainee.settingsChanged", settings: { ...view.settings, alarms } };
}

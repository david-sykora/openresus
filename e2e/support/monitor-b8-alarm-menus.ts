import { expect } from "../fixtures/test.js";

import type { MonitorB8Page } from "../pages/monitor-b8.page.js";

/** The audible alarm groups of the radio group of `Audible & Visual` (B8-ALM-150). */
export type AudioOffGroup = "none" | "apnea" | "ecg" | "apneaEcg" | "all";

/** The priorities of the drop-down of `Alarm Priorities`, in the order of its rows (B8-ALM-168). */
export type AlarmPriorityName = "High" | "Medium" | "Low";

/** The row of a priority in its drop-down. */
function rowOf(priority: AlarmPriorityName): number {
  switch (priority) {
    case "High":
      return 0;
    case "Medium":
      return 1;
    case "Low":
      return 2;
  }
}

/** Closes the open menu with its exit key and waits until the main screen is back. */
async function closeMenu(device: MonitorB8Page): Promise<void> {
  await device.touchElement(device.panelExit());
  await expect(device.panel()).toHaveCount(0);
}

/**
 * Opens `Alarms Setup`, selects the group of `Set audible alarms permanently Off` on the tab `Audible
 * & Visual` and closes the menu (B8-ALM-150, B8-ALM-153). The touches move no clock.
 *
 * @param device - The device page.
 * @param group - The group to select.
 */
export async function selectAudioOffGroup(
  device: MonitorB8Page,
  group: AudioOffGroup,
): Promise<void> {
  await device.touchElement(device.menuKey("alarmsSetup"));
  await device.touchElement(device.panelTab("audibleVisual"));
  await device.touchElement(device.panelControl(`audioOff.${group}`));
  await closeMenu(device);
}

/**
 * Opens `Alarms Setup`, sets the priority of `Temp high/low` in the group `Other Parameters` of the
 * tab `Alarm Priorities` and closes the menu (B8-ALM-167, B8-ALM-168). The touches move no clock.
 *
 * @param device - The device page.
 * @param priority - The priority to choose from the drop-down.
 */
export async function setTemperaturePriority(
  device: MonitorB8Page,
  priority: AlarmPriorityName,
): Promise<void> {
  await device.touchElement(device.menuKey("alarmsSetup"));
  await device.touchElement(device.panelTab("alarmPriorities"));
  await device.touchElement(device.panelControl("group.other"));
  await device.touchElement(device.panelControl("priority.temperature"));
  await expect(device.panel()).toHaveAttribute("data-mode", "list");
  await device.touchElement(device.listRows().nth(rowOf(priority)));
  await closeMenu(device);
}

/**
 * Opens `Alarms Setup`, presses `Activate All Audible Alarms` on the tab `Audible & Visual` and closes
 * the menu: the pause ends and the audio-off group is `None` (B8-ALM-133). The touches move no clock.
 *
 * @param device - The device page.
 */
export async function activateAllAudible(device: MonitorB8Page): Promise<void> {
  await device.touchElement(device.menuKey("alarmsSetup"));
  await device.touchElement(device.panelTab("audibleVisual"));
  await device.touchElement(device.panelControl("activateAll"));
  await closeMenu(device);
}

import type { InstructorEventHandlers } from "./bind-events.js";
import type { DeviceViewStore } from "./device-view-store.js";

/** The handlers of the server events that only update the store of the devices. */
export type DeviceViewHandlers = Pick<
  InstructorEventHandlers,
  "onStatus" | "onConditions" | "onTrends" | "onShockState" | "onScenarioProgress"
>;

/**
 * Hands the server events about the devices and the run to the store of the devices.
 *
 * @param view - The store that keeps what the panel shows.
 */
export function deviceViewHandlers(view: DeviceViewStore): DeviceViewHandlers {
  return {
    onStatus: (status): void => {
      view.offerStatus(status);
    },
    onConditions: (conditions): void => {
      view.offerConditions(conditions);
    },
    onTrends: (trends): void => {
      view.replaceTrends(trends);
    },
    onShockState: (state): void => {
      view.replaceShockState(state);
    },
    onScenarioProgress: (progress): void => {
      view.replaceScenarioProgress(progress);
    },
  };
}

import { createContext, untrack, useContext } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { useServices } from "../../services/services-context.js";
import { useSessionNow } from "../shell/use-session-now.js";
import { createDeviceTabState } from "./use-device-tab-state.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { ControlledDevice } from "./controlled-device.js";
import type { DeviceTabState } from "./use-device-tab-state.js";
import type { Accessor } from "solid-js";

/** The state of the monitors, shared by the panel "Monitor" and the settings editor (MX-77); absent outside the run screen. */
export const DeviceTabStateContext = createContext<DeviceTabState | undefined>(undefined);

/**
 * Creates the state of the device list, the power and the profile for the nearest owner.
 *
 * @param client - The instructor client.
 * @param controlled - The controlled device of the run screen.
 * @param wanted - Whether the panel "Monitor" has been opened; the profile lists load only then.
 */
export function createDeviceState(
  client: InstructorSessionClient,
  controlled: ControlledDevice,
  wanted: Accessor<boolean>,
): DeviceTabState {
  const { t } = useTranslator();
  const services = useServices();
  const nowMs = useSessionNow(untrack(() => client.clock));
  return untrack(() =>
    createDeviceTabState({
      client,
      services,
      controlled,
      nowMs,
      refusedMessage: t("controlPanel.shell.refusedCommand"),
      wanted,
    }),
  );
}

/**
 * The shared state of the run screen, or, for a view mounted outside it (the component tests), a
 * state of its own.
 *
 * @param client - The instructor client.
 * @param controlled - The controlled device.
 */
export function useDeviceState(
  client: InstructorSessionClient,
  controlled: ControlledDevice,
): DeviceTabState {
  return useContext(DeviceTabStateContext) ?? createDeviceState(client, controlled, () => true);
}

import { createContext, createSignal, useContext } from "solid-js";

import type { SessionDevice } from "@openresus/protocol";

import {
  readSelectedDeviceId,
  resolveControlledDevice,
  writeSelectedDeviceId,
} from "./device-selection.js";

import type { KeyValueStore } from "../../services/app-services.js";
import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { Accessor } from "solid-js";

/** The monitor the panel drives from the panel "Monitor" (PV-05). */
export interface ControlledDevice {
  /** The devices of the session, in join order. */
  readonly devices: Accessor<readonly SessionDevice[]>;
  /** The controlled device; `undefined` while the session has no device (MP-12). */
  readonly controlled: Accessor<SessionDevice | undefined>;
  /** Makes a device the controlled one ("Control") and remembers it in this browser. */
  readonly select: (deviceInstanceId: string) => void;
}

/**
 * The controlled device of the run screen: the one chosen with "Control", else the fallbacks of
 * {@link resolveControlledDevice}. The choice is per browser (`selectedDevice.v1`) and is read by
 * the panel "Monitor", the header's pacing pill and the attention dot (PV-05).
 *
 * @param client - The instructor client.
 * @param store - The browser's local store.
 */
export function createControlledDevice(
  client: InstructorSessionClient,
  store: KeyValueStore,
): ControlledDevice {
  const [selectedId, setSelectedId] = createSignal<string | undefined>(readSelectedDeviceId(store));
  const devices = (): readonly SessionDevice[] => client.sessionState()?.devices ?? [];
  return {
    devices,
    controlled: () => resolveControlledDevice(devices(), selectedId()),
    select: (deviceInstanceId): void => {
      setSelectedId(deviceInstanceId);
      writeSelectedDeviceId(store, deviceInstanceId);
    },
  };
}

/** A controlled device that is never there, for a view shown outside the run screen. */
export const NO_CONTROLLED_DEVICE: ControlledDevice = {
  devices: (): readonly SessionDevice[] => [],
  controlled: (): undefined => undefined,
  select: (): void => undefined,
};

/** The controlled device of the nearest run screen. */
export const ControlledDeviceContext = createContext<ControlledDevice>(NO_CONTROLLED_DEVICE);

/** Returns the controlled device of the nearest run screen. */
export function useControlledDevice(): ControlledDevice {
  return useContext(ControlledDeviceContext);
}

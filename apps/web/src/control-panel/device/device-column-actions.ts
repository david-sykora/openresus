import type { DeviceInstanceId } from "@openresus/protocol";

import { sendAuxPower, sendBattery } from "./device-commands.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { BatterySelectLevel } from "./battery-levels.js";
import type { BatteryWell, DeviceCommandHandlers } from "./device-commands.js";
import type { DeviceSectionsProps } from "./DeviceSections.js";

/** Inputs for building column callbacks. */
export interface ColumnActionInput {
  readonly client: InstructorSessionClient;
  readonly deviceInstanceId: DeviceInstanceId | undefined;
  readonly enabled: boolean;
  readonly busy: boolean;
  readonly handlers: DeviceCommandHandlers;
  readonly onClearRefusal: () => void;
}

function guard(input: ColumnActionInput, action: () => void): void {
  if (input.enabled && !input.busy) {
    input.onClearRefusal();
    action();
  }
}

function withInstance(input: ColumnActionInput, action: (id: DeviceInstanceId) => void): void {
  const id = input.deviceInstanceId;
  if (id === undefined) {
    return;
  }
  guard(input, () => {
    action(id);
  });
}

type ColumnHandlers = Pick<DeviceSectionsProps, "onBattery" | "onMains">;

/**
 * Column event handlers that send instructor commands.
 *
 * @param input - Client, instance and busy/enabled flags.
 */
export function deviceColumnActions(input: ColumnActionInput): ColumnHandlers {
  return {
    onBattery: (well: BatteryWell, level: BatterySelectLevel): void => {
      withInstance(input, (id) => {
        sendBattery(input.client, id, well, level, input.handlers);
      });
    },
    onMains: (on: boolean): void => {
      withInstance(input, (id) => {
        sendAuxPower(input.client, id, on, input.handlers);
      });
    },
  };
}

import type { DeviceCommands, DeviceCommandListener } from "@openresus/device-sdk";
import type { DeviceCommand } from "@openresus/protocol";

import type { SessionLogger } from "./session-logger.js";

/** The most commands held for a device that has not subscribed yet; the oldest is dropped first. */
export const MAX_BUFFERED_COMMANDS = 64;

/** The commands of the server on their way to the device. */
export interface CommandBus {
  /** What the device subscribes to. */
  readonly commands: DeviceCommands;
  /** Gives a validated command to the listeners, or holds it until one subscribes. */
  publish(command: DeviceCommand): void;
}

/**
 * Creates the bus between the session client and the device. The conditions the server sends
 * right after the join arrive before the device exists, so commands that find no listener are
 * held (at most {@link MAX_BUFFERED_COMMANDS}) and the next subscriber gets them, in order,
 * before any later command.
 */
export function createCommandBus(logger: SessionLogger): CommandBus {
  const listeners = new Set<DeviceCommandListener>();
  let buffered: DeviceCommand[] = [];
  return {
    commands: {
      subscribe: (listener): (() => void) => {
        listeners.add(listener);
        const held = buffered;
        buffered = [];
        for (const command of held) {
          listener(command);
        }
        return (): void => {
          listeners.delete(listener);
        };
      },
    },
    publish: (command): void => {
      if (listeners.size > 0) {
        for (const listener of [...listeners]) {
          listener(command);
        }
        return;
      }
      buffered.push(command);
      if (buffered.length > MAX_BUFFERED_COMMANDS) {
        buffered.shift();
        logger.warn("Dropped the oldest held device command", { limit: MAX_BUFFERED_COMMANDS });
      }
    },
  };
}

import type { DeviceInstanceId } from "@openresus/protocol";

import { BoundedKeySet } from "./bounded-key-set.js";

/** How many `(device instance, type, at)` keys of a session the server remembers. */
export const MAX_REMEMBERED_ACTIONS = 2048;

/**
 * The device actions of one session the server has applied, by device instance, action type and
 * time `at`, so that an action a device sends again after a lost acknowledgement is applied
 * once. Only the latest {@link MAX_REMEMBERED_ACTIONS} keys are kept, which bounds the memory;
 * a device resends no more than its queue holds, far fewer.
 */
export class RecentActions {
  private readonly keys = new BoundedKeySet(MAX_REMEMBERED_ACTIONS);

  /**
   * @param instanceId - The device instance that sent the action.
   * @param type - The action type.
   * @param at - The session time the action carries.
   * @returns Whether the same action was applied before.
   */
  hasApplied(instanceId: DeviceInstanceId, type: string, at: number): boolean {
    return this.keys.has(keyOf(instanceId, type, at));
  }

  /**
   * Remembers that an action was applied.
   *
   * @param instanceId - The device instance that sent the action.
   * @param type - The action type.
   * @param at - The session time the action carries.
   */
  remember(instanceId: DeviceInstanceId, type: string, at: number): void {
    this.keys.add(keyOf(instanceId, type, at));
  }
}

function keyOf(instanceId: DeviceInstanceId, type: string, at: number): string {
  return `${instanceId}|${type}|${String(at)}`;
}

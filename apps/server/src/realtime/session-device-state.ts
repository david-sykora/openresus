import type { SessionId } from "@openresus/protocol";

import { SessionConditions } from "./device-conditions.js";
import { KeptStatuses } from "./kept-statuses.js";
import { RecentActions } from "./recent-actions.js";
import { RecentEvents } from "./recent-events.js";

/** What the gateway remembers about the devices of one session. */
export interface SessionDeviceState {
  /** The conditions of the device instances and the pending override. */
  readonly conditions: SessionConditions;
  /** The last status of each device instance, for the instructors that join. */
  readonly statuses: KeptStatuses;
  /** The device actions that were applied, for the dedupe. */
  readonly actions: RecentActions;
  /** The device event entries that were logged, for the dedupe. */
  readonly events: RecentEvents;
}

/** The device state of every session that has devices, in memory (it does not survive a restart). */
export class DeviceStateStore {
  private readonly sessions = new Map<SessionId, SessionDeviceState>();

  /**
   * @param sessionId - The session.
   * @returns Its device state; an empty one is created on first use.
   */
  forSession(sessionId: SessionId): SessionDeviceState {
    const known = this.sessions.get(sessionId);
    if (known !== undefined) {
      return known;
    }
    const created: SessionDeviceState = {
      conditions: new SessionConditions(),
      statuses: new KeptStatuses(),
      actions: new RecentActions(),
      events: new RecentEvents(),
    };
    this.sessions.set(sessionId, created);
    return created;
  }

  /**
   * Forgets everything about a session.
   *
   * @param sessionId - The session.
   */
  clear(sessionId: SessionId): void {
    this.sessions.delete(sessionId);
  }
}

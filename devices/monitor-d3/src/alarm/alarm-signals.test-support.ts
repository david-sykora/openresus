import { NO_PRESENTATION } from "./alarm-presentation.js";

import type { AlarmPresentation, PresentedAlarm } from "./alarm-presentation.js";

/** A presented, active physiological medium alarm; a test overrides what it needs. */
export function entry(overrides: Partial<PresentedAlarm> = {}): PresentedAlarm {
  return {
    id: "hrTooHigh",
    messageKey: "hrTooHigh",
    kind: "phys",
    priority: "medium",
    alarmClass: undefined,
    status: "active",
    ackSource: undefined,
    activeSinceMs: 1000,
    lastTriggeredMs: 1000,
    row: "hr",
    presented: true,
    audible: true,
    inPhysArea: true,
    prompt: false,
    ackMark: false,
    exclusive: false,
    volume: 2,
    ...overrides,
  };
}

/** A presentation of the alarms in the state `normal`. */
export function presentationWith(
  alarms: readonly PresentedAlarm[],
  overrides: Partial<AlarmPresentation> = {},
): AlarmPresentation {
  return { ...NO_PRESENTATION, alarms, ...overrides };
}

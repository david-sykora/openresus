import type { NibpFailureKind } from "@openresus/protocol";

import { sessionTimeOf } from "./session-time.js";

import type { MessageKey } from "../messages/index.js";
import type { MachineContext } from "./context.js";
import type { LogEventEffect, SendActionEffect } from "./effects.js";
import type { NibpResult } from "./nibp-context.js";

/**
 * The effects and messages of the NIBP module (L15-NBP-006, L15-NBP-008): the actions
 * `nibpMeasured` and `nibpFailed` for the server, the line of the event log and the message of
 * each failure kind.
 */

/**
 * The message that names a failure (12-messages-and-sounds, `nibp*`).
 *
 * @param kind - The failure kind.
 * @returns The key of the message of 3 s.
 */
export function failureMessageOf(kind: NibpFailureKind): MessageKey {
  switch (kind) {
    case "weakPulse":
      return "nibpWeakPulse";
    case "motion":
      return "nibpMotion";
    case "timeOut":
      return "nibpTimeOut";
    case "overpressure":
      return "nibpOverpressure";
    case "airLeak":
      return "nibpAirLeak";
  }
}

/**
 * The action that reports a completed measurement with the values the device displayed.
 *
 * @param context - The machine context, for the clock.
 * @param result - The result that the area shows.
 * @returns The effect that sends `nibpMeasured`.
 */
export function measuredEffect(context: MachineContext, result: NibpResult): SendActionEffect {
  return {
    type: "sendAction",
    action: {
      type: "nibpMeasured",
      systolic: result.systolic,
      diastolic: result.diastolic,
      mean: result.mean,
      at: sessionTimeOf(context.clock),
    },
  };
}

/**
 * The action that reports a failed measurement.
 *
 * @param context - The machine context, for the clock.
 * @param kind - Why the measurement failed.
 * @returns The effect that sends `nibpFailed`.
 */
export function failedEffect(context: MachineContext, kind: NibpFailureKind): SendActionEffect {
  return {
    type: "sendAction",
    action: { type: "nibpFailed", kind, at: sessionTimeOf(context.clock) },
  };
}

/**
 * The line of the event log for a completed measurement (NB07, `log:NIBP`).
 *
 * @param context - The machine context, for the clock.
 * @returns The effect that logs the measurement.
 */
export function measuredLogEffect(context: MachineContext): LogEventEffect {
  return { type: "logEvent", text: "NIBP", atMs: context.clock.now() };
}

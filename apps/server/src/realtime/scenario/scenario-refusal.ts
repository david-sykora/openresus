import type { AckFailure, ScenarioRefusalReason } from "@openresus/protocol";

import { rejection } from "../ack.js";

/** The error code each reason of the engine is answered with: a state that does not allow the command is a conflict. */
function codeOf(reason: ScenarioRefusalReason): AckFailure["error"] {
  switch (reason) {
    case "noScenario":
    case "wrongPhase":
    case "notPending":
    case "scenarioEnded":
    case "unsupportedMonitor":
      return "conflict";
    case "unknownTransition":
    case "unknownPhase":
      return "notFound";
  }
}

/**
 * The acknowledgement of a refused scenario command: the error code of the reason (a
 * state that does not allow the command is a `conflict`, a transition or a phase that does not
 * exist is `notFound`) and the reason of the table in `protocol.md` as the message.
 *
 * @param reason - The reason.
 * @returns The failure.
 */
export function refusalAck(reason: ScenarioRefusalReason): AckFailure {
  return rejection(codeOf(reason), reason);
}

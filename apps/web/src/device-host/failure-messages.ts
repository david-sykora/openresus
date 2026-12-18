import type { Translator } from "@openresus/i18n";
import { DEVICE_REMOVED_MESSAGE } from "@openresus/protocol";

import type { PublicInfoError } from "../session/public-session-api.js";
import type { JoinErrorCode, JoinFailure } from "../session/session-types.js";

/** Why a device page cannot show its device: a problem with the address or a failed join. */
export type PageFailure = "invalidCode" | "unknownDevice" | "removed" | JoinErrorCode;

/** Error texts that need no parameter. */
type PlainErrorKey =
  | "common.deviceHost.error.deviceNotAllowed"
  | "common.deviceHost.error.invalidCode"
  | "common.deviceHost.error.notFound"
  | "common.deviceHost.error.protocolMismatch"
  | "common.deviceHost.error.removed"
  | "common.deviceHost.error.scenarioNeedsMonitor"
  | "common.deviceHost.error.rateLimited"
  | "common.deviceHost.error.sessionEnded"
  | "common.deviceHost.error.sessionFull"
  | "common.deviceHost.error.unavailable";

type PlainFailure = Exclude<PageFailure, "unknownDevice">;

/** The text of every failure except `unknownDevice`; a test checks that no failure is missing. */
const FAILURE_KEYS: ReadonlyMap<PlainFailure, PlainErrorKey> = new Map<PlainFailure, PlainErrorKey>(
  [
    ["invalidCode", "common.deviceHost.error.invalidCode"],
    ["invalidPayload", "common.deviceHost.error.invalidCode"],
    ["notFound", "common.deviceHost.error.notFound"],
    ["sessionEnded", "common.deviceHost.error.sessionEnded"],
    ["unauthorized", "common.deviceHost.error.deviceNotAllowed"],
    ["rateLimited", "common.deviceHost.error.rateLimited"],
    ["protocolMismatch", "common.deviceHost.error.protocolMismatch"],
    ["conflict", "common.deviceHost.error.sessionFull"],
    ["removed", "common.deviceHost.error.removed"],
    ["internal", "common.deviceHost.error.unavailable"],
    // The model cannot run the scenario the instructor chose after the picker was read (MP-06, MP-08).
    ["scenarioNeedsMonitor", "common.deviceHost.error.scenarioNeedsMonitor"],
    ["timeout", "common.deviceHost.error.unavailable"],
    ["invalidAck", "common.deviceHost.error.unavailable"],
    ["unavailable", "common.deviceHost.error.unavailable"],
  ],
);

/** Every page failure except `unknownDevice`, for the completeness test. */
export const PLAIN_FAILURES: readonly PlainFailure[] = [...FAILURE_KEYS.keys()];

/**
 * What a refused join means for the page. A `conflict` with the message of a removed device
 * is told apart from a full session, so the page can say that the instructor removed
 * the device; the page does not try again.
 *
 * @param failure - The refused join.
 * @returns The failure the page shows.
 */
export function joinFailureOf(failure: JoinFailure): PageFailure {
  return failure.error === "conflict" && failure.message === DEVICE_REMOVED_MESSAGE
    ? "removed"
    : failure.error;
}

/**
 * The translated text for a failed join or an invalid device address.
 *
 * @param translator - Translator of the page.
 * @param failure - What went wrong.
 * @param deviceId - The device ID of the address, named in the `unknownDevice` text.
 */
export function pageFailureText(
  translator: Translator,
  failure: PageFailure,
  deviceId: string,
): string {
  if (failure === "unknownDevice") {
    return translator.t("common.deviceHost.error.unknownDevice", { deviceId });
  }
  return translator.t(FAILURE_KEYS.get(failure) ?? "common.deviceHost.error.unavailable");
}

/** The translated text for a failed lookup of the public session information. */
export function publicInfoErrorText(translator: Translator, error: PublicInfoError): string {
  return pageFailureText(translator, error, "");
}

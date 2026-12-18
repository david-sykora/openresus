import type { ApiFailure } from "./profile-api.js";

/** Why a save, an apply or a profile change failed, as the form words it. */
export type SaveErrorKind =
  | "network"
  | "sessionEnded"
  | "notFound"
  | "invalidPayload"
  | "conflict"
  | "applyFailed"
  | "unexpected";

/** The codes the form words one by one; every other code is `unexpected`. */
const KINDS_BY_CODE: ReadonlyMap<ApiFailure["code"], SaveErrorKind> = new Map([
  ["network", "network"],
  ["sessionEnded", "sessionEnded"],
  ["notFound", "notFound"],
  ["invalidPayload", "invalidPayload"],
  ["conflict", "conflict"],
]);

/**
 * The reason the form shows for a failed request.
 *
 * @param failure - What the service answered.
 * @returns The kind of error.
 */
export function saveErrorKind(failure: ApiFailure): SaveErrorKind {
  return KINDS_BY_CODE.get(failure.code) ?? "unexpected";
}

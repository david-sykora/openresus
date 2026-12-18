/** Join failures that will not succeed on another try. */
const PERMANENT_JOIN_ERRORS: ReadonlySet<string> = new Set([
  "unauthorized",
  "notFound",
  "protocolMismatch",
  "sessionEnded",
  "invalidPayload",
]);

/**
 * Whether a failed instructor join should stop instead of reconnecting.
 *
 * @param error - The error code of the acknowledgement, or a local failure code.
 */
export function isPermanentJoinError(error: string): boolean {
  return PERMANENT_JOIN_ERRORS.has(error);
}

/**
 * Whether a failed instructor join says that the training already has the most instructors
 * (`conflict`, `MAX_INSTRUCTORS_PER_SESSION`): it stops, as another try would only use up the join
 * limit of the address.
 *
 * @param error - The error code of the acknowledgement, or a local failure code.
 */
export function isFullJoinError(error: string): boolean {
  return error === "conflict";
}

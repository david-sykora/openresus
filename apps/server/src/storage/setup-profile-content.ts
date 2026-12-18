import { setupProfileSchemaOf } from "@openresus/protocol";
import type { AnySetupProfile, DeviceId } from "@openresus/protocol";

import { describeIssues } from "./row-reader.js";

/** Parsed setup profile values of a known device model. */
export interface ValidProfileContent {
  readonly ok: true;
  readonly profile: AnySetupProfile;
}

/** Setup profile values that do not match the schema of the device model. */
export interface InvalidProfileContent {
  readonly ok: false;
  /** Field paths that failed, without values (SE-08). */
  readonly problems: readonly string[];
}

/** Result of checking a setup profile against the schema of its device model. */
export type ProfileContentResult = ValidProfileContent | InvalidProfileContent;

/**
 * Validates setup profile values with {@link setupProfileSchemaOf} for the device model.
 *
 * @param deviceId - The device model.
 * @param profile - The values as JSON.
 * @returns The parsed profile, or the field paths that failed.
 */
export function parseProfileContent(deviceId: DeviceId, profile: unknown): ProfileContentResult {
  const schema = setupProfileSchemaOf(deviceId);
  if (schema === undefined) {
    return { ok: false, problems: ["deviceId: unknown device model"] };
  }
  const parsed = schema.safeParse(profile);
  return parsed.success
    ? { ok: true, profile: parsed.data }
    : { ok: false, problems: describeIssues(parsed.error) };
}

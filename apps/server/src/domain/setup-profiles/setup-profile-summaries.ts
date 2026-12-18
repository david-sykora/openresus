import type { SetupProfileDetailResponse, SetupProfileSummary } from "@openresus/protocol";

import type { SetupProfileRecord } from "../../storage/index.js";
import type { ResolvedSetupProfile } from "./resolve-setup-profile.js";

function epochMs(iso: string): number {
  return Date.parse(iso);
}

/** The listing summary of a custom setup profile. */
export function customSummary(record: SetupProfileRecord): SetupProfileSummary {
  return {
    id: record.id,
    deviceId: record.deviceId,
    builtin: false,
    name: record.name,
    baseProfileId: record.baseProfileId,
    updatedAt: epochMs(record.updatedAt),
  };
}

/** The listing or detail payload of a resolved profile. */
export function toSummary(resolved: ResolvedSetupProfile): SetupProfileSummary {
  return resolved.kind === "builtin"
    ? {
        id: resolved.entry.id,
        deviceId: resolved.deviceId,
        builtin: true,
        nameKey: resolved.entry.nameKey,
      }
    : customSummary(resolved.record);
}

/** The detail payload of a resolved profile. */
export function toDetail(resolved: ResolvedSetupProfile): SetupProfileDetailResponse {
  const summary = toSummary(resolved);
  const profile = resolved.kind === "builtin" ? resolved.entry.profile : resolved.record.profile;
  return { ...summary, profile };
}

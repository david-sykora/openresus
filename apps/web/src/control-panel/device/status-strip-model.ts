import type { AnyDeviceDefinition } from "@openresus/device-sdk";
import { monitorStatusViewOf } from "@openresus/protocol";
import type {
  DeviceStatusEnvelope,
  MonitorPacerView,
  MonitorStatusView,
  SetupProfileSummary,
} from "@openresus/protocol";

import { isPacerStopped } from "../patient/pacing/pacer-mode.js";

/** Label keys of status strip fields (DV-02). */
export type StatusLabelKey =
  | "controlPanel.device.status.mode"
  | "controlPanel.device.status.energy"
  | "controlPanel.device.status.shocks"
  | "controlPanel.device.status.profile"
  | "controlPanel.device.status.powerOn";

/** One labelled value of the status strip (DV-02). */
export interface StatusField {
  readonly id: string;
  readonly labelKey: StatusLabelKey;
  readonly value: string;
}

/** Inputs for building the status strip of one instance. */
export interface StatusStripInput {
  readonly connected: boolean;
  readonly status: MonitorStatusView | undefined;
  /** The definition of the device's model, which derives the power-on mode of a profile (DV-02). */
  readonly definition: AnyDeviceDefinition | undefined;
  readonly profiles: readonly SetupProfileSummary[];
  readonly profileName: (summary: SetupProfileSummary | undefined, id: string) => string;
  readonly formatPendingProfile: (active: string, pending: string) => string;
  readonly modeLabel: (mode: string) => string;
  readonly startModeLabel: (mode: string) => string;
  readonly energyUnit: string;
}

/** One badge of the status strip: Sync or the pacer (PS-04). */
export interface StatusBadgeSpec {
  readonly id: "sync" | "pacer";
  readonly label: string;
  /** The badge is in the warning tone whatever the connection: a stopped pacer (CC-06). */
  readonly warn?: true;
}

/** Inputs for the badges of the status strip. */
export interface StatusBadgeInput {
  readonly status: MonitorStatusView | undefined;
  /** The Sync badge text of a model with one Sync mode. */
  readonly syncLabel: string;
  /** The Sync badge text of a model with several Sync modes, by the mode ("sync" or "autoSync"). */
  readonly syncModeLabel: (mode: string) => string;
  /** The pacer badge text for the pacer the status reports. */
  readonly pacerLabel: (pacer: MonitorPacerView) => string;
}

/**
 * Latest status of an instance as the model-neutral view, if any.
 *
 * @param statuses - Status envelopes from the client.
 * @param deviceInstanceId - Selected instance.
 */
export function statusOfInstance(
  statuses: readonly DeviceStatusEnvelope[],
  deviceInstanceId: string,
): MonitorStatusView | undefined {
  const found = statuses.find((item) => item.deviceInstanceId === deviceInstanceId);
  return found === undefined ? undefined : monitorStatusViewOf(found);
}

/**
 * Fields the status reports. Missing fields are omitted, never invented (DV-02).
 * Therapy-state words are omitted because the status view does not carry them.
 *
 * @param input - Status and naming helpers.
 */
export function statusStripFields(input: StatusStripInput): readonly StatusField[] {
  const status = input.status;
  if (status === undefined) {
    return [];
  }
  const fields: StatusField[] = [];
  if (status.mode !== undefined) {
    fields.push({
      id: "mode",
      labelKey: "controlPanel.device.status.mode",
      value: input.modeLabel(status.mode.name),
    });
  }
  if (status.selectedEnergyJ !== undefined) {
    fields.push({
      id: "energy",
      labelKey: "controlPanel.device.status.energy",
      value: `${String(status.selectedEnergyJ)} ${input.energyUnit}`,
    });
  }
  if (status.shockCount !== undefined) {
    fields.push({
      id: "shocks",
      labelKey: "controlPanel.device.status.shocks",
      value: String(status.shockCount),
    });
  }
  const active = profileSummary(input.profiles, status.setupProfileId);
  const pending =
    status.pendingSetupProfileId === undefined
      ? undefined
      : profileSummary(input.profiles, status.pendingSetupProfileId);
  const activeName = input.profileName(active, status.setupProfileId);
  // A pending profile that is the active one has been applied already (after a reconnect the
  // server sends the stored snapshot again), so it is not shown (ST-08).
  if (
    status.pendingSetupProfileId !== undefined &&
    status.pendingSetupProfileId !== status.setupProfileId
  ) {
    const pendingName = input.profileName(pending, status.pendingSetupProfileId);
    fields.push({
      id: "profile",
      labelKey: "controlPanel.device.status.profile",
      value: input.formatPendingProfile(activeName, pendingName),
    });
  } else {
    fields.push({
      id: "profile",
      labelKey: "controlPanel.device.status.profile",
      value: activeName,
    });
  }
  const startMode = startModeOfProfile(status.setupProfileId, input.definition);
  if (startMode !== undefined) {
    fields.push({
      id: "powerOn",
      labelKey: "controlPanel.device.status.powerOn",
      value: input.startModeLabel(startMode),
    });
  }
  return fields;
}

/**
 * The Sync badge text of the status, or `undefined` for no badge. A model with one Sync mode
 * shows "SYNC" while `sync.on`. A model with several modes (`sync.mode`) shows "Sync" or "Auto
 * Sync" only while the operating mode is manual and nothing while Sync is off (C3-SYN-016,
 * CC-06); the status keeps the stored Sync mode in every operating mode (C3-AED-008).
 */
function syncBadgeLabel(input: StatusBadgeInput): string | undefined {
  const sync = input.status?.sync;
  if (sync?.on !== true) {
    return undefined;
  }
  if (sync.mode === undefined) {
    return input.syncLabel;
  }
  return input.status?.mode?.therapyMode === "manual" ? input.syncModeLabel(sync.mode) : undefined;
}

/**
 * The badges the status shows: the Sync badge, and the pacer badge ("PACER 70/80", with a "P"
 * suffix while paused; "FIX 70/80", "OVERDRIVE 120/30" and "· stopped" for a MonitorC3) while the
 * pacer is on. Nothing when they are off or absent (PS-04, CC-06).
 *
 * @param input - The status and the texts.
 */
export function statusStripBadges(input: StatusBadgeInput): readonly StatusBadgeSpec[] {
  const badges: StatusBadgeSpec[] = [];
  const sync = syncBadgeLabel(input);
  if (sync !== undefined) {
    badges.push({ id: "sync", label: sync });
  }
  const pacer = input.status?.pacer;
  if (pacer?.on === true) {
    badges.push({
      id: "pacer",
      label: input.pacerLabel(pacer),
      ...(isPacerStopped(pacer) ? { warn: true as const } : {}),
    });
  }
  return badges;
}

function profileSummary(
  profiles: readonly SetupProfileSummary[],
  id: string,
): SetupProfileSummary | undefined {
  return profiles.find((profile) => profile.id === id);
}

/**
 * Derived power-on mode from a built-in profile on the device definition.
 * Custom profiles are omitted until their values are loaded (DV-02: not invented).
 *
 * @param profileId - Active setup profile id from status.
 * @param definition - The definition of the device's model; without one nothing is derived.
 */
export function startModeOfProfile(
  profileId: string,
  definition: AnyDeviceDefinition | undefined,
): string | undefined {
  if (definition === undefined) {
    return undefined;
  }
  const profile = Object.entries(definition.setupProfiles).find(([id]) => id === profileId)?.[1];
  if (profile === undefined) {
    return undefined;
  }
  const derived = definition.derivedSetupValues.find((item) => item.id === "startMode");
  if (derived === undefined) {
    return undefined;
  }
  const value: unknown = derived.compute(profile);
  return typeof value === "string" ? value : undefined;
}

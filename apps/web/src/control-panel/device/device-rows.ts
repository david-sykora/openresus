import type { Translator } from "@openresus/i18n";
import type { MonitorStatusView, SessionDevice, SetupProfileSummary } from "@openresus/protocol";

import { defaultProfileId } from "../preparation/device-groups.js";
import { profileLabel } from "../preparation/profile-names.js";
import { unlistedProfileLabel } from "../settings/profile-options.js";

import type { BadgeTone } from "../../ui/StatusBadge.js";
import type { StatusField } from "./status-strip-model.js";

/** How a device of the list is connected (PV-04). */
export type RowConnection = "on" | "off" | "connected" | "disconnected";

/** The catalogue keys of the words of a row's status pill. */
export type RowPillKey =
  | "controlPanel.device.row.connectedOn"
  | "controlPanel.device.row.connectedOff"
  | "controlPanel.device.row.connected"
  | "controlPanel.device.row.disconnected";

/** The word and the tone of a row's status pill. */
export interface RowPill {
  readonly key: RowPillKey;
  readonly tone: BadgeTone;
}

/**
 * The connection of a row: disconnected, or connected and on or off by the last `device:status`
 * (PV-04). A connected device that has not reported yet is only "connected".
 *
 * @param device - A device of the session.
 * @param status - The latest status of its instance, if any.
 */
export function connectionOf(
  device: Pick<SessionDevice, "connected">,
  status: MonitorStatusView | undefined,
): RowConnection {
  if (!device.connected) {
    return "disconnected";
  }
  if (status === undefined) {
    return "connected";
  }
  return status.powered ? "on" : "off";
}

/**
 * The pill of a connection: `ok` for a connected device that is on, neutral for the others (UI-32).
 *
 * @param connection - The connection of the row.
 */
export function pillOf(connection: RowConnection): RowPill {
  switch (connection) {
    case "on":
      return { key: "controlPanel.device.row.connectedOn", tone: "ok" };
    case "off":
      return { key: "controlPanel.device.row.connectedOff", tone: "neutral" };
    case "connected":
      return { key: "controlPanel.device.row.connected", tone: "neutral" };
    case "disconnected":
      return { key: "controlPanel.device.row.disconnected", tone: "neutral" };
    default: {
      const unexpected: never = connection;
      return unexpected;
    }
  }
}

/** What a row takes from the status strip fields of its device (PV-04, ST-08). */
export interface RowStatusParts {
  /** "active · after power-on pending" while a profile waits for the next power-on, else absent. */
  readonly pendingProfile: string | undefined;
  /** The mode and the energy, in the words the status strip shows them. */
  readonly modeAndEnergy: readonly string[];
}

/**
 * The parts of the status a row shows: the mode and the energy as the status strip words them, and
 * the profile line only while another profile is waiting for the next power-on (PV-04, ST-08).
 *
 * @param fields - The fields of the status strip of the instance.
 * @param status - The latest status of the instance, if any.
 */
export function rowStatusParts(
  fields: readonly StatusField[],
  status: MonitorStatusView | undefined,
): RowStatusParts {
  const waiting =
    status?.pendingSetupProfileId !== undefined &&
    status.pendingSetupProfileId !== status.setupProfileId;
  return {
    pendingProfile: waiting ? fields.find((field) => field.id === "profile")?.value : undefined,
    modeAndEnergy: fields
      .filter((field) => field.id === "mode" || field.id === "energy")
      .map((field) => field.value),
  };
}

/**
 * The name of the profile a row shows: the listed profile's name, or "Custom profile (deleted)"
 * once the list is known and lacks the id (ST-07). While the list has not loaded the id's own name
 * shows.
 *
 * @param t - The page translator.
 * @param profileId - The profile of the device.
 * @param profiles - The loaded list of the device's model, if it is loaded.
 */
export function profileNameOf(
  t: Translator["t"],
  profileId: string,
  profiles: readonly SetupProfileSummary[] | undefined,
): string {
  const listed = profiles?.find((profile) => profile.id === profileId);
  return listed === undefined
    ? unlistedProfileLabel(t, profiles ?? [], profileId)
    : profileLabel(t, listed);
}

/**
 * The profile of a device: its own, else the session default of its model (PV-04, PV-09).
 *
 * @param device - The device; `undefined` is the placeholder of `fallbackModel`.
 * @param defaults - `session:state.defaultSetupProfiles`.
 * @param fallbackModel - The model of the placeholder.
 */
export function profileIdOf(
  device: Pick<SessionDevice, "setupProfileId" | "deviceId"> | undefined,
  defaults: Readonly<Record<string, string>> | undefined,
  fallbackModel: string,
): string {
  return device?.setupProfileId ?? defaultProfileId(defaults, device?.deviceId ?? fallbackModel);
}

import type { AnyDeviceDefinition } from "@openresus/device-sdk";
import { SessionCodeSchema, hasTherapy, monitorCapabilitiesOf } from "@openresus/protocol";
import type { ScenarioDeviceAction, SessionCode } from "@openresus/protocol";

import { deviceSourceOfId } from "../landing/pictures.js";
import { fetchPublicSessionInfo } from "../session/public-session-api.js";

import type { PictureSource } from "../landing/pictures.js";
import type { AppServices } from "../services/app-services.js";
import type { PublicInfoError } from "../session/public-session-api.js";

/**
 * What kind of monitor a model is (MP-22): `therapy` can shock or pace (a monitor and defibrillator),
 * `monitor` only watches the patient.
 */
export type PickerDeviceKind = "therapy" | "monitor";

/** One model of the picker, its kind, its picture and what the chosen scenario lacks in it (MP-07, MP-08, MP-22, MP-31). */
export interface PickerDevice {
  readonly definition: AnyDeviceDefinition;
  readonly kind: PickerDeviceKind;
  /** The device front of the landing set; `undefined` for a model without one, which is drawn without a band (MP-34). */
  readonly picture: PictureSource | undefined;
  /** What the scenario needs and the model cannot send; empty for a model that can be joined. */
  readonly missingActions: readonly ScenarioDeviceAction[];
}

/** The session exists; these devices can be listed. */
export interface PickerReady {
  readonly kind: "ready";
  readonly code: SessionCode;
  /**
   * The devices that the session allows and this app can run, in the order of the registry
   * (MP-08). A device with `missingActions` is locked by the chosen scenario.
   */
  readonly devices: readonly PickerDevice[];
}

/** The session cannot be joined. */
export interface PickerFailed {
  readonly kind: "failed";
  readonly error: PublicInfoError;
}

/** What the device picker shows once the lookup is done. */
export type PickerOutcome = PickerReady | PickerFailed;

/** The kind of a model from its capabilities; a model without an entry is a plain monitor. */
function kindOf(deviceId: string): PickerDeviceKind {
  const capabilities = monitorCapabilitiesOf(deviceId);
  return capabilities !== undefined && hasTherapy(capabilities) ? "therapy" : "monitor";
}

/**
 * Looks up the session of a code: the code is validated, the public
 * session information is read, and the allowed devices are matched against the
 * registry, in registry order, with what the chosen scenario lacks in each (MP-08). The
 * promise never rejects.
 *
 * @param rawCode - The code from the address.
 * @param services - Network, registry and logger.
 */
export async function loadPickerOutcome(
  rawCode: string,
  services: AppServices,
): Promise<PickerOutcome> {
  const code = SessionCodeSchema.safeParse(rawCode);
  if (!code.success) {
    return { kind: "failed", error: "invalidCode" };
  }
  const result = await fetchPublicSessionInfo(services.httpGet, code.data, services.logger);
  if (!result.ok) {
    return { kind: "failed", error: result.error };
  }
  const { allowedDevices, lockedDevices } = result.info;
  const devices = services.devices
    .filter((definition) => allowedDevices.includes(definition.manifest.id))
    .map((definition) => ({
      definition,
      kind: kindOf(definition.manifest.id),
      picture: deviceSourceOfId(definition.manifest.id),
      missingActions:
        lockedDevices.find((locked) => locked.deviceId === definition.manifest.id)
          ?.missingActions ?? [],
    }));
  return { kind: "ready", code: code.data, devices };
}

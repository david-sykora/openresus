import type { AnyDeviceDefinition } from "@openresus/device-sdk";
import type { Translator } from "@openresus/i18n";
import type { DeviceId } from "@openresus/protocol";

import { modelName } from "./model-name.js";

import type { ModelNamer } from "../shell/device-title.js";

/**
 * The ids of the monitor models of the registry, in registry order: the models whose setup profile
 * the setup sets and whose profile lists the control panel loads (MP-09, MP-10).
 *
 * @param registry - The device registry.
 * @returns The device model ids whose kind is `monitor`.
 */
export function monitorModelIds(registry: readonly AnyDeviceDefinition[]): readonly DeviceId[] {
  return registry
    .filter((definition) => definition.manifest.kind === "monitor")
    .map((definition) => definition.manifest.id);
}

/**
 * The monitor model the add-monitor sheet opens with (PV-06): the first entry of the registry whose
 * kind is `monitor`. The session has no monitor model (ADR 0028), so nothing else decides it.
 *
 * @param registry - The device registry.
 * @returns The device model id, or `undefined` when the registry has no monitor.
 */
export function defaultMonitorDeviceId(
  registry: readonly AnyDeviceDefinition[],
): DeviceId | undefined {
  return monitorModelIds(registry)[0];
}

/**
 * Names the model of any device from the `titleKey` of its definition, so that a device is named
 * after its own model wherever the control panel lists devices.
 *
 * @param translator - The page translator.
 * @param registry - The device registry.
 */
export function modelNamer(
  translator: Translator,
  registry: readonly AnyDeviceDefinition[],
): ModelNamer {
  return (deviceId) => modelName(translator, deviceId, registry);
}

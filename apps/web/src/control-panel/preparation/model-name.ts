import type { AnyDeviceDefinition } from "@openresus/device-sdk";
import type { Translator } from "@openresus/i18n";

import { titleText } from "../../device-host/title-text.js";

/**
 * The display name of a device model, from its `titleKey`.
 *
 * @param translator - The page translator.
 * @param deviceId - The device model id.
 * @param definitions - The device registry.
 */
export function modelName(
  translator: Translator,
  deviceId: string,
  definitions: readonly AnyDeviceDefinition[],
): string {
  const definition = definitions.find((item) => item.manifest.id === deviceId);
  return definition === undefined ? deviceId : titleText(translator, definition.manifest.titleKey);
}

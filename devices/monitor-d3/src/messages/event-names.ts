import type { TranslationKey } from "@openresus/i18n";

import type { EventKey } from "../machine/events.js";

/**
 * The catalogue key of the name of a marked event (D3-EVT-008): `Generic`, `Adrenalin`, `Lidocaine`,
 * `Atropine`, `Nitroglycerin`, `Morphine` in the screen language, whatever the `eventKey` sent
 * (D3-EVT-007).
 *
 * @param key - The key of the event.
 * @returns The key of its name.
 */
export function markNameKeyOf(key: EventKey): TranslationKey {
  switch (key) {
    case "generic":
      return "device.monitorD3.msg.eventGeneric";
    case "adrenalin":
      return "device.monitorD3.msg.eventAdrenalin";
    case "lidocaine":
      return "device.monitorD3.msg.eventLidocaine";
    case "atropine":
      return "device.monitorD3.msg.eventAtropine";
    case "nitroglycerin":
      return "device.monitorD3.msg.eventNitroglycerin";
    case "morphine":
      return "device.monitorD3.msg.eventMorphine";
  }
}

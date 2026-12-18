import type { Translator } from "@openresus/i18n";
import type { EventCatalogueItem } from "@openresus/protocol";

import { eventName } from "../shell/message-keys.js";

/** Translates one key. */
type Translate = Translator["t"];

/** The name of a catalogue item; an item the panel has no text for keeps its id. */
export function itemName(t: Translate, item: EventCatalogueItem): string {
  return eventName(t, item.labelKey) ?? item.id;
}

import { isPluralCategory } from "./syntax/index.js";

import type { Catalogue, Message, MessageTree } from "./catalogue-types.js";

function pluralMessage(node: MessageTree): ReadonlyMap<string, string> | undefined {
  const messages = new Map<string, string>();
  for (const [name, value] of Object.entries(node)) {
    if (!isPluralCategory(name) || typeof value !== "string") {
      return undefined;
    }
    messages.set(name, value);
  }
  return messages.has("other") ? messages : undefined;
}

function visit(prefix: string, node: MessageTree, store: Map<string, Message>): void {
  for (const [name, child] of Object.entries(node)) {
    const key = prefix.length === 0 ? name : `${prefix}.${name}`;
    if (typeof child === "string") {
      store.set(key, child);
      continue;
    }
    const plural = pluralMessage(child);
    if (plural === undefined) {
      visit(key, child, store);
    } else {
      store.set(key, plural);
    }
  }
}

/**
 * Flattens a catalogue into messages by dotted key. An object whose keys are
 * all `Intl.PluralRules` categories and that has `other` is one plural message.
 */
export function flattenCatalogue(catalogue: Catalogue): ReadonlyMap<string, Message> {
  const store = new Map<string, Message>();
  visit("", catalogue, store);
  return store;
}

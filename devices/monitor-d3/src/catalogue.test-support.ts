import { catalogues } from "@openresus/i18n";
import type { MessageTree } from "@openresus/i18n";

/**
 * One level of a message tree.
 *
 * @param node - A message or a group, or `undefined`.
 * @param name - The name of the child.
 * @returns The child, or `undefined` when `node` is a text or has no such child.
 */
export function child(
  node: string | MessageTree | undefined,
  name: string,
): string | MessageTree | undefined {
  return typeof node === "string" || node === undefined
    ? undefined
    : Object.entries(node).find(([key]) => key === name)?.[1];
}

/**
 * The text of a catalogue key without interpolation, found by its dot path. Tests use it for keys
 * that come from a list (descriptors, slot labels), whose type is the whole key union.
 *
 * @param locale - The locale of the catalogue, for example `cs`.
 * @param key - The dot path, for example `device.monitorC3.name`.
 * @returns The message, or `undefined` when the key is missing or names a group.
 */
export function catalogueText(locale: string, key: string): string | undefined {
  const root = Object.entries(catalogues).find(([tag]) => tag === locale)?.[1];
  const node = key.split(".").reduce<string | MessageTree | undefined>(child, root);
  return typeof node === "string" ? node : undefined;
}

/**
 * The node of a catalogue key, a text or a group of texts, found by its dot path.
 *
 * @param locale - The locale of the catalogue, for example `uk`.
 * @param key - The dot path, for example `device.monitorD3`.
 * @returns The text or the group, or `undefined` when the key is missing.
 */
export function catalogueNode(locale: string, key: string): string | MessageTree | undefined {
  const root = Object.entries(catalogues).find(([tag]) => tag === locale)?.[1];
  return key.split(".").reduce<string | MessageTree | undefined>(child, root);
}

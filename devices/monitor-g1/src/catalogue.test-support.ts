import { z } from "zod";

const CATALOGUE_FILES = import.meta.glob<string>(
  "../../../packages/i18n/locales/*/device.monitor-g1.json",
  { query: "?raw", import: "default", eager: true },
);

/** A node of a catalogue file: a text or a group of nodes. */
interface Node {
  readonly [key: string]: string | Node;
}

const NodeSchema: z.ZodType<Node> = z.lazy(() =>
  z.record(z.string(), z.union([z.string(), NodeSchema])),
);

/** The texts of a nested catalogue by dotted key. */
function flatten(node: Node, prefix = ""): ReadonlyMap<string, string> {
  const flat = new Map<string, string>();
  for (const [key, value] of Object.entries(node)) {
    const path = prefix === "" ? key : `${prefix}.${key}`;
    if (typeof value === "string") {
      flat.set(path, value);
    } else {
      for (const [inner, text] of flatten(value, path)) {
        flat.set(inner, text);
      }
    }
  }
  return flat;
}

/**
 * The texts of `device.monitor-g1.json` of a locale by key (without the namespace), read from the
 * file itself so the tests do not depend on the generated modules.
 *
 * @param locale - `en`, `cs` or `uk`.
 * @returns The texts by dotted key, for example `defi.status.charging`.
 */
export function catalogueOf(locale: "en" | "cs" | "uk"): ReadonlyMap<string, string> {
  const raw = Object.entries(CATALOGUE_FILES).find(([path]) => path.includes(`/${locale}/`))?.[1];
  return flatten(NodeSchema.parse(JSON.parse(raw ?? "{}")));
}

/**
 * A text of a catalogue with its placeholders filled.
 *
 * @param locale - The locale.
 * @param key - The key without the namespace.
 * @param params - The values of the placeholders.
 * @returns The text, or `(missing key)` when there is none.
 */
export function textOf(
  locale: "en" | "cs" | "uk",
  key: string,
  params: Readonly<Record<string, string>> = {},
): string {
  let text = catalogueOf(locale).get(key) ?? `(missing ${key})`;
  for (const [name, value] of Object.entries(params)) {
    text = text.replaceAll(`{${name}}`, value);
  }
  return text;
}

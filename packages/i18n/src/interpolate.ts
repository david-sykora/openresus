import { replacePlaceholders } from "./syntax/index.js";

/** Values for the `{name}` placeholders of a message. */
export type ParamValues = Readonly<Record<string, string | number>>;

/**
 * Replaces every `{name}` placeholder with the matching value: strings as
 * given, numbers formatted with `formatNumber`. A placeholder without a value
 * is left as written, so a missing parameter is visible instead of an error.
 */
export function interpolate(
  text: string,
  params: ParamValues | undefined,
  formatNumber: (value: number) => string,
): string {
  if (params === undefined) {
    return text;
  }
  const values = new Map(Object.entries(params));
  return replacePlaceholders(text, (name, placeholder) => {
    const value = values.get(name);
    if (value === undefined) {
      return placeholder;
    }
    return typeof value === "number" ? formatNumber(value) : value;
  });
}

/** True when `value` is an object whose values are all strings or numbers. */
export function isParamValues(value: unknown): value is ParamValues {
  return (
    typeof value === "object" &&
    value !== null &&
    Object.values(value).every((item) => typeof item === "string" || typeof item === "number")
  );
}

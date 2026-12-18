import { ContractError } from "./contract-error.js";

import type { DerivedSetupValue, SetupFieldDescriptor } from "./setup-descriptors.js";
import type { ZodType } from "zod";

/**
 * Parses a profile before a descriptor predicate sees it.
 *
 * @param schema - The device's setup profile schema.
 * @param profile - The profile a host passed as `unknown`.
 * @param deviceId - The device model, for the error.
 * @returns The parsed profile.
 */
function parseProfile<TSetup>(schema: ZodType<TSetup>, profile: unknown, deviceId: string): TSetup {
  const parsed = schema.safeParse(profile);
  if (!parsed.success) {
    throw new ContractError(
      "INVALID_SETUP",
      `Setup profile of device ${deviceId} is invalid: ${parsed.error.message}`,
    );
  }
  return parsed.data;
}

/**
 * Copies field descriptors so a registry can hold them for any profile type.
 * An `enabledWhen` predicate receives the profile only after the device's schema has parsed it.
 *
 * @param fields - The device's descriptors.
 * @param schema - The device's setup profile schema.
 * @param deviceId - The device model, for the error.
 * @returns Descriptors a registry can store.
 */
export function widenSetupFields<TSetup>(
  fields: readonly SetupFieldDescriptor<TSetup>[],
  schema: ZodType<TSetup>,
  deviceId: string,
): readonly SetupFieldDescriptor<unknown>[] {
  return fields.map((field) => {
    const { enabledWhen, ...rest } = field;
    if (enabledWhen === undefined) {
      return rest;
    }
    return {
      ...rest,
      enabledWhen: (profile: unknown): boolean =>
        enabledWhen(parseProfile(schema, profile, deviceId)),
    };
  });
}

/**
 * Copies derived setup values so a registry can hold them for any profile type.
 * `compute` and `shortcuts` receive the profile only after the device's schema has parsed it.
 * Shortcuts stay a convenience of the settings form.
 *
 * @param values - The device's derived values.
 * @param schema - The device's setup profile schema.
 * @param deviceId - The device model, for the error.
 * @returns Derived values a registry can store.
 */
export function widenDerivedValues<TSetup>(
  values: readonly DerivedSetupValue<TSetup>[],
  schema: ZodType<TSetup>,
  deviceId: string,
): readonly DerivedSetupValue<unknown>[] {
  return values.map((value) => ({
    id: value.id,
    labelKey: value.labelKey,
    fromPaths: value.fromPaths,
    compute: (profile: unknown): string => value.compute(parseProfile(schema, profile, deviceId)),
    shortcuts: (profile: unknown) => value.shortcuts(parseProfile(schema, profile, deviceId)),
  }));
}

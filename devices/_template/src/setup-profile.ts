import { z } from "zod";

/**
 * The setup profile of the template device: one field, to show the pattern
 * (a strict Zod schema, a type inferred from it, a `factory` value). Replace
 * the field with the settings of your device's specification.
 */
export const SetupProfileSchema = z.strictObject({
  /** The device turns itself on when it starts, as if its power button was pressed once. */
  startsPowered: z.boolean(),
});

/** One setup profile of the template device. */
export type SetupProfile = z.infer<typeof SetupProfileSchema>;

/** The `factory` profile every device has (`DeviceDefinition.setupProfiles`). */
export const factoryProfile: SetupProfile = { startsPowered: false };

/** The named setup profiles of the template device; always contains `factory`. */
export const templateSetupProfiles: Readonly<Record<string, SetupProfile>> = {
  factory: factoryProfile,
};

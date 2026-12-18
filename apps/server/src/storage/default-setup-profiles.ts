import { z } from "zod";

import { DeviceIdSchema, SetupProfileIdSchema } from "@openresus/protocol";

/**
 * The setup profile a joining device of each model gets when it has none of its own.
 * A model without an entry has no session default.
 */
export const DefaultSetupProfilesSchema = z.partialRecord(DeviceIdSchema, SetupProfileIdSchema);

/** Session defaults: device model to profile id. */
export type DefaultSetupProfiles = z.infer<typeof DefaultSetupProfilesSchema>;

/** A session with no default of any model. */
export const EMPTY_DEFAULT_SETUP_PROFILES: DefaultSetupProfiles = {};

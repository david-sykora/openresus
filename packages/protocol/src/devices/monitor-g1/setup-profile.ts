import { z } from "zod";

/**
 * The setup profile of a MonitorG1 (G1-SET-001): an empty strict object. The model has no setup
 * field, so a profile holds nothing a device could read and any key is refused.
 */
export const SetupProfileSchema = z.strictObject({});

/** The setup profile of a MonitorG1. */
export type SetupProfile = z.infer<typeof SetupProfileSchema>;

/** The `factory` profile (G1-SET-001): empty, like every other profile of the model. */
export const factoryProfile: SetupProfile = {};

import { z } from "zod";

/**
 * The hemodynamic state of the patient (RP-05): `stable` or `unstable`. The instructor sets it with
 * `setHemodynamics`; it is part of the patient state, so every panel sees the same value.
 */
export const HemodynamicsSchema = z.enum(["stable", "unstable"]);

/** The hemodynamic state of the patient. */
export type Hemodynamics = z.infer<typeof HemodynamicsSchema>;

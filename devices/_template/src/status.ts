import { z } from "zod";

/**
 * The status the template device reports to the server (mirrored to the
 * instructor): one field, to show the pattern. The device checks what it
 * reports against this schema.
 */
export const TemplateStatusSchema = z.strictObject({
  /** Whether the device is switched on. */
  powered: z.boolean(),
});

/** The status of the template device. */
export type TemplateStatus = z.infer<typeof TemplateStatusSchema>;

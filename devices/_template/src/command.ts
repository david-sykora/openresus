import { z } from "zod";

/**
 * The commands the server sends to the template device: none. A real device uses the entry of its
 * own model in the protocol's `DEVICE_COMMAND_SCHEMAS`; this template has no model of its own, so
 * it accepts no command and never borrows the schema of another model.
 */
export const TemplateCommandSchema = z.never();

/** A command of the template device: there is none. */
export type TemplateCommand = z.infer<typeof TemplateCommandSchema>;

import { z } from "zod";

import { TextLocaleSchema } from "./localized-text.js";

/**
 * Payload of the `instructor:locale` event (SL-06): the language an instructor sees the texts of
 * the scenario in. Only an instructor socket may send it; a language outside `TEXT_LOCALES` is
 * refused. It changes the socket only and is not written to the run record.
 */
export const InstructorLocaleSchema = z.strictObject({
  locale: TextLocaleSchema,
});

/** Payload of `instructor:locale`. */
export type InstructorLocale = z.infer<typeof InstructorLocaleSchema>;

import type { TranslationKey } from "@openresus/i18n";

/** One leaf of the setup profile, before its control is inferred from the schema. */
export interface SetupFieldRow {
  /** Dot path of the leaf. */
  readonly path: string;
  /** Requirement in the device specification (a limit object is three leaves with one requirement). */
  readonly requirementId: string;
  /** Translation key of the label. */
  readonly labelKey: TranslationKey;
}

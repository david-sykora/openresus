import type { DerivedSetupValue } from "@openresus/device-sdk";

import type { FormModel } from "./field-view.js";
import type { FormField } from "./setup-form-model.js";
import type { ProfileDraft } from "./use-profile-draft.js";
import type { Accessor } from "solid-js";

/** What the parts of the generated form share. */
export interface FormContext {
  /** Schema, label lookups and translator. */
  readonly model: FormModel;
  /** The descriptors of the form, in the order the device lists them. */
  readonly fields: readonly FormField[];
  /** The derived values the form computes. */
  readonly derived: readonly DerivedSetupValue<unknown>[];
  /** The profile being edited. */
  readonly draft: ProfileDraft;
  /** False while a request is running. */
  readonly canEdit: Accessor<boolean>;
}

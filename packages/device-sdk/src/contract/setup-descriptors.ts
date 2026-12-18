import type { TranslationKey } from "@openresus/i18n";

/**
 * How a settings form draws one setup field. This is a description for the
 * control panel, not a rule of the device.
 */
export type SetupFieldControl =
  | "toggle"
  | "segmented"
  | "select"
  | "number"
  | "text"
  | "pin"
  | "energyList"
  | "orderedKeyList"
  | "siteList"
  | "battery";

/** How often an instructor is expected to change the field. */
export type SetupFieldFrequency = "common" | "rare";

/**
 * When a change of the field takes effect on the device: at once, or only at
 * the next power-on.
 */
export type SetupFieldApplies = "nextPowerOn" | "immediately";

/**
 * One leaf of a setup profile, as the settings form should show it.
 *
 * @typeParam TProfile - The device's setup profile type.
 */
export interface SetupFieldDescriptor<TProfile> {
  /** Dot path of the leaf in the profile (`monitoring.channel2`). */
  readonly path: string;
  /** Group the field belongs to, the first segment of {@link path} for a nested profile. */
  readonly group: string;
  /** The control the form uses. */
  readonly control: SetupFieldControl;
  /** Translation key of the field label. */
  readonly labelKey: TranslationKey;
  /** Translation key of a short hint, when the form shows one. */
  readonly hintKey?: TranslationKey;
  /** How often the field is changed. */
  readonly frequency: SetupFieldFrequency;
  /** When a change takes effect on the device. */
  readonly applies: SetupFieldApplies;
  /**
   * Whether the form enables the field for this profile. Absent means the field
   * is always enabled. The predicate is pure and does not describe device behaviour.
   */
  readonly enabledWhen?: (profile: TProfile) => boolean;
  /** Requirement of the device specification that defines the field. */
  readonly requirementId: string;
}

/** One assignment a settings-form shortcut writes into a profile. */
export interface SetupFieldChange {
  /** Dot path of the leaf to write. */
  readonly path: string;
  /** The value to write. The form validates it with the profile schema. */
  readonly value: string | number | boolean | null;
}

/**
 * One result of a derived setup value, and the field changes that produce it.
 *
 * Shortcuts are a convenience of the settings form. They are not device
 * behaviour: the device never applies them. It only reads the profile.
 */
export interface DerivedSetupShortcut<TResult extends string = string> {
  /** The derived result this shortcut aims at. */
  readonly value: TResult;
  /** The field changes that produce {@link value} from the profile they were built for. */
  readonly changes: readonly SetupFieldChange[];
}

/**
 * A value the settings form shows but that is not itself a field: it is
 * computed from other fields, and the form can offer shortcuts back to those fields.
 *
 * @typeParam TProfile - The device's setup profile type.
 * @typeParam TResult - The string values the computation returns.
 */
export interface DerivedSetupValue<TProfile, TResult extends string = string> {
  /** Stable id of the derived value (`startMode`). */
  readonly id: string;
  /** Translation key of the label. */
  readonly labelKey: TranslationKey;
  /** Dot paths of the fields {@link compute} reads. */
  readonly fromPaths: readonly string[];
  /**
   * The derived result of a profile.
   *
   * @param profile - The profile to read.
   * @returns The derived result.
   */
  readonly compute: (profile: TProfile) => TResult;
  /**
   * Shortcuts from this profile to each derived result.
   *
   * A shortcut is a convenience of the settings form, not device behaviour.
   * Applying it only edits the profile the form is editing.
   *
   * @param profile - The profile the form is editing.
   * @returns One shortcut per derived result.
   */
  readonly shortcuts: (profile: TProfile) => readonly DerivedSetupShortcut<TResult>[];
}

/**
 * Label lookups of a device model for a generated settings form. The form never
 * builds a catalogue key itself: it asks the device, which owns its catalogue.
 * Every lookup returns `undefined` when the model has no label for the question,
 * and the form then shows the raw value.
 */
export interface SetupLabelLookups {
  /**
   * Translation key of one closed choice of a field.
   *
   * @param path - Dot path of the field.
   * @param value - A value of the field's choices (see `schemaChoiceValues`) or an item of its list.
   */
  readonly option: (path: string, value: string | number) => TranslationKey | undefined;
  /**
   * Translation key of a group name.
   *
   * @param group - The group of a {@link SetupFieldDescriptor}.
   */
  readonly group: (group: string) => TranslationKey | undefined;
  /**
   * Translation key of one result of a derived setup value.
   *
   * @param derivedId - The `id` of the {@link DerivedSetupValue}.
   * @param result - A result its `compute` returns.
   */
  readonly derivedResult: (derivedId: string, result: string) => TranslationKey | undefined;
}

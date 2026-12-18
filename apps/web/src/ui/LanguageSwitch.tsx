import { useLocaleChoice } from "../i18n/locale-choice.js";
import { useTranslator } from "../i18n/translator-context.js";
import { Select } from "./Select.js";

import type { Component } from "solid-js";

/** How a {@link LanguageSwitch} looks: `globe` is the select of the paper header (LK-05). */
export type LanguageSwitchVariant = "default" | "globe";

/** Props of {@link LanguageSwitch}. */
export interface LanguageSwitchProps {
  /** Hides the label visually, for a header; it stays the accessible name. */
  readonly compact?: boolean;
  /**
   * `globe`: the native select without border, 44 px high, with a globe icon at the left and a
   * chevron at the right; the label is always hidden and stays the accessible name
   * (`common.language.label`). The default is unchanged.
   */
  readonly variant?: LanguageSwitchVariant;
  /** Id of the select, when a page shows two language switches. */
  readonly id?: string;
}

/** The language choice. It is stored by the app root and applied without a reload. */
export const LanguageSwitch: Component<LanguageSwitchProps> = (props) => {
  const { t } = useTranslator();
  const choice = useLocaleChoice();
  return (
    <Select
      id={props.id ?? "language"}
      label={t("common.language.label")}
      labelHidden={props.compact === true || props.variant === "globe"}
      variant={props.variant === "globe" ? "globe" : "default"}
      value={choice.locale()}
      resync={choice.refusals()}
      options={[
        { value: "en", label: t("common.language.en") },
        { value: "cs", label: t("common.language.cs") },
        { value: "uk", label: t("common.language.uk") },
      ]}
      onChange={(locale) => {
        choice.setLocale(locale);
      }}
    />
  );
};

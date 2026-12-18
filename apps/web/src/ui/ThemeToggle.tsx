import { Show } from "solid-js";

import { useTranslator } from "../i18n/translator-context.js";
import { useThemeChoice } from "../theme/theme-choice.js";
import { classNames } from "./class-names.js";
import { MoonLineIcon, SunLineIcon } from "./paper-icons.js";
import styles from "./ThemeToggle.module.css";

import type { Component } from "solid-js";

const MoonIcon: Component = () => {
  return (
    <svg class={styles["icon"]} viewBox="0 0 24 24" aria-hidden="true" data-icon="moon">
      <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" fill="currentColor" />
    </svg>
  );
};

const SunIcon: Component = () => {
  return (
    <svg class={styles["icon"]} viewBox="0 0 24 24" aria-hidden="true" data-icon="sun">
      <circle cx="12" cy="12" r="4.5" fill="currentColor" />
      <path
        d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
      />
    </svg>
  );
};

/** How a {@link ThemeToggle} looks: `icon` is the plain 44 px icon button of the paper header (LK-05). */
export type ThemeToggleVariant = "default" | "icon";

/** Props of {@link ThemeToggle}. */
export interface ThemeToggleProps {
  /**
   * `icon`: 44 x 44 px, transparent, no border, an outlined 20 px moon or sun in the text colour.
   * The default (a raised button with a filled icon) is unchanged.
   */
  readonly variant?: ThemeToggleVariant;
}

/**
 * The colour theme toggle: an icon button that shows a moon while the theme is light and a
 * sun while it is dark. Pressing it switches the theme at once and stores the choice. The accessible
 * name is `common.theme.toDark` or `common.theme.toLight` in every look.
 */
export const ThemeToggle: Component<ThemeToggleProps> = (props) => {
  const { t } = useTranslator();
  const choice = useThemeChoice();
  const light = (): boolean => choice.theme() === "light";
  return (
    <button
      type="button"
      class={classNames([
        styles["toggle"],
        props.variant === "icon" ? styles["iconOnly"] : undefined,
      ])}
      aria-label={light() ? t("common.theme.toDark") : t("common.theme.toLight")}
      onClick={() => {
        choice.setTheme(light() ? "dark" : "light");
      }}
    >
      <Show
        when={props.variant === "icon"}
        fallback={
          <Show when={light()} fallback={<SunIcon />}>
            <MoonIcon />
          </Show>
        }
      >
        <Show when={light()} fallback={<SunLineIcon />}>
          <MoonLineIcon />
        </Show>
      </Show>
    </button>
  );
};

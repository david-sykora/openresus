import { Match, Show, Switch, children } from "solid-js";

import { useTranslator } from "../i18n/translator-context.js";
import styles from "./AppHeader.module.css";
import { classNames } from "./class-names.js";

import type { Component, JSX } from "solid-js";

/**
 * How wide the content of the header is: `full` takes the whole window (the run screen), `page`
 * is as wide as the page of the landing page, `column` is as wide as the column of the setup
 * steps. The bar itself always spans the window.
 */
export type AppHeaderWidth = "full" | "page" | "column";

/**
 * `default` is the bar of the app pages; `plain` is the header of the paper pages (LK-05): the logo
 * tile (LL-41), the name as bold text, and only the `trailing` slot at the end; `run` is the header of the run
 * screen (MX-71): the bar without the logo tile, the app name, the title and the code pill, so its
 * context (the scenario and the patient) leads and the chips and the menu follow.
 */
export type AppHeaderVariant = "default" | "plain" | "run";

/** The link of the `plain` header that the logo tile and the name make together (SX-54). */
export interface AppHeaderHome {
  /** Where the link leads. */
  readonly href: string;
  /** The accessible name of the link; the tile and the visible name are not read on their own. */
  readonly label: string;
}

/** Props of {@link AppHeader}. */
export interface AppHeaderProps {
  /** How wide the content is. */
  readonly width: AppHeaderWidth;
  /**
   * `plain` (LL-41): the logo tile (the ECG line, decoration) before the name "OpenResus"
   * as bold text at every width, no title, `trailing` shown at every width, 60 px high on one line,
   * no bar background and no hairline.
   * The leading, title, context, status, code and wide slots are not drawn. The header has no side
   * padding: the page puts it in its own column, which sets the width and the padding.
   */
  readonly variant?: AppHeaderVariant;
  /**
   * `plain` only (SX-54): the logo tile and the name "OpenResus" become one link. The tile
   * stays decoration, the link has the name `label`, is at least 44 px high and shows the 3 px focus
   * ring. Without it the name is text, as on the landing page and the participant's picker.
   */
  readonly home?: AppHeaderHome;
  /** Before the logo, for example the way back to the sessions. */
  readonly leading?: JSX.Element;
  /** The page title (an `h1`) after the app name, for example "Training setup". */
  readonly title?: string;
  /** Free page context after the app name that takes the remaining width, for example the patient state. */
  readonly context?: JSX.Element;
  /** State chips before the session code, for example the pacing pill. */
  readonly status?: JSX.Element;
  /** The session code, shown as a pill from 700 px. */
  readonly code?: string;
  /** Accessible name of the code pill. */
  readonly codeLabel?: string;
  /** Controls at the end that show at every width. */
  readonly trailing?: JSX.Element;
  /** Controls at the end that show from 700 px; below it the page offers them elsewhere. */
  readonly trailingWide?: JSX.Element;
}

function widthClass(width: AppHeaderWidth): string | undefined {
  switch (width) {
    case "full":
      return undefined;
    case "page":
      return styles["page"];
    case "column":
      return styles["column"];
    default: {
      const unexpected: never = width;
      return unexpected;
    }
  }
}

/** Props of {@link LogoTile}. */
interface LogoTileProps {
  /** Hide the tile below 700 px, where a way back needs its room (LS-01). */
  readonly hiddenOnPhone: boolean;
}

/** The logo tile: an ECG line on the text colour. Decoration; the app name is next to it. */
const LogoTile: Component<LogoTileProps> = (props) => {
  return (
    <span
      class={classNames([styles["logo"], props.hiddenOnPhone ? styles["logoHidden"] : undefined])}
    >
      <svg class={styles["logoIcon"]} viewBox="0 0 24 24" aria-hidden="true" data-icon="logo">
        <path
          d="M2 13h5l2-6 4 12 2-6h7"
          fill="none"
          stroke="currentColor"
          stroke-width="2.4"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </span>
  );
};

/**
 * The `plain` header (LK-05, LL-41): the logo tile and the name on the page background, and the
 * trailing controls. The tile is decoration; the text is the only name and not a heading. With `home` the
 * tile and the name are one link (SX-54).
 */
const PlainHeader: Component<AppHeaderProps> = (props) => {
  const { t } = useTranslator();
  const brand = (): JSX.Element => (
    <>
      <LogoTile hiddenOnPhone={false} />
      <span class={styles["plainName"]}>{t("common.app.name")}</span>
    </>
  );
  return (
    <header
      class={classNames([styles["header"], styles["plain"]])}
      data-modal-inert=""
      data-region="header"
    >
      <div class={classNames([styles["inner"], widthClass(props.width)])}>
        <Show when={props.home} fallback={brand()}>
          {(home) => (
            <a class={styles["home"]} href={home().href} aria-label={home().label}>
              {brand()}
            </a>
          )}
        </Show>
        <div class={styles["end"]}>{props.trailing}</div>
      </div>
    </header>
  );
};

/**
 * The `run` header (MX-71): the bar of the app pages without the logo tile, the app name, the title
 * and the code pill. The context takes the remaining width and is cut with an ellipsis; the status
 * chips, the wide controls (from 700 px, the code chip) and the controls of every width follow and
 * shrink before the context vanishes.
 */
const RunBarHeader: Component<AppHeaderProps> = (props) => (
  <header class={styles["header"]} data-modal-inert="" data-region="header" data-variant="run">
    <div class={classNames([styles["inner"], widthClass(props.width)])}>
      <div>{props.context}</div>
      <div class={styles["end"]}>
        {props.status}
        <Show when={props.trailingWide}>
          {(wide) => <span class={styles["wide"]}>{wide()}</span>}
        </Show>
        {props.trailing}
      </div>
    </div>
  </header>
);

/** The bar of the app pages. */
const BarHeader: Component<AppHeaderProps> = (props) => {
  const { t } = useTranslator();
  const leading = children(() => props.leading);
  return (
    <header class={styles["header"]} data-modal-inert="" data-region="header">
      <div class={classNames([styles["inner"], widthClass(props.width)])}>
        {leading()}
        <LogoTile hiddenOnPhone={leading() !== undefined} />
        <span class={styles["name"]}>{t("common.app.name")}</span>
        <Show when={props.title}>{(title) => <h1 class={styles["title"]}>{title()}</h1>}</Show>
        {props.context}
        <div class={styles["end"]}>
          {props.status}
          <Show when={props.code}>
            {(code) => (
              <span class={styles["code"]} aria-label={props.codeLabel} data-analytics-mask="">
                {code()}
              </span>
            )}
          </Show>
          <Show when={props.trailingWide}>
            {(wide) => <span class={styles["wide"]}>{wide()}</span>}
          </Show>
          {props.trailing}
        </div>
      </div>
    </header>
  );
};

/**
 * The header of every app page (LS-01): an optional leading slot, the logo tile, the app name, the
 * page context (a title or free content), state chips, the session code and the controls at the
 * end. The bar is `--header-height` high on every page, so the header does not change size when
 * the user moves from the landing page through the setup to the run screen. The header is its own
 * container: from 700 px it shows the app name, the code and the wide controls, below it only the
 * logo tile, the context and the narrow controls, so the content never wraps. A header with a
 * leading slot (the way back) also hides the logo tile below 700 px, so the way back and the page
 * title stay whole from 360 px. The leading slot is resolved once: it is built once and decides
 * whether the tile is hidden. The `plain` variant (LK-05) is the header of the paper pages: the logo tile
 * (LL-41), the name as text and the trailing controls on the page background. The `run` variant (MX-71) leaves out the
 * logo tile, the app name, the title and the code pill: the run screen puts the scenario in the
 * context and the code in a chip of its own.
 */
export const AppHeader: Component<AppHeaderProps> = (props) => {
  return (
    <Switch fallback={<BarHeader {...props} />}>
      <Match when={props.variant === "plain"}>
        <PlainHeader {...props} />
      </Match>
      <Match when={props.variant === "run"}>
        <RunBarHeader {...props} />
      </Match>
    </Switch>
  );
};

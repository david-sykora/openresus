import { Show } from "solid-js";

import { useTranslator } from "../i18n/translator-context.js";
import { useAnalytics } from "../services/analytics/analytics-context.js";
import { ReplaySwitchSlot } from "../services/analytics/analytics-slots.js";
import styles from "./AboutDialog.module.css";
import { webVersion } from "./app-version.js";
import { Dialog } from "./Dialog.js";
import { LinkButton } from "./LinkButton.js";
import { noticesUrl } from "./notices-link.js";
import { SOCIAL_LINKS, githubUrl } from "./repository-link.js";

import type { Component } from "solid-js";

/** Props of {@link AboutDialog}. */
export interface AboutDialogProps {
  /** Whether the dialog is open. */
  readonly open: boolean;
  /** Called when the user closes the dialog. */
  readonly onClose: () => void;
  /**
   * Repository address, for the tests. The default is the address of `ui/repository-link.ts`; an empty
   * address shows no link.
   */
  readonly repositoryUrl?: string;
}

/**
 * "About" of the landing page and of the control panel's menu (LL-13): the app name, the version, the
 * notice that this instance measures visits, or, when a recorder is configured, also records the
 * screen (AR-04), with the switch that turns the recording off (AR-03), the licence sentence, the
 * copyright line, the medical disclaimer, a link to the licences of the bundled third-party
 * packages and, when the repository address is set, a link to it, both in a new tab. It is a bottom
 * sheet on a phone and a centred dialog from 700 px (the adaptive `Dialog`), closed by "Close",
 * Escape or a click outside.
 */
export const AboutDialog: Component<AboutDialogProps> = (props) => {
  const { t } = useTranslator();
  const analytics = useAnalytics();
  const repository = (): string => props.repositoryUrl ?? githubUrl(SOCIAL_LINKS);
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      title={t("landing.about.title")}
      titleId="about-title"
      closeLabel={t("landing.about.close")}
      presentation="adaptive"
    >
      <div class={styles["about"]}>
        <p class={styles["name"]}>{t("common.app.name")}</p>
        <p class={styles["version"]}>{t("landing.about.version", { version: webVersion() })}</p>
        <Show when={analytics.runtime()}>
          {(runtime) => (
            <>
              <p class={styles["licence"]}>
                {t(
                  runtime().replay === undefined
                    ? "landing.about.analytics"
                    : "landing.about.analyticsReplay",
                )}
              </p>
              <ReplaySwitchSlot />
            </>
          )}
        </Show>
        <p class={styles["licence"]}>{t("landing.about.licence")}</p>
        <p class={styles["copyright"]}>{t("landing.about.copyright")}</p>
        <p class={styles["disclaimer"]}>{t("landing.about.disclaimer")}</p>
        <LinkButton
          href={noticesUrl(window.location.origin)}
          label={t("landing.about.thirdParty")}
        />
        <Show when={repository() !== ""}>
          <LinkButton href={repository()} label={t("landing.social.github")} />
        </Show>
      </div>
    </Dialog>
  );
};

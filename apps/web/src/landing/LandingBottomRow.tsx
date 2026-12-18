import { Show } from "solid-js";

import { useTranslator } from "../i18n/translator-context.js";
import { classNames } from "../ui/class-names.js";
import { LinkButton } from "../ui/LinkButton.js";
import { ChevronDownIcon } from "../ui/paper-icons.js";
import { SOCIAL_LINKS, githubUrl, socialUrl } from "../ui/repository-link.js";
import styles from "./LandingBottomRow.module.css";

import type { Component } from "solid-js";

/** Props of {@link LandingBottomRow}. */
export interface LandingBottomRowProps {
  /** Called when "How it works" is pressed: the page scrolls to the section under the first screen (LL-43). */
  readonly onSteps: () => void;
  /** Opens the About dialog. */
  readonly onAbout: () => void;
  /** Repository address, for the tests. The default is the address of `ui/repository-link.ts`; empty means not set. */
  readonly repositoryUrl?: string;
  /** Instagram address, for the tests. The default is the address of `ui/repository-link.ts`; empty means not set (LL-52). */
  readonly instagramUrl?: string;
  /** Facebook address, for the tests. The default is the address of `ui/repository-link.ts`; empty means not set (LL-52). */
  readonly facebookUrl?: string;
}

/** Props of {@link SocialTextLink}. */
interface SocialTextLinkProps {
  readonly href: string;
  readonly label: string;
}

/** One text link of the pair (LL-52): the visible word is the accessible name, the page opens in a new tab. */
const SocialTextLink: Component<SocialTextLinkProps> = (props) => {
  return (
    <a class={styles["socialLink"]} href={props.href} target="_blank" rel="noopener noreferrer">
      {props.label}
    </a>
  );
};

/**
 * The bottom row of the first screen (LL-02, LL-13, LL-14, LL-43): the control "How it works" at the
 * left (an underlined link button with a chevron that points down; it scrolls to the section, it
 * opens nothing), "About" at the right, and the line "Open source · GPL-3.0", which is plain text
 * while the repository address is empty and a link to it once it is set. The section it scrolls to is
 * not here: the page puts it under the first screen. After the line come the two text links to the
 * project's Instagram and Facebook pages (LL-45, LL-52..LL-54); the grid places them before
 * "About" on the desktop and before the line on a phone, and the DOM keeps them last in the Tab order. A
 * link without an address is not drawn and leaves no gap.
 */
export const LandingBottomRow: Component<LandingBottomRowProps> = (props) => {
  const { t } = useTranslator();
  const repository = (): string => props.repositoryUrl ?? githubUrl(SOCIAL_LINKS);
  const instagram = (): string => props.instagramUrl ?? socialUrl(SOCIAL_LINKS, "instagram");
  const facebook = (): string => props.facebookUrl ?? socialUrl(SOCIAL_LINKS, "facebook");
  const hasSocial = (): boolean => instagram() !== "" || facebook() !== "";
  return (
    <div class={classNames([styles["bottom"], hasSocial() ? undefined : styles["withoutSocial"]])}>
      <div class={styles["how"]}>
        <LinkButton
          label={t("landing.steps.title")}
          trailingIcon={<ChevronDownIcon />}
          onClick={props.onSteps}
        />
      </div>
      <div class={styles["about"]}>
        <LinkButton label={t("landing.nav.about")} onClick={props.onAbout} />
      </div>
      <Show
        when={repository() !== ""}
        fallback={<p class={styles["source"]}>{t("landing.hero.badge")}</p>}
      >
        <a
          class={styles["sourceLink"]}
          href={repository()}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("landing.hero.badge")}
        </a>
      </Show>
      <Show when={hasSocial()}>
        <div class={styles["social"]}>
          <Show when={instagram() !== ""}>
            <SocialTextLink href={instagram()} label={t("landing.social.instagram")} />
          </Show>
          <Show when={facebook() !== ""}>
            <SocialTextLink href={facebook()} label={t("landing.social.facebook")} />
          </Show>
        </div>
      </Show>
    </div>
  );
};

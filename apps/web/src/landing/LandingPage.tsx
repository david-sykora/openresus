import { Show, createSignal } from "solid-js";

import { useTranslator } from "../i18n/translator-context.js";
import { AboutDialog } from "../ui/AboutDialog.js";
import { LandingActions } from "./LandingActions.js";
import { LandingBottomRow } from "./LandingBottomRow.js";
import { LandingHeader } from "./LandingHeader.js";
import { LandingHowItWorks } from "./LandingHowItWorks.js";
import styles from "./LandingPage.module.css";
import { STEPS_HEADING_ID, STEPS_REGION_ID, createStepsSection } from "./steps-section.js";

import type { Component } from "solid-js";

/**
 * The landing page in the paper look (LL-01..LL-17): the plain header, then the first screen with the
 * headline, the code group, "New training", the disclaimer and the bottom row, and, under the first
 * screen, the section "How it works" with a hairline on top and the frame of the page around its
 * content (LL-20, LL-42). The section is always on the page: its hairline stands under the first
 * screen from the start, which keeps the scroll bar of a window with classic scroll bars from
 * appearing later, and its content mounts after the first screen has painted, so the first screen,
 * which is at least as high as the window, moves nothing (LL-05, LL-44). The control "How it
 * works" scrolls to it (LL-43). There is no list of recent trainings.
 */
export const LandingPage: Component = () => {
  const { t } = useTranslator();
  const steps = createStepsSection();
  const [aboutOpen, setAboutOpen] = createSignal(false);
  return (
    <div class={styles["page"]}>
      <div class={styles["frame"]}>
        <LandingHeader />
      </div>
      <main>
        <div class={styles["frame"]}>
          <div class={styles["first"]}>
            <div class={styles["band"]}>
              <h1 class={styles["title"]}>{t("landing.hero.title")}</h1>
              <LandingActions />
            </div>
            <LandingBottomRow
              onSteps={steps.goTo}
              onAbout={() => {
                setAboutOpen(true);
              }}
            />
          </div>
        </div>
        <div id={STEPS_REGION_ID} class={styles["opened"]}>
          <Show when={steps.mounted()}>
            <section aria-labelledby={STEPS_HEADING_ID}>
              <div class={styles["frame"]}>
                <LandingHowItWorks />
              </div>
            </section>
          </Show>
        </div>
      </main>
      <AboutDialog
        open={aboutOpen()}
        onClose={() => {
          setAboutOpen(false);
        }}
      />
    </div>
  );
};

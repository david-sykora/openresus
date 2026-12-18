import { A } from "@solidjs/router";
import { createUniqueId } from "solid-js";

import type { AnyDeviceDefinition } from "@openresus/device-sdk";

import { useTranslator } from "../i18n/translator-context.js";
import { AppHeader } from "../ui/AppHeader.js";
import { Button } from "../ui/Button.js";
import styles from "./LeftPage.module.css";
import { titleText } from "./title-text.js";
import { TrainingLine } from "./TrainingLine.js";

import type { Component } from "solid-js";

/** Props of {@link LeftPage}. */
export interface LeftPageProps {
  /** The device that left, for the name in the training line. */
  readonly definition: AnyDeviceDefinition;
  /** The code of the training. */
  readonly code: string;
  /** Joins the same training as the same device again. */
  readonly onRejoin: () => void;
}

/**
 * The page "Disconnected from the training" after the participant left from the menu (DM-11): the
 * plain header without controls (the route has the dark set only), the heading, the training line,
 * the ink `Join again` and the outline link `Home page`. No device runs and no sound plays.
 */
export const LeftPage: Component<LeftPageProps> = (props) => {
  const translator = useTranslator();
  const { t } = translator;
  const titleId = createUniqueId();
  return (
    <div class={styles["page"]}>
      <div class={styles["frame"]}>
        <AppHeader width="full" variant="plain" />
      </div>
      <main class={styles["frame"]} aria-labelledby={titleId}>
        <div class={styles["column"]}>
          <h1 id={titleId} class={styles["title"]}>
            {t("common.deviceHost.menu.leftTitle")}
          </h1>
          <TrainingLine
            deviceName={titleText(translator, props.definition.manifest.titleKey)}
            code={props.code}
          />
          <div class={styles["actions"]}>
            <Button
              variant="ink"
              block
              label={t("common.deviceHost.menu.rejoin")}
              onClick={props.onRejoin}
            />
            <A class={styles["home"]} href="/">
              {t("common.deviceHost.menu.home")}
            </A>
          </div>
        </div>
      </main>
    </div>
  );
};

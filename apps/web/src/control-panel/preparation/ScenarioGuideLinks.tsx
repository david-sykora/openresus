import { useTranslator } from "../../i18n/translator-context.js";
import styles from "./scenario-guide-links.module.css";

import type { ScenarioGuideLinks as GuideAddresses } from "../../ui/repository-link.js";
import type { Component } from "solid-js";

/** Props of {@link ScenarioGuideLinks}. */
export interface ScenarioGuideLinksProps {
  /** The addresses of the three pages (`scenarioGuideLinks` of `ui/repository-link.ts`). */
  readonly links: GuideAddresses;
}

/**
 * The row of three text links under the upload of a custom scenario (SI-71, SI-73): the format
 * page, the folder of the built-in scenarios as patterns and the prompt for a language model. Each
 * opens in a new tab, is at least 44 px high, and the row wraps.
 */
export const ScenarioGuideLinks: Component<ScenarioGuideLinksProps> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={styles["links"]} data-testid="scenario-import-links">
      <a class={styles["link"]} href={props.links.format} target="_blank" rel="noopener noreferrer">
        {t("controlPanel.preparation.scenario.import.links.format")}
      </a>
      <a
        class={styles["link"]}
        href={props.links.patterns}
        target="_blank"
        rel="noopener noreferrer"
      >
        {t("controlPanel.preparation.scenario.import.links.patterns")}
      </a>
      <a class={styles["link"]} href={props.links.prompt} target="_blank" rel="noopener noreferrer">
        {t("controlPanel.preparation.scenario.import.links.prompt")}
      </a>
    </div>
  );
};

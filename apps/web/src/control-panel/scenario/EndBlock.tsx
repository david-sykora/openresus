import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import styles from "./end-block.module.css";

import type { EndModel } from "./card-model.js";
import type { Component } from "solid-js";

/** Props of {@link EndBlock}. */
export interface EndBlockProps {
  readonly end: EndModel;
  readonly disabled: boolean;
  readonly onEnd: () => void;
}

/**
 * The end of a phase without transitions: green when the scenario finished, red
 * when a deterioration branch ends, with "End scenario".
 */
export const EndBlock: Component<EndBlockProps> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={styles["block"]} data-kind={props.end.kind}>
      <p class={styles["text"]}>{props.end.text}</p>
      <div>
        <Button
          variant="secondary"
          compact
          label={t("controlPanel.scenario.card.endScenario")}
          disabled={props.disabled}
          onClick={props.onEnd}
        />
      </div>
    </div>
  );
};

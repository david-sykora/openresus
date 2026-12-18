import { For, Show, createUniqueId } from "solid-js";
import { Dynamic } from "solid-js/web";

import { useTranslator } from "../../i18n/translator-context.js";
import styles from "./scenario-preview.module.css";

import type { ScenarioDetail } from "../client/scenario-catalogue.js";
import type { Component } from "solid-js";

/** The heading level of the sections of a preview: below the title of the card. */
export type SectionLevel = "h4";

/** Props of {@link PreviewSections}. */
export interface PreviewSectionsProps {
  /** `undefined` while the detail loads or when it could not be read. */
  readonly detail: ScenarioDetail | undefined;
  readonly level: SectionLevel;
}

/** The labels of the key tasks of a scenario, found among its tasks, in the order of `keyTasks`. */
function keyTaskLabels(detail: ScenarioDetail): readonly string[] {
  const tasks = [
    ...detail.phases.flatMap((phase) => phase.tasks),
    ...detail.extraTasks.flatMap((group) => group.tasks),
  ];
  return detail.keyTasks.flatMap((id) => {
    const found = tasks.find((task) => task.id === id);
    return found === undefined ? [] : [found.label];
  });
}

/**
 * "Key tasks" (a list) and "Briefing for the team" (the whole briefing) of the preview (SX-67),
 * both from `GET /api/scenarios/:id`. While the detail loads the first says so; a scenario that
 * names no key task (an imported file may name none) has no such section, so there is no heading
 * over an empty list.
 */
export const PreviewSections: Component<PreviewSectionsProps> = (props) => {
  const { t } = useTranslator();
  const tasksId = createUniqueId();
  const briefingId = createUniqueId();
  const labels = (): readonly string[] | undefined =>
    props.detail === undefined ? undefined : keyTaskLabels(props.detail);
  return (
    <>
      <Show when={labels() === undefined || (labels()?.length ?? 0) > 0}>
        <section class={styles["section"]} aria-labelledby={tasksId}>
          <Dynamic component={props.level} id={tasksId} class={styles["sectionTitle"]}>
            {t("controlPanel.scenario.picker.keyTasks")}
          </Dynamic>
          <Show
            when={labels()}
            fallback={
              <p class={styles["muted"]}>{t("controlPanel.scenario.picker.loadingDetail")}</p>
            }
          >
            {(known) => (
              <ol class={styles["tasks"]}>
                <For each={known()}>{(label) => <li>{label}</li>}</For>
              </ol>
            )}
          </Show>
        </section>
      </Show>
      <Show when={props.detail}>
        {(detail) => (
          <section class={styles["section"]} aria-labelledby={briefingId}>
            <Dynamic component={props.level} id={briefingId} class={styles["sectionTitle"]}>
              {t("controlPanel.scenario.picker.briefing")}
            </Dynamic>
            <p class={styles["briefing"]}>{detail().briefing}</p>
          </section>
        )}
      </Show>
    </>
  );
};

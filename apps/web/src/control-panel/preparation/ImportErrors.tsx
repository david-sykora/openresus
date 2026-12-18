import { For, Show, createMemo, onMount } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { AlertCircleIcon } from "../../ui/paper-icons.js";
import styles from "./import-errors.module.css";
import { problemLine } from "./import-problem-text.js";

import type { InvalidFileProblem } from "./import-problem.js";
import type { Component, JSX } from "solid-js";

/** The most problems the block lists; the rest are counted (SI-65). */
export const MAX_LISTED_PROBLEMS = 10;

/** Props of {@link ImportErrors}. */
export interface ImportErrorsProps {
  readonly problem: InvalidFileProblem;
  /** The button "Choose another file"; on a window with a drop area the area has it instead. */
  readonly action?: JSX.Element;
}

/**
 * The alert block of a file that cannot be used (SI-65): `role="alert"`, a 2 px error border, the
 * icon and "The file cannot be used" in the error colour, the sentence with the file name and the
 * number of problems, an ordered list of at most 10 problems (each a sentence and, under it, its
 * path in monospace) and "and <n> more". It takes the focus when it appears. The file name and the
 * paths are text, never HTML (SE-05).
 */
export const ImportErrors: Component<ImportErrorsProps> = (props) => {
  const { t } = useTranslator();
  let block: HTMLDivElement | undefined;
  onMount(() => {
    block?.focus();
  });
  const total = (): number => props.problem.problems.length + props.problem.more;
  const listed = (): InvalidFileProblem["problems"] =>
    props.problem.problems.slice(0, MAX_LISTED_PROBLEMS);
  return (
    <div
      ref={(node) => {
        block = node;
      }}
      class={styles["errors"]}
      role="alert"
      tabindex="-1"
    >
      <div class={styles["head"]}>
        <AlertCircleIcon class={styles["icon"]} />
        <p class={styles["title"]}>{t("controlPanel.preparation.scenario.import.errors.title")}</p>
      </div>
      <p class={styles["summary"]}>
        {t("controlPanel.preparation.scenario.import.errors.summary", {
          file: props.problem.fileName,
          count: total(),
        })}
      </p>
      <ol class={styles["list"]}>
        <For each={listed()}>
          {(problem) => {
            const line = createMemo(() => problemLine(t, problem));
            return (
              <li>
                <span class={styles["sentence"]}>{line().sentence}</span>
                <Show when={line().path}>
                  {(path) => <span class={styles["path"]}>{path()}</span>}
                </Show>
              </li>
            );
          }}
        </For>
      </ol>
      <Show when={total() > MAX_LISTED_PROBLEMS}>
        <p class={styles["more"]}>
          {t("controlPanel.preparation.scenario.import.errors.more", {
            count: total() - MAX_LISTED_PROBLEMS,
          })}
        </p>
      </Show>
      <Show when={props.action}>
        <div class={styles["action"]}>{props.action}</div>
      </Show>
    </div>
  );
};

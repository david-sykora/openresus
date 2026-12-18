import { For, Show, createMemo, createUniqueId } from "solid-js";
import { Dynamic } from "solid-js/web";

import type { DeviceActionType } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { previewPhasesOf } from "./preview-phases-model.js";
import styles from "./scenario-preview.module.css";

import type { PhaseRates, PreviewDetailSource, PreviewPhaseRow } from "./preview-phases-model.js";
import type { SectionLevel } from "./PreviewSections.js";
import type { Component } from "solid-js";

/** Props of {@link PreviewPhases}. */
export interface PreviewPhasesProps {
  /** `undefined` while the detail loads or when it could not be read. */
  readonly detail: PreviewDetailSource | undefined;
  /** `deviceActions` of the scenario's list item; empty while the list gives no item. */
  readonly deviceActions: readonly DeviceActionType[];
  /** The rates the phases set (SI-41); the preview of a built-in scenario reads them from its definition. */
  readonly rates: PhaseRates;
  readonly level: SectionLevel;
}

/** Props of {@link PhaseRow}. */
interface PhaseRowProps {
  readonly row: PreviewPhaseRow;
}

/** One phase: its title, what it sets, and one line per transition or the end (SI-41, SI-42). */
const PhaseRow: Component<PhaseRowProps> = (props) => (
  <li>
    <span class={styles["phaseTitle"]}>{props.row.title}</span>
    <span class={styles["phaseLine"]}>{props.row.sets}</span>
    <For each={props.row.transitions}>
      {(transition) => (
        <span class={styles["phaseLine"]}>
          {transition.text}
          <Show when={transition.flag}>
            {(flag) => (
              <>
                {" · "}
                <span class={styles["danger"]}>{flag()}</span>
              </>
            )}
          </Show>
        </span>
      )}
    </For>
    <Show when={props.row.end}>{(end) => <span class={styles["phaseLine"]}>{end()}</span>}</Show>
  </li>
);

/**
 * "Phases and transitions · <n>" of the open preview (SI-40..SI-45): every phase in file order with
 * its rhythm, rate and tasks and where it leads, then "The monitor must be able to: …" when the
 * scenario needs device actions. While the detail loads the section says so like "Key tasks".
 */
export const PreviewPhases: Component<PreviewPhasesProps> = (props) => {
  const translator = useTranslator();
  const { t } = translator;
  const headingId = createUniqueId();
  return (
    <section class={styles["section"]} aria-labelledby={headingId}>
      <Show
        when={props.detail}
        fallback={
          <>
            <Dynamic component={props.level} id={headingId} class={styles["sectionTitle"]}>
              {t("controlPanel.preparation.scenario.previewPhases.loadingTitle")}
            </Dynamic>
            <p class={styles["muted"]}>{t("controlPanel.scenario.picker.loadingDetail")}</p>
          </>
        }
      >
        {(detail) => {
          const model = createMemo(() =>
            previewPhasesOf(translator, detail(), props.deviceActions, props.rates),
          );
          return (
            <>
              <Dynamic component={props.level} id={headingId} class={styles["sectionTitle"]}>
                {model().heading}
              </Dynamic>
              <ol class={styles["phases"]}>
                <For each={model().rows}>{(row) => <PhaseRow row={row} />}</For>
              </ol>
              <Show when={model().monitorNeeds}>
                {(needs) => <p class={styles["briefing"]}>{needs()}</p>}
              </Show>
            </>
          );
        }}
      </Show>
    </section>
  );
};

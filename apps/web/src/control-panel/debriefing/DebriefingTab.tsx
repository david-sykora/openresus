import { Show, createSignal, untrack } from "solid-js";

import type { RhythmSummary } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { SegmentedControl } from "../../ui/SegmentedControl.js";
import { ToggleButton } from "../../ui/ToggleButton.js";
import { EventSheet } from "../events/EventSheet.js";
import { AnnotateDialog } from "./AnnotateDialog.js";
import { CategoryAccordion } from "./CategoryAccordion.js";
import { ChronologyList } from "./ChronologyList.js";
import { CorrectionDialog } from "./CorrectionDialog.js";
import styles from "./debriefing.module.css";
import { KeyTimeTiles } from "./KeyTimeTiles.js";
import { TimelineCard } from "./TimelineCard.js";
import { createDebriefingState } from "./use-debriefing.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { ViewDensity } from "../shell/view-density.js";
import type { ChronologyRow } from "./chronology-model.js";
import type { PresetRhythm } from "./timeline-model.js";
import type { DebriefingState } from "./use-debriefing.js";
import type { Component } from "solid-js";

/** Props of the debriefing, the content of the frame (DB-02..DB-05, MX-94). */
export interface DebriefingTabProps {
  /** The rhythm catalogue, for the timeline. */
  readonly rhythms: readonly RhythmSummary[];
  /** The presets, for the rhythm a preset sets on the timeline. */
  readonly presets: readonly PresetRhythm[];
  readonly client: InstructorSessionClient;
  readonly density: ViewDensity;
  /** The panel is joined to the session. */
  readonly enabled: boolean;
  /** "Edit in the scenario": opens the panel "Tasks" (MX-95). */
  readonly onShowScenario: () => void;
}

/** Props of the parts of the tab. */
interface PartProps {
  readonly state: DebriefingState;
  /** The session has a scenario: its tasks can be edited in the panel "Tasks". */
  readonly onShowScenario: (() => void) | undefined;
}

/** The left half: the accordion of the categories, or "No checklist". */
const AssessmentColumn: Component<PartProps> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={styles["column"]}>
      <h3 class={styles["sectionTitle"]}>{t("controlPanel.debriefing.section.checklist")}</h3>
      <Show when={props.state.importedFrom()}>
        {(mark) => <p class={styles["importedFrom"]}>{mark()}</p>}
      </Show>
      <Show when={props.state.summary()}>
        {(summary) => <p class={styles["summaryLine"]}>{summary()}</p>}
      </Show>
      <Show
        when={props.state.checklist.checklist()}
        fallback={<p class={styles["empty"]}>{t("controlPanel.checklist.empty")}</p>}
      >
        {(checklist) => (
          <CategoryAccordion
            state={props.state}
            checklist={checklist()}
            onShowScenario={props.onShowScenario}
          />
        )}
      </Show>
    </div>
  );
};

/** Props of the right half. */
interface ChronologyColumnProps {
  readonly state: DebriefingState;
  readonly onOpen: (row: ChronologyRow) => void;
}

/** The right half: "CHRONOLOGICALLY", the "Only A–E" toggle ("Only tasks" with a scenario) and the list. */
const ChronologyColumn: Component<ChronologyColumnProps> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={styles["column"]}>
      <div class={styles["sectionHead"]}>
        <h3 class={styles["sectionTitle"]}>{t("controlPanel.debriefing.section.chronology")}</h3>
        <ToggleButton
          label={
            props.state.summary() === undefined
              ? t("controlPanel.debriefing.onlyAe")
              : t("controlPanel.debriefing.onlyTasks")
          }
          pressed={props.state.onlyAssessment()}
          onChange={props.state.setOnlyAssessment}
        />
      </div>
      <ChronologyList rows={props.state.rows()} onOpen={props.onOpen} />
    </div>
  );
};

/** Props of {@link PaneSwitch}. */
interface PaneSwitchProps {
  readonly state: DebriefingState;
}

/** The segmented control of the compact layout: "Evaluation | Chronological". */
const PaneSwitch: Component<PaneSwitchProps> = (props) => {
  const { t } = useTranslator();
  return (
    <SegmentedControl
      label={t("controlPanel.debriefing.view.group")}
      value={props.state.pane()}
      options={[
        { value: "assessment", label: t("controlPanel.debriefing.view.assessment") },
        { value: "chronology", label: t("controlPanel.debriefing.view.chronology") },
      ]}
      onChange={(value) => {
        props.state.setPane(value === "chronology" ? "chronology" : "assessment");
      }}
    />
  );
};

/** Props of {@link LateEntry}. */
interface LateEntryProps {
  readonly client: InstructorSessionClient;
  readonly enabled: boolean;
}

/** "+ Record later" and the event sheet it opens, without time offsets. */
const LateEntry: Component<LateEntryProps> = (props) => {
  const { t } = useTranslator();
  const [open, setOpen] = createSignal(false);
  return (
    <>
      <Button
        variant="secondary"
        label={t("controlPanel.debriefing.late")}
        disabled={!props.enabled}
        onClick={() => {
          setOpen(true);
        }}
      />
      <EventSheet
        client={props.client}
        enabled={props.enabled}
        open={open()}
        offsets={false}
        titleId="debrief-event-title"
        onClose={() => {
          setOpen(false);
        }}
      />
    </>
  );
};

/**
 * Debriefing: the key-time tiles (and one per key task of a scenario), the timeline with the lane
 * of the phases, the summary and the accordion by phases and categories with the notes, and the
 * chronological list with its corrections. It reads the whole event log, so it works while the run
 * goes and after it ended; "+ Record later" opens the event sheet without offsets (DB-02..DB-05).
 */
export const DebriefingTab: Component<DebriefingTabProps> = (props) => {
  const { t } = useTranslator();
  const state = untrack(() =>
    createDebriefingState({
      client: props.client,
      rhythms: props.rhythms,
      presets: props.presets,
      enabled: () => props.enabled,
    }),
  );
  // A tap on any row, a mark included, opens the correction dialog of the entry (DB-05).
  const open = (row: ChronologyRow): void => {
    const item = state.checklist.items().find((candidate) => candidate.seq === row.seq);
    if (item !== undefined) {
      state.corrections.open(item);
    }
  };
  const compact = (): boolean => props.density === "compact";
  // Only a session with a scenario has tasks to edit.
  const scenarioLink = (): (() => void) | undefined =>
    (props.client.sessionState()?.scenario ?? null) === null ? undefined : props.onShowScenario;
  return (
    <section
      class={styles["tab"]}
      data-density={props.density}
      aria-label={t("controlPanel.run.menu.debriefing")}
    >
      <header class={styles["header"]}>
        <LateEntry client={props.client} enabled={props.enabled} />
      </header>
      <KeyTimeTiles tiles={state.tiles()} />
      <TimelineCard model={state.timeline()} course={state.course()} />
      <Show when={compact()}>
        <PaneSwitch state={state} />
      </Show>
      <div class={styles["columns"]}>
        <Show when={!compact() || state.pane() === "assessment"}>
          <AssessmentColumn state={state} onShowScenario={scenarioLink()} />
        </Show>
        <Show when={!compact() || state.pane() === "chronology"}>
          <ChronologyColumn state={state} onOpen={open} />
        </Show>
      </div>
      <CorrectionDialog state={state} />
      <AnnotateDialog state={state} />
    </section>
  );
};

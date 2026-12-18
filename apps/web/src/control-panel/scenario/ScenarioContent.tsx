import { Show, createMemo, untrack } from "solid-js";

import type { ScenarioProgress } from "@openresus/protocol";
import type { ScenarioDefinition } from "@openresus/scenario-engine/authoring";

import { useTranslator } from "../../i18n/translator-context.js";
import { DiscardNoteDialog } from "../checklist/DiscardNoteDialog.js";
import { findScenarioDefinition } from "../checklist/scenario-checklist.js";
import { TimeSelector } from "../events/TimeSelector.js";
import { isStopped } from "./card-model.js";
import styles from "./scenario-view.module.css";
import { createViewControls } from "./use-view-controls.js";
import { ViewCards } from "./ViewCards.js";
import { EndDialog } from "./ViewDialogs.js";
import { ViewHeader } from "./ViewHeader.js";

import type { ChecklistState } from "../checklist/use-checklist.js";
import type { NoteGuard } from "../checklist/use-note-guard.js";
import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { CardModel } from "./card-model.js";
import type { ViewControls } from "./use-view-controls.js";
import type { Component } from "solid-js";

/** Props of {@link ScenarioContent}. */
export interface ScenarioContentProps {
  readonly client: InstructorSessionClient;
  /** The panel is joined to the session. */
  readonly enabled: boolean;
  readonly view: ScenarioProgress;
  readonly card: CardModel;
  readonly state: ChecklistState;
  /** Asks before an unsaved category note is thrown away; its question is part of the content. */
  readonly noteGuard: NoteGuard;
}

type Translate = ReturnType<typeof useTranslator>["t"];

/** "male, 62 years, 80 kg" from the scenario file. */
function patientTextOf(
  t: Translate,
  definition: ScenarioDefinition | undefined,
): string | undefined {
  if (definition === undefined) {
    return undefined;
  }
  const { sex, ageYears, weightKg } = definition.patient;
  return t("controlPanel.scenario.view.patient", {
    sex:
      sex === "male"
        ? t("controlPanel.scenario.view.male")
        : t("controlPanel.scenario.view.female"),
    age: ageYears,
    weight: weightKg,
  });
}

/** Props of {@link Notices}. */
interface NoticesProps {
  readonly client: InstructorSessionClient;
}

/** The notices under the header: the log is read, or could not be read. */
const Notices: Component<NoticesProps> = (props) => {
  const { t } = useTranslator();
  return (
    <>
      <Show when={props.client.history() === "loading"}>
        <p class={styles["notice"]} role="status">
          {t("controlPanel.checklist.loading")}
        </p>
      </Show>
      <Show when={props.client.history() === "failed"}>
        <p class={styles["notice"]} role="alert">
          {t("controlPanel.checklist.loadFailed")}
        </p>
      </Show>
    </>
  );
};

/** Props of {@link HintRow}. */
interface HintRowProps {
  readonly state: ChecklistState;
  readonly enabled: boolean;
}

/** The hint and "Recording time", the time the marks of this content are written with. */
const HintRow: Component<HintRowProps> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={styles["hintRow"]}>
      <p class={styles["hint"]}>{t("controlPanel.scenario.view.hint")}</p>
      <TimeSelector
        label={t("controlPanel.checklist.time.label")}
        groupLabel={t("controlPanel.checklist.time.group")}
        choice={props.state.choice()}
        nowMs={props.state.nowMs()}
        startedAtMs={props.state.startedAtMs()}
        pauses={props.state.pauses()}
        allowCustom={false}
        disabled={!props.enabled}
        idPrefix="tasks-time"
        onChange={props.state.setChoice}
      />
    </div>
  );
};

/** Props of {@link ContentDialogs}. */
interface ContentDialogsProps {
  readonly controls: ViewControls;
  readonly noteGuard: NoteGuard;
}

/** The questions the content asks: "End the scenario?" and "Discard changes?". */
const ContentDialogs: Component<ContentDialogsProps> = (props) => (
  <>
    <EndDialog
      open={props.controls.ending()}
      onCancel={props.controls.cancelEnd}
      onConfirm={props.controls.confirmEnd}
    />
    <DiscardNoteDialog guard={props.noteGuard} titleId="tasks-discard-title" />
  </>
);

/**
 * The content of the tasks panel (SV-01..SV-03, MX-21, MX-23): the header with the patient, the
 * counts, the toggle "Automatic | Ask" and "End scenario", "Recording time", the current phase with
 * its tasks and transitions, the past phases and the extra tasks, with the questions they ask. The
 * phases themselves are the cards of the phase strip (MX-10), so the panel has no phase row and no
 * title of its own under its head.
 */
export const ScenarioContent: Component<ScenarioContentProps> = (props) => {
  const { t } = useTranslator();
  // The client and the checklist state of the content never change while it is shown.
  const client = untrack(() => props.client);
  const state = untrack(() => props.state);
  const controls = createViewControls({ client, state, enabled: () => props.enabled });
  const definition = createMemo(() => findScenarioDefinition(props.view.scenarioId));
  const frozen = createMemo(() => isStopped(props.view));
  return (
    <>
      <ViewHeader
        patient={patientTextOf(t, definition())}
        counts={t("controlPanel.scenario.view.counts", props.view.summary)}
        mode={props.view.mode}
        stopped={frozen()}
        disabled={controls.disabled()}
        message={controls.message()}
        onMode={(mode) => {
          void controls.commands.send({ type: "setTransitionMode", mode });
        }}
        onEnd={controls.askEnd}
      />
      <HintRow state={props.state} enabled={props.enabled} />
      <Notices client={props.client} />
      <ViewCards
        client={props.client}
        view={props.view}
        card={props.card}
        state={props.state}
        controls={controls}
        enabled={props.enabled}
      />
      <ContentDialogs controls={controls} noteGuard={props.noteGuard} />
    </>
  );
};

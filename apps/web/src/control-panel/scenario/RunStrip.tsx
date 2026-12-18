import { Show, createMemo, untrack } from "solid-js";

import type { ScenarioProgress } from "@openresus/protocol";
import type { ScenarioDefinition } from "@openresus/scenario-engine/authoring";

import { useTranslator } from "../../i18n/translator-context.js";
import { useTextLocale } from "../../i18n/use-text-locale.js";
import { scenarioDefinition } from "../checklist/scenario-checklist.js";
import { phaseCardsOf } from "./phase-cards-model.js";
import { PhaseCards } from "./PhaseCards.js";
import { stripBarOf } from "./strip-bar-model.js";
import { StripBar } from "./StripBar.js";
import { StripJumpDialog } from "./StripJumpDialog.js";
import { tasksButtonOf } from "./tasks-button-model.js";
import { createTasksPanelState } from "./tasks-panel-state.js";
import { TasksPanel } from "./TasksPanel.js";
import { createScenarioView } from "./use-scenario-view.js";
import { createStripControls } from "./use-strip-controls.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { CardModel } from "./card-model.js";
import type { TasksPanelState } from "./tasks-panel-state.js";
import type { Accessor, Component } from "solid-js";

/** Props of {@link RunStrip}. */
export interface RunStripProps {
  readonly client: InstructorSessionClient;
  /** The panel is joined to the session. */
  readonly enabled: boolean;
  /**
   * The screen has unsent changes: the jump dialog says that a jump discards them. Nothing reports
   * drafts before then, so the default is none.
   */
  readonly hasDrafts?: Accessor<boolean> | undefined;
  /**
   * Another bar stands under the strip and comes first (the lost connection or the ended run, MX-83,
   * MX-85): the bar of the scenario is not drawn, as at most one bar stands there (MX-15).
   */
  readonly barHidden?: boolean | undefined;
  /**
   * The state of the panel "Tasks", which the run screen shares with "Edit in the scenario" of the
   * debriefing (MX-95). The strip keeps a state of its own when it is not given one.
   */
  readonly tasks?: TasksPanelState | undefined;
}

/** Props of the strip of one view. */
interface StripBodyProps extends RunStripProps {
  readonly view: ScenarioProgress;
  readonly card: CardModel;
}

/** The scenario file of the session in this build; `undefined` without the checklist id or for an unknown scenario. */
function createDefinition(
  client: InstructorSessionClient,
): Accessor<ScenarioDefinition | undefined> {
  return createMemo(() => {
    const id = client.sessionState()?.checklistId;
    return id === null || id === undefined ? undefined : scenarioDefinition(id);
  });
}

const StripBody: Component<StripBodyProps> = (props) => {
  const { t } = useTranslator();
  const locale = useTextLocale();
  const client = untrack(() => props.client);
  const controls = createStripControls({ client, enabled: () => props.enabled });
  const definition = createDefinition(client);
  const cards = createMemo(() =>
    phaseCardsOf({ t, locale: locale(), view: props.view, definition: definition() }),
  );
  const bar = createMemo(() => stripBarOf(t, props.view, props.card.box, client.events()));
  const tasks = createMemo(() => tasksButtonOf(t, props.card.tasks));
  const tasksPanel = untrack(() => props.tasks) ?? createTasksPanelState();
  return (
    <>
      <PhaseCards
        cards={cards()}
        tasks={tasks()}
        disabled={controls.disabled() || props.view.status === "ended"}
        busy={controls.commands.busy()}
        message={controls.message()}
        onJump={controls.askJump}
        onTasks={tasksPanel.show}
      />
      <Show when={props.barHidden === true ? undefined : bar()}>
        {(model) => (
          <StripBar
            bar={model()}
            actions={controls.actions}
            disabled={!props.enabled}
            busy={controls.commands.busy()}
            onReapply={controls.reapply}
          />
        )}
      </Show>
      <StripJumpDialog
        phaseTitle={controls.jumping()?.title}
        sets={controls.jumping()?.sets}
        drafts={props.hasDrafts?.() ?? false}
        onCancel={controls.cancelJump}
        onConfirm={controls.confirmJump}
      />
      <TasksPanel
        client={client}
        enabled={props.enabled}
        open={tasksPanel.open()}
        view={props.view}
        card={props.card}
        onClose={tasksPanel.hide}
      />
    </>
  );
};

/**
 * The phase strip under the header and the bar under it (MX-10, MX-15, MX-16): "Tasks m/n", which
 * opens the tasks panel (MX-20, MX-21), one card per phase with a jump after a confirmation, and
 * the pending transition, the proposal or the manual override (not while the shell's own bar
 * stands, MX-83, MX-85). Nothing is rendered without a scenario. The parts are grid items of the
 * run screen, so the owner places them in the `strip` and `bar` areas.
 */
export const RunStrip: Component<RunStripProps> = (props) => {
  const view = createScenarioView(untrack(() => props.client));
  return (
    <Show when={props.client.scenarioProgress()}>
      {(progress) => (
        <Show when={view()}>
          {(card) => (
            <StripBody
              client={props.client}
              enabled={props.enabled}
              hasDrafts={props.hasDrafts}
              barHidden={props.barHidden}
              tasks={props.tasks}
              view={progress()}
              card={card()}
            />
          )}
        </Show>
      )}
    </Show>
  );
};

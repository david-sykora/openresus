import { Match, Show, Switch, createMemo, createUniqueId, untrack } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { ChoiceGroup } from "../../ui/ChoiceGroup.js";
import { InlineAlert } from "../../ui/InlineAlert.js";
import { rhythmText } from "../scenario/rhythm-text.js";
import { ChosenCard } from "./ChosenCard.js";
import { useLinkReason } from "./link-reason.js";
import { runStarted } from "./run-phase.js";
import { createScenarioContext } from "./scenario-section-context.js";
import styles from "./scenario-section.module.css";
import { ScenarioList } from "./ScenarioList.js";
import { createScenarioSection } from "./use-scenario-section.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { ScenarioSectionContext } from "./scenario-context.js";
import type { Participants } from "./use-participants.js";
import type { ScenarioListState } from "./use-scenario-list.js";
import type { ScenarioSectionState } from "./use-scenario-section.js";
import type { Component } from "solid-js";

/** Props of {@link ScenarioSection}. */
export interface ScenarioSectionProps {
  readonly client: InstructorSessionClient;
  /** The list of the built-in scenarios, read once for the page. */
  readonly list: ScenarioListState;
  readonly participants: Participants;
  /** The instructor token, for the upload of a scenario file (SI-62). Never logged. */
  readonly token: string;
}

/**
 * The description under the mode choice in "Manual mode" (SX-61) and, while a device is connected
 * and the run has not started, the line with the rhythm the device shows now (SX-68). A refusal of
 * "Manual mode" is said under it.
 */
const ManualDescription: Component<ScenarioSectionProps> = (props) => {
  const { t } = useTranslator();
  const rhythm = (): string | undefined => {
    const shown = props.client.snapshot()?.rhythm.id;
    return shown === undefined ||
      runStarted(props.client) ||
      props.participants.overview().connected === 0
      ? undefined
      : rhythmText(t, shown);
  };
  return (
    <div class={styles["manual"]}>
      <p class={styles["description"]}>
        {t("controlPanel.preparation.scenario.manualDescription")}
      </p>
      <Show when={rhythm()}>
        {(name) => (
          <p class={styles["description"]}>
            {t("controlPanel.preparation.scenario.startShown", { rhythm: name() })}
          </p>
        )}
      </Show>
    </div>
  );
};

/** Props of {@link ModeChoice}. */
interface ModeChoiceProps {
  readonly ctx: ScenarioSectionContext;
  readonly section: ScenarioSectionState;
}

/** The choice "Manual mode / Scenario", 52 px high, with the refusal of "Manual mode" under it (SX-61). */
const ModeChoice: Component<ModeChoiceProps> = (props) => {
  const { t } = useTranslator();
  const linkReason = useLinkReason();
  const locked = (): boolean => props.ctx.readOnly() || props.ctx.busy() || props.ctx.offline();
  const describedBy = (): string | undefined => (props.ctx.offline() ? linkReason() : undefined);
  return (
    <div class={styles["modes"]}>
      <ChoiceGroup
        label={t("controlPanel.preparation.scenario.title")}
        labelHidden
        options={[
          {
            value: "manual",
            label: t("controlPanel.preparation.scenario.manualTitle"),
            disabled: locked(),
            describedBy: describedBy(),
          },
          {
            value: "scenario",
            label: t("controlPanel.preparation.scenario.title"),
            disabled: locked(),
            describedBy: describedBy(),
          },
        ]}
        value={props.section.mode()}
        columns={2}
        columnsSplit={2}
        height="tall"
        onChange={(value) => {
          if (value === "manual" || value === "scenario") {
            props.section.chooseMode(value);
          }
        }}
      />
      <Show when={props.ctx.manual.refusal()}>
        {(text) => <InlineAlert tone="error" text={text()} />}
      </Show>
    </div>
  );
};

/**
 * The section "Scenario" (SX-61..SX-68): the heading, the choice "Manual mode / Scenario" and under
 * it what the choice stands for: the manual description, the inline list with the search, or the
 * card of the chosen scenario. Everything is on the page itself; there is no subpage and no preview
 * of a scenario that is not chosen.
 */
export const ScenarioSection: Component<ScenarioSectionProps> = (props) => {
  const { t } = useTranslator();
  const headingId = createUniqueId();
  const ctx = createScenarioContext(
    untrack(() => props.client),
    untrack(() => props.list),
    untrack(() => props.participants),
    untrack(() => props.token),
  );
  const section = createScenarioSection(ctx);
  const chosen = createMemo(() => ctx.chosenId());
  return (
    <section class={styles["section"]} aria-labelledby={headingId}>
      <h2 id={headingId} class={styles["title"]}>
        {t("controlPanel.preparation.scenario.title")}
      </h2>
      <ModeChoice ctx={ctx} section={section} />
      <Switch>
        <Match when={section.view() === "manual"}>
          <ManualDescription {...props} />
        </Match>
        <Match when={section.view() === "list"}>
          <ScenarioList ctx={ctx} section={section} />
        </Match>
        <Match when={section.view() === "card"}>
          <Show when={chosen()} keyed>
            {(id) => <ChosenCard ctx={ctx} section={section} scenarioId={id} />}
          </Show>
        </Match>
      </Switch>
    </section>
  );
};

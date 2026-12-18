import {
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onCleanup,
  untrack,
} from "solid-js";

import { IMPORT_ID_PREFIX } from "@openresus/scenario-engine/authoring";
import type { ScenarioListItem } from "@openresus/scenario-engine/authoring";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { ChoiceGroup } from "../../ui/ChoiceGroup.js";
import { InlineAlert } from "../../ui/InlineAlert.js";
import { rhythmText } from "../scenario/rhythm-text.js";
import styles from "./chosen-card.module.css";
import { ImportFileRow } from "./ImportFileRow.js";
import { ImportPreviewExtras } from "./ImportPreviewExtras.js";
import { useLinkReason } from "./link-reason.js";
import { ratesOfDefinition } from "./preview-phases-model.js";
import { rowMetaOf } from "./scenario-step-model.js";
import { ScenarioPreview } from "./ScenarioPreview.js";
import { createScenarioDetail } from "./use-scenario-list.js";

import type { ScenarioDetail } from "../client/scenario-catalogue.js";
import type { ScenarioSectionContext } from "./scenario-context.js";
import type { ImportedListEntry } from "./use-scenario-list.js";
import type { ScenarioSectionState } from "./use-scenario-section.js";
import type { Component } from "solid-js";

/** Props of {@link ChosenCard}. */
export interface ChosenCardProps {
  readonly ctx: ScenarioSectionContext;
  readonly section: ScenarioSectionState;
  /** The chosen scenario, `session:state.scenario.scenarioId`. */
  readonly scenarioId: string;
}

/** Props of the parts of the card. */
interface PartProps {
  readonly ctx: ScenarioSectionContext;
  readonly section: ScenarioSectionState;
  readonly item: ScenarioListItem | undefined;
  readonly scenarioId: string;
  readonly labelId: string;
  /** The scenario was imported from a file: the label says so (SI-63). */
  readonly imported: boolean;
}

/** The label, the title and the meta on the left, "Change" on the right (SX-65). */
const CardTop: Component<PartProps> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={styles["top"]}>
      <div class={styles["heading"]}>
        <span id={props.labelId} class={styles["label"]}>
          {props.imported
            ? t("controlPanel.preparation.scenario.import.importedLabel")
            : t("controlPanel.preparation.scenario.selectedLabel")}
        </span>
        <h3 class={styles["title"]}>{props.item?.title ?? props.scenarioId}</h3>
        <Show when={props.item}>
          {(known) => <p class={styles["meta"]}>{rowMetaOf(t, known())}</p>}
        </Show>
      </div>
      <Show when={!props.ctx.readOnly()}>
        <div class={styles["change"]}>
          <Button
            variant="outline"
            label={t("controlPanel.preparation.scenario.change")}
            onClick={props.section.change}
          />
        </div>
      </Show>
    </div>
  );
};

/** "Transitions between phases" with "Automatic" and "Ask"; a refusal is said under it (SX-65). */
const Transitions: Component<Pick<PartProps, "ctx">> = (props) => {
  const { t } = useTranslator();
  const linkReason = useLinkReason();
  const disabled = (): boolean => props.ctx.busy() || props.ctx.offline();
  const describedBy = (): string | undefined => (props.ctx.offline() ? linkReason() : undefined);
  const mode = (): "auto" | "ask" => props.ctx.client.sessionState()?.scenario?.mode ?? "auto";
  return (
    <div class={styles["transitions"]}>
      <ChoiceGroup
        label={t("controlPanel.preparation.scenario.mode")}
        options={[
          {
            value: "auto",
            label: t("controlPanel.preparation.scenario.modeAuto"),
            disabled: disabled(),
            describedBy: describedBy(),
          },
          {
            value: "ask",
            label: t("controlPanel.preparation.scenario.modeAsk"),
            disabled: disabled(),
            describedBy: describedBy(),
          },
        ]}
        value={mode()}
        columns={2}
        columnsSplit={2}
        height="comfortable"
        compact
        onChange={(value) => {
          if (value === "auto" || value === "ask") {
            void props.ctx.transitions.send({ type: "setTransitionMode", mode: value });
          }
        }}
      />
      <Show when={props.ctx.transitions.refusal()}>
        {(text) => <InlineAlert tone="error" text={text()} />}
      </Show>
    </div>
  );
};

/** Props of {@link StartLine}. */
interface StartLineProps {
  readonly ctx: ScenarioSectionContext;
  readonly detail: ScenarioDetail | undefined;
}

/**
 * The line with the start rhythm (SX-65): "Once a device connects, it shows the starting state"
 * while no device is connected and "The device shows the starting state" while one is; once the
 * detail has loaded and only before the run starts.
 */
const StartLine: Component<StartLineProps> = (props) => {
  const { t } = useTranslator();
  const rhythm = (): string | undefined => {
    const id = props.detail?.phases[0]?.rhythmId;
    return id === undefined || props.ctx.readOnly() ? undefined : rhythmText(t, id);
  };
  return (
    <Show when={rhythm()}>
      {(name) => (
        <p class={styles["start"]}>
          {props.ctx.participants.overview().connected > 0
            ? t("controlPanel.preparation.scenario.startShown", { rhythm: name() })
            : t("controlPanel.preparation.scenario.startWaiting", { rhythm: name() })}
        </p>
      )}
    </Show>
  );
};

/** Props of {@link CardPreview}. */
interface CardPreviewProps extends Pick<PartProps, "ctx" | "item" | "scenarioId"> {
  readonly detail: ScenarioDetail | undefined;
  /** The detail could not be read (SX-67). */
  readonly failed: boolean;
  /** Asks the server for the detail again. */
  readonly onRetry: () => void;
  /** The import of this card; `undefined` for a built-in scenario (SI-64). */
  readonly imported: ImportedListEntry | undefined;
}

/** "Scenario preview" of the card; an imported scenario passes its own rates and adds its extras (SI-64). */
const CardPreview: Component<CardPreviewProps> = (props) => (
  <ScenarioPreview
    item={props.item}
    list={props.ctx.list}
    detail={props.detail}
    failed={props.failed}
    onRetry={props.onRetry}
    loading={props.imported === undefined && props.scenarioId.startsWith(IMPORT_ID_PREFIX)}
    rates={
      props.imported === undefined ? undefined : ratesOfDefinition(props.imported.entry.definition)
    }
    extras={
      <Show when={props.imported}>{(known) => <ImportPreviewExtras entry={known().entry} />}</Show>
    }
  />
);

/**
 * The card "Chosen scenario" (SX-65): the label, the title, the meta and "Change"; the line with
 * the start rhythm, which says "Once a device connects, it shows the starting state" while no
 * device is connected and "The device shows the starting state" while one is, once the detail has
 * loaded and only before the run starts; "Transitions between phases" with "Automatic" and "Ask";
 * and the folding "Scenario preview". After the run started the card has neither "Change" nor the
 * transitions. It takes the focus once when this panel chose the scenario, whether it appears
 * before or after the answer of the server arrives; a card for a choice from another panel does
 * not.
 */
export const ChosenCard: Component<ChosenCardProps> = (props) => {
  const labelId = createUniqueId();
  const [card, setCard] = createSignal<HTMLElement | undefined>(undefined);
  const detailState = createScenarioDetail(
    untrack(() => props.ctx.client),
    () => props.scenarioId,
  );
  const imported = createMemo(() =>
    props.ctx.list.imported().find(({ item: entry }) => entry.id === props.scenarioId),
  );
  const item = (): ScenarioListItem | undefined =>
    props.ctx.list.items().find((entry) => entry.id === props.scenarioId) ?? imported()?.item;
  // A problem of "Upload again" is said under the file row; it is gone with the card (SI-65).
  onCleanup(() => {
    props.ctx.importer.clear();
  });
  createEffect(() => {
    const element = card();
    if (props.section.takeFocus() && element !== undefined) {
      element.focus();
      props.section.consumeFocus();
    }
  });
  return (
    <section ref={setCard} class={styles["card"]} aria-labelledby={labelId} tabindex="-1">
      <CardTop
        ctx={props.ctx}
        section={props.section}
        item={item()}
        scenarioId={props.scenarioId}
        labelId={labelId}
        imported={props.scenarioId.startsWith(IMPORT_ID_PREFIX)}
      />
      <Show when={imported()}>
        {(entry) => (
          <ImportFileRow
            ctx={props.ctx}
            section={props.section}
            fileName={entry().entry.fileName}
          />
        )}
      </Show>
      <StartLine ctx={props.ctx} detail={detailState.detail()} />
      <Show when={!props.ctx.readOnly()}>
        <Transitions ctx={props.ctx} />
      </Show>
      <CardPreview
        ctx={props.ctx}
        item={item()}
        scenarioId={props.scenarioId}
        detail={detailState.detail()}
        failed={detailState.failed()}
        onRetry={detailState.retry}
        imported={imported()}
      />
    </section>
  );
};

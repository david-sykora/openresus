import { Match, Show, Switch, createSignal, createUniqueId } from "solid-js";

import { findBuiltinScenario } from "@openresus/scenario-engine";
import type { ScenarioListItem } from "@openresus/scenario-engine/authoring";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { Disclosure } from "../../ui/Disclosure.js";
import { InlineAlert } from "../../ui/InlineAlert.js";
import { ratesOfDefinition } from "./preview-phases-model.js";
import { PreviewPhases } from "./PreviewPhases.js";
import { PreviewSections } from "./PreviewSections.js";
import styles from "./scenario-preview.module.css";
import { previewMetaOf } from "./scenario-step-model.js";

import type { ScenarioDetail } from "../client/scenario-catalogue.js";
import type { PhaseRates } from "./preview-phases-model.js";
import type { ScenarioListState } from "./use-scenario-list.js";
import type { Component, JSX } from "solid-js";

/** Props of {@link ScenarioPreview}. */
export interface ScenarioPreviewProps {
  /** The chosen scenario in the list; `undefined` while the list loads, when it failed or does not know it. */
  readonly item: ScenarioListItem | undefined;
  /** The list, which says why there is no `item`. */
  readonly list: ScenarioListState;
  /** `GET /api/scenarios/:id`; `undefined` while it loads and when it could not be read. */
  readonly detail: ScenarioDetail | undefined;
  /**
   * The detail could not be read: the preview says so with "Try again" instead of the loading text,
   * unless the list does not give the scenario either, whose line then says why.
   */
  readonly failed?: boolean | undefined;
  /** "Try again" of a detail that could not be read. */
  readonly onRetry?: (() => void) | undefined;
  /**
   * The rates the phases set, by phase id (SI-41, SI-44). The preview of a built-in scenario reads
   * them from its definition; an imported scenario passes `ratesOfDefinition` of its own.
   */
  readonly rates?: PhaseRates | undefined;
  /** The list item is still on its way (the imports have not been read yet): the preview says it loads. */
  readonly loading?: boolean | undefined;
  /** Added after "Phases and transitions": what the preview of an imported scenario says more (SI-64). */
  readonly extras?: JSX.Element;
}

/** What stands in place of the meta and the story while the list gives no item. */
const MissingItem: Component<Pick<ScenarioPreviewProps, "list" | "loading">> = (props) => {
  const { t } = useTranslator();
  return (
    <Switch>
      <Match when={props.loading === true || props.list.status() === "loading"}>
        <InlineAlert tone="status" text={t("controlPanel.preparation.scenario.loading")} />
      </Match>
      <Match when={props.list.status() === "failed"}>
        <InlineAlert tone="error" text={t("controlPanel.scenario.picker.failed")} />
      </Match>
      <Match when={true}>
        <InlineAlert tone="error" text={t("controlPanel.scenario.refusal.unknownScenario")} />
      </Match>
    </Switch>
  );
};

/** What stands in place of the key tasks and the phases when the detail could not be read (SX-67). */
const DetailFailed: Component<Pick<ScenarioPreviewProps, "onRetry">> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={styles["failed"]}>
      <InlineAlert tone="error" text={t("controlPanel.scenario.picker.detailFailed")} />
      <Button
        variant="outline"
        label={t("controlPanel.scenario.picker.retry")}
        onClick={() => {
          props.onRetry?.();
        }}
      />
    </div>
  );
};

/**
 * "Scenario preview" of the chosen card (SX-67): an underlined toggle with a chevron that is open
 * whenever the card appears and whose state is not stored. Open it shows the meta in one line, the
 * story, "Key tasks", "Briefing for the team" and "Phases and transitions · <n>" with the phases,
 * where they lead and what the monitor must do (SI-40..SI-45). The story and the meta come from the
 * list, so they are there before the detail has loaded; while it loads the key tasks and the phases
 * say so, and when it could not be read one line says so with "Try again" in their place. When the
 * list does not give the scenario the line of its state stands in their place.
 */
export const ScenarioPreview: Component<ScenarioPreviewProps> = (props) => {
  const { t } = useTranslator();
  const regionId = createUniqueId();
  const [open, setOpen] = createSignal(true);
  return (
    <Disclosure
      label={t("controlPanel.preparation.scenario.preview")}
      regionId={regionId}
      open={open()}
      onToggle={setOpen}
    >
      <div class={styles["preview"]}>
        <Show
          when={props.item}
          fallback={<MissingItem list={props.list} loading={props.loading} />}
        >
          {(item) => (
            <>
              <p class={styles["meta"]}>{previewMetaOf(t, item())}</p>
              <p class={styles["story"]}>{item().summary}</p>
            </>
          )}
        </Show>
        <Show
          when={props.failed !== true || props.item === undefined}
          fallback={<DetailFailed onRetry={props.onRetry} />}
        >
          <PreviewSections detail={props.detail} level="h4" />
          <PreviewPhases
            detail={props.detail}
            deviceActions={props.item?.deviceActions ?? []}
            rates={
              props.rates ??
              ratesOfDefinition(
                props.detail === undefined ? undefined : findBuiltinScenario(props.detail.id),
              )
            }
            level="h4"
          />
        </Show>
        {props.extras}
      </div>
    </Disclosure>
  );
};

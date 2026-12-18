import { For } from "solid-js";

import { EventRouteSchema } from "@openresus/protocol";
import type { EventCatalogueItem, EventDose, EventRoute, TextLocale } from "@openresus/protocol";
import { doseTextOf, formatDose } from "@openresus/timeline";
import type { DrugTallyRow, PauseInterval } from "@openresus/timeline";

import { useTranslator } from "../../i18n/translator-context.js";
import { useTextLocale } from "../../i18n/use-text-locale.js";
import { Button } from "../../ui/Button.js";
import { classNames } from "../../ui/class-names.js";
import { SegmentedControl } from "../../ui/SegmentedControl.js";
import { routeLabel } from "../shell/entry-text.js";
import { formatRunTime } from "../shell/format-run-time.js";
import { runMsAt } from "../shell/run-clock.js";
import { doseCommand } from "./entry-commands.js";
import styles from "./event-sheet.module.css";
import { itemName } from "./item-text.js";

import type { EventSheetState } from "./use-event-sheet.js";
import type { Component } from "solid-js";

/** Props of {@link RouteControl}. */
export interface RouteControlProps {
  readonly state: EventSheetState;
}

function isRoute(value: string): value is EventRoute {
  return EventRouteSchema.safeParse(value).success;
}

/** The route of the next drug entry: i.v. (the default), i.o., i.m. or i.n. */
export const RouteControl: Component<RouteControlProps> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={styles["routeControl"]}>
      <span class={styles["routeLabel"]}>{t("controlPanel.events.route")}</span>
      <SegmentedControl
        label={t("controlPanel.events.route")}
        labelHidden
        value={props.state.route()}
        options={EventRouteSchema.options.map((route) => ({
          value: route,
          label: routeLabel(t, route),
        }))}
        onChange={(value) => {
          if (isRoute(value)) {
            props.state.setRoute(value);
          }
        }}
      />
    </div>
  );
};

/** Props of {@link DrugRow}. */
export interface DrugRowProps {
  readonly item: EventCatalogueItem;
  readonly state: EventSheetState;
}

/**
 * The route a dose is recorded with: always its own route (adrenaline 0.5 mg i.m.), else the one
 * chosen in the sheet.
 */
export function doseRoute(state: EventSheetState, dose: EventDose): EventRoute {
  return dose.route ?? state.route();
}

/**
 * A dose can be recorded: the sheet can record, and the drug can be given by the route of the
 * dose. A drug that is not given by the chosen route (amiodarone i.m.) keeps its buttons disabled.
 */
export function canRecordDose(
  state: EventSheetState,
  item: EventCatalogueItem,
  dose: EventDose,
): boolean {
  return state.canRecord() && item.routes.includes(doseRoute(state, dose));
}

/**
 * The text of a dose button: the dose in the language of the viewer (`0.5 mg`, `0,5 mg`) and the
 * route of a dose that has its own.
 */
export function doseLabel(
  t: ReturnType<typeof useTranslator>["t"],
  locale: TextLocale,
  dose: EventDose,
): string {
  const amount = formatDose(dose, locale);
  return dose.route === undefined ? amount : `${amount} ${routeLabel(t, dose.route)}`;
}

/**
 * Records one dose of a drug with its route and the time chosen in the sheet. The dose is stored
 * as a number and a unit in the English form, which every viewer reads in their language.
 *
 * @returns `true` when the session accepted the entry.
 */
export function recordDose(
  state: EventSheetState,
  item: EventCatalogueItem,
  dose: EventDose,
): Promise<boolean> {
  const route = doseRoute(state, dose);
  const text = doseTextOf(dose);
  return state.record(`dose:${item.id}:${text}:${route}`, (atMs) =>
    doseCommand(item, text, route, atMs),
  );
}

/**
 * "1× · 0:04 · 1:12 ago": how often the drug was given, the run time of the last dose and the time
 * since it; "not given yet" for a drug that was not given. Run times leave out paused time (CR-25).
 *
 * @param t - Translator.
 * @param row - The tally of the drug.
 * @param startedAtMs - The session time the run started at; `null` in preparation.
 * @param pauses - The pauses of the run.
 * @param nowMs - The session time now.
 */
export function tallyText(
  t: ReturnType<typeof useTranslator>["t"],
  row: DrugTallyRow | undefined,
  startedAtMs: number | null,
  pauses: readonly PauseInterval[],
  nowMs: number,
): string {
  if (row === undefined || row.count === 0 || row.lastTimeMs === null) {
    return t("controlPanel.events.tallyNone");
  }
  if (startedAtMs === null || row.lastTimeMs < startedAtMs) {
    return t("controlPanel.events.tallyPreparation", { count: row.count });
  }
  const clock = { startedAtMs, endedAtMs: null, pauses };
  const lastRunMs = runMsAt(clock, row.lastTimeMs);
  return t("controlPanel.events.tally", {
    count: row.count,
    time: formatRunTime(lastRunMs),
    since: formatRunTime(runMsAt(clock, nowMs) - lastRunMs),
  });
}

/** A drug: its name, one button for each dose and how often it was given. */
export const DrugRow: Component<DrugRowProps> = (props) => {
  const { t } = useTranslator();
  const locale = useTextLocale();
  const name = (): string => itemName(t, props.item);
  const row = (): DrugTallyRow | undefined =>
    props.state.tally().find((candidate) => candidate.catalogueItemId === props.item.id);
  return (
    <li class={styles["drugRow"]}>
      <span class={styles["drugName"]}>{name()}</span>
      <span class={styles["doses"]}>
        <For each={props.item.doses}>
          {(dose) => (
            <Button
              variant="raised"
              label={doseLabel(t, locale(), dose)}
              accessibleName={t("controlPanel.events.dose", {
                drug: name(),
                dose: doseLabel(t, locale(), dose),
              })}
              disabled={!canRecordDose(props.state, props.item, dose)}
              onClick={() => {
                void recordDose(props.state, props.item, dose);
              }}
            />
          )}
        </For>
      </span>
      <span class={styles["tally"]}>
        {tallyText(t, row(), props.state.startedAtMs(), props.state.pauses(), props.state.nowMs())}
      </span>
    </li>
  );
};

/** Props of {@link DrugSection}. */
export interface DrugSectionProps {
  readonly state: EventSheetState;
  readonly quickDrugs: readonly EventCatalogueItem[];
  /** Opens the dialog with the further drugs. */
  readonly onSearch: () => void;
}

/** "Drugs": the route, a row for each of the first four drugs and "Other drug". */
export const DrugSection: Component<DrugSectionProps> = (props) => {
  const { t } = useTranslator();
  return (
    <section class={styles["section"]} aria-labelledby="event-drugs-heading">
      <div class={styles["sectionHead"]}>
        <h3 id="event-drugs-heading" class={styles["sectionTitle"]}>
          {t("controlPanel.events.drugs")}
        </h3>
        <RouteControl state={props.state} />
      </div>
      <ul class={styles["drugList"]}>
        <For each={props.quickDrugs}>{(item) => <DrugRow item={item} state={props.state} />}</For>
        <li class={classNames([styles["drugRow"], styles["drugRowWide"]])}>
          <span class={styles["drugName"]}>{t("controlPanel.events.item.otherDrug")}</span>
          <span class={styles["doses"]}>
            <Button
              variant="quiet"
              label={t("controlPanel.events.search")}
              disabled={!props.state.canRecord()}
              onClick={props.onSearch}
            />
          </span>
        </li>
      </ul>
    </section>
  );
};

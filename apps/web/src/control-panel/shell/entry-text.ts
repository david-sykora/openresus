import type { Translator } from "@openresus/i18n";
import type { Checklist, EventCatalogueItem, EventRoute, TextLocale } from "@openresus/protocol";
import { doseTextOf, findBuiltinCatalogueItem, formatDose } from "@openresus/timeline";
import type { TimelineItem, TimelineRecord } from "@openresus/timeline";

import { checklistItemLabel, eventName } from "./message-keys.js";

/** Translates one key. */
type Translate = Translator["t"];

function joinParts(parts: readonly (string | undefined)[]): string {
  return parts.filter((part): part is string => part !== undefined && part.length > 0).join(" ");
}

/**
 * The short name of a route: i.v., i.o., i.m. or i.n.
 *
 * @param t - The translator.
 * @param route - The route.
 */
export function routeLabel(t: Translate, route: EventRoute): string {
  switch (route) {
    case "iv":
      return t("controlPanel.shell.routeIv");
    case "io":
      return t("controlPanel.shell.routeIo");
    case "im":
      return t("controlPanel.shell.routeIm");
    case "in":
      return t("controlPanel.shell.routeIn");
    default: {
      const unexpected: never = route;
      return unexpected;
    }
  }
}

/**
 * The dose of a record as the viewer reads it. Only a dose of the catalogue, stored as
 * `doseTextOf` wrote it for one of the doses of its item, is written again in the language of the
 * viewer; a dose the instructor typed (another drug, a corrected dose) stays exactly as it was
 * typed, so that `1,000 mg` is never read as `1 mg`.
 */
function doseLabel(
  record: TimelineRecord,
  item: EventCatalogueItem | undefined,
  locale: TextLocale | undefined,
): string | undefined {
  const text = record.doseText ?? undefined;
  if (text === undefined || item === undefined || locale === undefined) {
    return text;
  }
  const dose = item.doses.find((candidate) => doseTextOf(candidate) === text);
  return dose === undefined ? text : formatDose(dose, locale);
}

function recordLabel(t: Translate, record: TimelineRecord, locale: TextLocale | undefined): string {
  const item =
    record.catalogueItemId === null ? undefined : findBuiltinCatalogueItem(record.catalogueItemId);
  const name = item === undefined ? undefined : eventName(t, item.labelKey);
  const route = record.route === null ? undefined : routeLabel(t, record.route);
  const named = joinParts([name, doseLabel(record, item, locale), route]);
  const text = record.text ?? undefined;
  if (text === undefined || text.length === 0) {
    return named;
  }
  return named.length === 0 ? text : `${named} ${text}`;
}

/** The checklist of the session and the language its labels are read in. */
export interface ChecklistNaming {
  /** The checklist of the session, to name a marked task of a scenario. */
  readonly checklist: Checklist | undefined;
  /** The language of the viewer. */
  readonly locale: TextLocale;
}

/**
 * The name of a marked criterion: from the checklist of the session (a scenario's tasks), else the
 * id.
 */
function markedLabel(criterionId: string, naming: ChecklistNaming | undefined): string {
  const item = naming?.checklist?.items.find((candidate) => candidate.id === criterionId);
  return item === undefined || naming === undefined
    ? criterionId
    : checklistItemLabel(item, naming.locale);
}

/**
 * The visible text of a timeline item: the catalogue name, dose and route, or
 * the criterion name. An unknown item keeps its id. A dose of the catalogue is written in the
 * language of `naming`; a typed dose, or any dose without `naming`, stays as it was stored.
 *
 * @param t - The translator.
 * @param item - The timeline item.
 * @param naming - The checklist of the session and the language of the viewer, to name a marked
 *   task of a scenario.
 */
export function entryLabel(t: Translate, item: TimelineItem, naming?: ChecklistNaming): string {
  if (item.entry.type === "markCriterion") {
    return markedLabel(item.entry.payload.criterionId, naming);
  }
  if (item.record !== null) {
    return recordLabel(t, item.record, naming?.locale);
  }
  return "";
}

import { createMemo, createResource } from "solid-js";

import type { TextLocale } from "@openresus/protocol";
import { IMPORT_ID_PREFIX, listItemOf } from "@openresus/scenario-engine/authoring";
import type { ScenarioListItem } from "@openresus/scenario-engine/authoring";

import { useTextLocale } from "../../i18n/use-text-locale.js";
import { importedDetailOf } from "./import-detail.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { ImportedScenarioEntry, ScenarioDetail } from "../client/scenario-catalogue.js";
import type { Accessor } from "solid-js";

/** Where the list of the built-in scenarios stands. */
export type ScenarioListStatus = "loading" | "ready" | "failed";

/** A scenario the training imported from a file as the list shows it: the row and what the card adds (SI-67). */
export interface ImportedListEntry {
  /** The row of the list, with the texts in the language of the app. */
  readonly item: ScenarioListItem;
  /** The file name, the languages, the warnings and the definition. */
  readonly entry: ImportedScenarioEntry;
}

/** The list of the built-in scenarios of the setup page and the scenarios imported from a file (SI-67). */
export interface ScenarioListState {
  readonly items: Accessor<readonly ScenarioListItem[]>;
  /** The imports of the training, newest first, in the language of the app (SI-67). */
  readonly imported: Accessor<readonly ImportedListEntry[]>;
  readonly status: Accessor<ScenarioListStatus>;
  /** Asks the server again after a failure. */
  readonly retry: () => void;
}

const NO_ITEMS: readonly ScenarioListItem[] = [];

/**
 * Reads the list for the setup page in the language of the app; the client keeps the answer of each
 * language, so a second reading is free. When the language changes the list is read again and the
 * list on the page stays until the new one arrives. A failed read is shown as `failed` until {@link
 * ScenarioListState.retry}.
 *
 * @param client - The instructor client.
 */
export function createScenarioList(client: InstructorSessionClient): ScenarioListState {
  const locale = useTextLocale();
  const [list, { refetch }] = createResource(locale, async (wanted) =>
    client.scenarios.list(wanted),
  );
  const imported = createMemo((): readonly ImportedListEntry[] =>
    client.imports
      .entries()
      .map((entry) => ({ item: listItemOf(entry.definition, locale()), entry })),
  );
  return {
    items: () => list.latest ?? NO_ITEMS,
    imported,
    status: (): ScenarioListStatus => {
      if (list.loading) {
        return list.latest === undefined ? "loading" : "ready";
      }
      return list() === undefined ? "failed" : "ready";
    },
    retry: (): void => {
      void refetch();
    },
  };
}

/** What the detail of one scenario is read for: the scenario, the language and the import it is, if it is one. */
interface DetailRequest {
  readonly id: string;
  readonly locale: TextLocale;
  readonly imported: ImportedScenarioEntry | undefined;
}

/** One scenario read for the chosen card: the detail, whether reading it failed, and a new try (SX-67). */
export interface ScenarioDetailState {
  /** The detail in the language of the app; `undefined` while it loads and when it could not be read. */
  readonly detail: Accessor<ScenarioDetail | undefined>;
  /** The server did not give the detail of a built-in scenario (an error or no network). */
  readonly failed: Accessor<boolean>;
  /** Asks the server again after a failure. */
  readonly retry: () => void;
}

/**
 * Reads one scenario for the preview or the chosen card in the language of the app. An imported
 * scenario is derived from its definition. When only the language changes the text on the page stays
 * until the scenario in the new language arrives. A failed read is told apart from one that loads, so
 * the preview can say so and offer a new try (SX-67).
 *
 * @param client - The instructor client.
 * @param scenarioId - The scenario to read, or `undefined` for none.
 */
export function createScenarioDetail(
  client: InstructorSessionClient,
  scenarioId: Accessor<string | undefined>,
): ScenarioDetailState {
  const locale = useTextLocale();
  const request = (): DetailRequest | undefined => {
    const id = scenarioId();
    return id === undefined
      ? undefined
      : { id, locale: locale(), imported: client.imports.entryOf(id) };
  };
  // An imported scenario is not on the server's list of built-in scenarios: its detail is made from
  // its definition (SI-63), and none is asked for before the list of the imports has arrived.
  const [detail, { refetch }] = createResource(request, async (wanted) => {
    if (wanted.imported !== undefined) {
      return importedDetailOf(wanted.imported.definition, wanted.locale);
    }
    return wanted.id.startsWith(IMPORT_ID_PREFIX)
      ? undefined
      : client.scenarios.detail(wanted.id, wanted.locale);
  });
  const current = (): ScenarioDetail | undefined => {
    const latest = detail.latest;
    return latest !== undefined && latest.id === scenarioId() ? latest : undefined;
  };
  return {
    detail: current,
    failed: (): boolean => {
      const wanted = request();
      return (
        wanted !== undefined &&
        wanted.imported === undefined &&
        !wanted.id.startsWith(IMPORT_ID_PREFIX) &&
        detail.state === "ready" &&
        current() === undefined
      );
    },
    retry: (): void => {
      void refetch();
    },
  };
}

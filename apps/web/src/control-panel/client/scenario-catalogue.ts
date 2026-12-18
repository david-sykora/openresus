import { createSignal } from "solid-js";
import { z } from "zod";

import {
  ImportedScenariosResponseSchema,
  ScenarioIdSchema,
  TransitionSourceSchema,
} from "@openresus/protocol";
import type {
  ImportedScenario,
  ScenarioImportIssue,
  SessionId,
  TextLocale,
} from "@openresus/protocol";
import {
  AutoMatcherSchema,
  SCENARIO_CATEGORIES,
  ScenarioListResponseSchema,
  IMPORT_ID_PREFIX,
  parseImportedDefinition,
} from "@openresus/scenario-engine/authoring";
import type { ScenarioDefinition, ScenarioListItem } from "@openresus/scenario-engine/authoring";

import { parseOrDrop } from "../../session/payload-validation.js";

import type { HttpGet } from "../../services/app-services.js";
import type { SessionLogger } from "../../session/session-logger.js";
import type { Accessor } from "solid-js";

const HTTP_OK = 200;

const DetailTaskSchema = z.strictObject({
  id: z.string(),
  label: z.string(),
  auto: AutoMatcherSchema.optional(),
  note: z.string().optional(),
  deadlineMs: z.number().optional(),
});

const DetailPhaseSchema = z.strictObject({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  deterioration: z.boolean(),
  rhythmId: z.string(),
  tasks: z.array(DetailTaskSchema),
  transitions: z.array(
    z.strictObject({
      to: z.string(),
      label: z.string(),
      source: TransitionSourceSchema,
      deterioration: z.boolean(),
    }),
  ),
});

/**
 * `GET /api/scenarios/:id` (SR-07): the scenario with every text in one language, as the preview
 * of the picker and the chosen card of the setup read it.
 */
export const ScenarioDetailSchema = z.strictObject({
  id: ScenarioIdSchema,
  version: z.int().positive(),
  title: z.string(),
  summary: z.string(),
  briefing: z.string(),
  category: z.enum(SCENARIO_CATEGORIES),
  patientGroup: z.enum(["adult", "child", "newborn"]),
  patient: z.strictObject({
    sex: z.enum(["male", "female"]),
    ageYears: z.number(),
    weightKg: z.number(),
    history: z.string().optional(),
  }),
  clock: z.string(),
  transitionMode: z.enum(["auto", "ask"]),
  estimatedMinutes: z.int().positive(),
  keyTasks: z.array(z.string()),
  phases: z.array(DetailPhaseSchema),
  extraTasks: z.array(
    z.strictObject({ id: z.string(), title: z.string(), tasks: z.array(DetailTaskSchema) }),
  ),
});

/** One built-in scenario with every text in one language. */
export type ScenarioDetail = z.infer<typeof ScenarioDetailSchema>;

/**
 * The built-in scenarios as the picker reads them: the list and the detail, fetched from the server
 * once per language and kept for the life of the client.
 */
export interface ScenarioCatalogue {
  /**
   * The list of the picker in a language; `undefined` when it could not be read (a later call
   * tries again).
   */
  list(locale: TextLocale): Promise<readonly ScenarioListItem[] | undefined>;
  /**
   * One scenario for the preview in a language; `undefined` when it could not be read (a later
   * call tries again).
   */
  detail(scenarioId: string, locale: TextLocale): Promise<ScenarioDetail | undefined>;
}

/** What {@link createScenarioCatalogue} needs. The token is never logged. */
export interface ScenarioCatalogueOptions {
  readonly httpGet: HttpGet;
  readonly logger: SessionLogger;
  /** The instructor token; it travels only in the `Authorization` header. */
  readonly token: string;
}

async function fetchJson<TSchema extends z.ZodType>(
  options: ScenarioCatalogueOptions,
  path: string,
  schema: TSchema,
): Promise<z.output<TSchema> | undefined> {
  try {
    const response = await options.httpGet(path, {
      headers: { Authorization: `Bearer ${options.token}` },
    });
    const body: unknown = await response.json();
    if (response.status !== HTTP_OK) {
      options.logger.warn("The scenario request was refused", { path, status: response.status });
      return undefined;
    }
    return parseOrDrop(schema, body, options.logger, `GET ${path}`);
  } catch {
    // The network failed or the body was not JSON: the picker says so and a later call tries again.
    options.logger.warn("The scenario request failed", { path });
    return undefined;
  }
}

/** Remembers a successful answer; a failed one is forgotten so that the next call asks again. */
function remember<TValue>(
  cache: Map<string, Promise<TValue | undefined>>,
  key: string,
  load: () => Promise<TValue | undefined>,
): Promise<TValue | undefined> {
  const known = cache.get(key);
  if (known !== undefined) {
    return known;
  }
  const started = load().then((value) => {
    if (value === undefined) {
      cache.delete(key);
    }
    return value;
  });
  cache.set(key, started);
  return started;
}

/**
 * Creates the catalogue of the built-in scenarios of one instructor client. The token is checked
 * against any active session by the server (SR-07).
 *
 * @param options - Transport, logger and token.
 */
export function createScenarioCatalogue(options: ScenarioCatalogueOptions): ScenarioCatalogue {
  const lists = new Map<string, Promise<readonly ScenarioListItem[] | undefined>>();
  const details = new Map<string, Promise<ScenarioDetail | undefined>>();
  return {
    list: (locale) =>
      remember(lists, locale, () =>
        fetchJson(options, `/api/scenarios?locale=${locale}`, ScenarioListResponseSchema),
      ),
    detail: (scenarioId, locale) =>
      remember(details, `${locale}:${scenarioId}`, () =>
        fetchJson(
          options,
          `/api/scenarios/${encodeURIComponent(scenarioId)}?locale=${locale}`,
          ScenarioDetailSchema,
        ),
      ),
  };
}

/** A scenario the training imported from a file, with its definition read and validated (SI-67). */
export interface ImportedScenarioEntry {
  readonly scenarioId: string;
  /** The file name as the server stored it: no path, at most 120 characters. */
  readonly fileName: string;
  /** The languages that occur in the file, in `TEXT_LOCALES` order. */
  readonly languages: ImportedScenario["languages"];
  /** The validator's warnings the instructor sees (`deteriorationWithoutRecovery` is never among them). */
  readonly warnings: readonly ScenarioImportIssue[];
  readonly definition: ScenarioDefinition;
}

/**
 * The scenarios the training has imported from a file (SI-67, SI-68), read from `GET
 * /api/sessions/:id/imported-scenarios`: each id once, newest first. The entries are a signal, so a
 * list or a card that was drawn before the answer arrived updates.
 */
export interface ImportedScenarios {
  /** The imports of the training, newest first; empty until the first read and while there are none. */
  readonly entries: Accessor<readonly ImportedScenarioEntry[]>;
  /** The definition of an imported scenario; `undefined` for an id the training has not imported. */
  definitionOf(scenarioId: string): ScenarioDefinition | undefined;
  /** The entry of an imported scenario; `undefined` for an id the training has not imported. */
  entryOf(scenarioId: string): ImportedScenarioEntry | undefined;
  /**
   * Reads the list again: when the setup or the panel loads, after an import and after a reconnect.
   * A failed read keeps the list it has. Reads run one after another, so the one after an import never answers with an older list.
   */
  refresh(): Promise<void>;
  /**
   * The training has this scenario now (`session:state.scenario`): when it is an import this client does
   * not know, for example one that another panel made, the list is read (SI-67).
   */
  follow(scenarioId: string | undefined): void;
  /** Forgets the imports and drops the answer of a read still in flight; the client does it when it leaves. */
  clear(): void;
}

/** What {@link createImportedScenarios} needs. The token is never logged. */
export interface ImportedScenariosOptions extends ScenarioCatalogueOptions {
  readonly sessionId: SessionId;
  /** Called with the definitions after each read and after {@link ImportedScenarios.clear}. */
  readonly onDefinitions?: (definitions: readonly ScenarioDefinition[]) => void;
}

/** An import of the list as an entry; `undefined` when its definition is no valid scenario file. */
function entryOfImport(item: ImportedScenario): ImportedScenarioEntry | undefined {
  const definition = parseImportedDefinition(item.definition);
  return definition === undefined
    ? undefined
    : {
        scenarioId: item.scenarioId,
        fileName: item.fileName,
        languages: item.languages,
        warnings: item.warnings.filter(
          (warning) => warning.code !== "deteriorationWithoutRecovery",
        ),
        definition,
      };
}

/**
 * Creates the reader of the imports of one session. The list is validated with the protocol schema
 * and every definition with the scenario schema; an import whose definition is not valid is left out.
 *
 * @param options - Transport, logger, token, session and the callback for the definitions.
 */
export function createImportedScenarios(options: ImportedScenariosOptions): ImportedScenarios {
  const [entries, setEntries] = createSignal<readonly ImportedScenarioEntry[]>([]);
  let reads: Promise<void> = Promise.resolve();
  let following = false;
  // The client has left: a read that is still in flight publishes nothing (it would bring the entries back).
  let closed = false;
  // Imports of the last read whose definition is no valid scenario file: `follow` does not ask for them again.
  let damaged: ReadonlySet<string> = new Set();
  const publish = (next: readonly ImportedScenarioEntry[]): void => {
    setEntries(next);
    options.onDefinitions?.(next.map((entry) => entry.definition));
  };
  const read = async (): Promise<void> => {
    const path = `/api/sessions/${encodeURIComponent(options.sessionId)}/imported-scenarios`;
    const answer = await fetchJson(options, path, ImportedScenariosResponseSchema);
    if (answer === undefined || closed) {
      return;
    }
    const known = answer.imports.map((item) => ({ item, entry: entryOfImport(item) }));
    damaged = new Set(
      known.filter(({ entry }) => entry === undefined).map(({ item }) => item.scenarioId),
    );
    publish(known.flatMap(({ entry }) => entry ?? []));
  };
  // `read` never rejects (`fetchJson` catches), so the chain goes on after a failed read.
  const refresh = (): Promise<void> => {
    reads = reads.then(read);
    return reads;
  };
  return {
    entries,
    definitionOf: (scenarioId) => entryOfId(entries(), scenarioId)?.definition,
    entryOf: (scenarioId) => entryOfId(entries(), scenarioId),
    refresh,
    follow: (scenarioId): void => {
      if (
        !following &&
        scenarioId?.startsWith(IMPORT_ID_PREFIX) === true &&
        !damaged.has(scenarioId) &&
        entryOfId(entries(), scenarioId) === undefined
      ) {
        following = true;
        void refresh().then(() => {
          following = false;
        });
      }
    },
    clear: (): void => {
      closed = true;
      publish([]);
    },
  };
}

function entryOfId(
  entries: readonly ImportedScenarioEntry[],
  scenarioId: string,
): ImportedScenarioEntry | undefined {
  return entries.find((entry) => entry.scenarioId === scenarioId);
}

/** The two readers of the scenarios of one session: the built-in catalogue and the imports. */
export interface SessionScenarios {
  readonly scenarios: ScenarioCatalogue;
  readonly imports: ImportedScenarios;
}

/**
 * Creates the catalogue of the built-in scenarios and the reader of the imports of one session.
 *
 * @param options - Transport, logger, token, session and the callback for the imported definitions.
 */
export function createSessionScenarios(options: ImportedScenariosOptions): SessionScenarios {
  return {
    scenarios: createScenarioCatalogue(options),
    imports: createImportedScenarios(options),
  };
}

import { createSignal } from "solid-js";

import type { FakeClock } from "@openresus/kernel";
import { EventLogEntrySchema, SessionStateSchema } from "@openresus/protocol";
import type {
  DeviceConditionsEnvelope,
  DeviceStatusEnvelope,
  EventLogEntry,
  InstructorCommand,
  PatientSnapshot,
  ScenarioProgress,
  SessionScenario,
  SessionState,
  ShockState,
  TextLocale,
} from "@openresus/protocol";

import { sessionStateWire, testSessionInfo } from "../../session/fixtures.test-support.js";
import { createRefusalListeners } from "./refusal-listeners.js";

import type {
  CommandOutcome,
  EventHistoryState,
  InstructorLinkState,
  InstructorSessionClient,
  ScenarioCatalogue,
} from "./instructor-session-client.js";
import type { RefusalListeners } from "./refusal-listeners.js";
import type { ImportedScenarioEntry, ImportedScenarios } from "./scenario-catalogue.js";
import type { Setter } from "solid-js";

/** What a test sets for the fake client. */
export interface FakeClientOptions {
  /** The clock of the client and of the services of the test. */
  readonly clock: FakeClock;
  /** The session time the run started at; `null` for preparation. */
  readonly startedAtMs: number | null;
  readonly checklistId?: string | null;
  readonly devices?: readonly Readonly<Record<string, unknown>>[];
  readonly history?: EventHistoryState;
  /** The snapshot the client has; none by default. */
  readonly snapshot?: PatientSnapshot;
  /** The device statuses the client has; none by default. */
  readonly statuses?: readonly DeviceStatusEnvelope[];
  /** `session:state.defaultSetupProfiles`; none by default. */
  readonly defaultSetupProfiles?: Readonly<Record<string, string>>;
  /** `session:state.scenario`; none (the manual mode) by default. */
  readonly scenario?: SessionScenario | null;
  /** The whole view of the scenario the client has; none by default. */
  readonly scenarioProgress?: ScenarioProgress;
  /** The built-in scenarios of the picker; an empty catalogue by default. */
  readonly scenarios?: ScenarioCatalogue;
  /** The scenarios the training imported from a file (SI-67); none by default. */
  readonly imports?: FakeImports;
}

/** A catalogue with no scenario: the list is empty and no scenario has a detail. */
const EMPTY_CATALOGUE: ScenarioCatalogue = {
  list: () => Promise.resolve([]),
  detail: () => Promise.resolve(undefined),
};

/** The imports of a fake client with the handle a test moves (SI-67). */
export interface FakeImports extends ImportedScenarios {
  /** Replaces the imports, as a read of the list after an import does. */
  readonly set: (entries: readonly ImportedScenarioEntry[]) => void;
  /** How often the client was asked to read the list again. */
  readonly refreshes: () => number;
}

/**
 * The imports of a fake client: the entries the test gives and moves with `set`; `refresh` only counts
 * and `clear` empties the list.
 *
 * @param entries - The imports at the start.
 */
export function createFakeImports(entries: readonly ImportedScenarioEntry[] = []): FakeImports {
  const [current, set] = createSignal(entries);
  let refreshes = 0;
  return {
    entries: current,
    definitionOf: (scenarioId) =>
      current().find((entry) => entry.scenarioId === scenarioId)?.definition,
    entryOf: (scenarioId) => current().find((entry) => entry.scenarioId === scenarioId),
    refresh: (): Promise<void> => {
      refreshes += 1;
      return Promise.resolve();
    },
    follow: (): void => undefined,
    clear: (): void => {
      set([]);
    },
    set,
    refreshes: (): number => refreshes,
  };
}

/** A fake instructor client with handles the test moves. */
export interface FakeClient {
  readonly client: InstructorSessionClient;
  /** Every command the component sent, in order. */
  readonly commands: InstructorCommand[];
  /** Every language the component announced with `setLocale`, in order. */
  readonly locales: TextLocale[];
  /** What the next commands get as answer. */
  outcome: CommandOutcome;
  /** Adds entries to the log the way `event:logged` does. */
  readonly log: (...entries: readonly Readonly<Record<string, unknown>>[]) => void;
  readonly setLink: (state: InstructorLinkState) => void;
  readonly setHistory: (state: EventHistoryState) => void;
  readonly setChecklist: (checklistId: string | null) => void;
  /** Sets the snapshot the way `patient:snapshot` does. */
  readonly setSnapshot: (snapshot: PatientSnapshot | undefined) => void;
  /** Sets the device statuses the way `device:status` does. */
  readonly setStatuses: (statuses: readonly DeviceStatusEnvelope[]) => void;
  /** Sets the devices of `session:state`. */
  readonly setDevices: (devices: readonly Readonly<Record<string, unknown>>[]) => void;
  /** Sets the conditions the way `device:conditions` does. */
  readonly setConditions: (conditions: readonly DeviceConditionsEnvelope[]) => void;
  /** Sets the armed outcome the way `shock:state` does. */
  readonly setShockState: (state: ShockState | undefined) => void;
  /** Sets `session:state.scenario`; `null` is the manual mode. */
  readonly setScenario: (scenario: SessionScenario | null) => void;
  /** Sets the view of the scenario the way `scenario:progress` does. */
  readonly setScenarioProgress: (progress: ScenarioProgress | undefined) => void;
  /** Starts the run at the given session time. */
  readonly startRun: (startedAtMs: number) => void;
  /** Ends the run at the given session time. */
  readonly endRun: (endedAtMs: number) => void;
  /** Pauses the run at the given session time: the run state and a `runPaused` entry (RP-01). */
  readonly pauseRun: (atMs: number) => void;
  /** Resumes the run at the given session time: the run state and a `runResumed` entry (RP-01). */
  readonly resumeRun: (atMs: number) => void;
}

/** The pause fields of `session:state.run` (RP-01). */
interface PauseFields {
  readonly pausedTotalMs: number;
  readonly pauseStartedAtMs: number | null;
}

/** A run that was never paused. */
const NEVER_PAUSED: PauseFields = { pausedTotalMs: 0, pauseStartedAtMs: null };

function runOf(
  startedAtMs: number | null,
  endedAtMs: number | null,
  pause: PauseFields,
): Readonly<Record<string, unknown>> {
  if (startedAtMs === null) {
    return { phase: "preparation", startedAtMs: null, endedAtMs: null, cycleStartedAtMs: null };
  }
  return {
    phase: endedAtMs === null ? "running" : "ended",
    startedAtMs,
    endedAtMs,
    cycleStartedAtMs: startedAtMs,
    paused: pause.pauseStartedAtMs !== null,
    ...pause,
  };
}

/** The parts of `session:state` a fake client changes. */
interface StateParts {
  readonly startedAtMs: number | null;
  readonly endedAtMs: number | null;
  readonly pause: PauseFields;
  readonly checklistId: string | null;
  readonly devices: readonly Readonly<Record<string, unknown>>[];
  readonly defaultSetupProfiles: Readonly<Record<string, string>>;
  readonly scenario: SessionScenario | null;
}

function stateOf(parts: StateParts): SessionState {
  const run = runOf(parts.startedAtMs, parts.endedAtMs, parts.pause);
  return SessionStateSchema.parse(
    sessionStateWire({
      run,
      devices: [...parts.devices],
      checklistId: parts.checklistId,
      defaultSetupProfiles: parts.defaultSetupProfiles,
      scenario: parts.scenario,
    }),
  );
}

/** Records a command the way the fake client does and reports it when it is not accepted. */
function sendRecorded(
  commands: InstructorCommand[],
  refusals: RefusalListeners,
  command: InstructorCommand,
  outcome: CommandOutcome,
): Promise<CommandOutcome> {
  commands.push(command);
  if (!outcome.ok) {
    refusals.report(command, outcome);
  }
  return Promise.resolve(outcome);
}

/** The signals behind `session:state` of a fake client and the way a test moves them. */
interface StateSignals {
  readonly sessionState: () => SessionState;
  readonly setStarted: (startedAtMs: number | null) => void;
  readonly setEnded: (endedAtMs: number | null) => void;
  readonly setChecklist: (checklistId: string | null) => void;
  readonly setDevices: (devices: readonly Readonly<Record<string, unknown>>[]) => void;
  readonly setScenario: (scenario: SessionScenario | null) => void;
  /** Starts a pause at the given session time. */
  readonly pauseAt: (atMs: number) => void;
  /** Ends the open pause at the given session time. */
  readonly resumeAt: (atMs: number) => void;
}

function createStateSignals(options: FakeClientOptions): StateSignals {
  const [started, setStarted] = createSignal(options.startedAtMs);
  const [ended, setEnded] = createSignal<number | null>(null);
  const [pause, setPause] = createSignal<PauseFields>(NEVER_PAUSED);
  const [checklist, setChecklist] = createSignal(options.checklistId ?? null);
  const [devices, setDevices] = createSignal(options.devices ?? []);
  const [scenario, setScenario] = createSignal<SessionScenario | null>(options.scenario ?? null);
  return {
    sessionState: () =>
      stateOf({
        startedAtMs: started(),
        endedAtMs: ended(),
        pause: pause(),
        checklistId: checklist(),
        devices: devices(),
        defaultSetupProfiles: options.defaultSetupProfiles ?? {},
        scenario: scenario(),
      }),
    setStarted,
    setEnded,
    setChecklist,
    setDevices,
    setScenario,
    pauseAt: (atMs): void => {
      setPause({ ...pause(), pauseStartedAtMs: atMs });
    },
    resumeAt: (atMs): void => {
      const { pausedTotalMs, pauseStartedAtMs } = pause();
      setPause({
        pausedTotalMs: pausedTotalMs + (pauseStartedAtMs === null ? 0 : atMs - pauseStartedAtMs),
        pauseStartedAtMs: null,
      });
    },
  };
}

/** The next entry of the log for a pause or a resume at a session time. */
function pauseEntry(
  log: readonly EventLogEntry[],
  type: "runPaused" | "runResumed",
  atMs: number,
): EventLogEntry {
  const seq = log.reduce((highest, entry) => Math.max(highest, entry.seq), 0) + 1;
  return EventLogEntrySchema.parse({
    seq,
    type,
    payload: {},
    sessionTimeMs: atMs,
    source: "instructor",
  });
}

/** The way a test pauses and resumes the run: the run state and the entry of the log (RP-01). */
function pauseControls(
  state: StateSignals,
  setEntries: Setter<readonly EventLogEntry[]>,
): Pick<FakeClient, "pauseRun" | "resumeRun"> {
  const logEntry = (type: "runPaused" | "runResumed", atMs: number): void => {
    setEntries((current) => [...current, pauseEntry(current, type, atMs)]);
  };
  return {
    pauseRun: (atMs): void => {
      state.pauseAt(atMs);
      logEntry("runPaused", atMs);
    },
    resumeRun: (atMs): void => {
      state.resumeAt(atMs);
      logEntry("runResumed", atMs);
    },
  };
}

/** Records the languages the component announces with `setLocale`. */
function languageRecorder(): Pick<FakeClient, "locales"> &
  Pick<InstructorSessionClient, "setLocale"> {
  const locales: TextLocale[] = [];
  return {
    locales,
    setLocale: (locale): void => {
      locales.push(locale);
    },
  };
}

/**
 * Creates an instructor client that talks to nobody: commands are recorded, the answer is chosen
 * by the test, and the log, the link, the history and the session state are signals the test sets.
 * Only the parts the event sheet and the checklist read are live.
 */
export function createFakeInstructorClient(options: FakeClientOptions): FakeClient {
  const [link, setLink] = createSignal<InstructorLinkState>("joined");
  const [history, setHistory] = createSignal<EventHistoryState>(options.history ?? "ready");
  const [entries, setEntries] = createSignal<readonly EventLogEntry[]>([]);
  const state = createStateSignals(options);
  const [shockState, setShockState] = createSignal<ShockState | undefined>(undefined);
  const [snapshot, setSnapshot] = createSignal<PatientSnapshot | undefined>(options.snapshot);
  const [scenarioProgress, setScenarioProgress] = createSignal<ScenarioProgress | undefined>(
    options.scenarioProgress,
  );
  const [statuses, setStatuses] = createSignal(options.statuses ?? []);
  const [conditions, setConditions] = createSignal<readonly DeviceConditionsEnvelope[]>([]);
  const commands: InstructorCommand[] = [];
  const language = languageRecorder();
  const refusals = createRefusalListeners();
  const handle: FakeClient = {
    commands,
    locales: language.locales,
    outcome: { ok: true },
    client: {
      state: link,
      session: () => testSessionInfo(),
      sessionState: state.sessionState,
      snapshot,
      statuses,
      conditions,
      trends: () => undefined,
      shockState,
      scenarioProgress,
      scenarios: options.scenarios ?? EMPTY_CATALOGUE,
      imports: options.imports ?? createFakeImports(),
      events: entries,
      history,
      clock: options.clock,
      send: (command) => sendRecorded(commands, refusals, command, handle.outcome),
      onRefused: refusals.subscribe,
      setLocale: language.setLocale,
      leave: (): void => undefined,
    },
    log: (...incoming): void => {
      setEntries((current) => [...current, ...incoming.map((e) => EventLogEntrySchema.parse(e))]);
    },
    setLink,
    setHistory,
    setChecklist: state.setChecklist,
    setSnapshot,
    setStatuses,
    setDevices: state.setDevices,
    setConditions,
    setShockState,
    setScenario: state.setScenario,
    setScenarioProgress,
    startRun: state.setStarted,
    endRun: state.setEnded,
    ...pauseControls(state, setEntries),
  };
  return handle;
}

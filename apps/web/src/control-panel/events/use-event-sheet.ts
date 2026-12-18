import { createMemo, createSignal } from "solid-js";

import type { EventRoute, InstructorCommand } from "@openresus/protocol";
import { BUILTIN_EVENT_CATALOGUE, drugTally } from "@openresus/timeline";
import type { DrugTallyRow, PauseInterval, TimelineItem } from "@openresus/timeline";

import { useTranslator } from "../../i18n/translator-context.js";
import { useServices } from "../../services/services-context.js";
import { createRunClock } from "../shell/run-clock.js";
import { useSessionNow } from "../shell/use-session-now.js";
import { readCloseAfterEntry, writeCloseAfterEntry } from "./close-after-entry.js";
import { recordItems } from "./entry-state.js";
import { createTapGuard } from "./tap-guard.js";
import { NOW_CHOICE, resolveEntryTime } from "./time-offset.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { TimeChoice } from "./time-offset.js";
import type { Accessor } from "solid-js";

/** What {@link createEventSheetState} needs. */
export interface EventSheetInput {
  readonly client: InstructorSessionClient;
  /** The panel is joined to the session; entries are disabled otherwise. */
  readonly enabled: Accessor<boolean>;
  /** Closes the sheet (after an entry when "Close after recording" is on). */
  readonly onClose: () => void;
}

/** How a command is built from the time the entry gets. */
export type BuildCommand = (atMs: number | undefined) => InstructorCommand;

/** The state of one open event sheet. */
export interface EventSheetState {
  readonly choice: Accessor<TimeChoice>;
  readonly setChoice: (choice: TimeChoice) => void;
  readonly route: Accessor<EventRoute>;
  readonly setRoute: (route: EventRoute) => void;
  /** The text of the refusal of the last entry; empty when there is none. */
  readonly refusal: Accessor<string>;
  readonly closeAfter: Accessor<boolean>;
  readonly setCloseAfter: (value: boolean) => void;
  /** The current session time, moving once a second. */
  readonly nowMs: Accessor<number>;
  /** The session time the run started at; `null` in preparation. */
  readonly startedAtMs: Accessor<number | null>;
  /** The pauses of the run, whose time every run time of the sheet leaves out. */
  readonly pauses: Accessor<readonly PauseInterval[]>;
  /** The manual entries of the log with the corrections applied. */
  readonly items: Accessor<readonly TimelineItem[]>;
  /** How often each drug of the catalogue was given, for the tallies. */
  readonly tally: Accessor<readonly DrugTallyRow[]>;
  /** The entry buttons work: joined, and the chosen time is usable. */
  readonly canRecord: Accessor<boolean>;
  /**
   * Records an entry with the chosen time. A second tap on the same `key` within 500 ms is ignored.
   * After an accepted entry the choice returns to "now" and the sheet closes when "Close after
   * recording" is on; a refusal keeps it open and sets {@link EventSheetState.refusal}.
   *
   * @returns `true` when the session accepted the entry.
   */
  readonly record: (key: string, build: BuildCommand) => Promise<boolean>;
}

/**
 * Creates the state of the event sheet: the chosen time and route, "Close after recording" (kept
 * per browser), the folded entries and the way an entry is sent.
 */
export function createEventSheetState(input: EventSheetInput): EventSheetState {
  const { t } = useTranslator();
  const services = useServices();
  const nowMs = useSessionNow(input.client.clock);
  const guard = createTapGuard(() => services.clock.now());
  const [choice, setChoice] = createSignal<TimeChoice>(NOW_CHOICE);
  const [route, setRoute] = createSignal<EventRoute>("iv");
  const [refusal, setRefusal] = createSignal("");
  const [closeAfter, setCloseAfterSignal] = createSignal(readCloseAfterEntry(services.localStore));
  const startedAtMs = (): number | null => input.client.sessionState()?.run.startedAtMs ?? null;
  const runClock = createRunClock(input.client);
  const pauses = (): readonly PauseInterval[] => runClock().pauses;
  const items = createMemo(() => recordItems(input.client.events()));
  const tally = createMemo(() => drugTally(items(), BUILTIN_EVENT_CATALOGUE));
  const canRecord = (): boolean =>
    input.enabled() && resolveEntryTime(choice(), nowMs(), startedAtMs(), pauses()).kind === "ok";
  const record = async (key: string, build: BuildCommand): Promise<boolean> => {
    // The time is read when the button is pressed, not from the ticking clock of the display.
    const time = resolveEntryTime(choice(), input.client.clock.now(), startedAtMs(), pauses());
    if (!input.enabled() || time.kind !== "ok" || !guard.accept(key)) {
      return false;
    }
    setRefusal("");
    const result = await input.client.send(build(time.atMs));
    if (!result.ok) {
      setRefusal(t("controlPanel.shell.refusedCommand"));
      return false;
    }
    setChoice(NOW_CHOICE);
    if (closeAfter()) {
      input.onClose();
    }
    return true;
  };
  return {
    choice,
    setChoice,
    route,
    setRoute,
    refusal,
    closeAfter,
    setCloseAfter: (value): void => {
      setCloseAfterSignal(value);
      writeCloseAfterEntry(services.localStore, value);
    },
    nowMs,
    startedAtMs,
    pauses,
    items,
    tally,
    canRecord,
    record,
  };
}

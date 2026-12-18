import type { Translator } from "@openresus/i18n";
import type { RunState } from "@openresus/protocol";

import { formatRunTime } from "./format-run-time.js";
import { runElapsedMs } from "./run-clock.js";

import type { EventHistoryState } from "../client/event-log-store.js";
import type {
  InstructorLinkState,
  InstructorSessionClient,
} from "../client/instructor-session-client.js";

/** Translates one key. */
type Translate = Translator["t"];

/** The connection was lost and the panel joins again: the first bar while it lasts (MX-85). */
export interface OfflineBarModel {
  readonly kind: "offline";
  /** "Connection lost – reconnecting…" */
  readonly text: string;
}

/**
 * The connection is over for good after the panel had joined: the server refused the join again
 * (it no longer knows the training, or it is full) or closed it; "Reload" loads the page again
 * (MX-85).
 */
export interface LostBarModel {
  readonly kind: "lost";
  /** "The connection to the training ended. Reload the page to join again." */
  readonly text: string;
  /** "Reload" */
  readonly action: string;
}

/** The record of the run could not be read, so the panel shows none of its entries (MX-130). */
export interface UnreadBarModel {
  readonly kind: "unread";
  /** "The run record could not be loaded, so the evaluation cannot be changed." */
  readonly text: string;
}

/** The run has ended: "Run ended · 12:40 · the training stays open" and "Open debriefing" (MX-83). */
export interface EndedBarModel {
  readonly kind: "ended";
  readonly text: string;
  /** "Open debriefing" */
  readonly action: string;
}

/** The bar of the shell under the phase strip. */
export type RunBarModel = OfflineBarModel | LostBarModel | UnreadBarModel | EndedBarModel;

/**
 * Which bar of the shell stands: the lost connection while the client joins again or the connection
 * that is over for good, else the record
 * that could not be read, else the end of the run, else none. The scenario's own bars give way to
 * each of them (MX-15, MX-83, MX-85, MX-130).
 *
 * @param link - Where the connection of the panel is.
 * @param history - Whether the event log of the run was read.
 * @param run - `session:state.run`; `undefined` until the state has arrived.
 */
export function runBarKind(
  link: InstructorLinkState,
  history: EventHistoryState,
  run: RunState | undefined,
): RunBarModel["kind"] | undefined {
  if (link === "reconnecting") {
    return "offline";
  }
  if (link === "refused" || link === "full" || link === "closed") {
    return "lost";
  }
  if (history === "failed") {
    return "unread";
  }
  return run?.phase === "ended" ? "ended" : undefined;
}

/**
 * The bar of the shell under the strip, the first that applies (MX-83, MX-85, MX-130; MX-15 puts
 * the bars of the scenario after them): the lost connection while the client joins again, else the
 * record that could not be read, else the end of the run, else none. Pure.
 *
 * @param t - The page translator.
 * @param link - Where the connection of the panel is.
 * @param client - The instructor client, for the run state and the event log.
 */
export function runBarOf(
  t: Translate,
  link: InstructorLinkState,
  client: InstructorSessionClient,
): RunBarModel | undefined {
  const run = client.sessionState()?.run;
  const kind = runBarKind(link, client.history(), run);
  if (kind === "offline") {
    return { kind, text: t("controlPanel.shell.banner") };
  }
  if (kind === "lost") {
    return lostBarOf(t, link);
  }
  if (kind === "unread") {
    return { kind, text: t("controlPanel.checklist.loadFailed") };
  }
  if (run === undefined || kind !== "ended") {
    return undefined;
  }
  const elapsed = run.endedAtMs === null ? 0 : runElapsedMs(run, run.endedAtMs);
  return {
    kind: "ended",
    text: t("controlPanel.run.bar.ended", { time: formatRunTime(elapsed) }),
    action: t("controlPanel.run.bar.openDebriefing"),
  };
}

/**
 * The bar of a connection that is over for good (MX-85): a full training says so, any other end
 * asks for a reload; both offer "Reload".
 *
 * @param t - The page translator.
 * @param link - Where the connection of the panel is.
 */
export function lostBarOf(t: Translate, link: InstructorLinkState): LostBarModel {
  return {
    kind: "lost",
    text: link === "full" ? t("controlPanel.shell.lostFull") : t("controlPanel.shell.lost"),
    action: t("controlPanel.shell.reload"),
  };
}

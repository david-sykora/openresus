import type { Translator } from "@openresus/i18n";
import type { SessionDevice, TextLocale } from "@openresus/protocol";
import type { PauseInterval, TimelineItem } from "@openresus/timeline";

import { deviceTitle } from "../shell/device-title.js";
import { entryLabel } from "../shell/entry-text.js";
import { shownRunTime } from "../shell/format-run-time.js";

import type { ModelNamer } from "../shell/device-title.js";

/** Translates one key. */
type Translate = Translator["t"];

/** What the words about an entry need besides the entry. */
export interface EvidenceContext {
  readonly t: Translate;
  /** The language of the scenario texts the viewer reads; the texts of a checklist and of the run record follow it. */
  readonly locale: TextLocale;
  /** The session time the run started at; `null` in preparation. */
  readonly startedAtMs: number | null;
  /** The pauses of the run, whose time the run time leaves out; none when absent. */
  readonly pauses?: readonly PauseInterval[];
  /** The devices of the session, to name the device an entry came from. */
  readonly devices: readonly SessionDevice[];
  /** Names the model of a device without a label. */
  readonly modelNameOf: ModelNamer;
}

/** The time of an item for the panel: a run time, or the preparation word. */
export function timeWord(context: EvidenceContext, timeMs: number): string {
  const shown = shownRunTime(timeMs, context.startedAtMs, context.pauses);
  return shown.kind === "run" ? shown.text : context.t("controlPanel.shell.beforeRun");
}

function summaryOf(context: EvidenceContext, item: TimelineItem): string {
  const { t } = context;
  const { entry } = item;
  if (entry.type === "defibrillate") {
    return t("controlPanel.checklist.evidence.defibrillate", {
      number: entry.payload.shockNumber,
      energy: entry.payload.energyJ,
    });
  }
  if (entry.type === "recordEvent") {
    return t("controlPanel.checklist.evidence.recordEvent", {
      entry: entryLabel(t, item, { checklist: undefined, locale: context.locale }),
    });
  }
  if (entry.type === "setFlags" && entry.payload.flags.cprInProgress === true) {
    return t("controlPanel.checklist.evidence.cprStarted");
  }
  if (entry.type === "setAttachment") {
    return attachmentSummary(context, entry.payload.attachment);
  }
  return t("controlPanel.checklist.evidence.generic", { type: entry.type });
}

function attachmentSummary(context: EvidenceContext, attachment: string): string {
  const { t } = context;
  switch (attachment) {
    case "spo2Probe":
      return t("controlPanel.checklist.evidence.spo2Probe");
    case "tempProbe":
      return t("controlPanel.checklist.evidence.tempProbe");
    default:
      return t("controlPanel.checklist.evidence.generic", { type: attachment });
  }
}

/** The name of the device an item came from; `undefined` for an entry of the instructor or the server. */
function deviceWord(context: EvidenceContext, item: TimelineItem): string | undefined {
  if (item.source.kind !== "device" || item.source.deviceInstanceId === null) {
    return undefined;
  }
  const instance = item.source.deviceInstanceId;
  const device = context.devices.find((candidate) => candidate.deviceInstanceId === instance);
  return device === undefined ? undefined : deviceTitle(device, context.modelNameOf);
}

/**
 * An entry of the log in words: what it was, its effective time and the device it came from, for
 * example "Shock 1 · 200 J · 7:02 · MonitorL15 a3f2".
 *
 * @param context - Translator, run start and devices.
 * @param item - The evidence entry as a timeline item.
 * @returns The text.
 */
export function evidenceText(context: EvidenceContext, item: TimelineItem): string {
  return [summaryOf(context, item), timeWord(context, item.timeMs), deviceWord(context, item)]
    .filter((part): part is string => part !== undefined)
    .join(" · ");
}

/**
 * The short source of an automatic tick for the second line of a row: the device that sent the
 * entry, the CPR switch, an entry the instructor wrote, else the log.
 *
 * @param context - Translator, run start and devices.
 * @param item - The evidence entry as a timeline item.
 * @returns The word.
 */
export function sourceWord(context: EvidenceContext, item: TimelineItem): string {
  const device = deviceWord(context, item);
  if (device !== undefined) {
    return device;
  }
  if (item.entry.type === "setFlags") {
    return context.t("controlPanel.checklist.source.cprToggle");
  }
  return item.entry.type === "recordEvent"
    ? context.t("controlPanel.checklist.source.entry")
    : context.t("controlPanel.checklist.source.log");
}

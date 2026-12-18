import type { Translator } from "@openresus/i18n";

import {
  areaListOf,
  boxLevelOf,
  levelMarksOf,
  pauseMinutesOf,
  shownAlarmOf,
  statusSymbolOf,
} from "../alarm/alarm-areas.js";
import { NO_MESSAGE_INPUTS, selectMessages } from "../messages/message-model.js";
import { messageText } from "../messages/message-text.js";
import { formatTimeOfDay } from "./date-time.js";

import type { AlarmStatusKind } from "../alarm/alarm-areas.js";
import type { AlarmPresentation, PresentedAlarm } from "../alarm/alarm-presentation.js";
import type { MachineSnapshot } from "../machine/selectors.js";
import type { MessageKey } from "../messages/message-catalogue.js";
import type { AlarmAreaView } from "./screen-views.js";

/** What the top row shows of the alarms: the status symbol and the two areas (D3-ALM-090 to D3-ALM-102). */
export interface AlarmTopRow {
  readonly symbol: AlarmStatusKind | undefined;
  readonly phys: AlarmAreaView | undefined;
  readonly tech: AlarmAreaView | undefined;
}

/**
 * The text of an alarm message (D3-ALM-092, D3-ALM-095, D3-ALM-096): the acknowledgement mark `√`
 * and one space, the level marks of a physiological alarm and one space, the text, and for a latched
 * alarm one space and the time of its last trigger as `hh:mm:ss`.
 *
 * @param alarm - The alarm.
 * @param i18n - The translator of the screen language.
 * @param wallOffsetMs - How far the wall clock is ahead of the session clock (D3-SET-060).
 * @returns The text as the area shows it.
 */
export function alarmMessageTextOf(
  alarm: PresentedAlarm,
  i18n: Translator,
  wallOffsetMs: number,
): string {
  const text = alarm.messageKey === undefined ? "" : messageText(alarm.messageKey, i18n);
  const ack = alarm.ackMark ? "√ " : "";
  const marks = alarm.kind === "phys" ? `${levelMarksOf(alarm.priority)} ` : "";
  const time =
    alarm.status === "latched" ? ` ${formatTimeOfDay(alarm.lastTriggeredMs + wallOffsetMs)}` : "";
  return `${ack}${marks}${text}${time}`;
}

/** The view of an alarm in its area: a box in the colour of its level, or a plain text for a prompt message (D3-ALM-093, D3-ALM-094). */
function viewOfAlarm(alarm: PresentedAlarm, i18n: Translator, wallOffsetMs: number): AlarmAreaView {
  return {
    text: alarmMessageTextOf(alarm, i18n, wallOffsetMs),
    look: alarm.prompt ? "plain" : "box",
    level: boxLevelOf(alarm),
  };
}

/** The status text of the physiological area while alarms are paused or off (D3-ALM-097, D3-ALM-098). */
function statusKeyOf(presentation: AlarmPresentation): MessageKey | undefined {
  if (presentation.state === "off") {
    return "alarmOff";
  }
  return presentation.state === "paused" ? "alarmPauseMin" : undefined;
}

/** The plain view of a status text. */
function statusViewOf(
  key: MessageKey,
  presentation: AlarmPresentation,
  i18n: Translator,
): AlarmAreaView {
  return {
    text:
      key === "alarmPauseMin"
        ? i18n.t("device.monitorD3.msg.alarmPauseMin", {
            n: pauseMinutesOf(presentation.pause.remainingMs),
          })
        : messageText(key, i18n),
    look: "plain",
    level: "low",
  };
}

/** The physiological area: a status text while paused or off, else the message that has its turn (D3-ALM-097, D3-ALM-098). */
function physViewOf(
  presentation: AlarmPresentation,
  shown: PresentedAlarm | undefined,
  statusKey: MessageKey | undefined,
  i18n: Translator,
  wallOffsetMs: number,
): AlarmAreaView | undefined {
  if (statusKey !== undefined) {
    return statusViewOf(statusKey, presentation, i18n);
  }
  return shown === undefined ? undefined : viewOfAlarm(shown, i18n, wallOffsetMs);
}

/**
 * The status symbol and the two alarm areas of the top row (D3-ALM-090 to D3-ALM-102), a pure
 * function of the presentation and the clock. The message model decides which place shows what
 * (D3-MSG-002, D3-MSG-003); while the main screen does not show, no place has a message.
 *
 * @param snapshot - The state of the machine.
 * @param presentation - The presentation of the alarms at `nowMs`.
 * @param nowMs - The session clock.
 * @param i18n - The translator of the screen language.
 * @returns The symbol and the areas.
 */
export function alarmTopRowOf(
  snapshot: MachineSnapshot,
  presentation: AlarmPresentation,
  nowMs: number,
  i18n: Translator,
): AlarmTopRow {
  const { wallOffsetMs } = snapshot.context;
  const physShown = shownAlarmOf(areaListOf(presentation, "phys"), nowMs);
  const techShown = shownAlarmOf(areaListOf(presentation, "tech"), nowMs);
  const statusKey = statusKeyOf(presentation);
  const physKey = statusKey ?? physShown?.messageKey;
  const places = selectMessages(
    snapshot,
    {
      ...NO_MESSAGE_INPUTS,
      physAlarms: physKey === undefined ? [] : [physKey],
      techAlarms: techShown?.messageKey === undefined ? [] : [techShown.messageKey],
    },
    nowMs,
  );
  return {
    symbol: statusSymbolOf(presentation),
    phys:
      places.physAlarmArea === undefined
        ? undefined
        : physViewOf(presentation, physShown, statusKey, i18n, wallOffsetMs),
    tech:
      places.techAlarmArea === undefined || techShown === undefined
        ? undefined
        : viewOfAlarm(techShown, i18n, wallOffsetMs),
  };
}

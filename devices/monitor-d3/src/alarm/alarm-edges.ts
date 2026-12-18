import { areaListOf, nextPauseTextEdgeMs, nextTurnMs } from "./alarm-areas.js";
import { nextFlashEdgeMs, flashingOf } from "./alarm-flash.js";
import { nextLampEdgeMs } from "./alarm-lamp.js";

import type { AlarmSignalsMemory } from "./alarm-lamp.js";
import type { AlarmPresentation } from "./alarm-presentation.js";

/**
 * The next time something the screen or the lamp reads from the clock changes by itself because of
 * the alarms: a flash edge of a numeric, a turn of an alarm area, the pause text falling to the next
 * whole minute and an edge of the lamp phase. The end of a pause and the start of a delayed alarm are
 * events of the machine.
 *
 * @param presentation - The presentation of the alarms at `nowMs`.
 * @param memory - The lamp and state memory.
 * @param nowMs - The session clock.
 * @returns A time after `nowMs`, or `undefined` while nothing changes by itself.
 */
export function nextAlarmEdgeMs(
  presentation: AlarmPresentation,
  memory: AlarmSignalsMemory,
  nowMs: number,
): number | undefined {
  const edges = [
    nextFlashEdgeMs(flashingOf(presentation), nowMs),
    nextTurnMs(areaListOf(presentation, "phys"), nowMs),
    nextTurnMs(areaListOf(presentation, "tech"), nowMs),
    nextPauseTextEdgeMs(presentation, nowMs),
    nextLampEdgeMs(memory.lamp, nowMs),
  ].filter((edge): edge is number => edge !== undefined && edge > nowMs);
  return edges.length === 0 ? undefined : Math.min(...edges);
}

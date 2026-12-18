const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
const MILLISECONDS_PER_SECOND = 1000;

/** How the time of the status bar counts (setup `clockMode`, L15-SCR-011). */
export type ClockMode = "realTime" | "elapsed";

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function hms(hours: number, minutes: number, seconds: number): string {
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

/** The local time of day of the host, in the time zone of the browser (OQ-242). */
function localTimeText(epochMs: number): string {
  const time = new Date(epochMs);
  return hms(time.getHours(), time.getMinutes(), time.getSeconds());
}

function durationText(durationMs: number): string {
  const totalSeconds = Math.floor(durationMs / MILLISECONDS_PER_SECOND);
  return hms(
    Math.floor(totalSeconds / SECONDS_PER_HOUR),
    Math.floor((totalSeconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE),
    totalSeconds % SECONDS_PER_MINUTE,
  );
}

/**
 * The text of the time in the status bar (L15-SCR-011): `HH:MM:SS`, the local
 * time of day (OQ-242) or the time elapsed since power on.
 *
 * @param mode - Real time or elapsed time.
 * @param wallEpochMs - Wall clock time in milliseconds since the epoch.
 * @param nowMs - Session clock time in milliseconds.
 * @param poweredOnAtMs - Session clock time of the power on; `undefined` while off.
 * @returns The text, for example `16:14:03`.
 */
export function clockText(
  mode: ClockMode,
  wallEpochMs: number,
  nowMs: number,
  poweredOnAtMs: number | undefined,
): string {
  if (mode === "realTime") {
    return localTimeText(wallEpochMs);
  }
  return durationText(Math.max(0, nowMs - (poweredOnAtMs ?? nowMs)));
}

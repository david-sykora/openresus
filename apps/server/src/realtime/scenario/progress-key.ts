import type { ScenarioProgress } from "@openresus/protocol";

/** The fields of a transition that move with every tick of the clock. */
const MOVING_TRANSITION_FIELDS: ReadonlySet<string> = new Set(["countdownMs", "progress"]);

function withoutMoving(transition: object): object {
  return Object.fromEntries(
    Object.entries(transition).filter(([name]) => !MOVING_TRANSITION_FIELDS.has(name)),
  );
}

/**
 * A text that changes when the view of the scenario changes in a way the panel cannot work out for
 * itself. The scenario time, the time in the phase, the countdown of a time transition and the
 * remaining hold of a pending transition move with the clock; the panel ticks them locally from
 * the simulation time, so a tick that changes nothing else does not send `scenario:progress` again.
 *
 * @param progress - The view of the scenario.
 * @returns The key; two views with the same key look the same to the panel at the same time.
 */
export function progressKey(progress: ScenarioProgress): string {
  return JSON.stringify({
    ...progress,
    scenarioMs: 0,
    current: {
      ...progress.current,
      inPhaseMs: 0,
      transitions: progress.current.transitions.map(withoutMoving),
    },
    pending: progress.pending === null ? null : { ...progress.pending, remainingMs: 0 },
  });
}

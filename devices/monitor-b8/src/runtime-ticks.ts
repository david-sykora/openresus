import { createEffect, createMemo, onCleanup } from "solid-js";

import type { DeviceContext } from "@openresus/device-sdk";
import type { TimerHandle } from "@openresus/kernel";
import type { MonitorB8DeviceCommand, MonitorB8SetupProfile } from "@openresus/protocol";

import { alarmDisplayEdgeOf } from "./machine/index.js";
import { CUFF_REDRAW_MS } from "./nibp/nibp-constants.js";
import { COLON_HALF_PERIOD_MS } from "./screen/time-of-day.js";

import type { MachineSnapshot, ScreenView } from "./machine/index.js";
import type { Accessor } from "solid-js";

/** How often the screen reads the clock again while the welcome screen shows, in ms. */
export const SCREEN_TICK_MS = 100;

/**
 * Starts the tick of the screen while the welcome screen shows: a value that changes every
 * {@link SCREEN_TICK_MS} of the clock.
 *
 * @param context - What the host gives the device.
 * @param active - Whether the welcome screen shows.
 * @param setTick - Writes the new tick value.
 */
function runWelcomeTick(
  context: DeviceContext<MonitorB8SetupProfile, MonitorB8DeviceCommand>,
  active: Accessor<boolean>,
  setTick: (now: number) => void,
): void {
  createEffect(() => {
    if (!active()) {
      return;
    }
    setTick(context.clock.now());
    const handle = context.clock.setInterval(() => {
      setTick(context.clock.now());
    }, SCREEN_TICK_MS);
    onCleanup(() => {
      context.clock.clearInterval(handle);
    });
  });
}

/**
 * Starts the tick of the normal screen: a value that changes at every full second and every half
 * second of the clock, the edges of the colon of the time (B8-SCR-024), and at every quarter second
 * while the cuff pressure of a NIBP measurement is shown, so that it is redrawn at least 4 times per
 * second (B8-NBP-006). Each timer is set for the next edge, so the tick keeps in phase with the clock
 * whatever the time of the switch-on.
 *
 * @param context - What the host gives the device.
 * @param active - Whether the normal screen shows.
 * @param cuffShown - Whether the cuff pressure is shown.
 * @param setTick - Writes the new tick value.
 */
function runScreenTick(
  context: DeviceContext<MonitorB8SetupProfile, MonitorB8DeviceCommand>,
  active: Accessor<boolean>,
  cuffShown: Accessor<boolean>,
  setTick: (now: number) => void,
): void {
  createEffect(() => {
    if (!active()) {
      return;
    }
    const period = cuffShown() ? CUFF_REDRAW_MS : COLON_HALF_PERIOD_MS;
    setTick(context.clock.now());
    let handle: TimerHandle | undefined;
    const schedule = (): void => {
      const wait = period - (context.clock.now() % period);
      handle = context.clock.setTimeout(() => {
        setTick(context.clock.now());
        schedule();
      }, wait);
    };
    schedule();
    onCleanup(() => {
      if (handle !== undefined) {
        context.clock.clearTimeout(handle);
      }
    });
  });
}

/**
 * Starts the tick of the alarm display while the normal screen shows: a value that changes at the
 * next edge of what the alarm system draws by itself, a flash phase of a window box or of the alarm
 * light (B8-ALM-091) or the next second of the pause countdown (B8-ALM-131). The state of the
 * machine is read again after every event, so the edge follows the alarms; with no flashing alarm
 * and no pause no timer runs.
 *
 * @param context - What the host gives the device.
 * @param snapshot - The state of the machine.
 * @param active - Whether the normal screen shows.
 * @param setTick - Writes the new tick value.
 */
function runAlarmTick(
  context: DeviceContext<MonitorB8SetupProfile, MonitorB8DeviceCommand>,
  snapshot: Accessor<MachineSnapshot>,
  active: Accessor<boolean>,
  setTick: (now: number) => void,
): void {
  createEffect(() => {
    const current = snapshot();
    if (!active()) {
      return;
    }
    let handle: TimerHandle | undefined;
    const schedule = (): void => {
      const now = context.clock.now();
      const edge = alarmDisplayEdgeOf(current, now);
      if (edge === undefined) {
        return;
      }
      handle = context.clock.setTimeout(
        () => {
          setTick(context.clock.now());
          schedule();
        },
        Math.max(0, edge - now),
      );
    };
    if (alarmDisplayEdgeOf(current, context.clock.now()) !== undefined) {
      setTick(context.clock.now());
    }
    schedule();
    onCleanup(() => {
      if (handle !== undefined) {
        context.clock.clearTimeout(handle);
      }
    });
  });
}

/**
 * Starts the ticks of the screen: the welcome screen, the normal screen and the alarm display.
 *
 * @param context - What the host gives the device.
 * @param snapshot - The state of the machine.
 * @param view - What the screen shows.
 * @param setTick - Writes the new tick value.
 */
export function runTicks(
  context: DeviceContext<MonitorB8SetupProfile, MonitorB8DeviceCommand>,
  snapshot: Accessor<MachineSnapshot>,
  view: Accessor<ScreenView>,
  setTick: (now: number) => void,
): void {
  const main = createMemo(() => view() === "main");
  runWelcomeTick(
    context,
    createMemo(() => view() === "welcome"),
    setTick,
  );
  runScreenTick(
    context,
    main,
    createMemo(() => snapshot().context.nibp.phase !== "idle"),
    setTick,
  );
  runAlarmTick(context, snapshot, main, setTick);
}

import { afterEach, describe, expect, it, vi } from "vitest";

import { createFakeWallClock } from "@openresus/kernel";
import type { WallClock } from "@openresus/kernel";

import { createTestHost } from "./host.test-support.js";
import { createRunningRig, withMains } from "./machine/machine-rig.test-support.js";
import { manualProfile } from "./machine/manual-rig.test-support.js";
import { nibpBlockViewOf } from "./machine/nibp-selectors.js";
import { showCuff } from "./machine/nibp.test-support.js";
import { dateTimeTextOf } from "./machine/selectors.js";
import { tap } from "./machine/ui.test-support.js";
import { resultTimeText } from "./nibp/nibp-format.js";
import { createMonitorD3Runtime } from "./runtime.js";
import { topRowFor } from "./screen/main-screen-model.js";
import { translator } from "./screen/screen.test-support.js";
import { createRecordingSoundPort } from "./sound/sound-port.test-support.js";

import type { TestHost } from "./host.test-support.js";
import type { MonitorD3Runtime } from "./runtime.js";

/** Noon in UTC, 114 ms after a whole second; the device shows it in the zone of the host. */
const START_MS = Date.UTC(2026, 0, 1, 12, 0, 0, 114);

const stops: (() => void)[] = [];

afterEach(() => {
  vi.unstubAllEnvs();
  for (const stop of stops.splice(0)) {
    stop();
  }
});

/** A wall clock a test can set. */
interface SettableWallClock extends WallClock {
  epochMs: number;
}

/** A device on a test host with a wall clock of the test. */
interface Started extends TestHost {
  readonly runtime: MonitorD3Runtime;
}

function start(wallClockOf: (host: TestHost) => WallClock): Started {
  const host = createTestHost(withMains(true, manualProfile()));
  const runtime = createMonitorD3Runtime(host.context, {
    sound: createRecordingSoundPort(),
    wallClock: wallClockOf(host),
  });
  stops.push(runtime.dispose);
  runtime.send({ type: "modeKnob.turn", position: "monitor" });
  return { ...host, runtime };
}

/** The date and time of the top row at the last tick. */
function shownTime(runtime: MonitorD3Runtime): string {
  return topRowFor(runtime.snapshot(), runtime.tick(), translator()).dateTime;
}

describe("MonitorD3 local time of day", () => {
  it.each([
    ["UTC", "2026-01-01 12:00:04", "2026-01-01 12:00:05"],
    ["Europe/Prague", "2026-01-01 13:00:04", "2026-01-01 13:00:05"],
    ["Pacific/Auckland", "2026-01-02 01:00:04", "2026-01-02 01:00:05"],
  ])(
    "D3-PWR-093 D3-SET-060 D3-SCR-023 the top row shows the local date and time of the zone %s and changes at the whole second of the wall clock",
    (zone, before, after) => {
      vi.stubEnv("TZ", zone);
      const { clock, runtime } = start((host) => createFakeWallClock(host.clock, START_MS));
      clock.advanceBy(4885);
      expect(shownTime(runtime)).toBe(before);
      clock.advanceBy(1);
      expect(shownTime(runtime)).toBe(after);
    },
  );

  it("D3-SET-060 OQ-2403 a change of the clock of the host applies at the next switch-on, so the times of a mission agree", () => {
    const wall: SettableWallClock = {
      epochMs: START_MS,
      nowEpochMs: () => wall.epochMs,
      nowIso: () => new Date(wall.epochMs).toISOString(),
    };
    const { clock, runtime } = start(() => wall);
    clock.advanceBy(4000);
    wall.epochMs = START_MS + 3_600_000 + 4000;
    clock.advanceBy(1000);
    expect(shownTime(runtime)).toBe("2026-01-01 12:00:05");
    runtime.send({ type: "modeKnob.turn", position: "off" });
    clock.advanceBy(15_000);
    wall.epochMs = START_MS + 3_600_000 + 20_000;
    runtime.send({ type: "modeKnob.turn", position: "monitor" });
    expect(shownTime(runtime)).toBe("2026-01-01 13:00:20");
  });

  it("D3-NBP-001 D3-SET-060 the time of an NIBP result is the local time of day of its end", () => {
    vi.stubEnv("TZ", "Europe/Prague");
    const rig = createRunningRig("monitor", { wallStartMs: START_MS });
    stops.push(rig.stop);
    showCuff(rig);
    tap(rig, "nibp");
    rig.advance(60_000);
    const { resultEpochMs } = nibpBlockViewOf(rig.snapshot(), rig.clock.now());
    expect(resultEpochMs).toBeGreaterThan(START_MS);
    expect(resultTimeText(resultEpochMs ?? 0)).toBe("13:00");
    expect(dateTimeTextOf(rig.snapshot(), rig.clock.now())).toBe("2026-01-01 13:01:04");
  });
});

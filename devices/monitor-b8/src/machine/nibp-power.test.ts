import { afterEach, describe, expect, it } from "vitest";

import { eventOfCommand } from "./command-events.js";
import {
  NIBP_AUTO_KEY,
  NIBP_START_KEY,
  actionsOf,
  nibpNow,
  startNibpRig,
  stopNibpRigs,
  touchAt,
} from "./nibp-rig.test-support.js";

afterEach(stopNibpRigs);

/** Two presses of the on/standby button: the second one while the window is shown switches off (B8-PWR-022). */
function switchOff(rig: ReturnType<typeof startNibpRig>): void {
  rig.send({ type: "press.power" });
  rig.send({ type: "press.power" });
}

describe("MonitorB8 NIBP: switch-on, switch-off and retention", () => {
  it("B8-PWR-006 B8-NBP-045 every switch-on starts without a NIBP result and without a cycle, while the armed failure of the instructor stays", () => {
    const rig = startNibpRig({ nibp: { cycleTimeMin: 5 } });
    touchAt(rig, NIBP_AUTO_KEY);
    rig.advance(22_000);
    expect(rig.snapshot().context.nibp.lastResult).toBeDefined();
    rig.send(eventOfCommand({ type: "setNextNibpFailure", kind: "motion" }));
    switchOff(rig);
    expect(rig.power()).toBe("standby");
    rig.send({ type: "press.power" });
    const { nibp } = rig.snapshot().context;
    expect(nibp.lastResult).toBeUndefined();
    expect(nibp.auto).toBeUndefined();
    expect(nibp.phase).toBe("idle");
    expect(nibp.started).toBe(false);
    expect(rig.snapshot().context.nextNibpFailure).toBe("motion");
  });

  it("B8-PWR-025 B8-NBP-062 switching off stops a running measurement and the cycle without a device action; the failure message goes and nothing starts later", () => {
    const rig = startNibpRig({ nibp: { cycleTimeMin: 1 } });
    touchAt(rig, NIBP_AUTO_KEY);
    rig.advance(5000);
    rig.take();
    switchOff(rig);
    const effects = rig.take();
    expect(actionsOf(effects)).toEqual([{ type: "powerChanged", on: false, at: 5000 }]);
    expect(rig.snapshot().context.nibp.phase).toBe("idle");
    rig.advance(5 * 60_000);
    expect(rig.take()).toEqual([]);
    expect(rig.snapshot().context.nibp.auto).toBeUndefined();
  });

  it("B8-PWR-025 B8-PWR-042 a mains loss stops a running measurement and the cycle without a device action, nibpFailed included", () => {
    const rig = startNibpRig({ nibp: { cycleTimeMin: 1 } });
    rig.send(eventOfCommand({ type: "setNextNibpFailure", kind: "airLeak" }));
    touchAt(rig, NIBP_AUTO_KEY);
    rig.advance(7000);
    rig.take();
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    const effects = rig.take();
    expect(actionsOf(effects)).toEqual([{ type: "powerChanged", on: false, at: 7000 }]);
    expect(rig.snapshot().context.nibp.phase).toBe("idle");
    rig.advance(2 * 60_000);
    expect(actionsOf(rig.take())).toEqual([]);
  });

  it("B8-NBP-062 B8-MSG-017 a failure message goes with the switch-off", () => {
    const rig = startNibpRig();
    rig.send(eventOfCommand({ type: "setNextNibpFailure", kind: "motion" }));
    touchAt(rig, NIBP_START_KEY);
    rig.advance(21_000);
    expect(nibpNow(rig).message).toBe("nibpArtifacts");
    switchOff(rig);
    rig.send({ type: "press.power" });
    expect(nibpNow(rig).message).toBeUndefined();
  });

  it("B8-PWR-045 B8-SET-120 B8-SET-125 the NIBP settings of the trainee are kept by the restart after a mains loss of less than 15 min and the profile applies after 15 min; the measurement and the cycle are not kept", () => {
    for (const [lossMs, kept] of [
      [14 * 60_000 + 59_000, true],
      [15 * 60_000, false],
    ] as const) {
      const rig = startNibpRig({ nibp: { cycleTimeMin: 15 } });
      rig.send({ type: "window.open", window: "nibp" });
      rig.send({ type: "panel.valueSet", control: "cycleTime", value: 6 });
      rig.send({ type: "panel.valueSet", control: "initPressure", value: 10 });
      touchAt(rig, NIBP_AUTO_KEY);
      rig.send({ type: "server.setMains", on: false, source: "instructor" });
      rig.advance(lossMs);
      rig.send({ type: "server.setMains", on: true, source: "instructor" });
      expect(rig.power()).toBe("on");
      const { settings, nibp } = rig.snapshot().context;
      expect(settings.nibp.cycleTimeMin).toBe(kept ? 10 : 15);
      expect(settings.nibp.initPressureMmHg).toBe(kept ? 150 : 135);
      expect(nibp.auto).toBeUndefined();
      expect(nibp.lastResult).toBeUndefined();
    }
  });
});

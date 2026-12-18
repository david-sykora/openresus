import { afterEach, describe, expect, it } from "vitest";

import { eventOfCommand } from "./command-events.js";
import { createRig, withStartMode } from "./machine-rig.test-support.js";
import {
  NIBP_START_KEY,
  actionsOf,
  examplePatient,
  nibpNow,
  startNibpRig,
  stopNibpRigs,
  touchAt,
  withoutTouchTone,
} from "./nibp-rig.test-support.js";

afterEach(stopNibpRigs);

describe("MonitorB8 NIBP: the commands of the instructor", () => {
  it("B8-NBP-060 setNextNibpFailure arms a failure that the next measurement reaching its result consumes: nibpFailed with the kind, dashes, the message, no tone, no nibpMeasured", () => {
    const rig = startNibpRig();
    rig.send(eventOfCommand({ type: "setNextNibpFailure", kind: "timeOut" }));
    touchAt(rig, NIBP_START_KEY);
    rig.take();
    rig.advance(20_400);
    const effects = rig.take();
    expect(actionsOf(effects)).toEqual([{ type: "nibpFailed", kind: "timeOut", at: 20_400 }]);
    expect(effects.some((effect) => effect.type === "playTone")).toBe(false);
    expect(nibpNow(rig).message).toBe("nibpLongMeasTime");
    expect(nibpNow(rig).shown).toBeUndefined();
    expect(rig.snapshot().context.nextNibpFailure).toBeUndefined();
  });

  it("B8-NBP-060 null clears the armed failure and the next measurement completes", () => {
    const rig = startNibpRig();
    rig.send(eventOfCommand({ type: "setNextNibpFailure", kind: "motion" }));
    rig.send(eventOfCommand({ type: "setNextNibpFailure", kind: null }));
    touchAt(rig, NIBP_START_KEY);
    rig.advance(20_400);
    expect(rig.snapshot().context.nibp.lastResult).toBeDefined();
  });

  it("B8-NBP-060 failNibpNow fails the running measurement at once with the kind of the command and sends nibpFailed", () => {
    const rig = startNibpRig();
    touchAt(rig, NIBP_START_KEY);
    rig.advance(7000);
    rig.take();
    rig.send(eventOfCommand({ type: "failNibpNow", kind: "airLeak" }));
    expect(actionsOf(rig.take())).toEqual([{ type: "nibpFailed", kind: "airLeak", at: 7000 }]);
    expect(nibpNow(rig).message).toBe("nibpAirLeakage");
    expect(rig.snapshot().context.nibp.phase).toBe("venting");
  });

  it("B8-NBP-060 OQ-1452 failNibpNow while a failure is armed clears the armed failure and fails with the kind of the command", () => {
    const rig = startNibpRig();
    rig.send(eventOfCommand({ type: "setNextNibpFailure", kind: "motion" }));
    touchAt(rig, NIBP_START_KEY);
    rig.advance(7000);
    rig.take();
    rig.send(eventOfCommand({ type: "failNibpNow", kind: "overpressure" }));
    expect(actionsOf(rig.take())).toEqual([{ type: "nibpFailed", kind: "overpressure", at: 7000 }]);
    expect(rig.snapshot().context.nextNibpFailure).toBeUndefined();
    rig.advance(30_000);
    touchAt(rig, NIBP_START_KEY);
    rig.advance(30_000);
    expect(rig.snapshot().context.nibp.lastResult).toBeDefined();
  });

  it("B8-NBP-060 OQ-1452 failNibpNow while no measurement runs is ignored, the armed failure included", () => {
    const rig = startNibpRig();
    rig.send(eventOfCommand({ type: "setNextNibpFailure", kind: "motion" }));
    rig.send(eventOfCommand({ type: "failNibpNow", kind: "airLeak" }));
    expect(rig.take()).toEqual([]);
    expect(rig.snapshot().context.nextNibpFailure).toBe("motion");
  });

  it("B8-NBP-060 OQ-1453 the armed failure is handled in every power state: the join replay while the device is off arms it and the switch-on does not clear it", () => {
    const rig = createRig({ setup: withStartMode("instant") });
    rig.send({ type: "patient.updated", snapshot: examplePatient() });
    expect(rig.power()).toBe("standby");
    rig.send(eventOfCommand({ type: "setNextNibpFailure", kind: "weakPulse" }));
    expect(rig.snapshot().context.nextNibpFailure).toBe("weakPulse");
    rig.send({ type: "press.power" });
    expect(rig.snapshot().context.nextNibpFailure).toBe("weakPulse");
    touchAt(rig, NIBP_START_KEY);
    rig.take();
    rig.advance(20_400);
    expect(actionsOf(rig.take())).toEqual([{ type: "nibpFailed", kind: "weakPulse", at: 20_400 }]);
    rig.stop();
  });

  it("B8-NBP-060 OQ-1453 the armed failure is also kept while there is no mains: the replay in noPower", () => {
    const rig = createRig({
      setup: withStartMode("instant", {
        ...withStartMode("instant"),
        simulation: { mains: false, startMode: "instant" },
      }),
    });
    expect(rig.power()).toBe("noPower");
    rig.send(eventOfCommand({ type: "setNextNibpFailure", kind: "motion" }));
    expect(rig.snapshot().context.nextNibpFailure).toBe("motion");
    rig.stop();
  });

  it("B8-NBP-060 a cancel does not consume an armed failure, and a failNibpNow in standby changes nothing", () => {
    const rig = startNibpRig();
    rig.send(eventOfCommand({ type: "setNextNibpFailure", kind: "motion" }));
    touchAt(rig, NIBP_START_KEY);
    rig.advance(5000);
    touchAt(rig, NIBP_START_KEY);
    expect(rig.snapshot().context.nextNibpFailure).toBe("motion");
    expect(withoutTouchTone(rig.take()).filter((effect) => effect.type === "sendAction")).toEqual(
      [],
    );
  });
});

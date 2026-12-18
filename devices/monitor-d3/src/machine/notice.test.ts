import { describe, expect, it } from "vitest";

import { createRunningRig, createRig, withMains } from "./machine-rig.test-support.js";
import { noticeShown } from "./selectors.js";

describe("MonitorD3 Not Implemented notice", () => {
  it("D3-MSG-013 shows the notice for 3.0 s from the trigger: shown at 2999 ms, gone at 3000 ms", () => {
    const rig = createRunningRig();
    expect(noticeShown(rig.snapshot())).toBe(false);
    rig.send({ type: "notice.show" });
    expect(noticeShown(rig.snapshot())).toBe(true);
    rig.advance(2999);
    expect(noticeShown(rig.snapshot())).toBe(true);
    rig.advance(1);
    expect(noticeShown(rig.snapshot())).toBe(false);
    rig.stop();
  });

  it("D3-MSG-013 a new trigger restarts the 3.0 s: a trigger at 2 s keeps the notice until 5 s, and there is never more than one", () => {
    const rig = createRunningRig();
    rig.send({ type: "notice.show" });
    rig.advance(2000);
    rig.send({ type: "notice.show" });
    rig.advance(2999);
    expect(noticeShown(rig.snapshot())).toBe(true);
    rig.advance(1);
    expect(noticeShown(rig.snapshot())).toBe(false);
    rig.stop();
  });

  it("D3-MSG-013 is available from the main screen on: during the lamp test it shows, during the splash it does not", () => {
    const rig = createRig({ setup: withMains(true) });
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(1000);
    rig.send({ type: "notice.show" });
    expect(noticeShown(rig.snapshot())).toBe(false);
    rig.advance(1000);
    rig.send({ type: "notice.show" });
    expect(noticeShown(rig.snapshot())).toBe(true);
    rig.stop();
  });

  it("D3-MSG-013 D3-MSG-016 ends at the start of the switch-off delay and is not shown again when the switch-off is cancelled", () => {
    const rig = createRunningRig();
    rig.send({ type: "notice.show" });
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(noticeShown(rig.snapshot())).toBe(false);
    rig.advance(1000);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(rig.power()).toBe("on");
    expect(noticeShown(rig.snapshot())).toBe(false);
    rig.advance(5000);
    expect(noticeShown(rig.snapshot())).toBe(false);
    rig.stop();
  });

  it("D3-MSG-013 D3-MSG-016 ends at a loss of all power", () => {
    const rig = createRunningRig();
    rig.send({ type: "notice.show" });
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    rig.send({ type: "server.setBattery", level: "absent", source: "instructor" });
    expect(rig.power()).toBe("noPower");
    expect(noticeShown(rig.snapshot())).toBe(false);
    rig.stop();
  });

  it("D3-MSG-013 an input made while the notice shows acts as without it and does not end it early", () => {
    const rig = createRunningRig();
    rig.send({ type: "notice.show" });
    rig.advance(1000);
    rig.send({ type: "category.set", category: "pediatric" });
    rig.send({ type: "server.setMains", on: true, source: "instructor" });
    expect(noticeShown(rig.snapshot())).toBe(true);
    expect(rig.snapshot().context.traineeSettings.category).toBe("pediatric");
    rig.stop();
  });

  it("D3-MSG-013 D3-SND-021 the notice plays no sound and sends no action to the server", () => {
    const rig = createRunningRig();
    const before = [...rig.log];
    rig.send({ type: "notice.show" });
    rig.advance(3000);
    expect(rig.log).toEqual(before);
    rig.stop();
  });
});

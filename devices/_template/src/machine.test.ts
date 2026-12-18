import { describe, expect, it } from "vitest";
import { createActor } from "xstate";

import { createFakeClock } from "@openresus/device-sdk";

import { isPowered, templateMachine } from "./machine/index.js";

function start(): ReturnType<typeof createActor<typeof templateMachine>> {
  const actor = createActor(templateMachine, { clock: createFakeClock(0) });
  actor.start();
  return actor;
}

describe("template machine", () => {
  it("starts in the off state", () => {
    const actor = start();
    expect(actor.getSnapshot().matches("off")).toBe(true);
    expect(isPowered(actor.getSnapshot())).toBe(false);
    actor.stop();
  });

  it("switches on when power.toggle arrives in the off state", () => {
    const actor = start();
    actor.send({ type: "power.toggle" });
    expect(actor.getSnapshot().matches("on")).toBe(true);
    expect(isPowered(actor.getSnapshot())).toBe(true);
    actor.stop();
  });

  it("switches off when power.toggle arrives in the on state", () => {
    const actor = start();
    actor.send({ type: "power.toggle" });
    actor.send({ type: "power.toggle" });
    expect(actor.getSnapshot().matches("off")).toBe(true);
    expect(isPowered(actor.getSnapshot())).toBe(false);
    actor.stop();
  });

  it("keeps no state outside off and on", () => {
    expect(Object.keys(templateMachine.config.states ?? {}).sort()).toEqual(["off", "on"]);
  });
});

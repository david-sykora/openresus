import { afterEach, describe, expect, it } from "vitest";

import { createTestHost } from "./host.test-support.js";
import { createTemplateRuntime, statusOf } from "./runtime.js";
import { factoryProfile } from "./setup-profile.js";
import { TemplateStatusSchema } from "./status.js";

import type { TestHost } from "./host.test-support.js";
import type { TemplateRuntime } from "./runtime.js";
import type { SetupProfile } from "./setup-profile.js";

const runtimes: TemplateRuntime[] = [];

/** A test host with the device running on it. */
interface StartedRuntime extends TestHost {
  readonly runtime: TemplateRuntime;
}

function start(setup: SetupProfile): StartedRuntime {
  const host = createTestHost(setup);
  const runtime = createTemplateRuntime(host.context);
  runtimes.push(runtime);
  return { ...host, runtime };
}

afterEach(() => {
  for (const runtime of runtimes.splice(0)) {
    runtime.dispose();
  }
});

describe("createTemplateRuntime", () => {
  it("reports a switched-off device first", () => {
    const { statuses, runtime } = start(factoryProfile);
    expect(runtime.status()).toEqual({ powered: false });
    expect(statuses).toEqual([{ powered: false }]);
  });

  it("reports the new status when the power button toggles the device", () => {
    const { statuses, runtime } = start(factoryProfile);
    runtime.send({ type: "power.toggle" });
    runtime.send({ type: "power.toggle" });
    expect(statuses).toEqual([{ powered: false }, { powered: true }, { powered: false }]);
  });

  it("ignores the commands of the host: the device never subscribes to them", () => {
    const { commandSubscriptions, runtime } = start({ startsPowered: true });
    runtime.send({ type: "power.toggle" });
    expect(commandSubscriptions()).toBe(0);
  });

  it("reports only statuses that match the status schema", () => {
    const { statuses, runtime } = start({ startsPowered: true });
    runtime.send({ type: "power.toggle" });
    expect(statuses.length).toBeGreaterThan(0);
    for (const status of statuses) {
      expect(TemplateStatusSchema.safeParse(status).success).toBe(true);
    }
  });

  it("starts powered when the setup profile says so", () => {
    const { runtime } = start({ startsPowered: true });
    expect(runtime.status()).toEqual({ powered: true });
    expect(statusOf(runtime.snapshot())).toEqual({ powered: true });
  });

  it("stops reporting after dispose", () => {
    const { statuses, runtime } = start(factoryProfile);
    runtime.dispose();
    runtime.send({ type: "power.toggle" });
    expect(statuses).toEqual([{ powered: false }]);
  });
});

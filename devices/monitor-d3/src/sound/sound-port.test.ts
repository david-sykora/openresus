import { describe, expect, it } from "vitest";

import { SILENT_SOUND_PORT } from "./sound-port.js";
import { createRecordingSoundPort } from "./sound-port.test-support.js";

describe("MonitorD3 sound port", () => {
  it("D3-PWR-019 the port the machine asks for sounds through plays an id, stops an id and stops everything", () => {
    const port = createRecordingSoundPort();
    port.play("tone-startup");
    port.stop("tone-startup");
    port.stopAll();
    expect(port.calls).toEqual(["play tone-startup", "stop tone-startup", "stopAll"]);
  });

  it("D3-PWR-019 the port of the running device does nothing until the sound engine plugs in: no throw", () => {
    expect(() => {
      SILENT_SOUND_PORT.play("tone-startup");
      SILENT_SOUND_PORT.stop("tone-startup");
      SILENT_SOUND_PORT.stopAll();
    }).not.toThrow();
  });

  it("D3-PWR-019 a recording port can share its list with other recorders to show the order of the requests", () => {
    const log = ["send powerChanged true"];
    createRecordingSoundPort(log).play("tone-startup");
    expect(log).toEqual(["send powerChanged true", "play tone-startup"]);
  });
});

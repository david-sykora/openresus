import { afterEach, describe, expect, it } from "vitest";

import { DEVICE_MENUS } from "../menus/device-menus.js";
import { selectMessages, NO_MESSAGE_INPUTS } from "../messages/message-model.js";
import { targetViewOf } from "./input-view.js";
import { hold, letGo, statusNow, tapKey } from "./manual-rig.test-support.js";
import { measuredContentOf } from "./measurement-selectors.js";
import { breathEnd, co2FactsFor, sensorPatient, spo2FactsFor } from "./monitoring.test-support.js";
import { measuredOf } from "./nibp.test-support.js";
import { pacerRig, startPacing } from "./pacer-rig.test-support.js";

import type { MessageKey } from "../messages/message-catalogue.js";
import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  rigs.splice(0).forEach((rig) => {
    rig.stop();
  });
});

/** A Pacer mode rig that the test stops at the end. */
function made(options: Parameters<typeof pacerRig>[0] = {}): MachineRig {
  const rig = pacerRig(options);
  rigs.push(rig);
  return rig;
}

describe("MonitorD3 pacer status and the rest of the monitoring", () => {
  it("D3-PAC-056 the status reports the pacer in Pacer mode: stopped, with the values of the profile", () => {
    const rig = made({ pacer: { rate: 80, output: 45, defaultMode: "fixed" } });
    expect(statusNow(rig)).toMatchObject({
      mode: "pacer",
      pacer: { on: false, rateBpm: 80, currentMa: 45, mode: "fixed", paused: false },
    });
    expect(statusNow(rig).pacer).not.toHaveProperty("pauseKind");
  });

  it("D3-PAC-056 the status reports pacing, the changed values and the 4:1 hold as paused with the quarter rate kind", () => {
    const rig = made();
    startPacing(rig);
    rig.send({ type: "pacer.setRate", rate: 90 });
    rig.send({ type: "pacer.setOutput", output: 55 });
    expect(statusNow(rig).pacer).toEqual({
      on: true,
      rateBpm: 90,
      currentMa: 55,
      mode: "demand",
      paused: false,
    });
    hold(rig, "soft2");
    expect(statusNow(rig).pacer).toEqual({
      on: true,
      rateBpm: 90,
      currentMa: 55,
      mode: "demand",
      paused: true,
      pauseKind: "quarterRate",
    });
    letGo(rig, "soft2");
    expect(statusNow(rig).pacer?.paused).toBe(false);
  });

  it("D3-PAC-056 the status of another mode reports pacing off with the values the next entry starts from, and nothing while the device is off (OQ-2467)", () => {
    const rig = made({ position: "monitor", pacer: { rate: 80, output: 45 } });
    expect(statusNow(rig).pacer).toEqual({
      on: false,
      rateBpm: 80,
      currentMa: 45,
      mode: "demand",
      paused: false,
    });
    const off = made({ position: "monitor" });
    off.send({ type: "modeKnob.turn", position: "off" });
    off.advance(20_000);
    expect(statusNow(off).pacer).toBeUndefined();
  });

  it("D3-PAC-056 the status after leaving Pacer mode while pacing says pacing is off", () => {
    const rig = made();
    startPacing(rig);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(statusNow(rig)).toMatchObject({ mode: "monitor", pacer: { on: false } });
  });

  it("D3-PAC-041 SpO2 with PR, NIBP and CO2 continue in Pacer mode, also while pacing", () => {
    const rig = made({ noPatient: true });
    rig.send({
      type: "patient.updated",
      snapshot: sensorPatient({ attachments: { pads: true, nibpCuff: true } }),
    });
    startPacing(rig);
    rig.advance(12_000);
    expect(spo2FactsFor(rig)).toMatchObject({ spo2: 97, pr: 60 });
    breathEnd(rig);
    tapKey(rig, "nibp");
    rig.advance(27_000);
    expect(measuredOf(rig)).toHaveLength(1);
    expect(co2FactsFor(rig).lineOn).toBe(true);
    expect(measuredContentOf(rig.snapshot()).spo2.value).toBe(97);
  });

  it("D3-PAC-044 D3-ECG-081 in Pacer mode the Paced item of the ECG menu cannot be changed: it is shown not selectable", () => {
    const rig = made();
    const item = DEVICE_MENUS.get("ecgOthers")?.items.find((candidate) => candidate.id === "paced");
    expect(item).toBeDefined();
    const disabled = (mode: "pacer" | "monitor"): boolean | undefined =>
      item?.disabled?.(targetViewOf(rig.snapshot().context, mode));
    expect(disabled("pacer")).toBe(true);
    expect(disabled("monitor")).toBe(false);
  });

  it("D3-MSG-006 the pacer status shows one text while the pacer window is shown, and removes it when Pacer mode is left", () => {
    const rig = made();
    const textOf = (key: MessageKey | undefined): string | undefined =>
      selectMessages(rig.snapshot(), { ...NO_MESSAGE_INPUTS, pacer: key }, 0).pacerStatus?.key;
    expect(textOf("pacing")).toBe("pacing");
    expect(textOf("connectPadsCable")).toBe("connectPadsCable");
    expect(textOf(undefined)).toBeUndefined();
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(textOf("pacing")).toBeUndefined();
  });
});

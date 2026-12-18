import { describe, expect, it } from "vitest";

import { viewOf } from "../monitoring/fixtures.test-support.js";
import { QRS_VOLUMES } from "../monitoring/qrs-tone.js";
import { softkeyMenuFor } from "./area-hooks.js";
import { DEVICE_AREA_HOOKS, monitoringSoftkeys } from "./device-hooks.js";
import { nibpSoftkeys } from "./nibp-softkeys.js";

/** The softkey line of the monitoring mode at a switch-on: the QRS/pulse tone is off (C3-ECG-025). */
const MONITORING_SOFTKEYS = monitoringSoftkeys("off", true);

describe("the hooks of the monitoring channels", () => {
  it("C3-SCR-044 gives the monitoring mode QRS/PT, Views, Trend, LT-ECG, D-ECG, NIBP and an empty seventh position", () => {
    const keys = MONITORING_SOFTKEYS.map((label) =>
      label.kind === "text" ? label.textKey.replace("device.monitorC3.softkey.", "") : label.kind,
    );
    expect(keys).toEqual(["qrsPt", "views", "trend", "ltEcg", "ecg12", "nibp", "blank"]);
  });

  it("C3-ECG-023 gives QRS/PT the speaker symbol of the applied volume and returns the same line for the same volume", () => {
    const levels = QRS_VOLUMES.map((volume) => {
      const [first] = monitoringSoftkeys(volume, true);
      return first?.kind === "text" ? first.speaker : undefined;
    });
    expect(levels).toEqual(["crossed", "plain", "oneWave", "twoWaves", "threeWaves"]);
    expect(monitoringSoftkeys(6, true)).toBe(monitoringSoftkeys(6, true));
    expect(monitoringSoftkeys(7, true)).toEqual(
      monitoringSoftkeys(6, true).map((label, index) =>
        index === 0 ? { ...label, speaker: "oneWave" } : label,
      ),
    );
  });

  it("C3-ECG-025 greys QRS/PT while qrsPulseTone.enabled is off", () => {
    const [first] = monitoringSoftkeys("off", false);
    expect(first).toMatchObject({ greyed: true, speaker: "crossed" });
    const [enabled] = monitoringSoftkeys("off", true);
    expect(enabled).not.toHaveProperty("greyed");
  });

  it("C3-SCR-044 C3-PAC-014 gives the pacer mode its own labels and keeps the monitoring line for monitoring mode", () => {
    const pacer = DEVICE_AREA_HOOKS.modeSoftkeys(viewOf("pacer"));
    expect(pacer.slice(0, 2).every((label) => label.kind === "blank")).toBe(true);
    expect(pacer.at(2)).toMatchObject({ kind: "text", textKey: "device.monitorC3.softkey.intens" });
    expect(DEVICE_AREA_HOOKS.modeSoftkeys(viewOf("monitoring")).at(0)?.kind).toBe("text");
  });

  it("C3-ECG-024 C3-SYN-001 defines the QRS menu on slot 1, the metronome menu on slot 1 and the sync menu on slot 2", () => {
    expect(
      DEVICE_AREA_HOOKS.softkeyMenus(viewOf("monitoring")).map((menu) => [menu.id, menu.slot]),
    ).toEqual([
      ["qrs", 1],
      ["metronome", 1],
      ["sync", 2],
    ]);
  });

  it("C3-CPR-023 C3-SCR-044 reads Metr. off in position 7 of the monitoring line while the metronome runs and returns the same list for the same inputs", () => {
    const keys = (line: ReturnType<typeof monitoringSoftkeys>): string | undefined => {
      const label = line.at(6);
      return label?.kind === "text" ? label.textKey : label?.kind;
    };
    expect(keys(monitoringSoftkeys("off", true))).toBe("blank");
    expect(keys(monitoringSoftkeys("off", true, true))).toBe("device.monitorC3.softkey.metrOff");
    expect(monitoringSoftkeys(6, false, true)).toBe(monitoringSoftkeys(6, false, true));
    expect(monitoringSoftkeys(6, true, true)).not.toBe(monitoringSoftkeys(6, true, false));
    expect(
      keys(
        DEVICE_AREA_HOOKS.modeSoftkeys(
          viewOf("monitoring", {}, undefined, {}, {}, { mode: "adult30to2", running: true }),
        ),
      ),
    ).toBe("device.monitorC3.softkey.metrOff");
  });

  it("C3-CPR-023 UI35 lets softkey 7 change the labels while Metr. off is shown, only in monitoring mode and with the NIBP interface closed", () => {
    const running = { mode: "adult30to2", running: true } as const;
    const changes = (view: ReturnType<typeof viewOf>): boolean =>
      DEVICE_AREA_HOOKS.changesLabels(view, 7);
    expect(changes(viewOf("monitoring", {}, undefined, {}, {}, running))).toBe(true);
    expect(changes(viewOf("monitoring"))).toBe(false);
    expect(changes(viewOf("monitoring", {}, undefined, { ui: "large" }, {}, running))).toBe(false);
    expect(changes(viewOf("manual", {}, undefined, {}, {}, running))).toBe(false);
    expect(changes(viewOf("aed", {}, undefined, {}, {}, running))).toBe(false);
  });

  it("C3-CPR-001 C3-SCR-056 AE40 defines the metronome menu for AED and manual mode, on the running mode, and the QRS menu for monitoring mode", () => {
    const idOf = (view: ReturnType<typeof viewOf>): string | undefined =>
      softkeyMenuFor(DEVICE_AREA_HOOKS, view, 1)?.id;
    expect(idOf(viewOf("manual"))).toBe("metronome");
    expect(idOf(viewOf("monitoring"))).toBe("qrs");
    expect(idOf(viewOf("aed"))).toBe("metronome");
    expect(idOf(viewOf("pacer"))).toBeUndefined();
    const running = viewOf("manual", {}, undefined, {}, {}, { mode: "child30to2", volume: 5 });
    const menu = softkeyMenuFor(DEVICE_AREA_HOOKS, running, 1);
    expect(menu?.initialIndex).toBe(3);
    expect(menu?.entries.at(0)?.edit?.value).toBe(5);
  });

  it("C3-MSG-020 C3-CO2-001 gives `No Sensor` after the label of the CO2 curve and `No` / `Sensor` in the CO2 field while no sensor has been on", () => {
    const view = viewOf("monitoring", { co2Phase: "noSensor" });
    expect(DEVICE_AREA_HOOKS.curveAreaText("curve4", view)).toEqual([
      { place: "afterLabel", textKey: "device.monitorC3.msg.co2NoSensorCurve" },
    ]);
    expect(DEVICE_AREA_HOOKS.curveAreaText("parameter5", view)).toEqual([
      { place: "valuePosition", textKey: "device.monitorC3.msg.co2NoSensorField" },
    ]);
    for (const field of ["curve1", "curve2", "curve3", "parameter1", "parameter2"] as const) {
      expect(DEVICE_AREA_HOOKS.curveAreaText(field, view), field).toEqual([]);
    }
  });

  it("C3-CO2-001 shows the texts also on curve field 2 in the pacer view and not once a sensor has been on", () => {
    expect(
      DEVICE_AREA_HOOKS.curveAreaText("curve2", viewOf("pacer", { co2Phase: "noSensor" })),
    ).toHaveLength(1);
    expect(
      DEVICE_AREA_HOOKS.curveAreaText("curve4", viewOf("pacer", { co2Phase: "noSensor" })),
    ).toEqual([]);
    for (const co2Phase of ["starting", "measuring", "loose"] as const) {
      expect(DEVICE_AREA_HOOKS.curveAreaText("curve4", viewOf("monitoring", { co2Phase }))).toEqual(
        [],
      );
      expect(
        DEVICE_AREA_HOOKS.curveAreaText("parameter5", viewOf("monitoring", { co2Phase })),
      ).toEqual([]);
    }
  });
});

describe("the hooks of the NIBP", () => {
  it("C3-NBP-004 gives the NIBP line in place of the monitoring line while the user interface is open (order 9 before 10)", () => {
    const open = viewOf("monitoring", {}, undefined, { ui: "large" });
    expect(DEVICE_AREA_HOOKS.modeSoftkeys(open)).toBe(nibpSoftkeys(open.nibp));
    expect(DEVICE_AREA_HOOKS.modeSoftkeys(open)).not.toBe(
      DEVICE_AREA_HOOKS.modeSoftkeys(viewOf("monitoring")),
    );
    expect(DEVICE_AREA_HOOKS.modeSoftkeys(viewOf("monitoring")).at(0)).toMatchObject({
      textKey: "device.monitorC3.softkey.qrsPt",
    });
  });

  it("C3-NBP-004 returns the same list for the same state of the NIBP", () => {
    expect(nibpSoftkeys({ ui: "large", meas: "idle", interval: "off" })).toBe(
      nibpSoftkeys({ ui: "trend", meas: "idle", interval: "off" }),
    );
  });

  it("C3-NBP-001 gives the NIBP line only in monitoring mode: the user interface is never open in another mode (C3-NBP-027)", () => {
    expect(DEVICE_AREA_HOOKS.modeSoftkeys(viewOf("pacer", {}, undefined, { ui: "large" }))).toBe(
      DEVICE_AREA_HOOKS.modeSoftkeys(viewOf("pacer")),
    );
    expect(DEVICE_AREA_HOOKS.modeSoftkeys(viewOf("aed", {}, undefined, { ui: "large" }))).toBe(
      DEVICE_AREA_HOOKS.modeSoftkeys(viewOf("aed")),
    );
    expect(DEVICE_AREA_HOOKS.modeSoftkeys(viewOf("manual", {}, undefined, { ui: "large" }))).toBe(
      DEVICE_AREA_HOOKS.modeSoftkeys(viewOf("manual")),
    );
  });

  it("C3-NBP-001 opens no softkey context menu while the user interface is open (UI24)", () => {
    expect(softkeyMenuFor(DEVICE_AREA_HOOKS, viewOf("monitoring"), 1)?.id).toBe("qrs");
    expect(
      softkeyMenuFor(DEVICE_AREA_HOOKS, viewOf("monitoring", {}, undefined, { ui: "trend" }), 1),
    ).toBeUndefined();
  });

  it("C3-NBP-001 C3-L12-005 lets softkeys 5 (D-ECG) and 6 (NIBP) of the monitoring mode change the labels (UI35) and no other softkey", () => {
    expect(DEVICE_AREA_HOOKS.changesLabels(viewOf("monitoring"), 6)).toBe(true);
    expect(DEVICE_AREA_HOOKS.changesLabels(viewOf("monitoring"), 5)).toBe(true);
    for (const slot of [1, 2, 3, 4, 7] as const) {
      expect(DEVICE_AREA_HOOKS.changesLabels(viewOf("monitoring"), slot), String(slot)).toBe(false);
    }
    expect(DEVICE_AREA_HOOKS.changesLabels(viewOf("aed"), 6)).toBe(false);
  });

  it("C3-L12-006 DG02 softkey 5 changes no label while the pacer is active: the preview does not open, the softkey menu stays", () => {
    const view = viewOf("monitoring", {}, undefined, {}, {}, {}, {}, { therapy: "running" });

    expect(DEVICE_AREA_HOOKS.changesLabels(view, 5)).toBe(false);
  });

  it("C3-NBP-026 gives the NIBP field a context menu and the curve fields 3 and 4 theirs", () => {
    expect(DEVICE_AREA_HOOKS.contextMenu("parameter4", viewOf())?.length).toBe(3);
    expect(DEVICE_AREA_HOOKS.contextMenu("curve3", viewOf())).toBeDefined();
  });
});

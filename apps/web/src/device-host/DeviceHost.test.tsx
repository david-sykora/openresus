import { cleanup, fireEvent, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createRecordingAudioService } from "@openresus/device-sdk";
import type { AnyDeviceDefinition, LayoutRect } from "@openresus/device-sdk";
import { fixtureRecords } from "@openresus/device-sdk/twelve-lead";
import { catalogues, createTranslator } from "@openresus/i18n";

import { findDevLayoutEntry, findDeviceDefinition } from "../devices/registry.js";
import { renderWithCatalogues } from "../i18n/catalogues.test-support.js";
import { createHarness, flush, joinHarness } from "../session/client-harness.test-support.js";
import { TEST_CLIENT_ID, sessionStateWire } from "../session/fixtures.test-support.js";
import { createTestDevice } from "./device.test-support.js";
import { DeviceHost } from "./DeviceHost.js";
import { stubHostSize } from "./stage-observer.test-support.js";

import type { ClientHarness } from "../session/client-harness.test-support.js";
import type { TestDeviceOptions, TestDeviceProbe } from "./device.test-support.js";

const translator = createTranslator({ locale: "en", catalogues });
const HINT = translator.t("common.deviceHost.audioHint");

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

interface RenderedHost {
  readonly harness: ClientHarness;
  readonly probe: TestDeviceProbe;
}

async function renderHost(
  options: TestDeviceOptions = {},
  join = true,
  definitionOverride?: AnyDeviceDefinition,
): Promise<RenderedHost> {
  const harness = createHarness();
  if (join) {
    await joinHarness(harness);
  }
  const { definition: testDefinition, probe } = createTestDevice(options);
  const definition = definitionOverride ?? testDefinition;
  renderWithCatalogues(() => (
    <DeviceHost
      definition={definition}
      client={harness.client}
      audio={createRecordingAudioService(harness.clock)}
      clientId={TEST_CLIENT_ID}
      logger={harness.logger}
    />
  ));
  return { harness, probe };
}

describe("device host", () => {
  it("mounts the device view inside the fixed stage", async () => {
    await renderHost();
    const view = screen.getByTestId("test-device");
    expect(view.textContent).toBe("Resuscitation training simulator");
    expect(view.closest("[data-testid='fixed-stage']")).not.toBeNull();
  });

  it("creates the device once with its context", async () => {
    const { harness, probe } = await renderHost();
    expect(probe.contexts).toHaveLength(1);
    expect(probe.contexts[0]?.clock).toBe(harness.client.clock);
  });

  it("shows the view in the language of the setup profile", async () => {
    await renderHost({ factoryLanguage: "cs" });
    expect(screen.getByTestId("test-device").textContent).toBe("Simulátor pro výcvik resuscitace");
  });

  it("disposes the device when it is unmounted, not before", async () => {
    const { probe } = await renderHost();
    expect(probe.disposed).toBe(0);
    cleanup();
    expect(probe.disposed).toBe(1);
  });

  it("shows an error instead of the device when it cannot be created", async () => {
    const { harness, probe } = await renderHost({ failToCreate: true });
    expect(screen.getByRole("alert").textContent).toBe(
      translator.t("common.deviceHost.error.startFailed"),
    );
    expect(screen.queryByTestId("fixed-stage")).toBeNull();
    expect(harness.logger.entries).toEqual([
      {
        message: "The device could not be started",
        fields: { deviceId: "monitor-l15", reason: "Error" },
      },
    ]);
    cleanup();
    expect(probe.disposed).toBe(0);
  });

  it("shows an error when the client has not joined", async () => {
    await renderHost({}, false);
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.queryByTestId("test-device")).toBeNull();
  });

  it("L15-SND-005 OQ-205 shows the sound hint outside the device image until the first click", async () => {
    await renderHost();
    const hint = screen.getByText(HINT);
    expect(hint.closest("[data-testid='fixed-stage']")).toBeNull();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByText(HINT)).toBeNull();
    expect(screen.getByTestId("test-device")).toBeTruthy();
  });

  it("tells the user while the connection is lost and when it is closed at the end of the training", async () => {
    const { harness } = await renderHost();
    expect(
      screen.queryByText(translator.t("common.deviceHost.connection.reconnecting")),
    ).toBeNull();
    harness.socket.simulateDisconnect("transport close");
    expect(
      screen.getByText(translator.t("common.deviceHost.connection.reconnecting")),
    ).toBeTruthy();
    harness.socket.simulateConnect();
    await flush();
    expect(
      screen.queryByText(translator.t("common.deviceHost.connection.reconnecting")),
    ).toBeNull();
    harness.socket.simulateDisconnect("io server disconnect");
    expect(
      screen.getByText(translator.t("common.deviceHost.connection.reconnecting")),
    ).toBeTruthy();
    harness.socket.simulateConnect();
    await flush();
    harness.socket.receive("session:state", sessionStateWire({ status: "ended" }));
    harness.socket.simulateDisconnect("io server disconnect");
    expect(screen.getByText(translator.t("common.deviceHost.connection.closed"))).toBeTruthy();
    expect(screen.getByTestId("test-device")).toBeTruthy();
  });
});

/** A style length such as `12.5px` as a number. */
function lengthOf(value: string | undefined): number {
  return Number.parseFloat(value ?? "");
}

/** The layout element of a device by its id. */
function layoutAreaOf(deviceId: string, areaId: string): LayoutRect {
  const elements = Object.values(findDevLayoutEntry(deviceId)?.layout.elements ?? {});
  const area = elements.find((element) => element.id === areaId);
  if (area === undefined) {
    throw new Error(`No layout element ${areaId} for ${deviceId}`);
  }
  return area;
}

describe("device host screen placement", () => {
  it("C3-SCR-099 places the 640 x 480 screen of MonitorC3 at monitor_area of the stage", async () => {
    await renderHost({}, true, findDeviceDefinition("monitor-c3"));
    const area = layoutAreaOf("monitor-c3", "monitor_area");
    const screens = [...document.querySelectorAll<HTMLElement>("[data-testid='sub-stage']")].filter(
      (stage) => stage.style.width === "640px" && stage.style.height === "480px",
    );
    expect(screens).toHaveLength(1);
    const [stage] = screens;
    expect(stage?.closest("[data-testid='fixed-stage']")).not.toBeNull();
    expect(lengthOf(stage?.style.left)).toBeCloseTo(area.x, 1);
    expect(lengthOf(stage?.style.top)).toBeCloseTo(area.y, 1);
  });
});

describe("device host of a device without art", () => {
  function stageBox(): HTMLElement {
    return screen.getByTestId("fixed-stage");
  }

  it("G1-STG-001 renders a definition without art: no image, no hotspot, no error", async () => {
    stubHostSize();
    const { probe } = await renderHost({ screen: true });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByTestId("test-device").closest("[data-testid='fixed-stage']")).toBe(
      stageBox(),
    );
    expect(stageBox().querySelector("img")).toBeNull();
    expect(stageBox().querySelectorAll("button")).toHaveLength(0);
    expect(probe.contexts).toHaveLength(1);
  });

  it("G1-STG-003 G1-STG-004 gives the stage of the orientation to the stage box and the view", async () => {
    const host = stubHostSize();
    const { probe } = await renderHost({ screen: true });
    host.report(1280, 720);
    expect(stageBox().style.width).toBe("1280px");
    expect(stageBox().style.transform).toBe("scale(1)");
    expect(screen.getByTestId("test-device").dataset["orientation"]).toBe("landscape");
    // 912 px = 844 px of stage + the 68 px bar of the menu button (DM-23): the stage is at scale 1.
    host.report(390, 912);
    expect(stageBox().style.width).toBe("390px");
    expect(stageBox().style.height).toBe("844px");
    expect(stageBox().style.transform).toBe("scale(1)");
    expect(screen.getByTestId("test-device").dataset["orientation"]).toBe("portrait");
    expect(probe.scenesCreated).toBe(1);
    expect(probe.disposed).toBe(0);
  });

  it("DM-23 keeps a free bar of 68 px under the portrait stage of a device with a portrait stage", async () => {
    const host = stubHostSize();
    await renderHost({ screen: true });
    host.report(390, 844);
    expect(stageBox().style.transform).toBe(`scale(${String(776 / 844)})`);
    expect(stageBox().style.top).toBe("0px");
    expect(stageBox().style.left).toBe("16px");
    expect(screen.getByTestId("test-device").dataset["orientation"]).toBe("portrait");
    // The landscape stage has no bar: 1280 x 720 stays at scale 1.
    host.report(1280, 720);
    expect(stageBox().style.transform).toBe("scale(1)");
  });

  it("DM-23 asks for no bar for a device without a portrait stage", async () => {
    const host = stubHostSize();
    const definition = findDeviceDefinition("monitor-c3");
    await renderHost({}, true, definition);
    host.report(390, 844);
    const stage = screen.getAllByTestId("fixed-stage")[0];
    expect(definition?.manifest.portraitStage).toBeUndefined();
    expect(stage?.style.transform).toBe(
      `scale(${String(390 / (definition?.manifest.stage.width ?? 1))})`,
    );
  });

  it("mounts the 12-lead layer of a device without art outside every stage, as for a device with art", async () => {
    const host = stubHostSize();
    const { probe } = await renderHost({ screen: true, twelveLead: true });
    host.report(390, 844);
    const [FIRST] = fixtureRecords();
    if (FIRST === undefined) {
      throw new Error("The fixture has no records");
    }
    probe.twelveLead?.setRecords([FIRST]);
    const button = screen.getByRole("button", { name: "Records (1)" });
    expect(button.closest("[data-testid='fixed-stage']")).toBeNull();
  });

  it("the manifest of an existing device has no portrait stage and keeps its stage at every size", async () => {
    const host = stubHostSize();
    const definition = findDeviceDefinition("monitor-c3");
    await renderHost({}, true, definition);
    host.report(390, 844);
    expect(definition?.manifest.portraitStage).toBeUndefined();
    const stage = screen.getAllByTestId("fixed-stage")[0];
    expect(stage?.style.width).toBe(`${String(definition?.manifest.stage.width)}px`);
  });
});

describe("device host 12-lead view", () => {
  const [FIRST, SECOND] = fixtureRecords();
  if (FIRST === undefined || SECOND === undefined) {
    throw new Error("The fixture has no records");
  }
  const APP_NAME = translator.t("common.app.name");

  function controlsOf(probe: TestDeviceProbe): NonNullable<TestDeviceProbe["twelveLead"]> {
    if (probe.twelveLead === undefined) {
      throw new Error("The test device publishes no records");
    }
    return probe.twelveLead;
  }

  it("TL-11 mounts neither the button nor the sheet for a device without a 12-lead", async () => {
    await renderHost();
    expect(screen.queryByRole("button", { name: /Records/ })).toBeNull();
    expect(screen.queryByTestId("twelve-lead-view")).toBeNull();
  });

  it("TL-11 shows no button while a device that publishes records has none", async () => {
    await renderHost({ twelveLead: true });
    expect(screen.queryByRole("button", { name: /Records/ })).toBeNull();
  });

  it("TL-11 mounts the 12-lead layer in the host after the device stage and before the connection text, outside every stage", async () => {
    const { harness, probe } = await renderHost({ twelveLead: true });
    controlsOf(probe).setRecords([FIRST]);
    harness.socket.simulateDisconnect("transport close");
    const button = screen.getByRole("button", { name: "Records (1)" });
    const layer = screen.getByTestId("twelve-lead-view");
    const stage = screen.getByTestId("fixed-stage");
    expect(layer.contains(button)).toBe(true);
    expect(button.closest("[data-testid='fixed-stage']")).toBeNull();
    expect(layer.parentElement).toBe(stage.parentElement?.parentElement);
    expect(stage.contains(screen.getByTestId("test-device"))).toBe(true);
    const follows = (before: Node, after: Node): boolean =>
      (before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    expect(follows(stage, layer)).toBe(true);
    expect(
      follows(layer, screen.getByText(translator.t("common.deviceHost.connection.reconnecting"))),
    ).toBe(true);
  });

  it("TL-03 draws the open sheet in its own 1920 x 1080 overlay stage, apart from the device stage", async () => {
    const { probe } = await renderHost({ twelveLead: true });
    const controls = controlsOf(probe);
    controls.setRecords([FIRST]);
    expect(screen.getAllByTestId("fixed-stage")).toHaveLength(1);
    controls.setOpenRequest({ recordId: FIRST.id, seq: 1 });
    const stages = screen.getAllByTestId("fixed-stage");
    expect(stages).toHaveLength(2);
    const overlay = screen.getByRole("dialog").closest<HTMLElement>("[data-testid='fixed-stage']");
    expect(overlay).toBe(stages[1]);
    expect([overlay?.style.width, overlay?.style.height]).toEqual(["1920px", "1080px"]);
    expect(stages[0]?.contains(screen.getByRole("dialog"))).toBe(false);
  });

  it("numbers the records #1..#n in the order they appear on the page and names the model from the manifest", async () => {
    const { probe } = await renderHost({ twelveLead: true });
    const controls = controlsOf(probe);
    controls.setRecords([FIRST]);
    controls.setRecords([FIRST, SECOND]);
    fireEvent.click(screen.getByRole("button", { name: "Records (2)" }));
    expect(
      Array.from(screen.getByRole("list").querySelectorAll("button")).map((row) => row.textContent),
    ).toEqual([`#2 · 09:46:51 · ${APP_NAME}`, `#1 · 09:41:07 · ${APP_NAME}`]);
  });

  it("keeps the number a record got when the device publishes the records in another order", async () => {
    const { probe } = await renderHost({ twelveLead: true });
    const controls = controlsOf(probe);
    controls.setRecords([FIRST]);
    controls.setRecords([SECOND, FIRST]);
    fireEvent.click(screen.getByRole("button", { name: "Records (2)" }));
    expect(
      Array.from(screen.getByRole("list").querySelectorAll("button")).map((row) => row.textContent),
    ).toEqual([`#2 · 09:46:51 · ${APP_NAME}`, `#1 · 09:41:07 · ${APP_NAME}`]);
  });

  it("TL-12 opens the sheet for the record the device asks for, with its number", async () => {
    const { probe } = await renderHost({ twelveLead: true });
    const controls = controlsOf(probe);
    controls.setRecords([FIRST, SECOND]);
    controls.setOpenRequest({ recordId: SECOND.id, seq: 1 });
    expect(
      screen.getByRole("dialog", { name: "12-lead ECG" }).querySelector("tspan")?.textContent,
    ).toBe("12-lead ECG #2");
    controls.setOpenRequest({ recordId: FIRST.id, seq: 2 });
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(screen.getByRole("dialog").querySelector("tspan")?.textContent).toBe("12-lead ECG #1");
  });

  it("TL-02 opening and closing the sheet and the list does not touch the device or the server", async () => {
    const { harness, probe } = await renderHost({ twelveLead: true });
    const controls = controlsOf(probe);
    controls.setRecords([FIRST, SECOND]);
    const sentBefore = harness.socket.sent.length;
    fireEvent.click(screen.getByRole("button", { name: "Records (2)" }));
    fireEvent.click(screen.getByRole("button", { name: /^#1 · / }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(probe.disposed).toBe(0);
    expect(probe.contexts).toHaveLength(1);
    expect(screen.getByTestId("test-device")).toBeTruthy();
    expect(harness.socket.sent).toHaveLength(sentBefore);
  });

  it("TL-02 starts a new mount with no record and no number: a reload loses the records", async () => {
    const first = await renderHost({ twelveLead: true });
    controlsOf(first.probe).setRecords([FIRST]);
    expect(screen.getByRole("button", { name: "Records (1)" })).toBeTruthy();
    cleanup();
    const second = await renderHost({ twelveLead: true });
    expect(screen.queryByRole("button", { name: /Records/ })).toBeNull();
    controlsOf(second.probe).setRecords([SECOND]);
    fireEvent.click(screen.getByRole("button", { name: "Records (1)" }));
    expect(screen.getByRole("list").textContent).toBe(`#1 · 09:46:51 · ${APP_NAME}`);
  });
});

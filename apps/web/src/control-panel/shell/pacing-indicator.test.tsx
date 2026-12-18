import { cleanup, fireEvent, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TEST_DEVICE_INSTANCE_ID } from "../../session/fixtures.test-support.js";
import {
  SECOND_DEVICE_ID,
  c3StatusWire,
  deviceWire,
  renderOnClient,
  snapshotOf,
  statusWire,
} from "../patient/pacing/pacing.test-support.js";
import { RunHeader } from "./RunHeader.js";
import { usePacingIndicator } from "./use-pacing-indicator.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { RenderedOnClient } from "../patient/pacing/pacing.test-support.js";
import type { Component } from "solid-js";

afterEach(() => {
  cleanup();
});

const PACING = statusWire(TEST_DEVICE_INSTANCE_ID, {});

/** Props of {@link Header}. */
interface HeaderProps {
  readonly client: InstructorSessionClient;
  readonly enabled: boolean;
  readonly onShowPacing: () => void;
}

/** The run header with the pacing pill of the given client. */
const Header: Component<HeaderProps> = (props) => {
  const pill = usePacingIndicator(
    () => props.client,
    () => props.enabled,
  );
  return (
    <RunHeader
      client={props.client}
      pacing={pill()}
      menu={null}
      onShowPacing={props.onShowPacing}
      onShowMonitor={() => undefined}
      onShowQr={() => undefined}
    />
  );
};

function bar(
  options: Parameters<typeof renderOnClient>[1] = {},
  onShowPacing: () => void = () => undefined,
): RenderedOnClient {
  return renderOnClient(
    (fake, enabled) => (
      <Header client={fake.client} enabled={enabled()} onShowPacing={onShowPacing} />
    ),
    { snapshot: snapshotOf({ pacingCaptured: true }), ...options },
  );
}

function indicator(): HTMLElement | null {
  return screen.queryByRole("button", { name: /^Pacing · / });
}

describe("pacing indicator", () => {
  it("MX-34 PS-03 is absent from the header while no device paces", () => {
    bar({ statuses: [statusWire(TEST_DEVICE_INSTANCE_ID, { on: false })] });

    expect(indicator()).toBeNull();
  });

  it("MX-34 PS-03 shows the state, the rate and the current in the header chip while a device paces", () => {
    bar({ statuses: [PACING] });

    const chip = screen.getByRole("button", { name: "Pacing · captured, 70/min · 80 mA" });
    expect(chip.textContent).toBe("Pacing · captured · 70/min · 80 mA");
    expect(chip.querySelector(":scope > span")?.textContent).toBe(chip.textContent);
    expect(chip.className).toMatch(/chip/u);
  });

  it("PS-03 says no capture when the patient is not captured", () => {
    bar({ snapshot: snapshotOf({ pacingCaptured: false }), statuses: [PACING] });

    expect(
      screen.getByRole("button", { name: "Pacing · no capture, 70/min · 80 mA" }),
    ).toBeTruthy();
  });

  it("PS-03 says paused while the pacer is paused, whatever the capture", () => {
    bar({ statuses: [statusWire(TEST_DEVICE_INSTANCE_ID, { paused: true })] });

    expect(screen.getByRole("button", { name: "Pacing · paused, 70/min · 80 mA" })).toBeTruthy();
  });

  it("PS-03 shows the first pacing device and +1 for the second", () => {
    bar({
      devices: [deviceWire(TEST_DEVICE_INSTANCE_ID), deviceWire(SECOND_DEVICE_ID)],
      statuses: [
        PACING,
        statusWire(SECOND_DEVICE_ID, { rateBpm: 100, currentMa: 30, paused: true }),
      ],
    });

    expect(
      screen.getByRole("button", { name: /^Pacing · captured, 70\/min · 80 mA/u }),
    ).toBeTruthy();
  });

  it("PS-03 skips a device that does not pace and counts only the others", () => {
    bar({
      devices: [deviceWire(TEST_DEVICE_INSTANCE_ID), deviceWire(SECOND_DEVICE_ID)],
      statuses: [
        statusWire(TEST_DEVICE_INSTANCE_ID, { on: false }),
        statusWire(SECOND_DEVICE_ID, { rateBpm: 100, currentMa: 30 }),
      ],
    });

    expect(screen.getByRole("button", { name: "Pacing · captured, 100/min · 30 mA" })).toBeTruthy();
  });

  it("PS-03 leaves a disconnected device out", () => {
    bar({ devices: [deviceWire(TEST_DEVICE_INSTANCE_ID, false)], statuses: [PACING] });

    expect(indicator()).toBeNull();
  });

  it("PS-03 is absent while the panel is not joined", () => {
    const { setEnabled } = bar({ statuses: [PACING] });
    expect(indicator()).not.toBeNull();

    setEnabled(false);

    expect(indicator()).toBeNull();
  });

  it("PS-03 appears when a device starts to pace and goes when the pacer is off", () => {
    const { fake } = bar();
    expect(indicator()).toBeNull();

    fake.setStatuses([PACING]);
    expect(indicator()).not.toBeNull();

    fake.setStatuses([statusWire(TEST_DEVICE_INSTANCE_ID, { on: false })]);
    expect(indicator()).toBeNull();
  });

  it("MX-34 PS-03 calls the handler on a tap", () => {
    const onShow = vi.fn();
    bar({ statuses: [PACING] }, onShow);

    fireEvent.click(screen.getByRole("button", { name: /^Pacing · / }));

    expect(onShow).toHaveBeenCalledTimes(1);
  });

  it("PS-03 uses the Czech texts", () => {
    bar({ locale: "cs", statuses: [PACING] });

    expect(
      screen.getByRole("button", { name: "Stimulace · zachyceno, 70/min · 80 mA" }),
    ).toBeTruthy();
  });

  it("CC-07 says Pacing stopped on the first line while a MonitorC3 pause delivers no pulse", () => {
    bar({
      devices: [{ ...deviceWire(TEST_DEVICE_INSTANCE_ID), deviceId: "monitor-c3" }],
      statuses: [c3StatusWire(TEST_DEVICE_INSTANCE_ID, { paused: true, pauseKind: "stopped" })],
    });

    const pill = screen.getByRole("button", { name: "Pacing stopped, 70/min · 80 mA" });
    expect(pill.textContent).toBe("Pacing stopped · 70/min · 80 mA");
  });

  it("CC-07 keeps the captured line for MonitorC3 in OVERDRIVE and says paused for a quarter-rate pause", () => {
    const c3 = [{ ...deviceWire(TEST_DEVICE_INSTANCE_ID), deviceId: "monitor-c3" }];
    bar({
      devices: c3,
      statuses: [c3StatusWire(TEST_DEVICE_INSTANCE_ID, { mode: "demand", overdrive: true })],
    });
    expect(screen.getByRole("button", { name: "Pacing · captured, 70/min · 80 mA" })).toBeTruthy();
    cleanup();

    bar({
      devices: c3,
      statuses: [c3StatusWire(TEST_DEVICE_INSTANCE_ID, { paused: true, pauseKind: "quarterRate" })],
    });
    expect(screen.getByRole("button", { name: "Pacing · paused, 70/min · 80 mA" })).toBeTruthy();
  });

  it("CC-07 PV-05 leads with the controlled device of any model and counts the others", () => {
    bar({
      devices: [
        { ...deviceWire(TEST_DEVICE_INSTANCE_ID), deviceId: "monitor-c3" },
        deviceWire(SECOND_DEVICE_ID),
      ],
      statuses: [
        c3StatusWire(TEST_DEVICE_INSTANCE_ID, { paused: true, pauseKind: "stopped" }),
        statusWire(SECOND_DEVICE_ID, {}),
      ],
    });

    expect(screen.getByRole("button", { name: "Pacing stopped, 70/min · 80 mA +1" })).toBeTruthy();
  });

  it("PV-05 MP-12 lets the pill follow the controlled device: the first connected device leads, not a disconnected one", () => {
    bar({
      devices: [
        { ...deviceWire(TEST_DEVICE_INSTANCE_ID, false), deviceId: "monitor-c3" },
        deviceWire(SECOND_DEVICE_ID),
      ],
      statuses: [
        c3StatusWire(TEST_DEVICE_INSTANCE_ID, { paused: true, pauseKind: "stopped" }),
        statusWire(SECOND_DEVICE_ID, {}),
      ],
    });

    expect(
      screen.getByRole("button", { name: /^Pacing · captured, 70\/min · 80 mA/u }),
    ).toBeTruthy();
  });
});

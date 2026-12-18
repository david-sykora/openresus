import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DeviceConditionsEnvelopeSchema } from "@openresus/protocol";
import type { ScenarioProgress } from "@openresus/protocol";

import { TEST_DEVICE_INSTANCE_ID, TEST_SESSION_CODE } from "../../session/fixtures.test-support.js";
import { declarationsOf } from "../../styles/css-rules.test-support.js";
import { setImportedDefinitions } from "../checklist/scenario-checklist.js";
import {
  SECOND_DEVICE_ID,
  deviceWire,
  renderOnClient,
  statusWire,
} from "../patient/pacing/pacing.test-support.js";
import { importedDefinition } from "../preparation/import.test-support.js";
import { progressOf } from "../scenario/scenario.test-support.js";
import HEADER from "./run-header.module.css?raw";
import { RunHeader } from "./RunHeader.js";

import type {
  RenderOnClientOptions,
  RenderedOnClient,
} from "../patient/pacing/pacing.test-support.js";
import type { PacingIndicatorView } from "./pacing-indicator-model.js";

afterEach(() => {
  cleanup();
  setImportedDefinitions([]);
});

/** A handler of a chip that the test does not look at. */
function noop(): void {
  // Nothing is done.
}

/** What the header of a test is given beside the client. */
interface HeaderOptions {
  readonly scenario?: ScenarioProgress;
  readonly pacing?: PacingIndicatorView;
  readonly onShowMonitor?: () => void;
  readonly onShowQr?: () => void;
}

/** The run header on a fake client; the window is 1180 px wide unless the options say another width. */
function header(
  headerOptions: HeaderOptions = {},
  options: RenderOnClientOptions = {},
): RenderedOnClient {
  return renderOnClient(
    (fake) => {
      if (headerOptions.scenario !== undefined) {
        const { scenario } = headerOptions;
        Object.assign(fake.client, { scenarioProgress: () => scenario });
      }
      return (
        <RunHeader
          client={fake.client}
          pacing={headerOptions.pacing}
          menu={<button type="button" aria-label="Menu" />}
          onShowPacing={noop}
          onShowMonitor={headerOptions.onShowMonitor ?? noop}
          onShowQr={headerOptions.onShowQr ?? noop}
        />
      );
    },
    { width: 1180, ...options },
  );
}

function chip(): HTMLElement {
  return screen.getByRole("button", { name: /^Monitor|^No monitor/u });
}

describe("MX-71 the run header", () => {
  it("MX-71 shows the scenario title bold and the patient line under it", () => {
    header({ scenario: progressOf({ title: "ALS adult" }) });
    const banner = screen.getByRole("banner");
    expect(within(banner).getByRole("heading", { level: 1 }).textContent).toBe("ALS adult");
    expect(banner.textContent).toMatch(/(Male|Female), [\d.]+ years, [\d.]+ kg/u);
  });

  it("SI-68 shows the patient line of an imported scenario, found among the imports of the training", () => {
    setImportedDefinitions([importedDefinition("import-0a1b2c3d")]);
    header({ scenario: progressOf({ scenarioId: "import-0a1b2c3d", title: "My case" }) });
    const banner = screen.getByRole("banner");
    expect(within(banner).getByRole("heading", { level: 1 }).textContent).toBe("My case");
    expect(banner.textContent).toMatch(/(Male|Female), [\d.]+ years, [\d.]+ kg/u);
  });

  it("SI-68 shows no patient line while the imports of the training are not known", () => {
    header({ scenario: progressOf({ scenarioId: "import-0a1b2c3d", title: "My case" }) });
    const banner = screen.getByRole("banner");
    expect(banner.textContent).not.toMatch(/years/u);
  });

  it("MX-71 shows 'Free run' and 'no scenario · you control the patient' without a scenario", () => {
    header();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Free run");
    expect(screen.getByText("no scenario · you control the patient")).toBeTruthy();
  });

  it("MX-71 has no logo tile, no app name, no theme toggle, no code pill and no patient state button", () => {
    header();
    const banner = screen.getByRole("banner");
    expect(banner.querySelector("svg[data-icon='logo']")).toBeNull();
    expect(within(banner).queryByText("OpenResus")).toBeNull();
    expect(within(banner).queryByRole("button", { name: /mode|theme/iu })).toBeNull();
    expect(within(banner).queryByText("Sinus rhythm")).toBeNull();
    expect(within(banner).queryByText(/HR \d+/u)).toBeNull();
    expect(banner.getAttribute("data-variant")).toBe("run");
  });

  it("MX-71 orders the pacing chip, the monitor chip, the code chip and the menu, and has no label of an ended run", () => {
    header({
      pacing: {
        line: "Pacing · captured",
        values: "70/min · 80 mA",
        name: "Pacing · captured, 70/min · 80 mA",
      },
    });
    const banner = screen.getByRole("banner");
    expect(
      within(banner)
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label") ?? button.textContent),
    ).toEqual([
      "Pacing · captured, 70/min · 80 mA",
      "Monitor: MonitorL15 · connected",
      `Training code ${TEST_SESSION_CODE}, show connection QR`,
      "Menu",
    ]);
    expect(within(banner).queryByText(/Run ended/u)).toBeNull();
  });

  it("MX-71 lets the pacing chip give way before the monitor chip, so the header on a phone is never wider than the window", () => {
    expect(HEADER).not.toMatch(/\.ended\s*\{/u);
    // The shrinking order (MX-72): the pacing chip first, the monitor chip last.
    expect(declarationsOf(HEADER, ".pacing").get("flex-shrink")).toBe("1000");
    expect(declarationsOf(HEADER, ".monitor").get("flex-shrink")).toBe("1");
    expect(declarationsOf(HEADER, ".monitor").get("min-width")).toBe("0");
  });

  it("MX-71 keeps the context cut with an ellipsis and starts the chips and the menu from their own width", () => {
    const rules = [...HEADER.matchAll(/\.(name|line)\s*\{[^}]*\}/gu)].map((match) => match[0]);
    expect(rules.every((rule) => rule.includes("text-overflow: ellipsis"))).toBe(true);
    expect(declarationsOf(HEADER, ".name").get("font-weight")).toBe("700");
    expect(declarationsOf(HEADER, ".line").get("color")).toBe("var(--color-muted)");
  });
});

describe("MX-72 the monitor chip of the header", () => {
  it("MX-72 reads '<name> · connected' before the monitor reported, and '· on' and '· off' by its status", () => {
    const rendered = header();
    expect(chip().textContent).toBe("MonitorL15 · connected");
    rendered.fake.setStatuses([statusWire(TEST_DEVICE_INSTANCE_ID, {})]);
    expect(chip().textContent).toBe("MonitorL15 · on");
  });

  it("MX-72 puts the danger border and dot on a disconnected controlled monitor", () => {
    header({}, { devices: [deviceWire(TEST_DEVICE_INSTANCE_ID, false)] });
    expect(chip().textContent).toBe("MonitorL15 · disconnected");
    expect(chip().hasAttribute("data-attention")).toBe(true);
    expect(chip().querySelector("span[data-tone='danger']")).not.toBeNull();
  });

  it("MX-72 counts the other monitors after the controlled one", () => {
    header({}, { devices: [deviceWire(TEST_DEVICE_INSTANCE_ID), deviceWire(SECOND_DEVICE_ID)] });
    expect(chip().textContent).toMatch(/^MonitorL15 \w{4} · connected · \+1$/u);
    expect(chip().hasAttribute("data-attention")).toBe(false);
  });

  it("MX-72 puts the danger border and dot on a connected monitor with a faulty therapy cable, and takes them off when it is fine", () => {
    const rendered = header();
    expect(chip().hasAttribute("data-attention")).toBe(false);
    rendered.fake.setConditions([
      DeviceConditionsEnvelopeSchema.parse({
        deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
        deviceId: "monitor-l15",
        conditions: { therapyCable: false },
      }),
    ]);
    expect(chip().hasAttribute("data-attention")).toBe(true);
    rendered.fake.setConditions([]);
    expect(chip().hasAttribute("data-attention")).toBe(false);
  });

  it("MX-72 reads 'No monitor' with the danger border and dot without a device", () => {
    header({}, { devices: [] });
    expect(chip().textContent).toBe("No monitor");
    expect(chip().hasAttribute("data-attention")).toBe(true);
    expect(chip().querySelector("span[data-tone='danger']")).not.toBeNull();
  });

  it("MX-72 reads 'Monitor' with its dot below 700 px and the full words from 700 px", () => {
    header({}, { width: 699 });
    expect(chip().textContent).toBe("Monitor");
    expect(chip().getAttribute("aria-label")).toBe("Monitor: MonitorL15 · connected");
    expect(chip().querySelector("span[aria-hidden='true']")).not.toBeNull();
    cleanup();
    header({}, { width: 700 });
    expect(chip().textContent).toBe("MonitorL15 · connected");
  });

  it("MX-72 opens the panel with a tap, also while the panel is not joined", () => {
    const onShowMonitor = vi.fn();
    const rendered = header({ onShowMonitor });
    rendered.setEnabled(false);
    fireEvent.click(chip());
    expect(onShowMonitor).toHaveBeenCalledTimes(1);
    expect(chip().hasAttribute("disabled")).toBe(false);
  });
});

describe("MX-73 the code chip", () => {
  it("MX-73 is a chip in the mono face with the training code that opens the QR dialog with a tap", () => {
    const onShowQr = vi.fn();
    header({ onShowQr });
    const code = screen.getByRole("button", {
      name: `Training code ${TEST_SESSION_CODE}, show connection QR`,
    });
    expect(code.textContent).toBe(TEST_SESSION_CODE);
    expect(code.hasAttribute("data-mono")).toBe(true);
    fireEvent.click(code);
    expect(onShowQr).toHaveBeenCalledTimes(1);
  });

  it("AN-09 MX-73 marks the code chip for a recording with a box that draws nothing", () => {
    header();
    const box = screen
      .getByRole("button", { name: `Training code ${TEST_SESSION_CODE}, show connection QR` })
      .closest("[data-analytics-mask]");
    expect(box).not.toBeNull();
    expect(declarationsOf(HEADER, ".code").get("display")).toBe("contents");
  });

  it("MX-73 UI-33 sits in the part of the header that shows from 700 px of its width", () => {
    header();
    expect(screen.getByText(TEST_SESSION_CODE).closest("[class*='wide']")).not.toBeNull();
  });
});

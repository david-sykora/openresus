import { cleanup, fireEvent, render, screen, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { FakeClock } from "@openresus/kernel";
import { InstructorTokenSchema } from "@openresus/protocol";
import type { InstructorToken } from "@openresus/protocol";

import { App } from "../../App.js";
import { AutoConnectSocket, createTestServices } from "../../device-host/services.test-support.js";
import { deviceRegistry } from "../../devices/registry.js";
import {
  TEST_DEVICE_INSTANCE_ID,
  TEST_SESSION_ID,
  sessionStateWire,
  snapshotWire,
  testSessionInfo,
} from "../../session/fixtures.test-support.js";
import { declarationsOf, parseRules } from "../../styles/css-rules.test-support.js";
import { fakeWindow } from "../device/device.test-support.js";
import { controlTokenKey } from "../shell/token-store.js";
import ALL_RHYTHMS_CSS from "./all-rhythms.module.css?raw";
import { rhythmAdvanced } from "./pacing/pacing.test-support.js";
import PATIENT_CSS from "./patient.module.css?raw";
import QUICK_CSS from "./quick-rhythms.module.css?raw";
import COLUMN_CSS from "./rhythm-column.module.css?raw";
import TILE_CSS from "./rhythm-tile.module.css?raw";

import type { AppServices, HttpGet } from "../../services/app-services.js";

const TOKEN: InstructorToken = InstructorTokenSchema.parse("A".repeat(43));
const JOIN_MS = 10_000;

const DEVICE: Record<string, unknown> = {
  deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
  deviceId: "monitor-l15",
  connected: true,
  label: null,
  setupProfileId: null,
};

const RHYTHMS = {
  rhythms: [
    {
      id: "sinus",
      labelKey: "physiology.rhythm.sinus",
      category: "perfusing",
      defaultRateBpm: 80,
      rateRange: { minBpm: 60, maxBpm: 100 },
    },
    {
      id: "sinus-tachycardia",
      labelKey: "physiology.rhythm.sinusTachycardia",
      category: "perfusing",
      defaultRateBpm: 120,
      rateRange: { minBpm: 100, maxBpm: 180 },
    },
    {
      id: "vf-coarse",
      labelKey: "physiology.rhythm.vfCoarse",
      category: "nonPerfusing",
      defaultRateBpm: 300,
      rateRange: { minBpm: 150, maxBpm: 300 },
      defaultHrBpm: 0,
    },
    {
      id: "vf-fine",
      labelKey: "physiology.rhythm.vfFine",
      category: "nonPerfusing",
      defaultRateBpm: 300,
      rateRange: { minBpm: 150, maxBpm: 300 },
    },
    {
      id: "vt-pulseless",
      labelKey: "physiology.rhythm.vtPulseless",
      category: "nonPerfusing",
      defaultRateBpm: 180,
      rateRange: { minBpm: 140, maxBpm: 250 },
    },
    {
      id: "asystole",
      labelKey: "physiology.rhythm.asystole",
      category: "nonPerfusing",
      defaultRateBpm: null,
      rateRange: null,
      defaultHrBpm: 0,
    },
    {
      id: "pea",
      labelKey: "physiology.rhythm.pea",
      category: "nonPerfusing",
      defaultRateBpm: 80,
      rateRange: { minBpm: 20, maxBpm: 150 },
      defaultHrBpm: 80,
    },
  ],
};

const PRESETS = {
  presets: [
    {
      id: "normal",
      labelKey: "physiology.preset.normal",
      vitals: { hr: 80, spo2: 98, systolic: 120, diastolic: 80, etco2: 38, rr: 16 },
    },
    {
      id: "rosc",
      labelKey: "physiology.preset.rosc",
      vitals: { hr: 90, spo2: 94, systolic: 90, diastolic: 55, etco2: 40, rr: 20 },
    },
    {
      id: "vf",
      labelKey: "physiology.preset.vf",
      vitals: { hr: 0, spo2: 0, systolic: 0, diastolic: 0, etco2: 0, rr: 0 },
    },
    {
      id: "worsening",
      labelKey: "physiology.preset.worsening",
      vitals: {},
      vitalSteps: { hr: 5, systolic: -5, diastolic: -5, rr: 2 },
    },
    {
      id: "improving",
      labelKey: "physiology.preset.improving",
      vitals: {},
      vitalSteps: { hr: -5, systolic: 5, diastolic: 5, rr: -2 },
    },
  ],
};

interface OpenedPatient {
  readonly socket: AutoConnectSocket;
  readonly clock: FakeClock;
}

function visit(path: string): void {
  window.history.pushState({}, "", path);
}

function instructorAck(): Record<string, unknown> {
  return {
    ok: true,
    role: "instructor",
    session: testSessionInfo(),
    sessionTimeMs: JOIN_MS,
    snapshot: snapshotWire(1),
  };
}

function runState(): Record<string, unknown> {
  return sessionStateWire({
    run: { phase: "running", startedAtMs: JOIN_MS, endedAtMs: null, cycleStartedAtMs: JOIN_MS },
    devices: [DEVICE],
  });
}

/** What the test server answers for the catalogue requests. */
interface Catalogues {
  readonly rhythms: unknown;
  readonly presets: unknown;
}

const DEFAULT_CATALOGUES: Catalogues = { rhythms: RHYTHMS, presets: PRESETS };

function httpGetFor(catalogues: Catalogues): HttpGet {
  return (path) => {
    let body: unknown = { entries: [], nextAfterSeq: null };
    if (path.includes("/rhythms")) {
      body = catalogues.rhythms;
    } else if (path.includes("/presets")) {
      body = catalogues.presets;
    }
    return Promise.resolve({ status: 200, json: () => Promise.resolve(body) });
  };
}

/**
 * The declarations of the `index`-th rule with this selector, in source order: the base rule is the
 * first, a rule inside `@media` or `@container` follows it (the parser reads the innermost blocks).
 */
function nthRule(css: string, selector: string, index: number): ReadonlyMap<string, string> {
  const found = parseRules(css)
    .filter((rule) => rule.selector === selector)
    .at(index);
  if (found === undefined) {
    throw new Error(`The rule ${String(index)} of ${selector} is not in the stylesheet`);
  }
  return found.declarations;
}

/** The window width the tests open the panel at: a tablet in landscape, where the bar "Change rhythm" stands (MX-28). */
const TABLET_WIDTH = 1180;

/** A window below 700 px, where "Change" is a button in the rhythm card. */
const PHONE_WIDTH = 390;

async function openPatient(
  catalogues: Partial<Catalogues> = {},
  width = TABLET_WIDTH,
): Promise<OpenedPatient> {
  const base = createTestServices({ devices: deviceRegistry });
  base.services.localStore.setItem("openresus.locale", "en");
  const sockets: AutoConnectSocket[] = [];
  const services: AppServices = {
    ...base.services,
    matchMedia: fakeWindow(width).matchMedia,
    httpGet: httpGetFor({ ...DEFAULT_CATALOGUES, ...catalogues }),
    createSocket: () => {
      const socket = new AutoConnectSocket();
      socket.respondTo("session:join", () => instructorAck());
      socket.respondTo("instructor:command", () => ({ ok: true }));
      sockets.push(socket);
      return socket;
    },
  };
  visit(`/control/${TEST_SESSION_ID}#t=${TOKEN}`);
  render(() => <App services={services} />);
  await vi.waitFor(
    () => {
      expect(sockets[0]).toBeDefined();
    },
    { timeout: 10_000 },
  );
  const socket = sockets[0];
  if (socket === undefined) {
    throw new Error("The panel did not open a socket");
  }
  socket.receive("session:state", runState());
  expect(
    await screen.findByRole(
      "button",
      { name: width < 700 ? "Change" : /^Change rhythm/u },
      { timeout: 10_000 },
    ),
  ).toBeTruthy();
  return { socket, clock: base.clock };
}

async function rhythmCard(): Promise<HTMLElement> {
  return screen.findByRole("region", { name: "Patient rhythm" });
}

/** The button that opens and closes the quick rhythms, in either look. */
async function rhythmsToggle(): Promise<HTMLElement> {
  return screen.findByRole("button", { name: /^Change( rhythm)?(?!\w)/u });
}

/** Opens "Change rhythm" and returns the group of the quick rhythms. */
async function openRhythms(): Promise<HTMLElement> {
  fireEvent.click(await rhythmsToggle());
  return screen.findByRole("group", { name: "Change rhythm" });
}

/** Opens "Advanced" and returns its region. */
function openAdvanced(): HTMLElement {
  const toggle = rhythmAdvanced();
  fireEvent.click(toggle);
  const id = toggle.getAttribute("aria-controls");
  const region = id === null ? null : document.getElementById(id);
  if (region === null) {
    throw new Error("The region of Advanced is missing");
  }
  return region;
}

function snapshotOf(seq: number, rhythm: Record<string, unknown>): Record<string, unknown> {
  const base = snapshotWire(seq);
  return { ...base, rhythm: { ...objectOf(base["rhythm"]), ...rhythm } };
}

function vfSnapshot(seq: number): Record<string, unknown> {
  return snapshotOf(seq, { id: "vf-coarse", category: "nonPerfusing", rateBpm: null });
}

function commandPayloads(socket: AutoConnectSocket): unknown[] {
  return socket.sentOf("instructor:command").map((message) => message.payload);
}

beforeEach(() => {
  visit("/");
  window.sessionStorage.setItem(controlTokenKey(TEST_SESSION_ID), TOKEN);
});

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
});

describe("rhythm and vital signs of the run screen", { timeout: 20_000 }, () => {
  it("MX-30 PC-06 sends setRhythm from a quick rhythm tile without keepVitals and without a rate, and the disclosure stays open", async () => {
    const { socket } = await openPatient();
    const quick = await openRhythms();
    fireEvent.click(
      within(quick).getByRole("button", { name: /Ventricular fibrillation \(coarse\)/u }),
    );
    await vi.waitFor(() => {
      expect(commandPayloads(socket)).toContainEqual({ type: "setRhythm", rhythmId: "vf-coarse" });
    });
    expect(
      commandPayloads(socket).some(
        (payload) => typeof payload === "object" && payload !== null && "keepVitals" in payload,
      ),
    ).toBe(false);
    expect((await rhythmsToggle()).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("group", { name: "Change rhythm" })).toBeTruthy();
  });

  it("MX-28 puts the rhythm column before the vitals, the card first, then the two disclosures", async () => {
    await openPatient();
    const card = await rhythmCard();
    const vitals = await screen.findByRole("region", { name: "Vital signs" });
    const change = await rhythmsToggle();
    const advanced = rhythmAdvanced();
    const follows = (earlier: Element, later: Element): boolean =>
      (earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    expect(follows(card, change)).toBe(true);
    expect(follows(change, advanced)).toBe(true);
    expect(follows(advanced, vitals)).toBe(true);
    expect(screen.queryByRole("region", { name: "Pacing" })).toBeNull();
    expect(screen.queryByRole("region", { name: "After the next shock" })).toBeNull();
  });

  it("MX-28 MX-92 sizes the rhythm column 300 px from --split and 360 px from --wide, and lets each column scroll by itself from 700 px", () => {
    expect(declarationsOf(PATIENT_CSS, ".columns").get("grid-template-columns")).toBe(
      "minmax(0, 1fr)",
    );
    const container = nthRule(PATIENT_CSS, ".columns", 1);
    expect(container.get("grid-template-rows")).toBe(
      "minmax(0, auto) minmax(min(20rem, 55%), 1fr)",
    );
    const split = nthRule(PATIENT_CSS, ".columns", 2);
    expect(split.get("grid-template-columns")).toBe("18.75rem minmax(0, 1fr)");
    const wide = nthRule(PATIENT_CSS, ".columns", 3);
    expect(wide.get("grid-template-columns")).toBe("22.5rem minmax(0, 1fr)");
    expect(nthRule(PATIENT_CSS, ".column", 1).get("overflow-y")).toBe("auto");
  });

  it("MX-28 puts the card and the two toggles in one row from 700 px and the content below across the width", () => {
    expect(nthRule(COLUMN_CSS, ".column", 1).get("flex-flow")).toBe("row wrap");
    expect(nthRule(QUICK_CSS, ".region", 1).get("flex")).toBe("0 0 100%");
    expect(nthRule(COLUMN_CSS, ".advanced", 1).get("flex")).toBe("0 0 100%");
    expect(nthRule(COLUMN_CSS, ".column", 2).get("flex-flow")).toBe("column nowrap");
  });

  it("MX-29 shows the label, the rhythm name, 'Patient has a pulse' in the ok colour and the state control of a perfusing rhythm", async () => {
    await openPatient();
    const card = await rhythmCard();
    expect(await within(card).findByText("Patient rhythm")).toBeTruthy();
    expect(await within(card).findByText("Sinus rhythm")).toBeTruthy();
    const pulse = within(card).getByText("Patient has a pulse");
    expect(pulse.className).toMatch(/pulseOk/u);
    expect(within(card).getByText("State")).toBeTruthy();
    expect(within(card).getByRole("radiogroup", { name: "State of the vital signs" })).toBeTruthy();
    expect(within(card).queryByText(/^(Stable|Unstable): /u)).toBeNull();
    expect(within(card).queryByText("Hemodynamics")).toBeNull();
  });

  it("MX-29 says 'No pulse' in the danger colour and shows no state control for a rhythm without perfusion", async () => {
    const { socket } = await openPatient();
    socket.receive("patient:snapshot", vfSnapshot(2));
    const card = await rhythmCard();
    const pulse = await within(card).findByText("No pulse");
    expect(pulse.className).toMatch(/pulseNo/u);
    expect(within(card).queryByText("Patient has a pulse")).toBeNull();
    expect(within(card).queryByText("State")).toBeNull();
    expect(within(card).queryByRole("radiogroup")).toBeNull();
  });

  it("MX-29 shows only the name placeholder for an unknown rhythm", async () => {
    const { socket } = await openPatient({ rhythms: { rhythms: [] } });
    socket.receive("patient:snapshot", snapshotOf(2, { id: "sinus" }));
    const card = await rhythmCard();
    expect(within(card).getByText("–")).toBeTruthy();
    expect(within(card).queryByText("Patient has a pulse")).toBeNull();
    expect(within(card).queryByText("No pulse")).toBeNull();
    expect(within(card).queryByText("State")).toBeNull();
  });

  it("MX-29 RP-05 binds Stable / Unstable to the hemodynamic state of the snapshot and selects none for null", async () => {
    const { socket } = await openPatient();
    const card = await rhythmCard();
    const stable = await within(card).findByRole("radio", { name: "Stable" });
    const unstable = within(card).getByRole("radio", { name: "Unstable" });
    expect(stable.getAttribute("aria-checked")).toBe("false");
    expect(unstable.getAttribute("aria-checked")).toBe("false");
    socket.receive("patient:snapshot", { ...snapshotWire(2), hemodynamics: "unstable" });
    await vi.waitFor(() => {
      expect(unstable.getAttribute("aria-checked")).toBe("true");
    });
    expect(stable.getAttribute("aria-checked")).toBe("false");
    socket.receive("patient:snapshot", { ...snapshotWire(3), hemodynamics: "stable" });
    await vi.waitFor(() => {
      expect(stable.getAttribute("aria-checked")).toBe("true");
    });
  });

  it("MX-29 US-01 sends setHemodynamics with the change time for Stable and Unstable", async () => {
    const { socket } = await openPatient();
    fireEvent.change(await screen.findByRole("combobox", { name: "Change over" }), {
      target: { value: "30000" },
    });
    const card = await rhythmCard();
    fireEvent.click(within(card).getByRole("radio", { name: "Unstable" }));
    await vi.waitFor(() => {
      expect(commandPayloads(socket)).toContainEqual({
        type: "setHemodynamics",
        value: "unstable",
        transitionMs: 30_000,
      });
    });
    await vi.waitFor(() => {
      expect(within(card).getByRole("radio", { name: "Stable" }).hasAttribute("disabled")).toBe(
        false,
      );
    });
    fireEvent.click(within(card).getByRole("radio", { name: "Stable" }));
    await vi.waitFor(() => {
      expect(commandPayloads(socket)).toContainEqual({
        type: "setHemodynamics",
        value: "stable",
        transitionMs: 30_000,
      });
    });
  });

  it("MX-30 starts collapsed with '6 quick' and says 'hide' while it is open", async () => {
    await openPatient();
    const toggle = await rhythmsToggle();

    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.textContent).toBe("Change rhythm6 quick");
    expect(screen.queryByRole("group", { name: "Change rhythm" })).toBeNull();

    fireEvent.click(toggle);

    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(toggle.textContent).toBe("Change rhythmhide");
    fireEvent.click(toggle);
    expect(screen.queryByRole("group", { name: "Change rhythm" })).toBeNull();
  });

  it("MX-30 shows the quick rhythms as tiles with the rate range, 'no pulse' and the current one selected", async () => {
    await openPatient();
    const quick = await openRhythms();
    const sinus = within(quick).getByRole("button", { name: /^Sinus rhythm/u });
    expect(sinus.textContent).toBe("Sinus rhythmpulse · 60–100/min");
    expect(sinus.getAttribute("aria-pressed")).toBe("true");
    expect(sinus.getAttribute("data-category")).toBe("perfusing");
    const vf = within(quick).getByRole("button", {
      name: /^Ventricular fibrillation \(coarse\)/u,
    });
    expect(vf.textContent).toContain("no pulse");
    expect(vf.getAttribute("data-category")).toBe("nonPerfusing");
    expect(vf.getAttribute("aria-pressed")).toBe("false");
    expect(within(quick).getByRole("button", { name: "All rhythms…" })).toBeTruthy();
  });

  it("MX-30 draws a tile of a rhythm without a pulse with 'no pulse' in the danger colour", () => {
    expect(
      declarationsOf(TILE_CSS, '.tile[data-category="nonPerfusing"] .subtitle').get("color"),
    ).toBe("var(--color-danger)");
  });

  it("MX-30 MX-94 keeps the open state on the screen while the frame covers it and after 'Back to the run'", async () => {
    await openPatient();
    fireEvent.click(await rhythmsToggle());
    fireEvent.click(rhythmAdvanced());
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Debriefing" }));
    await screen.findByRole("region", { name: "Debriefing" });
    fireEvent.click(screen.getByRole("button", { name: "← Back to the run" }));

    expect((await rhythmsToggle()).getAttribute("aria-expanded")).toBe("true");
    expect(rhythmAdvanced().getAttribute("aria-expanded")).toBe("true");
  });

  it("MX-30 below 700 px 'Change' is a button in the rhythm card that opens the same tiles", async () => {
    await openPatient({}, PHONE_WIDTH);
    const card = await rhythmCard();
    const change = within(card).getByRole("button", { name: "Change" });
    expect(change.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("button", { name: /^Change rhythm/u })).toBeNull();

    fireEvent.click(change);

    const quick = await screen.findByRole("group", { name: "Change rhythm" });
    expect(within(quick).getAllByRole("button")).toHaveLength(7);
    expect(card.contains(quick)).toBe(false);
  });

  it("MX-32 MX-90 below 700 px 'Advanced' stands in the rhythm card at the end of the state row and opens its content under the card; from 700 px it stands beside the card", async () => {
    await openPatient({}, PHONE_WIDTH);
    const card = await rhythmCard();
    const toggle = within(card).getByRole("button", { name: "Advanced" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(card.querySelectorAll("button[aria-expanded]")).toHaveLength(2);
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    const region = document.getElementById(toggle.getAttribute("aria-controls") ?? "");
    expect(region?.hasAttribute("hidden")).toBe(false);
    expect(card.contains(region)).toBe(false);
    expect(screen.getAllByRole("button", { name: "Advanced" })[0]).toBe(toggle);
    cleanup();
    await openPatient({}, TABLET_WIDTH);
    const wide = await rhythmCard();
    expect(within(wide).queryByRole("button", { name: "Advanced" })).toBeNull();
    expect(screen.getAllByRole("button", { name: "Advanced" }).length).toBeGreaterThan(0);
  });

  it("MX-31 opens the all-rhythms dialog grouped by kind and applies a tile with its default rate", async () => {
    const { socket } = await openPatient();
    const quick = await openRhythms();
    fireEvent.click(within(quick).getByRole("button", { name: "All rhythms…" }));
    const dialog = await screen.findByRole("dialog", { name: "All rhythms" });
    expect(within(dialog).getByRole("heading", { name: "Sinus" })).toBeTruthy();
    expect(within(dialog).getByRole("heading", { name: "Without output" })).toBeTruthy();
    expect(within(dialog).queryByRole("spinbutton")).toBeNull();
    expect(within(dialog).queryByRole("button", { name: "Apply" })).toBeNull();
    fireEvent.click(
      within(dialog).getByRole("button", { name: /^Pulseless electrical activity/u }),
    );
    await vi.waitFor(() => {
      expect(commandPayloads(socket)).toContainEqual({ type: "setRhythm", rhythmId: "pea" });
    });
    expect(screen.queryByRole("dialog", { name: "All rhythms" })).toBeNull();
  });

  it("MX-31 closes the all-rhythms dialog on a click outside, with Close and with Escape", async () => {
    await openPatient();
    const quick = await openRhythms();
    fireEvent.click(within(quick).getByRole("button", { name: "All rhythms…" }));
    const dialog = await screen.findByRole("dialog", { name: "All rhythms" });
    const scrim = dialog.parentElement;
    expect(scrim).not.toBeNull();
    if (scrim !== null) {
      fireEvent.pointerDown(scrim);
      fireEvent.click(scrim);
    }
    expect(screen.queryByRole("dialog", { name: "All rhythms" })).toBeNull();

    fireEvent.click(within(quick).getByRole("button", { name: "All rhythms…" }));
    fireEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Close" }),
    );
    expect(screen.queryByRole("dialog", { name: "All rhythms" })).toBeNull();

    fireEvent.click(within(quick).getByRole("button", { name: "All rhythms…" }));
    await screen.findByRole("dialog", { name: "All rhythms" });
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "All rhythms" })).toBeNull();
  });

  it("MX-31 sets the all-rhythms dialog in the adaptive presentation: three columns of tiles from 700 px of the overlay", () => {
    expect(nthRule(ALL_RHYTHMS_CSS, ".tiles", 1).get("grid-template-columns")).toBe(
      "repeat(3, minmax(0, 1fr))",
    );
    expect(nthRule(ALL_RHYTHMS_CSS, "dialog.dialog", 0).get("max-width")).toBe("54rem");
  });

  it("MX-32 starts with Advanced collapsed and puts the next shock, the ischemia and the Pacing row in it in this order", async () => {
    await openPatient();
    const toggle = rhythmAdvanced();
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("combobox", { name: "Outcome of the next shock" })).toBeNull();

    const region = openAdvanced();

    const next = within(region).getByRole("region", { name: "After the next shock" });
    const ischemia = within(region).getByRole("region", { name: "Myocardial ischemia" });
    const row = within(region).getByRole("button", { name: /^Pacing · threshold 70 mA/u });
    const follows = (earlier: Element, later: Element): boolean =>
      (earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    expect(follows(next, ischemia)).toBe(true);
    expect(follows(ischemia, row)).toBe(true);
    expect(within(next).getByRole("combobox", { name: "Outcome of the next shock" })).toBeTruthy();
    expect(within(ischemia).getByRole("combobox", { name: "Pattern" })).toBeTruthy();
  });

  it("MX-32 CR-15 has no card around the next shock and the ischemia, only a bold title and the controls", async () => {
    await openPatient();
    const region = openAdvanced();

    for (const name of ["After the next shock", "Myocardial ischemia"]) {
      const block = within(region).getByRole("region", { name });
      expect(within(block).getAllByText(name)).toHaveLength(1);
      expect(block.querySelector("[data-variant]")).toBeNull();
      expect(within(block).getByRole("heading", { level: 3, name })).toBeTruthy();
    }
  });

  it("SO-08 MX-32 arms a rhythm from the select, shows the server's armed outcome and returns to no change", async () => {
    const { socket } = await openPatient();
    openAdvanced();
    const select = await screen.findByRole("combobox", { name: "Outcome of the next shock" });

    fireEvent.change(select, { target: { value: "rhythm:sinus" } });

    await vi.waitFor(() => {
      expect(commandPayloads(socket)).toContainEqual({
        type: "setNextShockOutcome",
        outcome: { kind: "rhythm", rhythmId: "sinus", rateBpm: 80 },
      });
    });
    socket.receive("shock:state", { nextOutcome: { kind: "rhythm", rhythmId: "sinus" } });
    expect(
      await screen.findByText("→ Sinus rhythm 80/min (applies to one shock only)"),
    ).toBeTruthy();
    expect(selectElement(select).value).toBe("rhythm:sinus");

    socket.receive("shock:state", { nextOutcome: null });
    await vi.waitFor(() => {
      expect(screen.queryByText(/applies to one shock only/u)).toBeNull();
    });
    expect(selectElement(select).value).toBe("none");
  });

  it("SO-08 MX-32 sends null for Cancel and offers presets without worsening and improving", async () => {
    const { socket } = await openPatient();
    openAdvanced();
    const select = await screen.findByRole("combobox", { name: "Outcome of the next shock" });
    socket.receive("shock:state", { nextOutcome: { kind: "preset", presetId: "vf" } });

    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));

    await vi.waitFor(() => {
      expect(commandPayloads(socket)).toContainEqual({
        type: "setNextShockOutcome",
        outcome: null,
      });
    });
    const labels = [...selectElement(select).options].map((option) => option.textContent);
    expect(labels).toContain("Ventricular fibrillation");
    expect(labels.some((label) => /worsen|improv/iu.test(label))).toBe(false);
  });

  it("announces a refused patient command", async () => {
    const base = createTestServices({ devices: deviceRegistry });
    base.services.localStore.setItem("openresus.locale", "en");
    const sockets: AutoConnectSocket[] = [];
    const services: AppServices = {
      ...base.services,
      httpGet: httpGetFor(DEFAULT_CATALOGUES),
      createSocket: () => {
        const socket = new AutoConnectSocket();
        socket.respondTo("session:join", () => instructorAck());
        socket.respondTo("instructor:command", () => ({
          ok: false,
          error: "unavailable",
        }));
        sockets.push(socket);
        return socket;
      },
    };
    visit(`/control/${TEST_SESSION_ID}#t=${TOKEN}`);
    render(() => <App services={services} />);
    await vi.waitFor(() => {
      expect(sockets[0]).toBeDefined();
    });
    const socket = sockets[0];
    if (socket === undefined) {
      throw new Error("The panel did not open a socket");
    }
    socket.receive("session:state", runState());
    fireEvent.click(await screen.findByRole("button", { name: /^Change( rhythm)?(?!\w)/u }));
    fireEvent.click(
      await screen.findByRole(
        "button",
        { name: /Ventricular fibrillation \(coarse\)/u },
        {
          timeout: 5_000,
        },
      ),
    );
    expect(await screen.findByText("The training refused the change.")).toBeTruthy();
  });
});

function selectElement(node: HTMLElement): HTMLSelectElement {
  if (!(node instanceof HTMLSelectElement)) {
    throw new Error("expected a select");
  }
  return node;
}

function objectOf(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("expected an object");
  }
  return Object.fromEntries(Object.entries(value));
}

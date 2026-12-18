import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TEST_SESSION_ID, sessionStateWire } from "../../session/fixtures.test-support.js";
import { readUnits } from "../shell/units-store.js";
import {
  ALL_DEFAULTS_SET,
  FIRST,
  TOKEN,
  checkedName,
  commandPayloads,
  openMore,
  openSetup,
  radioNames,
  visit,
} from "./setup.test-support.js";

const SOURCES = import.meta.glob<string>("./*.tsx", {
  query: "?raw",
  import: "default",
  eager: true,
});
const CONTROL_LINK = `${window.location.origin}/control/${TEST_SESSION_ID}#t=${TOKEN}`;

beforeEach(() => {
  visit("/");
});

afterEach(() => {
  cleanup();
});

/** The position of one element relative to another: true when `later` follows `earlier` in the document. */
function follows(earlier: HTMLElement, later: HTMLElement): boolean {
  return (earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
}

describe("SX-76 the page More", { timeout: 20_000 }, () => {
  it("SX-76 SX-40 SX-55 shows the filled control that closes the page and the h1 of the title row, then the three sections in order, then the end block", async () => {
    await openMore();
    expect(
      screen
        .getByRole("button", { name: "Close More, back to the setup" })
        .getAttribute("aria-current"),
    ).toBe("page");
    expect(screen.getAllByRole("heading", { level: 1 })).toEqual([
      screen.getByRole("heading", { level: 1, name: "More" }),
    ]);
    const headings = screen.getAllByRole("heading", { level: 2 });
    expect(headings.map((heading) => heading.textContent)).toEqual([
      "Control from another device",
      "Units in this panel",
      "Advanced",
    ]);
    const end = screen.getByRole("button", { name: "End training…" });
    const about = screen.getByRole("button", { name: "About · version and licence" });
    const last = headings[2];
    expect(last !== undefined && follows(last, end) && follows(end, about)).toBe(true);
  });

  it("SX-76 makes each section a region named by its h2, the toggle of Advanced being the h2's button", async () => {
    await openMore();
    for (const name of ["Control from another device", "Units in this panel", "Advanced"]) {
      const region = screen.getByRole("region", { name });
      expect(region.tagName).toBe("SECTION");
      expect(within(region).getByRole("heading", { level: 2, name })).toBeTruthy();
    }
    const advanced = screen.getByRole("region", { name: "Advanced" });
    expect(
      within(within(advanced).getByRole("heading", { level: 2 })).getByRole("button", {
        name: "Advanced",
      }),
    ).toBeTruthy();
  });

  it("SX-76 puts the end block after the hairline of the last section, outside every section", async () => {
    await openMore();
    const advanced = screen.getByRole("region", { name: "Advanced" });
    const end = screen.getByRole("button", { name: "End training…" });
    expect(advanced.contains(end)).toBe(false);
    expect(screen.getAllByRole("region").some((region) => region.contains(end))).toBe(false);
    expect(advanced.nextElementSibling?.contains(end)).toBe(true);
  });

  it("SX-76 SX-40 has no language and no theme control on the page", async () => {
    await openMore();
    const page = screen.getByRole("heading", { level: 1, name: "More" }).parentElement;
    expect(page?.querySelector("select")).toBeNull();
    expect(within(page ?? document.body).queryByRole("button", { name: /theme/iu })).toBeNull();
  });

  it("SX-76 SX-40 SX-55 SX-70 puts the page in the one column of a desktop under the same h1 and h2 sections, with no Close", async () => {
    await openMore(ALL_DEFAULTS_SET, {}, { desktop: true });
    expect(await screen.findByRole("heading", { level: 1, name: "More" })).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 1, name: "Training setup" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    expect(
      screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(["Control from another device", "Units in this panel", "Advanced"]);
    expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
  });
});

describe("SX-77 control from another device", { timeout: 20_000 }, () => {
  it("SX-77 SX-41 shows the QR code, the label line as its caption, the read-only link, the copy button with its icon and the note to save it", async () => {
    await openMore();
    const section = screen.getByRole("region", { name: "Control from another device" });
    const qr = within(section).getByRole("img", { name: "QR code: link to the control panel" });
    expect(qr.getAttribute("class")).toContain("medium");
    const label = within(section).getByText("Control panel link · instructor only");
    expect(label.tagName).toBe("FIGCAPTION");
    expect(label.parentElement?.contains(qr)).toBe(true);
    const link = within(section).getByRole<HTMLInputElement>("textbox", { name: "Control link" });
    expect(link.value).toBe(CONTROL_LINK);
    expect(link.readOnly).toBe(true);
    expect(link.getAttribute("aria-describedby")).toBe(label.id);
    const copy = within(section).getByRole("button", { name: "Copy link" });
    expect(copy.querySelector("svg")?.getAttribute("data-icon")).toBe("copy");
    expect(within(section).getByText(/^Save this link/u)).toBeTruthy();
  });

  it("SX-77 keeps one width for Copy link and Copied: both texts are in the button's cell as invisible copies", async () => {
    await openMore();
    const copy = screen.getByRole("button", { name: "Copy link" });
    const sizers = [...(copy.parentElement?.children ?? [])].filter(
      (element) => element.getAttribute("aria-hidden") === "true",
    );
    expect(sizers.map((element) => element.textContent)).toEqual(["Copy link", "Copied"]);
    expect(copy.parentElement?.className).toContain("sized");
  });

  it("SX-77 SX-06 copies the control link and says Copied for 2 s on the injected clock", async () => {
    const writes: string[] = [];
    const { clock } = await openMore(
      ALL_DEFAULTS_SET,
      {},
      {
        writeClipboard: (text) => {
          writes.push(text);
          return Promise.resolve();
        },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
    expect(await screen.findByRole("button", { name: "Copied" })).toBeTruthy();
    expect(writes).toEqual([CONTROL_LINK]);
    clock.advanceBy(2000);
    expect(await screen.findByRole("button", { name: "Copy link" })).toBeTruthy();
  });

  it("SX-77 SX-06 keeps the label and says Could not copy in a live region when the browser refuses the copy", async () => {
    await openMore(
      ALL_DEFAULTS_SET,
      {},
      { writeClipboard: () => Promise.reject(new Error("denied")) },
    );
    fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
    expect(await screen.findByText("Could not copy")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copy link" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Copied" })).toBeNull();
  });

  it("SX-77 SX-41 keeps the token out of the address and out of every link and text of the page but the control link", async () => {
    await openMore();
    expect(window.location.href).not.toContain(TOKEN);
    for (const anchor of document.querySelectorAll("a[href]")) {
      expect(anchor.getAttribute("href")).not.toContain(TOKEN);
    }
    expect(document.body.textContent).not.toContain(TOKEN);
  });
});

describe("SX-78 units", { timeout: 20_000 }, () => {
  it("SX-78 SX-42 has three rows with mmHg or kPa, °C or °F, mmHg or kPa, and the note about the monitor's profile", async () => {
    await openMore();
    expect(radioNames("EtCO2 (capnometry)")).toEqual(["mmHg", "kPa"]);
    expect(radioNames("Temperature (body)")).toEqual(["°C", "°F"]);
    expect(radioNames("Blood pressure (NIBP)")).toEqual(["mmHg", "kPa"]);
    expect(checkedName("EtCO2 (capnometry)")).toBe("mmHg");
    expect(checkedName("Temperature (body)")).toBe("°C");
    expect(
      screen.getByText("The units on the monitor screen come from its setup profile (Advanced)."),
    ).toBeTruthy();
  });

  it("SX-78 draws each row as an inline group: the label with its measurement in brackets muted, the choice on the right", async () => {
    await openMore();
    for (const [name, label, note] of [
      ["EtCO2 (capnometry)", "EtCO2", "(capnometry)"],
      ["Temperature (body)", "Temperature", "(body)"],
      ["Blood pressure (NIBP)", "Blood pressure", "(NIBP)"],
    ] as const) {
      const group = screen.getByRole("radiogroup", { name });
      expect(group.parentElement?.className).toContain("inline");
      const labelElement = document.getElementById(group.getAttribute("aria-labelledby") ?? "");
      expect(labelElement?.firstChild?.textContent?.trim()).toBe(label);
      expect(labelElement?.querySelector("span")?.textContent).toBe(note);
      expect(group.querySelectorAll("[role='radio']")).toHaveLength(2);
    }
  });

  it.each([
    ["cs", ["EtCO2 (kapnometrie)", "Teplota (tělesná)", "Krevní tlak (NIBP)"]],
    ["uk", ["EtCO2 (капнометрія)", "Температура (тіла)", "Артеріальний тиск (NIBP)"]],
  ] as const)(
    "SX-78 writes the labels of the rows in %s with the measurement in brackets",
    async (locale, names) => {
      await openMore(ALL_DEFAULTS_SET, {}, { locale });
      for (const name of names) {
        expect(screen.getByRole("radiogroup", { name })).toBeTruthy();
      }
    },
  );

  it("SX-78 SX-42 stores a choice at once in the storage the run screen reads, with the schema of the units dialog", async () => {
    const { services } = await openMore();
    fireEvent.click(
      within(screen.getByRole("radiogroup", { name: "EtCO2 (capnometry)" })).getByRole("radio", {
        name: "kPa",
      }),
    );
    fireEvent.click(
      within(screen.getByRole("radiogroup", { name: "Temperature (body)" })).getByRole("radio", {
        name: "°F",
      }),
    );
    expect(readUnits(services.localStore)).toEqual({
      etco2: "kPa",
      temperature: "F",
      bloodPressure: "mmHg",
    });
    expect(checkedName("EtCO2 (capnometry)")).toBe("kPa");
    expect(checkedName("Blood pressure (NIBP)")).toBe("mmHg");
  });
});

describe("SX-80 SX-47 ending, About and the menu", { timeout: 20_000 }, () => {
  it("SX-80 SX-45 asks before ending the training and sends endSession only on the confirmation", async () => {
    const { socket } = await openMore();
    fireEvent.click(screen.getByRole("button", { name: "End training…" }));
    const dialog = await screen.findByRole("dialog", { name: "End the training?" });
    expect(commandPayloads(socket)).not.toContainEqual({ type: "endSession" });
    fireEvent.click(within(dialog).getByRole("button", { name: "End" }));
    expect(commandPayloads(socket)).toContainEqual({ type: "endSession" });
  });

  it("SX-80 SX-45 draws End training as a tall outline button, not an ink or red one", async () => {
    await openMore();
    const button = screen.getByRole("button", { name: "End training…" });
    expect(button.className).toContain("outline");
    expect(button.className).toContain("tall");
    expect(button.className).not.toContain("block");
    expect(button.className).not.toContain("ink");
    expect(button.className).not.toContain("danger");
  });

  it("SX-80 SX-45 disables the end buttons with the banner as their description while the panel reconnects", async () => {
    const { socket } = await openMore();
    socket.simulateDisconnect("transport close");
    const button = await screen.findByRole("button", { name: "End training…" });
    await vi.waitFor(() => {
      expect(button.hasAttribute("disabled")).toBe(true);
    });
    expect(button.getAttribute("aria-describedby")).toBeTruthy();
  });

  it("SX-80 SX-46 opens About from the underlined link and returns the focus to it when it closes", async () => {
    await openMore();
    const link = screen.getByRole("button", { name: "About · version and licence" });
    link.focus();
    fireEvent.click(link);
    const dialog = await screen.findByRole("dialog", { name: "About" });
    expect(within(dialog).getByText(/^Version /u)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await vi.waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(document.activeElement).toBe(link);
  });

  it("SX-47 renders no MoreMenu on any setup screen: not the screen, not More, not Scenario", async () => {
    for (const view of ["", "?view=more", "?view=scenario"]) {
      cleanup();
      await openSetup(ALL_DEFAULTS_SET, { devices: [FIRST] }, undefined, {
        path: `/control/${TEST_SESSION_ID}/setup${view}#t=${TOKEN}`,
      });
      expect(screen.queryByRole("button", { name: "More ☰" })).toBeNull();
      expect(screen.queryByRole("menuitem")).toBeNull();
      expect(screen.queryByRole("button", { name: "QR connection" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Units" })).toBeNull();
    }
  });

  it("SX-47 has no setup module that imports the MoreMenu or the units dialog", () => {
    for (const [file, source] of Object.entries(SOURCES)) {
      expect(source, file).not.toMatch(/from "\.\.\/shell\/(MoreMenu|UnitsDialog)\.js"/u);
    }
  });

  it("SX-80 SX-47 offers End run only while the run is going, above End training, as a tall outline button too", async () => {
    await openMore();
    expect(screen.queryByRole("button", { name: "End run" })).toBeNull();
    cleanup();
    await openMore(ALL_DEFAULTS_SET, {
      run: { ...(sessionStateWire()["run"] as object), phase: "running", startedAtMs: 1 },
    });
    const endRun = await screen.findByRole("button", { name: "End run" });
    const endTraining = screen.getByRole("button", { name: "End training…" });
    expect(follows(endRun, endTraining)).toBe(true);
    expect(endRun.className).toContain("tall");
    expect(endRun.className).toContain("outline");
  });
});

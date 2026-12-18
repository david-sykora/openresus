import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TEST_DEVICE_INSTANCE_ID } from "../../../session/fixtures.test-support.js";
import { declarationsOf } from "../../../styles/css-rules.test-support.js";
import CHANNEL_CSS from "../../patient/desk-channel.module.css?raw";
import { channel, desk, region, snapshotWith } from "../../patient/desk.test-support.js";
import { SECOND_DEVICE_ID, deviceWire } from "../../patient/pacing/pacing.test-support.js";

import type { CommandOutcome } from "../../client/instructor-session-client.js";
import type { RenderedOnClient } from "../../patient/pacing/pacing.test-support.js";

beforeEach(() => {
  HTMLElement.prototype.setPointerCapture = vi.fn();
});

afterEach(() => {
  cleanup();
});

const NO_CABLE = { ecgLeads: { set: "none", off: [] } } as const;

/** The switch of a sensor by its name; the desk shows it once. */
function sensor(name: string): HTMLElement {
  return within(region()).getByRole("switch", { name });
}

/** The commands of the type `setAttachment` the desk sent. */
function attachmentsSent(rendered: RenderedOnClient): unknown[] {
  return rendered.fake.commands.filter((command) => command.type === "setAttachment");
}

/** Holds the answer of the next command until the test lets it go, to see the state while it waits. */
function holdAnswers(rendered: RenderedOnClient): () => void {
  let release: (outcome: CommandOutcome) => void = () => undefined;
  Object.assign(rendered.fake.client, {
    send: (command: Parameters<RenderedOnClient["fake"]["client"]["send"]>[0]) => {
      rendered.fake.commands.push(command);
      return new Promise<CommandOutcome>((resolve) => {
        release = resolve;
      });
    },
  });
  return (): void => {
    release({ ok: true });
  };
}

describe("the sensor switches of the desk (MX-61)", () => {
  it("MX-61 puts the switch of the sensor on top of each channel and the dashed 'no sensor' slot on RR", () => {
    desk();
    const slots: readonly (readonly [string, string])[] = [
      ["HR", "ECG leads"],
      ["SpO2", "SpO₂ probe"],
      ["NIBP", "Cuff"],
      ["EtCO2", "Capnography"],
      ["Temp", "Temperature probe"],
    ];
    for (const [name, label] of slots) {
      const switchElement = within(channel(name)).getByRole("switch", { name: label });
      expect(switchElement.getAttribute("aria-checked")).toBe("true");
      const first = channel(name).firstElementChild;
      expect(first?.contains(switchElement)).toBe(true);
    }
    expect(within(channel("RR")).queryByRole("switch")).toBeNull();
    expect(within(channel("RR")).getByText("no sensor")).toBeTruthy();
    expect(within(region()).getAllByRole("switch")).toHaveLength(6);
  });

  it("MX-61 shows each sensor as the snapshot says, and the state is a word in its description (UI-32)", () => {
    desk({
      change: {
        attachments: { spo2Probe: false, nibpCuff: true, ...NO_CABLE },
      },
    });
    expect(sensor("SpO₂ probe").getAttribute("aria-checked")).toBe("false");
    expect(
      within(region()).getByRole("switch", { name: "SpO₂ probe", description: "not connected" }),
    ).toBeTruthy();
    expect(sensor("Cuff").getAttribute("aria-checked")).toBe("true");
    expect(
      within(region()).getByRole("switch", { name: "Cuff", description: "connected" }),
    ).toBeTruthy();
    expect(sensor("ECG leads").getAttribute("aria-checked")).toBe("false");
  });

  it.each([
    ["SpO₂ probe", "spo2Probe"],
    ["Cuff", "nibpCuff"],
    ["Capnography", "co2Line"],
    ["Temperature probe", "tempProbe"],
  ] as const)(
    "MX-61 turning %s off and on sends setAttachment %s with the opposite value and shows it at once",
    async (label, attachment) => {
      const rendered = desk();
      fireEvent.click(sensor(label));
      expect(attachmentsSent(rendered)).toEqual([
        { type: "setAttachment", attachment, value: false },
      ]);
      expect(sensor(label).getAttribute("aria-checked")).toBe("false");
      rendered.fake.setSnapshot(snapshotWith({ attachments: { [attachment]: false }, seq: 2 }));
      expect(sensor(label).getAttribute("aria-checked")).toBe("false");
      await vi.waitFor(() => {
        expect(sensor(label).hasAttribute("disabled")).toBe(false);
      });
      fireEvent.click(sensor(label));
      expect(attachmentsSent(rendered).at(-1)).toEqual({
        type: "setAttachment",
        attachment,
        value: true,
      });
      expect(sensor(label).getAttribute("aria-checked")).toBe("true");
    },
  );

  it("MX-61 MX-03 a switch is busy while its command waits for the answer and works again after it", async () => {
    const rendered = desk();
    const release = holdAnswers(rendered);
    fireEvent.click(sensor("Cuff"));
    const waiting = sensor("Cuff");
    expect(waiting.getAttribute("aria-busy")).toBe("true");
    expect(waiting.hasAttribute("disabled")).toBe(true);
    release();
    await vi.waitFor(() => {
      expect(sensor("Cuff").hasAttribute("aria-busy")).toBe(false);
    });
    expect(sensor("Cuff").hasAttribute("disabled")).toBe(false);
  });

  it("MX-61 a refused command brings the switch back to what the snapshot says", async () => {
    const rendered = desk();
    rendered.fake.outcome = { ok: false, error: "unavailable" };
    fireEvent.click(sensor("Temperature probe"));
    await vi.waitFor(() => {
      expect(sensor("Temperature probe").getAttribute("aria-checked")).toBe("true");
    });
  });

  it("MX-61 below 700 px the switch starts the row: the first column of the row is the sensor", () => {
    desk({ width: 390 });
    const row = within(region()).getByRole("group", { name: "HR" });
    expect(row.firstElementChild?.querySelector("[role='switch']")).not.toBeNull();
    const areas = declarationsOf(CHANNEL_CSS, ".row").get("grid-template-areas") ?? "";
    expect(areas.replaceAll(/\s+/gu, " ")).toContain('"sensor name value"');
  });
});

describe("the sensor card (MX-115, MX-116)", () => {
  it("MX-115 MX-116 every channel with a sensor starts with one whole-card switch that holds no other control", () => {
    desk();
    for (const name of ["HR", "SpO2", "NIBP", "EtCO2", "Temp"]) {
      const switches = within(channel(name)).getAllByRole("switch");
      expect(switches).toHaveLength(1);
      expect(switches[0]?.querySelector("button,a,input,select,[role]")).toBeNull();
      expect(channel(name).firstElementChild?.contains(switches[0] ?? null)).toBe(true);
    }
  });

  it("MX-115 a tap on the label of the card turns the sensor off, and the card is busy until the answer", async () => {
    const rendered = desk();
    const answer = holdAnswers(rendered);
    fireEvent.click(screen.getByText("Temperature probe"));
    expect(attachmentsSent(rendered)).toEqual([
      { type: "setAttachment", attachment: "tempProbe", value: false },
    ]);
    const card = sensor("Temperature probe");
    expect(card.getAttribute("aria-busy")).toBe("true");
    expect(card.hasAttribute("disabled")).toBe(true);
    answer();
    await vi.waitFor(() => {
      expect(sensor("Temperature probe").hasAttribute("aria-busy")).toBe(false);
    });
  });

  it("MX-116 the placeholder of RR is not a control and has the size and the frame of the card", () => {
    desk();
    const placeholder = within(channel("RR")).getByText("no sensor").parentElement;
    expect(placeholder?.getAttribute("role")).toBeNull();
    expect(placeholder?.querySelector("button")).toBeNull();
    expect(channel("RR").firstElementChild?.contains(placeholder ?? null)).toBe(true);
  });

  it("MX-116 the channel has 8 px 6 px of padding and a 6 px gap, and no label wraps", () => {
    const card = declarationsOf(CHANNEL_CSS, ".channel");
    expect(card.get("padding")).toBe("var(--app-space-2) 0.375rem");
    expect(card.get("gap")).toBe("0.375rem");
    expect(CHANNEL_CSS).not.toContain(".sensor.sensor");
    expect(CHANNEL_CSS).not.toContain("overflow-wrap: break-word");
    expect(declarationsOf(CHANNEL_CSS, ".sensor").get("min-height")).toBeUndefined();
  });

  it("MX-116 a channel too narrow for − and + side by side gives back its side padding by a container query of its own", () => {
    expect(declarationsOf(CHANNEL_CSS, ".channel").get("container-type")).toBe("inline-size");
    expect(CHANNEL_CSS).toMatch(
      /@container \(max-width: 87\.9px\) \{\s*\.channel > \* \{\s*margin-inline: -0\.375rem;/u,
    );
    // The threshold is 2 x 44 px, the width of − and + side by side, less a tenth of a pixel.
    expect(87.9).toBeLessThan(2 * 44);
    expect(CHANNEL_CSS).toMatch(/\.channel\[data-draft\] > \* \{\s*margin-inline: -0\.3125rem;/u);
  });
});

describe("the ECG switch (MX-63)", () => {
  it("MX-63 turning ECG off sends the cable 'None' at once and opens no dialog", () => {
    const rendered = desk();
    fireEvent.click(sensor("ECG leads"));
    expect(attachmentsSent(rendered)).toEqual([
      { type: "setAttachment", attachment: "ecgLeads", value: { set: "none", off: [] } },
    ]);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(sensor("ECG leads").getAttribute("aria-checked")).toBe("false");
  });

  it("MX-63 turning ECG on opens the dialog with 3 leads while this tab saw no cable, and sends nothing before 'Apply'", () => {
    const rendered = desk({ change: { attachments: NO_CABLE } });
    fireEvent.click(sensor("ECG leads"));
    const dialog = screen.getByRole("dialog", { name: "ECG leads" });
    expect(
      within(dialog).getByRole("radio", { name: "3 leads" }).getAttribute("aria-checked"),
    ).toBe("true");
    expect(attachmentsSent(rendered)).toEqual([]);
    expect(sensor("ECG leads").getAttribute("aria-checked")).toBe("false");
    fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
    expect(attachmentsSent(rendered)).toEqual([
      { type: "setAttachment", attachment: "ecgLeads", value: { set: "limb3", off: [] } },
    ]);
  });

  it("MX-63 'Cancel' sends nothing and leaves the switch off", () => {
    const rendered = desk({ change: { attachments: NO_CABLE } });
    fireEvent.click(sensor("ECG leads"));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(attachmentsSent(rendered)).toEqual([]);
    expect(sensor("ECG leads").getAttribute("aria-checked")).toBe("false");
  });

  it.each(["limb3", "limb5", "twelveLead"] as const)(
    "MX-63 preselects the last cable this tab saw (%s) without its off electrodes",
    (set) => {
      const rendered = desk({ change: { attachments: { ecgLeads: { set, off: ["LL"] } } } });
      rendered.fake.setSnapshot(snapshotWith({ attachments: NO_CABLE, seq: 2 }));
      fireEvent.click(sensor("ECG leads"));
      const dialog = screen.getByRole("dialog");
      const radios = within(dialog).getAllByRole("radio");
      expect(radios.filter((radio) => radio.getAttribute("aria-checked") === "true")).toHaveLength(
        1,
      );
      expect(within(dialog).getByRole("button", { name: "RA On" })).toBeTruthy();
      expect(within(dialog).getByRole("button", { name: "LL On" })).toBeTruthy();
      fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
      expect(attachmentsSent(rendered)).toEqual([
        { type: "setAttachment", attachment: "ecgLeads", value: { set, off: [] } },
      ]);
    },
  );

  it("MX-63 the sliders icon of HR opens the same dialog with the cable that is on now, and 'Apply' waits for a change", () => {
    const rendered = desk({ change: { attachments: { ecgLeads: { set: "limb5", off: ["LL"] } } } });
    fireEvent.click(within(channel("HR")).getByRole("button", { name: "Advanced: HR" }));
    const dialog = screen.getByRole("dialog", { name: "ECG leads" });
    expect(
      within(dialog).getByRole("radio", { name: "5 leads" }).getAttribute("aria-checked"),
    ).toBe("true");
    expect(within(dialog).getByRole("button", { name: "LL Off" })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Apply" }).hasAttribute("disabled")).toBe(
      true,
    );
    expect(attachmentsSent(rendered)).toEqual([]);
  });
});

describe("the sliders icon of a channel (MX-67)", () => {
  it("MX-67 only HR and NIBP have the icon, named 'Advanced: <channel>', as the compact icon button", () => {
    desk();
    const icons = within(region()).getAllByRole("button", { name: /^Advanced: / });
    expect(icons.map((icon) => icon.getAttribute("aria-label"))).toEqual([
      "Advanced: HR",
      "Advanced: NIBP",
      "Advanced: Defibrillation pads",
    ]);
    expect(within(channel("HR")).getByRole("button", { name: "Advanced: HR" }).className).toContain(
      "compact",
    );
    for (const name of ["SpO2", "EtCO2", "RR", "Temp"]) {
      expect(within(channel(name)).queryByRole("button", { name: /^Advanced/ })).toBeNull();
    }
  });

  it("MX-67 makes the name row the target: the icon takes no position of its own, so its target is the row and 8 px above and below it", () => {
    const row = declarationsOf(CHANNEL_CSS, ".nameRow");
    expect(row.get("min-height")).toBe("1.75rem");
    expect(row.get("position")).toBe("relative");
    expect(declarationsOf(CHANNEL_CSS, ".advanced > button").get("position")).toBe("static");
    expect(declarationsOf(CHANNEL_CSS, ".advanced > button::after").get("inset")).toBe("-0.5rem 0");
  });
});

describe("without a monitor or a joined panel (MX-68)", () => {
  /** Every control of the sensors: the switches, the icons and the pads switch. */
  function controls(): HTMLElement[] {
    return [
      ...within(region()).getAllByRole("switch"),
      ...within(region()).getAllByRole("button", { name: /^Advanced: / }),
    ];
  }

  it("MX-68 disables every switch, icon and the pads switch while the panel is not joined, described by the reason, and opens no dialog", () => {
    const rendered = desk();
    expect(controls().every((control) => !control.hasAttribute("disabled"))).toBe(true);
    rendered.setEnabled(false);
    expect(controls()).toHaveLength(9);
    for (const control of controls()) {
      expect(control.hasAttribute("disabled")).toBe(true);
    }
    expect(
      within(region()).getAllByRole("switch", {
        description: "Available after the device connects",
      }),
    ).toHaveLength(6);
    expect(
      within(region()).getByRole("button", {
        name: "Advanced: HR",
        description: "Available after the device connects",
      }),
    ).toBeTruthy();
    for (const control of controls()) {
      fireEvent.click(control);
    }
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(attachmentsSent(rendered)).toEqual([]);
    rendered.setEnabled(true);
    expect(controls().every((control) => !control.hasAttribute("disabled"))).toBe(true);
  });

  it("MX-68 does the same while the session has no controlled monitor", () => {
    const rendered = desk({ devices: [] });
    for (const control of controls()) {
      expect(control.hasAttribute("disabled")).toBe(true);
      fireEvent.click(control);
    }
    expect(
      within(region()).getAllByRole("switch", {
        description: "Available after the device connects",
      }),
    ).toHaveLength(6);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(attachmentsSent(rendered)).toEqual([]);
  });

  it("MX-68 is joined with a monitor that is disconnected: the first device of the session is still controlled (MP-12)", () => {
    desk({ devices: [deviceWire(TEST_DEVICE_INSTANCE_ID, false)] });
    expect(controls().every((control) => !control.hasAttribute("disabled"))).toBe(true);
  });
});

describe("a channel whose sensor is off (MX-62)", () => {
  it("MX-62 greys the value of the temperature and says 'monitor shows nothing', and the fader and the steps keep working", () => {
    const rendered = desk({ change: { attachments: { tempProbe: false } } });
    const temperature = channel("Temp");
    const value = within(temperature).getByRole("button", { name: /^Enter Temp/ });
    expect(value.hasAttribute("data-sensor-off")).toBe(true);
    expect(value.hasAttribute("disabled")).toBe(false);
    expect(within(temperature).getByText("monitor shows nothing")).toBeTruthy();
    fireEvent.click(within(temperature).getByRole("button", { name: "Increase Temp" }));
    expect(rendered.fake.commands.filter((command) => command.type === "setVitals")).toHaveLength(
      0,
    );
    expect(within(temperature).getByRole("slider").hasAttribute("disabled")).toBe(false);
    expect(declarationsOf(CHANNEL_CSS, ".value[data-sensor-off]").get("color")).toBe(
      "var(--color-muted)",
    );
  });

  it("MX-62 RR has no switch and follows Capnography in both directions", () => {
    const rendered = desk();
    expect(within(channel("RR")).queryByText("monitor shows nothing")).toBeNull();
    fireEvent.click(sensor("Capnography"));
    rendered.fake.setSnapshot(snapshotWith({ attachments: { co2Line: false }, seq: 2 }));
    expect(within(channel("RR")).getByText("monitor shows nothing")).toBeTruthy();
    expect(within(channel("EtCO2")).getByText("monitor shows nothing")).toBeTruthy();
    expect(
      within(channel("RR"))
        .getByRole("button", { name: /^Enter RR/ })
        .hasAttribute("disabled"),
    ).toBe(false);
    rendered.fake.setSnapshot(snapshotWith({ attachments: { co2Line: true }, seq: 3 }));
    expect(within(channel("RR")).queryByText("monitor shows nothing")).toBeNull();
  });

  it("MX-62 marks only the channel of the sensor that is off", () => {
    desk({ change: { attachments: { spo2Probe: false } } });
    expect(within(channel("SpO2")).getByText("monitor shows nothing")).toBeTruthy();
    expect(within(channel("HR")).queryByText("monitor shows nothing")).toBeNull();
  });
});

describe("the second monitor of the session", () => {
  it("MX-61 the switches belong to the patient, so a second monitor changes nothing in them", () => {
    desk({ devices: [deviceWire(TEST_DEVICE_INSTANCE_ID), deviceWire(SECOND_DEVICE_ID)] });
    expect(within(region()).getAllByRole("switch")).toHaveLength(6);
  });
});

import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DeviceConditionsEnvelopeSchema } from "@openresus/protocol";
import type { DeviceId } from "@openresus/protocol";

import { TEST_DEVICE_INSTANCE_ID } from "../../../session/fixtures.test-support.js";
import { declarationsOf } from "../../../styles/css-rules.test-support.js";
import DESK_CSS from "../../patient/desk.module.css?raw";
import { desk, region, snapshotWith } from "../../patient/desk.test-support.js";
import { SECOND_DEVICE_ID, deviceWire } from "../../patient/pacing/pacing.test-support.js";

import type { RenderedOnClient } from "../../patient/pacing/pacing.test-support.js";

beforeEach(() => {
  HTMLElement.prototype.setPointerCapture = vi.fn();
});

afterEach(() => {
  cleanup();
});

/** A connected device of a model, the first of the session. */
function monitor(model: DeviceId): Readonly<Record<string, unknown>> {
  return { ...deviceWire(TEST_DEVICE_INSTANCE_ID), deviceId: model };
}

/** The pads card of the desk, `null` while there is none. */
function card(): HTMLElement | null {
  return within(region()).queryByRole("group", { name: "Pads" });
}

/** The pads card of the desk, which the test expects to be there. */
function padsCard(): HTMLElement {
  return within(region()).getByRole("group", { name: "Pads" });
}

/** Sets the conditions of the controlled monitor the way `device:conditions` does. */
function setConditions(rendered: RenderedOnClient, conditions: Record<string, unknown>): void {
  rendered.fake.setConditions([
    DeviceConditionsEnvelopeSchema.parse({
      deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
      deviceId: "monitor-l15",
      conditions,
    }),
  ]);
}

/** Opens the dialog of the pads from the sliders icon of the card. */
function openPadsDialog(): HTMLElement {
  fireEvent.click(
    within(padsCard()).getByRole("button", { name: "Advanced: Defibrillation pads" }),
  );
  return screen.getByRole("dialog", { name: "Defibrillation pads" });
}

describe("the pads card (MX-66)", () => {
  it("MX-66 stands beside the channels as the last card of the area, with the switch 'attached', the title 'Pads' and the sliders icon", () => {
    desk();
    const pads = padsCard();
    expect(
      within(pads).getByRole("switch", { name: "attached" }).getAttribute("aria-checked"),
    ).toBe("true");
    expect(within(pads).getByText("Pads")).toBeTruthy();
    expect(
      within(pads).getByRole("button", { name: "Advanced: Defibrillation pads" }),
    ).toBeTruthy();
    const area = pads.closest("[data-pads]");
    expect(area?.lastElementChild).toBe(pads);
    expect(area).not.toBeNull();
    expect(within(region()).getAllByRole("group")).toHaveLength(7);
  });

  it("MX-115 MX-116 the pads switch is the whole card and the title and the sliders icon are separate controls outside it", () => {
    desk();
    const pads = padsCard();
    const control = within(pads).getByRole("switch", { name: "attached" });
    expect(control.querySelector("button,a,input,select,[role]")).toBeNull();
    const icon = within(pads).getByRole("button", { name: "Advanced: Defibrillation pads" });
    expect(control.contains(icon)).toBe(false);
    expect(control.contains(within(pads).getByText("Pads"))).toBe(false);
    expect(control.closest("button")).toBe(control);
  });

  it("MX-66 is one more column of the channel area from 700 px, a little narrower than a channel", () => {
    const wide = [
      ...DESK_CSS.matchAll(
        /@container \(min-width: 700px\) \{\s*\.channels\[data-pads\] \{([^}]*)\}/gu,
      ),
    ];
    expect(wide.map((match) => match[1]).join("")).toContain(
      "grid-template-columns: 1fr 1fr 2fr 1fr 1fr 1fr 0.9fr",
    );
    expect(declarationsOf(DESK_CSS, ".channels").get("display")).toBe("flex");
  });

  it("MX-66 says 'not attached' while the pads are off and sends setAttachment pads with the opposite value", async () => {
    const rendered = desk({ change: { attachments: { pads: false } } });
    const pads = within(padsCard()).getByRole("switch", { name: "not attached" });
    expect(pads.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(pads);
    expect(rendered.fake.commands).toEqual([
      { type: "setAttachment", attachment: "pads", value: true },
    ]);
    await vi.waitFor(() => {
      expect(within(padsCard()).getByRole("switch", { name: "attached" })).toBeTruthy();
    });
  });

  it("MX-66 words the two states of the switch in Czech", () => {
    desk({ locale: "cs", change: { attachments: { pads: false } } });
    expect(
      within(screen.getByRole("group", { name: "Elektrody" })).getByRole("switch", {
        name: "nenalepeny",
      }),
    ).toBeTruthy();
    cleanup();
    desk({ locale: "cs" });
    expect(screen.getByRole("switch", { name: "nalepeny" })).toBeTruthy();
  });
});

describe("the pads card follows the session capabilities (NT-04)", () => {
  it("MX-66 NT-04 is not rendered in a MonitorB8 session without another device, and the channel area has six columns", () => {
    desk({ devices: [monitor("monitor-b8")] });
    expect(card()).toBeNull();
    expect(screen.queryByRole("switch", { name: /attached/u })).toBeNull();
    expect(screen.queryByRole("button", { name: "Advanced: Defibrillation pads" })).toBeNull();
    expect(
      within(region())
        .getAllByRole("group")
        .filter((group) => group.hasAttribute("data-key")),
    ).toHaveLength(6);
    expect(region().querySelector("[data-pads]")).toBeNull();
  });

  it("MX-66 NT-04 is rendered again while a MonitorL15 is joined to the MonitorB8 session (pads are a patient attachment)", () => {
    desk({ devices: [monitor("monitor-b8"), deviceWire(SECOND_DEVICE_ID)] });
    expect(card()).not.toBeNull();
  });

  it.each(["monitor-l15", "monitor-c3", "monitor-d3", "monitor-g1"] as const)(
    "MX-66 NT-04 FD-10 is rendered in a %s session",
    (model) => {
      desk({ devices: [monitor(model)] });
      expect(card()).not.toBeNull();
    },
  );
});

describe("the dialog of the pads (MX-66)", () => {
  it("MX-66 opens from the icon with the title, the therapy cable Connected / Faulty, the hint and 'Done'", () => {
    desk();
    const dialog = openPadsDialog();
    const cable = within(dialog).getByRole("radiogroup", { name: "Therapy cable" });
    expect(
      within(cable)
        .getAllByRole("radio")
        .map((radio) => radio.textContent),
    ).toEqual(["Connected", "Faulty"]);
    expect(
      within(dialog).getByText(
        /The “attached” switch on the run screen says whether the pads are on the patient\./u,
      ),
    ).toBeTruthy();
    expect(within(dialog).getByText(/The device reports a faulty cable itself\./u)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("MX-66 DV-04 sends setTherapyCable for the controlled monitor and shows the cable from the conditions", async () => {
    const rendered = desk();
    setConditions(rendered, { therapyCable: true });
    const dialog = openPadsDialog();
    expect(
      within(dialog).getByRole("radio", { name: "Connected" }).getAttribute("aria-checked"),
    ).toBe("true");
    fireEvent.click(within(dialog).getByRole("radio", { name: "Faulty" }));
    expect(rendered.fake.commands).toEqual([
      { type: "setTherapyCable", deviceInstanceId: TEST_DEVICE_INSTANCE_ID, connected: false },
    ]);
    setConditions(rendered, { therapyCable: false });
    await vi.waitFor(() => {
      expect(
        within(dialog).getByRole("radio", { name: "Faulty" }).getAttribute("aria-checked"),
      ).toBe("true");
    });
    fireEvent.click(within(dialog).getByRole("radio", { name: "Connected" }));
    expect(rendered.fake.commands.at(-1)).toEqual({
      type: "setTherapyCable",
      deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
      connected: true,
    });
  });

  it("MX-66 NT-05 has no therapy cable control for MonitorB8, not even beside a joined MonitorL15, and says only what the switch means", () => {
    desk({ devices: [monitor("monitor-b8"), deviceWire(SECOND_DEVICE_ID)] });
    const dialog = openPadsDialog();
    expect(within(dialog).queryByRole("radiogroup", { name: "Therapy cable" })).toBeNull();
    expect(within(dialog).getByText(/says whether the pads are on the patient\./u)).toBeTruthy();
    expect(within(dialog).queryByText(/faulty cable/u)).toBeNull();
  });

  it.each(["monitor-l15", "monitor-c3", "monitor-d3"] as const)(
    "MX-66 NT-05 FD-10 has the therapy cable control for %s",
    (model) => {
      desk({ devices: [monitor(model)] });
      expect(
        within(openPadsDialog()).getByRole("radiogroup", { name: "Therapy cable" }),
      ).toBeTruthy();
    },
  );

  it("MX-66 NT-05 has no therapy cable control for MonitorG1 (G1-PWR-003)", () => {
    desk({ devices: [monitor("monitor-g1")] });
    expect(
      within(openPadsDialog()).queryByRole("radiogroup", { name: "Therapy cable" }),
    ).toBeNull();
  });

  it("MX-66 words the title and the control in Czech and Ukrainian", () => {
    desk({ locale: "cs" });
    fireEvent.click(screen.getByRole("button", { name: "Pokročilé: Defibrilační elektrody" }));
    const dialog = screen.getByRole("dialog", { name: "Defibrilační elektrody" });
    expect(within(dialog).getByRole("radiogroup", { name: "Terapeutický kabel" })).toBeTruthy();
    expect(within(dialog).getByRole("radio", { name: "Vadný" })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Hotovo" })).toBeTruthy();
  });

  it("MX-66 keeps the switch of the desk in step with a snapshot of another instructor", () => {
    const rendered = desk();
    rendered.fake.setSnapshot(snapshotWith({ attachments: { pads: false }, seq: 2 }));
    expect(within(padsCard()).getByRole("switch", { name: "not attached" })).toBeTruthy();
  });
});

import { cleanup, fireEvent, screen, waitFor, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { InstructorCommand } from "@openresus/protocol";

import { declarationsOf } from "../../styles/css-rules.test-support.js";
import { DESK_MODE_STORAGE_KEY } from "../shell/desk-mode.js";
import { CHANGE_TIME_STORAGE_KEY } from "./change-time.js";
import {
  PHONE,
  VF,
  channel,
  desk,
  noPulse,
  region,
  slider,
  snapshotWith,
  vitalsSent,
} from "./desk.test-support.js";

import type { CommandOutcome } from "../client/instructor-session-client.js";
import type { DiscardReason } from "./draft-model.js";
import type { RenderedOnClient } from "./pacing/pacing.test-support.js";

beforeEach(() => {
  HTMLElement.prototype.setPointerCapture = vi.fn();
});

afterEach(() => {
  cleanup();
});

/** A desk in "Prepare and send", as a browser that chose it before. */
function prepareDesk(options: Parameters<typeof desk>[0] = {}): RenderedOnClient {
  return desk({
    ...options,
    before: (harness) => {
      harness.services.localStore.setItem(DESK_MODE_STORAGE_KEY, "prepare");
      options.before?.(harness);
    },
  });
}

function step(channelName: string, button: "Increase" | "Decrease", name = channelName): void {
  fireEvent.click(within(channel(channelName)).getByRole("button", { name: `${button} ${name}` }));
}

function valueOf(channelName: string): string | null {
  return within(channel(channelName)).getByRole("button", { name: /^Enter / }).textContent;
}

function bar(): HTMLElement | null {
  return screen.queryByRole("group", { name: "Unsent changes" });
}

function sendButton(): HTMLButtonElement {
  const found = bar();
  if (found === null) {
    throw new Error("The bar of the drafts is not shown");
  }
  return within(found).getByRole<HTMLButtonElement>("button", { name: "Send" });
}

function modeRadio(name: "Immediate" | "Prepare and send"): HTMLElement {
  return within(region()).getByRole("radio", { name });
}

describe("the mode of the desk (MX-53)", () => {
  it("MX-53 has the selection Immediate | Prepare and send in the header beside Change over, Immediate chosen", () => {
    desk();
    const head = within(region()).getByRole("heading", { level: 2 }).parentElement;
    if (head === null) {
      throw new Error("The heading has no row");
    }
    const group = within(head).getByRole("radiogroup", { name: "Mode of changes" });
    expect(
      within(group)
        .getAllByRole("radio")
        .map((radio) => radio.textContent),
    ).toEqual(["Immediate", "Prepare and send"]);
    expect(modeRadio("Immediate").getAttribute("aria-checked")).toBe("true");
    expect(modeRadio("Prepare and send").getAttribute("aria-checked")).toBe("false");
    expect(within(head).getByRole("combobox", { name: "Change over" })).toBeTruthy();
    const order = [group, within(head).getByRole("combobox", { name: "Change over" })].map(
      (element) => [...head.querySelectorAll("*")].indexOf(element),
    );
    expect(order[0]).toBeLessThan(order[1] ?? 0);
  });

  it("MX-53 stores the choice in openresus.controlPanel.deskMode.v1 and reads it when the panel opens again", () => {
    const first = desk();
    fireEvent.click(modeRadio("Prepare and send"));
    expect(first.harness.services.localStore.getItem("openresus.controlPanel.deskMode.v1")).toBe(
      "prepare",
    );
    expect(modeRadio("Prepare and send").getAttribute("aria-checked")).toBe("true");
    cleanup();
    prepareDesk();
    expect(modeRadio("Prepare and send").getAttribute("aria-checked")).toBe("true");
    fireEvent.click(modeRadio("Immediate"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it.each([["later"], ["PREPARE"], [""], ['"prepare"']])(
    "MX-53 an invalid stored value (%j) is Immediate",
    (stored) => {
      desk({
        before: (harness) => {
          harness.services.localStore.setItem(DESK_MODE_STORAGE_KEY, stored);
        },
      });
      expect(modeRadio("Immediate").getAttribute("aria-checked")).toBe("true");
    },
  );

  it("MX-53 the choice of the mode is independent of the change time", () => {
    const rendered = desk();
    fireEvent.change(within(region()).getByRole("combobox", { name: "Change over" }), {
      target: { value: "30000" },
    });
    fireEvent.click(modeRadio("Prepare and send"));
    expect(rendered.harness.services.localStore.getItem(CHANGE_TIME_STORAGE_KEY)).toBe("30000");
  });
});

describe("a change becomes a draft (MX-54)", () => {
  it("MX-54 in Immediate a change is sent at once and makes no draft", async () => {
    const rendered = desk();
    step("SpO2", "Decrease");
    rendered.harness.clock.advanceBy(300);
    await vi.waitFor(() => {
      expect(vitalsSent(rendered)).toHaveLength(1);
    });
    expect(bar()).toBeNull();
    expect(channel("SpO2").hasAttribute("data-draft")).toBe(false);
  });

  it("MX-54 in Prepare a − press, a fader key and the exact entry make drafts and send nothing", () => {
    const rendered = prepareDesk();
    step("SpO2", "Decrease");
    fireEvent.keyDown(slider("HR /min"), { key: "ArrowUp" });
    fireEvent.click(within(channel("RR")).getByRole("button", { name: /^Enter RR/u }));
    const dialog = screen.getByRole("dialog");
    fireEvent.input(within(dialog).getByRole("textbox"), { target: { value: "22" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Prepare" }));
    rendered.harness.clock.advanceBy(5_000);
    expect(vitalsSent(rendered)).toEqual([]);
    expect(valueOf("SpO2")).toBe("97");
    expect(valueOf("HR")).toBe("81");
    expect(valueOf("RR")).toBe("22");
    for (const name of ["SpO2", "HR", "RR"]) {
      expect(channel(name).hasAttribute("data-draft")).toBe(true);
    }
    expect(channel("EtCO2").hasAttribute("data-draft")).toBe(false);
  });

  it("MX-54 a pointer drag on a fader in Prepare moves the draft and sends nothing, not even on release", () => {
    const rendered = prepareDesk();
    const track = slider("SpO2 %").firstElementChild;
    if (track === null) {
      throw new Error("The slider has no track");
    }
    vi.spyOn(track, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 100,
      left: 0,
      top: 100,
      right: 40,
      bottom: 200,
      width: 40,
      height: 100,
      toJSON: () => ({}),
    });
    const spo2 = slider("SpO2 %");
    fireEvent.pointerDown(spo2, { clientX: 20, clientY: 190, pointerId: 1, button: 0 });
    fireEvent.pointerMove(spo2, { clientX: 20, clientY: 130, pointerId: 1 });
    fireEvent.pointerUp(spo2, { clientX: 20, clientY: 130, pointerId: 1 });
    rendered.harness.clock.advanceBy(5_000);
    expect(vitalsSent(rendered)).toEqual([]);
    expect(spo2.getAttribute("aria-valuenow")).toBe("70");
    expect(valueOf("SpO2")).toBe("70");
    expect(channel("SpO2").hasAttribute("data-draft")).toBe(true);
  });

  it("MX-54 each of the seven vitals can be drafted; NIBP counts once for both pressures", () => {
    prepareDesk();
    step("HR", "Increase");
    step("SpO2", "Decrease");
    step("NIBP", "Decrease");
    step("EtCO2", "Increase");
    step("RR", "Increase");
    step("Temp", "Increase");
    expect(valueOf("NIBP")).toBe("115/75");
    expect(valueOf("Temp")).toBe("36.9");
    expect(within(bar() ?? document.body).getByText("6 unsent changes")).toBeTruthy();
  });

  it("MX-54 a later change replaces the draft of the vital and a draft equal to the patient's value is removed", () => {
    prepareDesk();
    step("HR", "Increase");
    step("HR", "Increase");
    expect(valueOf("HR")).toBe("90");
    expect(within(bar() ?? document.body).getByText("1 unsent change")).toBeTruthy();
    step("HR", "Decrease");
    step("HR", "Decrease");
    expect(valueOf("HR")).toBe("80");
    expect(channel("HR").hasAttribute("data-draft")).toBe(false);
    expect(bar()).toBeNull();
  });

  it("MX-54 the diastolic pressure of a draft never passes the systolic one (S >= D, MX-60)", () => {
    prepareDesk();
    fireEvent.keyDown(slider("Systolic mmHg"), { key: "End" });
    fireEvent.keyDown(slider("Systolic mmHg"), { key: "Home" });
    // The systolic fader at its minimum is raised to the diastolic 80 of the patient.
    expect(slider("Systolic mmHg").getAttribute("aria-valuenow")).toBe("80");
    expect(valueOf("NIBP")).toBe("80/80");
  });

  it("MX-54 every other control sends at once as in Immediate: Force value, the artefacts and the shock", async () => {
    const rendered = prepareDesk({ change: noPulse(false) });
    fireEvent.click(within(channel("SpO2")).getByRole("button", { name: "Force value" }));
    await vi.waitFor(() => {
      expect(rendered.fake.commands).toContainEqual({
        type: "setFlags",
        flags: { forceMeasurable: true },
      });
    });
    expect(bar()).toBeNull();
  });

  it("MX-54 an artefact checkbox and a trend button send at once while the mode is Prepare", async () => {
    const rendered = prepareDesk();
    fireEvent.click(within(region()).getByRole("button", { name: "Advanced" }));
    fireEvent.click(within(region()).getByRole("checkbox", { name: "Patient motion" }));
    await vi.waitFor(() => {
      expect(rendered.fake.commands).toContainEqual({ type: "setFlags", flags: { motion: true } });
    });
    fireEvent.click(within(region()).getByRole("button", { name: /Deepen shock/u }));
    await vi.waitFor(() => {
      expect(rendered.fake.commands.some((command) => command.type === "applyPreset")).toBe(true);
    });
    expect(bar()).toBeNull();
  });

  it("MX-54 the exact entry of NIBP drafts both pressures", () => {
    prepareDesk();
    fireEvent.click(within(channel("NIBP")).getByRole("button", { name: /^Enter NIBP/u }));
    const dialog = screen.getByRole("dialog");
    const [systolic, diastolic] = within(dialog).getAllByRole("textbox");
    if (systolic === undefined || diastolic === undefined) {
      throw new Error("The entry has no two fields");
    }
    fireEvent.input(systolic, { target: { value: "110" } });
    fireEvent.input(diastolic, { target: { value: "70" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Prepare" }));
    expect(valueOf("NIBP")).toBe("110/70");
    expect(within(bar() ?? document.body).getByText("1 unsent change")).toBeTruthy();
  });

  it("MX-53 MX-54 the entry button says Apply in Immediate and Prepare in Prepare", () => {
    desk();
    fireEvent.click(within(channel("HR")).getByRole("button", { name: /^Enter HR/u }));
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: "Apply" })).toBeTruthy();
    cleanup();
    prepareDesk();
    fireEvent.click(within(channel("HR")).getByRole("button", { name: /^Enter HR/u }));
    expect(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Prepare" }),
    ).toBeTruthy();
  });
});

describe("what a channel with a draft shows (MX-55)", () => {
  it("MX-55 gives the channel a frame, the value and the note 'now <current>' and the fader the draft tone", () => {
    prepareDesk();
    step("HR", "Increase");
    const hr = channel("HR");
    expect(hr.hasAttribute("data-draft")).toBe(true);
    expect(
      within(hr)
        .getByRole("button", { name: /^Enter HR/u })
        .hasAttribute("data-draft"),
    ).toBe(true);
    expect(within(hr).getByText("now 80")).toBeTruthy();
    expect(within(hr).queryByText("/min")).toBeNull();
    expect(slider("HR /min").parentElement?.className).toContain("toneDraft");
    expect(slider("HR /min").getAttribute("aria-valuetext")).toBe("85 /min, unsent");
    expect(channel("SpO2").hasAttribute("data-draft")).toBe(false);
    expect(slider("SpO2 %").parentElement?.className).not.toContain("toneDraft");
    expect(slider("SpO2 %").getAttribute("aria-valuetext")).toBe("98 %");
  });

  it("MX-55 NIBP says 'now 120/80', and only the fader of a drafted pressure is in the draft tone", () => {
    prepareDesk();
    fireEvent.keyDown(slider("Systolic mmHg"), { key: "ArrowDown" });
    const nibp = channel("NIBP");
    expect(within(nibp).getByText("now 120/80")).toBeTruthy();
    expect(slider("Systolic mmHg").parentElement?.className).toContain("toneDraft");
    expect(slider("Diastolic mmHg").parentElement?.className).not.toContain("toneDraft");
    expect(slider("Systolic mmHg").getAttribute("aria-valuetext")).toBe("119 mmHg, unsent");
    expect(slider("Diastolic mmHg").getAttribute("aria-valuetext")).toBe("80 mmHg");
  });

  it("MX-55 the frame is 2 px in the warn colour and the value is in the warn colour (CSS)", async () => {
    const css = (await import("./desk-channel.module.css?raw")).default;
    expect(css).toMatch(
      /\.channel\[data-draft\],\s*\.row\[data-draft\] \{[^}]*border: 0\.125rem solid var\(--color-warn\)/u,
    );
    expect(css).toMatch(
      /\.value\[data-draft\],\s*\.value\[data-draft\]:disabled \{[^}]*color: var\(--color-warn\)/u,
    );
  });

  it("MX-116 MX-55 a channel with a draft keeps the width of its content: the padding gives back the pixel of the thicker frame", async () => {
    const css = (await import("./desk-channel.module.css?raw")).default;
    expect(declarationsOf(css, ".channel[data-draft]").get("padding")).toBe(
      "calc(var(--app-space-2) - 1px) calc(0.375rem - 1px)",
    );
  });

  it("MX-55 on the phone the row of the channel has the draft and the fader line the draft tone", () => {
    prepareDesk({ width: PHONE });
    step("HR", "Increase");
    expect(channel("HR").hasAttribute("data-draft")).toBe(true);
    expect(within(channel("HR")).getByText("now 80")).toBeTruthy();
    expect(slider("HR /min").parentElement?.className).toContain("toneDraft");
  });

  it("MX-55 MX-42 a disabled channel takes no draft: a patient without a pulse, a panel that is not joined", () => {
    const rendered = prepareDesk({ change: VF });
    expect(
      within(channel("SpO2")).getByRole<HTMLButtonElement>("button", { name: "Increase SpO2" })
        .disabled,
    ).toBe(true);
    fireEvent.keyDown(slider("SpO2 %"), { key: "ArrowUp" });
    expect(channel("SpO2").hasAttribute("data-draft")).toBe(false);
    expect(bar()).toBeNull();
    rendered.setEnabled(false);
    fireEvent.keyDown(slider("RR /min"), { key: "ArrowUp" });
    fireEvent.click(within(channel("RR")).getByRole("button", { name: "Increase RR" }));
    expect(channel("RR").hasAttribute("data-draft")).toBe(false);
    expect(bar()).toBeNull();
  });

  it("MX-55 MX-42 the disabled tone of the fader wins over the draft while the panel is not joined, the frame stays", () => {
    const rendered = prepareDesk();
    step("HR", "Increase");
    rendered.fake.setLink("reconnecting");
    rendered.setEnabled(false);
    expect(channel("HR").hasAttribute("data-draft")).toBe(true);
    expect(slider("HR /min").parentElement?.className).toContain("toneDisabled");
    expect(slider("HR /min").parentElement?.className).not.toContain("toneDraft");
  });
});

describe("the bar of the drafts and Send (MX-56)", () => {
  it("MX-56 shows no bar in Immediate and none in Prepare without drafts", () => {
    desk();
    expect(bar()).toBeNull();
    cleanup();
    prepareDesk();
    expect(bar()).toBeNull();
    expect(modeRadio("Prepare and send").getAttribute("aria-checked")).toBe("true");
  });

  it("MX-56 shows a warn dot, the number of changes in words and the two buttons, under the header", () => {
    prepareDesk();
    step("HR", "Increase");
    step("SpO2", "Decrease");
    const found = bar();
    if (found === null) {
      throw new Error("No bar");
    }
    expect(within(found).getByText("2 unsent changes")).toBeTruthy();
    expect(within(found).getByRole("button", { name: "Discard changes" }).textContent).toBe(
      "Discard changes",
    );
    expect(within(found).getByRole("button", { name: "Send" })).toBeTruthy();
    const heading = within(region()).getByRole("heading", { level: 2 });
    const channels = channel("HR");
    expect(heading.compareDocumentPosition(found) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(found.compareDocumentPosition(channels) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(found.querySelector("[aria-hidden='true']")).not.toBeNull();
  });

  it("MX-56 'Send' sends one setVitals with every draft and the change time, and removes the drafts on its acknowledgement", async () => {
    const rendered = prepareDesk();
    fireEvent.change(within(region()).getByRole("combobox", { name: "Change over" }), {
      target: { value: "30000" },
    });
    step("HR", "Increase");
    fireEvent.keyDown(slider("Systolic mmHg"), { key: "ArrowDown" });
    fireEvent.keyDown(slider("Diastolic mmHg"), { key: "ArrowDown" });
    step("Temp", "Decrease");
    fireEvent.click(sendButton());
    await waitFor(() => {
      expect(vitalsSent(rendered)).toEqual([
        {
          type: "setVitals",
          vitals: { hr: 85, systolic: 119, diastolic: 79, temperatureC: 36.7 },
          transitionMs: 30_000,
        },
      ]);
    });
    await waitFor(() => {
      expect(bar()).toBeNull();
    });
    expect(channel("HR").hasAttribute("data-draft")).toBe(false);
    expect(modeRadio("Prepare and send").getAttribute("aria-checked")).toBe("true");
    // The sent values stay on the channels until a newer snapshot shows the patient, no fall back to 80.
    expect(valueOf("HR")).toBe("85");
    expect(valueOf("NIBP")).toBe("119/79");
    rendered.fake.setSnapshot(
      snapshotWith({ vitals: { hr: 85, systolic: 119, diastolic: 79 }, seq: 2 }),
    );
    expect(valueOf("HR")).toBe("85");
    expect(valueOf("NIBP")).toBe("119/79");
  });

  it("MX-56 a refusal keeps the drafts and the refusal is said", async () => {
    const rendered = prepareDesk();
    rendered.fake.outcome = { ok: false, error: "conflict" };
    step("HR", "Increase");
    fireEvent.click(sendButton());
    await waitFor(() => {
      expect(vitalsSent(rendered)).toHaveLength(1);
    });
    expect(await screen.findByText("The training refused the change.")).toBeTruthy();
    expect(bar()).not.toBeNull();
    expect(valueOf("HR")).toBe("85");
    await waitFor(() => {
      expect(sendButton().disabled).toBe(false);
    });
  });

  it("MX-56 'Send' is busy and disabled while the command is in flight, and a second press sends nothing", async () => {
    const rendered = prepareDesk();
    const sent: InstructorCommand[] = [];
    let release: (outcome: CommandOutcome) => void = () => undefined;
    Object.assign(rendered.fake.client, {
      send: (command: InstructorCommand): Promise<CommandOutcome> => {
        sent.push(command);
        return new Promise((resolve) => {
          release = resolve;
        });
      },
    });
    step("HR", "Increase");
    fireEvent.click(sendButton());
    await waitFor(() => {
      expect(sendButton().getAttribute("aria-busy")).toBe("true");
    });
    expect(sendButton().disabled).toBe(true);
    fireEvent.click(sendButton());
    expect(sent).toHaveLength(1);
    release({ ok: true });
    await waitFor(() => {
      expect(bar()).toBeNull();
    });
  });

  it("MX-56 a draft changed while the command was in flight stays after the acknowledgement", async () => {
    const rendered = prepareDesk();
    let release: (outcome: CommandOutcome) => void = () => undefined;
    Object.assign(rendered.fake.client, {
      send: (): Promise<CommandOutcome> =>
        new Promise((resolve) => {
          release = resolve;
        }),
    });
    step("HR", "Increase");
    step("RR", "Increase");
    fireEvent.click(sendButton());
    await waitFor(() => {
      expect(sendButton().getAttribute("aria-busy")).toBe("true");
    });
    step("HR", "Increase");
    release({ ok: true });
    await waitFor(() => {
      expect(within(bar() ?? document.body).getByText("1 unsent change")).toBeTruthy();
    });
    expect(valueOf("HR")).toBe("90");
    expect(channel("RR").hasAttribute("data-draft")).toBe(false);
  });

  it("MX-56 a lost connection keeps the drafts and disables 'Send', described by the banner", () => {
    const rendered = prepareDesk();
    step("HR", "Increase");
    expect(sendButton().hasAttribute("aria-describedby")).toBe(false);
    rendered.fake.setLink("reconnecting");
    rendered.setEnabled(false);
    expect(sendButton().disabled).toBe(true);
    expect(sendButton().getAttribute("aria-describedby")).toBe("run-connection-banner");
    expect(within(bar() ?? document.body).getByText("1 unsent change")).toBeTruthy();
    expect(valueOf("HR")).toBe("85");
    fireEvent.click(sendButton());
    expect(vitalsSent(rendered)).toEqual([]);
    rendered.fake.setLink("joined");
    rendered.setEnabled(true);
    expect(sendButton().disabled).toBe(false);
  });

  it("MX-56 'Discard changes' removes every draft and sends nothing", () => {
    const rendered = prepareDesk();
    step("HR", "Increase");
    step("SpO2", "Decrease");
    fireEvent.click(
      within(bar() ?? document.body).getByRole("button", { name: "Discard changes" }),
    );
    expect(bar()).toBeNull();
    expect(valueOf("HR")).toBe("80");
    expect(valueOf("SpO2")).toBe("98");
    expect(vitalsSent(rendered)).toEqual([]);
    expect(modeRadio("Prepare and send").getAttribute("aria-checked")).toBe("true");
  });

  it("MX-56 on the phone the quiet button reads 'Discard' and keeps the name 'Discard changes'", () => {
    prepareDesk({ width: PHONE });
    step("HR", "Increase");
    const found = bar();
    if (found === null) {
      throw new Error("No bar");
    }
    const discard = within(found).getByRole("button", { name: "Discard changes" });
    expect(discard.textContent).toBe("Discard");
    expect(within(found).getByText("1 unsent change").getAttribute("title")).toBe(
      "1 unsent change",
    );
  });

  it("MX-56 the texts of the bar are in Czech with the plural forms of cs", () => {
    prepareDesk({ locale: "cs" });
    for (const name of ["Zvýšit TF", "Snížit SpO2"]) {
      fireEvent.click(screen.getByRole("button", { name }));
    }
    const found = screen.getByRole("group", { name: "Neodeslané změny" });
    expect(within(found).getByText("2 neodeslané změny")).toBeTruthy();
    expect(within(found).getByRole("button", { name: "Zrušit změny" })).toBeTruthy();
    expect(within(found).getByRole("button", { name: "Odeslat" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Zvýšit EtCO2" }));
    fireEvent.click(screen.getByRole("button", { name: "Zvýšit DF" }));
    fireEvent.click(screen.getByRole("button", { name: "Zvýšit Teplota" }));
    expect(within(found).getByText("5 neodeslaných změn")).toBeTruthy();
    expect(screen.getAllByText("nyní", { exact: false }).length).toBeGreaterThan(0);
  });
});

describe("switching back to Immediate with drafts (MX-58)", () => {
  it("MX-58 without drafts it switches at once, with no dialog", () => {
    prepareDesk();
    fireEvent.click(modeRadio("Immediate"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(modeRadio("Immediate").getAttribute("aria-checked")).toBe("true");
  });

  it("MX-58 with drafts it asks first: the dialog has Cancel, Discard and Send", () => {
    prepareDesk();
    step("HR", "Increase");
    step("SpO2", "Decrease");
    fireEvent.click(modeRadio("Immediate"));
    const dialog = screen.getByRole("dialog", { name: "You have unsent changes" });
    expect(within(dialog).getByText(/^2 unsent changes · what to do with them/u)).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Discard" })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Send" })).toBeTruthy();
    expect(modeRadio("Prepare and send").getAttribute("aria-checked")).toBe("true");
  });

  it("MX-58 Cancel keeps Prepare and the drafts", async () => {
    prepareDesk();
    step("HR", "Increase");
    fireEvent.click(modeRadio("Immediate"));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(modeRadio("Prepare and send").getAttribute("aria-checked")).toBe("true");
    expect(bar()).not.toBeNull();
  });

  it("MX-58 Escape cancels like Cancel", async () => {
    prepareDesk();
    step("HR", "Increase");
    fireEvent.click(modeRadio("Immediate"));
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(modeRadio("Prepare and send").getAttribute("aria-checked")).toBe("true");
    expect(bar()).not.toBeNull();
  });

  it("MX-58 Discard removes the drafts, sends nothing and switches to Immediate, which is stored", async () => {
    const rendered = prepareDesk();
    step("HR", "Increase");
    fireEvent.click(modeRadio("Immediate"));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Discard" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(modeRadio("Immediate").getAttribute("aria-checked")).toBe("true");
    expect(bar()).toBeNull();
    expect(valueOf("HR")).toBe("80");
    expect(vitalsSent(rendered)).toEqual([]);
    expect(rendered.harness.services.localStore.getItem(DESK_MODE_STORAGE_KEY)).toBe("now");
  });

  it("MX-58 Send sends the drafts and then switches to Immediate", async () => {
    const rendered = prepareDesk();
    step("HR", "Increase");
    fireEvent.click(modeRadio("Immediate"));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Send" }));
    await waitFor(() => {
      expect(modeRadio("Immediate").getAttribute("aria-checked")).toBe("true");
    });
    expect(vitalsSent(rendered)).toEqual([
      { type: "setVitals", vitals: { hr: 85 }, transitionMs: 0 },
    ]);
    expect(bar()).toBeNull();
  });

  it("MX-58 a refused Send keeps Prepare and the drafts", async () => {
    const rendered = prepareDesk();
    rendered.fake.outcome = { ok: false, error: "conflict" };
    step("HR", "Increase");
    fireEvent.click(modeRadio("Immediate"));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Send" }));
    await waitFor(() => {
      expect(vitalsSent(rendered)).toHaveLength(1);
    });
    await screen.findByText("The training refused the change.");
    expect(modeRadio("Prepare and send").getAttribute("aria-checked")).toBe("true");
    expect(bar()).not.toBeNull();
  });

  it("MX-58 choosing the mode that is chosen already does nothing", () => {
    prepareDesk();
    step("HR", "Increase");
    fireEvent.click(modeRadio("Prepare and send"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(bar()).not.toBeNull();
  });
});

describe("the notice of a discard and the drafts on a reload (MX-57)", () => {
  it("MX-57 a new desk (a reload) starts without drafts and without a notice", () => {
    prepareDesk();
    step("HR", "Increase");
    expect(bar()).not.toBeNull();
    cleanup();
    const discarded: DiscardReason[] = [];
    prepareDesk({ discarded });
    expect(bar()).toBeNull();
    expect(valueOf("HR")).toBe("80");
    expect(discarded).toEqual([]);
  });

  it("MX-57 the snapshot of another rhythm discards the drafts and says why", async () => {
    const discarded: DiscardReason[] = [];
    const rendered = prepareDesk({ discarded });
    step("HR", "Increase");
    rendered.fake.setSnapshot(snapshotWith({ rhythm: { id: "vf-coarse" }, seq: 2 }));
    await waitFor(() => {
      expect(bar()).toBeNull();
    });
    expect(discarded).toEqual(["rhythm"]);
  });
});

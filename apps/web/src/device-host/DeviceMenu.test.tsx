import { cleanup, fireEvent, screen, waitFor, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { fixtureRecords } from "@openresus/device-sdk/twelve-lead";
import { catalogues, createTranslator } from "@openresus/i18n";

import { flush } from "../session/client-harness.test-support.js";
import { MENU_CODE, renderMenuHost } from "./menu.test-support.js";

const translator = createTranslator({ locale: "en", catalogues });
const text = (key: Parameters<typeof translator.t>[0]): string =>
  (translator.t as (key: string) => string)(key);

afterEach(cleanup);

function menuButton(): HTMLElement {
  return screen.getByRole("button", { name: "Menu" });
}

function openMenu(): HTMLElement {
  fireEvent.click(menuButton());
  return screen.getByRole("dialog");
}

function row(name: string): HTMLElement {
  return within(screen.getByRole("dialog")).getByRole(name === "Sound" ? "switch" : "button", {
    name,
  });
}

describe("device menu button", () => {
  it("DM-01 draws a button named Menu that opens a dialog, after the stage and outside every stage", async () => {
    await renderMenuHost();
    const button = menuButton();
    expect(button.getAttribute("aria-haspopup")).toBe("dialog");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.closest("[data-testid='fixed-stage']")).toBeNull();
    const stage = screen.getByTestId("fixed-stage");
    expect(
      stage.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeGreaterThan(0);
    expect(button.querySelector("svg[data-icon='menu']")?.getAttribute("aria-hidden")).toBe("true");
    openMenu();
    expect(button.getAttribute("aria-expanded")).toBe("true");
  });

  it("DM-01 DM-03 draws the button after the 12-lead layer and keeps it usable while a record is listed", async () => {
    const { probe } = await renderMenuHost({ twelveLead: true });
    const [FIRST] = fixtureRecords();
    if (FIRST === undefined || probe.twelveLead === undefined) {
      throw new Error("The test device publishes no records");
    }
    probe.twelveLead.setRecords([FIRST]);
    const layer = screen.getByTestId("twelve-lead-view");
    const button = menuButton();
    expect(layer.contains(button)).toBe(false);
    expect(
      layer.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeGreaterThan(0);
    expect(openMenu()).toBeTruthy();
  });

  it("DM-01 draws no button when the host has no menu, and none when the device could not start", async () => {
    await renderMenuHost({ withoutMenu: true });
    expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
    cleanup();
    await renderMenuHost({ failToCreate: true });
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
  });

  it("DM-03 opens the adaptive dialog titled Menu and keeps the device running under it", async () => {
    const { probe } = await renderMenuHost();
    const dialog = openMenu();
    expect(within(dialog).getByRole("heading", { name: "Menu", level: 2 })).toBeTruthy();
    expect(dialog.className).toContain("adaptive");
    expect(within(dialog).getByRole("button", { name: "Close" })).toBeTruthy();
    expect(screen.getByTestId("test-device")).toBeTruthy();
    expect(probe.disposed).toBe(0);
  });

  it("DM-03 closes with Escape and gives the focus back to the menu button", async () => {
    await renderMenuHost();
    menuButton().focus();
    openMenu();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(menuButton().getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(menuButton());
  });

  it("DM-03 closes with the close action and with a click on the scrim", async () => {
    await renderMenuHost();
    menuButton().focus();
    openMenu();
    fireEvent.click(row("Close"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(menuButton());
    const dialog = openMenu();
    const scrim = dialog.parentElement;
    if (scrim === null) {
      throw new Error("The dialog has no scrim layer.");
    }
    fireEvent.pointerDown(scrim);
    fireEvent.click(scrim);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("device menu rows", () => {
  it("DM-04 shows the training line with the device name, the word Training and the code in the monospaced face", async () => {
    await renderMenuHost();
    const dialog = openMenu();
    const line = within(dialog).getByText(
      `OpenResus · ${text("common.deviceHost.picker.trainingLabel")}`,
    );
    expect(line.parentElement?.textContent).toBe(
      `OpenResus · ${text("common.deviceHost.picker.trainingLabel")} ${MENU_CODE}`,
    );
    const code = within(dialog).getByText(MENU_CODE);
    expect(code.className).toContain("code");
  });

  it("DM-05 lists the sound switch, change device, home page and leave in this order, all in the tab order", async () => {
    await renderMenuHost();
    const dialog = openMenu();
    const controls = [...dialog.querySelectorAll("button")];
    const names = controls.map((control) => control.querySelector("span[id]")?.textContent);
    // The close action comes first, then the four rows.
    expect(names.slice(1)).toEqual(["Sound", "Change device", "Home page", "Leave training"]);
    expect(controls.map((control) => control.getAttribute("role"))).toEqual([
      null,
      "switch",
      null,
      null,
      null,
    ]);
    const buttons = controls;
    for (const button of buttons) {
      expect(button.getAttribute("tabindex")).not.toBe("-1");
    }
    expect(buttons[1]?.querySelector("svg[data-icon='sound']")?.getAttribute("width")).toBe("22");
    expect(buttons[2]?.querySelector("svg[data-icon='chevron-right']")).not.toBeNull();
    expect(buttons[3]?.querySelector("svg[data-icon='chevron-right']")).not.toBeNull();
    expect(buttons[4]?.querySelector("svg[data-icon='chevron-right']")).toBeNull();
  });

  it("DM-08 Change device closes the dialog and asks the page to go to the picker without a question", async () => {
    const { onChangeDevice } = await renderMenuHost();
    openMenu();
    fireEvent.click(row("Change device"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onChangeDevice).toHaveBeenCalledTimes(1);
  });
});

describe("device menu sound switch", () => {
  it("DM-06 DM-07 starts on, turns the sound off with volume 0 and shows Sound off at the top right", async () => {
    const { audio } = await renderMenuHost();
    openMenu();
    const sound = row("Sound");
    expect(sound.getAttribute("aria-checked")).toBe("true");
    expect(within(sound).getByText("On")).toBeTruthy();
    expect(screen.queryByText(text("common.deviceHost.soundOff"))).toBeNull();
    fireEvent.click(sound);
    expect(sound.getAttribute("aria-checked")).toBe("false");
    expect(within(sound).getByText("Off")).toBeTruthy();
    expect(audio.recording.volume).toBe(0);
    expect(screen.getByText(text("common.deviceHost.soundOff"))).toBeTruthy();
    expect(screen.queryByRole("dialog")).not.toBeNull();
    expect(screen.queryByText(text("common.deviceHost.audioHint"))).toBeNull();
  });

  it("DM-06 turns the sound on with volume 1 and unlocks a locked service in the same click", async () => {
    const { audio } = await renderMenuHost({ silent: true });
    openMenu();
    const sound = row("Sound");
    expect(sound.getAttribute("aria-checked")).toBe("false");
    expect(audio.recording.isUnlocked).toBe(false);
    fireEvent.click(sound);
    expect(sound.getAttribute("aria-checked")).toBe("true");
    expect(audio.recording.volume).toBe(1);
    expect(audio.recording.isUnlocked).toBe(true);
    expect(audio.recording.calls.map((call) => call.type)).toEqual(["setVolume", "unlock"]);
    expect(screen.queryByText(text("common.deviceHost.soundOff"))).toBeNull();
    await flush();
    expect(screen.queryByText(text("common.deviceHost.audioHint"))).toBeNull();
  });

  it("DM-06 does not unlock again when the service is already unlocked", async () => {
    const { audio } = await renderMenuHost();
    openMenu();
    fireEvent.pointerDown(document.body);
    await waitFor(() => {
      expect(audio.recording.isUnlocked).toBe(true);
    });
    fireEvent.click(row("Sound"));
    fireEvent.click(row("Sound"));
    expect(audio.recording.calls.filter((call) => call.type === "unlock")).toHaveLength(1);
    expect(audio.recording.volume).toBe(1);
  });

  it("DM-06 catches a refused unlock, logs it, leaves the switch on and shows the hint again", async () => {
    const { audio, harness } = await renderMenuHost({ silent: true, refuseUnlock: true });
    openMenu();
    expect(screen.queryByText(text("common.deviceHost.audioHint"))).toBeNull();
    fireEvent.click(row("Sound"));
    expect(row("Sound").getAttribute("aria-checked")).toBe("true");
    expect(audio.recording.volume).toBe(1);
    expect(await screen.findByText(text("common.deviceHost.audioHint"))).toBeTruthy();
    expect(harness.logger.entries).toEqual([
      { message: "Audio could not be unlocked", fields: { code: "unknown" } },
    ]);
    expect(row("Sound").getAttribute("aria-checked")).toBe("true");
    expect(screen.queryByText(text("common.deviceHost.soundOff"))).toBeNull();
  });

  it("DM-07 shows no unlock hint when the refusal of the unlock comes after the sound was turned off again", async () => {
    const { audio, harness } = await renderMenuHost({ silent: true, deferUnlock: true });
    openMenu();
    fireEvent.click(row("Sound"));
    fireEvent.click(row("Sound"));
    expect(row("Sound").getAttribute("aria-checked")).toBe("false");
    audio.refuseNow?.();
    await waitFor(() => {
      expect(harness.logger.entries).toHaveLength(1);
    });
    expect(screen.queryByText(text("common.deviceHost.audioHint"))).toBeNull();
    expect(screen.getByText(text("common.deviceHost.soundOff"))).toBeTruthy();
  });

  it("DM-07 starts silent with ?sound=off: Sound off shown, no unlock hint, the switch at Off", async () => {
    await renderMenuHost({ silent: true });
    expect(screen.getByText(text("common.deviceHost.soundOff"))).toBeTruthy();
    expect(screen.queryByText(text("common.deviceHost.audioHint"))).toBeNull();
    openMenu();
    expect(row("Sound").getAttribute("aria-checked")).toBe("false");
    expect(within(row("Sound")).getByText("Off")).toBeTruthy();
  });

  it("DM-07 starts with the hint and no Sound off text without ?sound=off", async () => {
    await renderMenuHost();
    expect(screen.getByText(text("common.deviceHost.audioHint"))).toBeTruthy();
    expect(screen.queryByText(text("common.deviceHost.soundOff"))).toBeNull();
  });

  it("DM-06 names the switch Sound only, without the state word", async () => {
    await renderMenuHost();
    openMenu();
    expect(screen.getByRole("switch", { name: "Sound" })).toBeTruthy();
  });
});

describe("device menu confirmations", () => {
  it("DM-09 Home asks first, names the code in the monospaced face and goes home only after the confirming button", async () => {
    const { onHome, onLeave } = await renderMenuHost();
    openMenu();
    fireEvent.click(row("Home page"));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Go to the home page?" })).toBeTruthy();
    expect(within(dialog).queryByRole("switch")).toBeNull();
    expect(dialog.textContent).toContain(
      `This monitor will disconnect from the training. You can come back with the code ${MENU_CODE}.`,
    );
    const sentence = dialog.querySelector("section p");
    expect(sentence?.querySelector("span")?.textContent).toBe(MENU_CODE);
    expect(onHome).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Leave" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onHome).toHaveBeenCalledTimes(1);
    expect(onLeave).not.toHaveBeenCalled();
  });

  it("DM-10 Leave asks first and leaves only after the confirming button", async () => {
    const { onHome, onLeave } = await renderMenuHost();
    openMenu();
    fireEvent.click(row("Leave training"));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Leave the training?" })).toBeTruthy();
    expect(onLeave).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Leave" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(onHome).not.toHaveBeenCalled();
  });

  it("DM-09 focuses Back when the confirmation opens and returns to the rows with focus on Home page", async () => {
    await renderMenuHost();
    openMenu();
    fireEvent.click(row("Home page"));
    const dialog = screen.getByRole("dialog");
    expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Back" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Back" }));
    expect(row("Home page")).toBeTruthy();
    expect(document.activeElement).toBe(row("Home page"));
  });

  it("DM-10 returns from the Leave confirmation with focus on Leave training", async () => {
    const { onLeave } = await renderMenuHost();
    openMenu();
    fireEvent.click(row("Leave training"));
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(document.activeElement).toBe(row("Leave training"));
    expect(onLeave).not.toHaveBeenCalled();
  });

  it("DM-09 DM-10 Escape on a confirmation closes the whole dialog without leaving", async () => {
    const { onHome, onLeave } = await renderMenuHost();
    menuButton().focus();
    openMenu();
    fireEvent.click(row("Home page"));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(menuButton());
    openMenu();
    fireEvent.click(row("Leave training"));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onHome).not.toHaveBeenCalled();
    expect(onLeave).not.toHaveBeenCalled();
    // The menu opens at the rows again, not at the confirmation.
    openMenu();
    expect(row("Home page")).toBeTruthy();
  });
});

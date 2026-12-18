import { cleanup, fireEvent, screen, waitFor, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { builtinSetupProfilesOf } from "@openresus/protocol";

import { createNavigationGuard } from "../shell/navigation-guard.js";
import {
  chooseProfileAction,
  createFakeProfileService,
  editorReady,
  expectChangeCount,
  profileSelect,
  renderEditor,
  selectGroup,
  selectedProfileLabel,
  testDevice,
} from "./settings.test-support.js";

import type { JsonValue } from "./json-value.js";

afterEach(() => {
  cleanup();
});

const FACTORY: JsonValue = structuredClone(
  builtinSetupProfilesOf("monitor-l15").find((entry) => entry.id === "factory")?.profile ?? {},
);

function row(path: string): HTMLElement {
  return screen.getByTestId(`setting-${path}`);
}

/** Changes a field that is valid whatever its value: the stacked shocks toggle of the AED group. */
function changeStackedShocks(): void {
  selectGroup(/^AED\d/u);
  fireEvent.click(within(row("aed.stackedShocks")).getByRole("button"));
}

function saveButton(): HTMLElement {
  return screen.getByRole("button", { name: /^(Save to profile|Uložit do profilu)$/u });
}

function applyButton(): HTMLElement {
  return screen.getByRole("button", { name: /^Save and apply to/u });
}

async function nameDialog(): Promise<HTMLElement> {
  return screen.findByRole("dialog", { name: "Save as a new profile" });
}

function typeName(dialog: HTMLElement, name: string): void {
  fireEvent.input(within(dialog).getByLabelText("Profile name"), { target: { value: name } });
}

describe("settings editor: validation and unsaved changes", () => {
  it("ST-05 shows an error in words next to the field and blocks saving until it is fixed", async () => {
    renderEditor();
    await editorReady();
    selectGroup(/^AED\d/u);
    const pin = within(row("aed.passcode")).getByLabelText("Passcode");
    expect(saveButton().hasAttribute("disabled")).toBe(false);
    fireEvent.input(pin, { target: { value: "12" } });
    expect(within(row("aed.passcode")).getByText("The value has the wrong format.")).toBeTruthy();
    expect(pin.getAttribute("aria-invalid")).toBe("true");
    expect(pin.getAttribute("aria-describedby")).toContain("-error");
    expect(saveButton().hasAttribute("disabled")).toBe(true);
    expect(applyButton().hasAttribute("disabled")).toBe(true);
    expect(screen.getByText("Fix the marked settings to save.")).toBeTruthy();
    fireEvent.input(pin, { target: { value: "1234" } });
    expect(within(row("aed.passcode")).queryByText("The value has the wrong format.")).toBeNull();
    expect(applyButton().hasAttribute("disabled")).toBe(false);
  });

  it("ST-05 words a range error and an error between two settings", async () => {
    renderEditor();
    await editorReady();
    selectGroup(/^Transmission\d/u);
    const site = within(row("transmission.defaultSite")).getByLabelText("Default site");
    fireEvent.input(site, { target: { value: "Elsewhere" } });
    expect(
      within(row("transmission.defaultSite")).getByText(
        "The value does not fit the other settings.",
      ),
    ).toBeTruthy();
    expect(saveButton().hasAttribute("disabled")).toBe(true);
    fireEvent.input(site, { target: { value: "" } });
    expect(within(row("transmission.defaultSite")).queryByRole("paragraph")).toBeNull();
    expect(saveButton().hasAttribute("disabled")).toBe(false);
  });

  it("ST-05 asks before another profile replaces unsaved changes and keeps the draft on Keep editing", async () => {
    const editor = renderEditor();
    await editorReady();
    changeStackedShocks();
    fireEvent.change(profileSelect(), { target: { value: "aed-training" } });
    const dialog = await screen.findByRole("dialog", { name: "Discard changes?" });
    expect(within(dialog).getByText("1 change are not saved.")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(profileSelect().value).toBe("factory");
    expectChangeCount(1);
    expect(editor.service.calls.filter((call) => call.profileId === "aed-training")).toHaveLength(
      0,
    );
  });

  it("ST-05 loads the other profile and drops the changes after Discard", async () => {
    const editor = renderEditor();
    await editorReady();
    changeStackedShocks();
    fireEvent.change(profileSelect(), { target: { value: "aed-training" } });
    const dialog = await screen.findByRole("dialog", { name: "Discard changes?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Discard" }));
    await waitFor(() => {
      expect(editor.service.calls.some((call) => call.profileId === "aed-training")).toBe(true);
    });
    expect(profileSelect().value).toBe("aed-training");
    await waitFor(() => {
      expectChangeCount(0);
    });
    expect(screen.getByText("No changes")).toBeTruthy();
  });

  it("ST-05 switches profile without asking when nothing is unsaved", async () => {
    const editor = renderEditor();
    await editorReady();
    fireEvent.change(profileSelect(), { target: { value: "als-training" } });
    await waitFor(() => {
      expect(editor.service.calls.some((call) => call.profileId === "als-training")).toBe(true);
    });
    expect(screen.queryByRole("dialog", { name: "Discard changes?" })).toBeNull();
    expect(profileSelect().value).toBe("als-training");
  });

  it("ST-05 ST-06 cannot save while the selected profile has not loaded or failed to load", async () => {
    const service = createFakeProfileService();
    renderEditor({
      service,
      api: {
        ...service.api,
        get: (profileId, deviceId) =>
          profileId === "aed-training"
            ? Promise.resolve({ ok: false, failure: { code: "network", message: undefined } })
            : service.api.get(profileId, deviceId),
      },
    });
    await editorReady();
    changeStackedShocks();
    fireEvent.change(profileSelect(), { target: { value: "aed-training" } });
    fireEvent.click(
      within(await screen.findByRole("dialog", { name: "Discard changes?" })).getByRole("button", {
        name: "Discard",
      }),
    );
    expect(await screen.findByText("The profile could not be loaded.")).toBeTruthy();
    expect(saveButton().hasAttribute("disabled")).toBe(true);
    expect(applyButton().hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Profile actions" }));
    expect(screen.getByRole("menuitem", { name: "New profile…" }).hasAttribute("disabled")).toBe(
      true,
    );
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    fireEvent.click(saveButton());
    expect(screen.queryByRole("dialog", { name: "Save as a new profile" })).toBeNull();
    expect(service.calls.filter((call) => call.method === "POST")).toHaveLength(0);
  });

  it("ST-05 asks before leaving with unsaved changes", async () => {
    const editor = renderEditor();
    await editorReady();
    changeStackedShocks();
    fireEvent.click(screen.getByRole("button", { name: /Back to the run/u }));
    const dialog = await screen.findByRole("dialog", { name: "Discard changes?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(editor.onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Back to the run/u }));
    fireEvent.click(
      within(await screen.findByRole("dialog", { name: "Discard changes?" })).getByRole("button", {
        name: "Discard",
      }),
    );
    expect(editor.onClose).toHaveBeenCalledTimes(1);
  });

  it("ST-05 asks for a switch that the shell hands over, and Discard drops the draft before it runs", async () => {
    const guard = createNavigationGuard();
    renderEditor({ guard });
    await editorReady();
    changeStackedShocks();
    const proceed = vi.fn<() => void>();
    guard.request(proceed);
    const dialog = await screen.findByRole("dialog", { name: "Discard changes?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(proceed).not.toHaveBeenCalled();
    expectChangeCount(1);
    guard.request(proceed);
    fireEvent.click(
      within(await screen.findByRole("dialog", { name: "Discard changes?" })).getByRole("button", {
        name: "Discard",
      }),
    );
    expect(proceed).toHaveBeenCalledTimes(1);
    expectChangeCount(0);
  });

  it("ST-05 throws the changes away with the Discard button of the footer", async () => {
    renderEditor();
    await editorReady();
    changeStackedShocks();
    expect(screen.getByText(/^1 change · applies/u)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.getByText("No changes")).toBeTruthy();
    expectChangeCount(0);
  });
});

describe("settings editor: saving", () => {
  it("ST-06 L15-SET-210 saves changes over a custom profile with a PUT and keeps the editor open", async () => {
    const service = createFakeProfileService([
      { id: "custom-9", name: "Kurz ALS", profile: FACTORY },
    ]);
    const editor = renderEditor({ service, device: testDevice("custom-9") });
    await editorReady();
    expect(profileSelect().value).toBe("custom-9");
    changeStackedShocks();
    fireEvent.click(saveButton());
    await waitFor(() => {
      expect(screen.getByText("No changes")).toBeTruthy();
    });
    const put = service.calls.find((call) => call.method === "PUT");
    expect(put?.profileId).toBe("custom-9");
    expect(JSON.stringify(put?.body)).toContain('"stackedShocks":true');
    expect(editor.onProfilesChanged).toHaveBeenCalled();
    expect(editor.onClose).not.toHaveBeenCalled();
  });

  it("ST-06 has nothing to save on a custom profile without changes", async () => {
    const service = createFakeProfileService([
      { id: "custom-9", name: "Kurz ALS", profile: FACTORY },
    ]);
    renderEditor({ service, device: testDevice("custom-9") });
    await editorReady();
    expect(saveButton().hasAttribute("disabled")).toBe(true);
    expect(applyButton().hasAttribute("disabled")).toBe(false);
  });

  it("ST-06 L15-SET-210 opens Save as a new profile for a built-in profile and posts it with the base profile", async () => {
    const editor = renderEditor({ device: testDevice("aed-training") });
    await editorReady();
    changeStackedShocks();
    fireEvent.click(saveButton());
    const dialog = await nameDialog();
    typeName(dialog, "  Kurz ALS  ");
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(editor.service.calls.some((call) => call.method === "POST")).toBe(true);
    });
    const post = editor.service.calls.find((call) => call.method === "POST");
    expect(post?.body).toMatchObject({
      deviceId: "monitor-l15",
      name: "Kurz ALS",
      baseProfileId: "aed-training",
    });
    await waitFor(() => {
      expect(profileSelect().value).toBe("custom-1");
    });
    expect(selectedProfileLabel()).toBe("Kurz ALS (custom)");
    expect(editor.onProfilesChanged).toHaveBeenCalled();
    expect(editor.commands).toEqual([]);
  });

  it("ST-06 refuses an empty name and a name longer than 40 characters", async () => {
    const editor = renderEditor();
    await editorReady();
    fireEvent.click(saveButton());
    const dialog = await nameDialog();
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(within(dialog).getByText("Enter a name of 1 to 40 characters.")).toBeTruthy();
    typeName(dialog, "x".repeat(41));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(within(dialog).getByText("Enter a name of 1 to 40 characters.")).toBeTruthy();
    typeName(dialog, "x".repeat(40));
    fireEvent.keyDown(within(dialog).getByLabelText("Profile name"), { key: "Enter" });
    await waitFor(() => {
      expect(editor.service.calls.some((call) => call.method === "POST")).toBe(true);
    });
  });

  it("ST-06 maps a duplicate name to the name field", async () => {
    const service = createFakeProfileService([
      { id: "custom-9", name: "Kurz ALS", profile: FACTORY },
    ]);
    renderEditor({ service });
    await editorReady();
    fireEvent.click(saveButton());
    const dialog = await nameDialog();
    typeName(dialog, "kurz als");
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(
      await within(dialog).findByText("A profile with this name already exists."),
    ).toBeTruthy();
    expect(service.calls.filter((call) => call.method === "POST")).toHaveLength(1);
  });

  it("ST-06 saves and applies a built-in profile: it posts a new profile, then sets it on the device", async () => {
    const editor = renderEditor({ device: testDevice("aed-training") });
    await editorReady();
    changeStackedShocks();
    fireEvent.click(applyButton());
    const dialog = await nameDialog();
    typeName(dialog, "Kurz ALS");
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(editor.commands).toHaveLength(1);
    });
    expect(editor.commands[0]).toEqual({
      type: "setDeviceSetupProfile",
      deviceInstanceId: testDevice().deviceInstanceId,
      profileId: "custom-1",
    });
    await waitFor(() => {
      expect(editor.onClose).toHaveBeenCalledTimes(1);
    });
  });

  it("ST-06 saves a changed custom profile and then applies it", async () => {
    const service = createFakeProfileService([
      { id: "custom-9", name: "Kurz ALS", profile: FACTORY },
    ]);
    const editor = renderEditor({ service, device: testDevice("custom-9") });
    await editorReady();
    changeStackedShocks();
    fireEvent.click(applyButton());
    await waitFor(() => {
      expect(editor.commands).toHaveLength(1);
    });
    expect(service.calls.map((call) => call.method)).toContain("PUT");
    expect(editor.commands[0]).toMatchObject({ profileId: "custom-9" });
    expect(editor.onClose).toHaveBeenCalledTimes(1);
  });

  it("ST-06 applies an unchanged custom profile without saving it again", async () => {
    const service = createFakeProfileService([
      { id: "custom-9", name: "Kurz ALS", profile: FACTORY },
    ]);
    const editor = renderEditor({ service, device: testDevice("custom-9") });
    await editorReady();
    fireEvent.click(applyButton());
    await waitFor(() => {
      expect(editor.commands).toHaveLength(1);
    });
    expect(service.calls.map((call) => call.method)).not.toContain("PUT");
  });

  it("ST-06 says so when the device did not accept the profile, and stays open", async () => {
    const service = createFakeProfileService([
      { id: "custom-9", name: "Kurz ALS", profile: FACTORY },
    ]);
    const editor = renderEditor({
      service,
      device: testDevice("custom-9"),
      outcome: { ok: false, error: "unavailable" },
    });
    await editorReady();
    fireEvent.click(applyButton());
    expect(
      await screen.findByText("The profile was saved but could not be applied to the device."),
    ).toBeTruthy();
    expect(editor.onClose).not.toHaveBeenCalled();
  });

  it("ST-06 cannot apply while the panel is not joined", async () => {
    renderEditor({ enabled: false });
    await editorReady();
    expect(applyButton().hasAttribute("disabled")).toBe(true);
    expect(saveButton().hasAttribute("disabled")).toBe(false);
  });

  it("ST-06 maps the paths of an invalidPayload answer to the fields of the form", async () => {
    const service = createFakeProfileService([
      { id: "custom-9", name: "Kurz ALS", profile: FACTORY },
    ]);
    const editor = renderEditor({ service, device: testDevice("custom-9") });
    await editorReady();
    changeStackedShocks();
    service.failNextWrite = {
      code: "invalidPayload",
      message: "alarms.alarmVolume: Too big; (row): x",
    };
    fireEvent.click(saveButton());
    expect(await screen.findByText("The server rejected the values.")).toBeTruthy();
    selectGroup(/^Alarms\d/u);
    expect(within(row("alarms.alarmVolume")).getByText("The value is not valid.")).toBeTruthy();
    expect(saveButton().hasAttribute("disabled")).toBe(true);
    fireEvent.click(within(row("alarms.alarmVolume")).getByRole("button", { name: "Increase" }));
    expect(within(row("alarms.alarmVolume")).queryByText("The value is not valid.")).toBeNull();
    expect(editor.onClose).not.toHaveBeenCalled();
  });

  it("ST-06 reports a network failure without losing the draft", async () => {
    const service = createFakeProfileService([
      { id: "custom-9", name: "Kurz ALS", profile: FACTORY },
    ]);
    renderEditor({ service, device: testDevice("custom-9") });
    await editorReady();
    changeStackedShocks();
    service.failNextWrite = { code: "network", message: undefined };
    fireEvent.click(saveButton());
    expect(await screen.findByText("The server could not be reached.")).toBeTruthy();
    expectChangeCount(1);
    expect(saveButton().hasAttribute("disabled")).toBe(false);
  });
});

describe("settings editor: profile management", () => {
  it("ST-07 offers only New profile for a built-in profile", async () => {
    renderEditor();
    await editorReady();
    fireEvent.click(screen.getByRole("button", { name: "Profile actions" }));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      "New profile…",
    ]);
  });

  it("ST-07 offers rename and delete for a custom profile and marks custom profiles with (custom)", async () => {
    const service = createFakeProfileService([
      { id: "custom-9", name: "Kurz ALS", profile: FACTORY },
    ]);
    renderEditor({ service, device: testDevice("custom-9") });
    await editorReady();
    expect(selectedProfileLabel()).toBe("Kurz ALS (custom)");
    const labels = [...profileSelect().options].map((option) => option.textContent);
    expect(labels).toEqual([
      "Factory",
      "AED training",
      "AED with a passcode",
      "ALS training",
      "Kurz ALS (custom)",
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Profile actions" }));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      "New profile…",
      "Rename…",
      "Delete…",
    ]);
  });

  it("ST-07 makes a new profile from the selected one, with the current draft", async () => {
    const editor = renderEditor({ device: testDevice("als-training") });
    await editorReady();
    changeStackedShocks();
    chooseProfileAction(/New profile/u);
    const dialog = await nameDialog();
    typeName(dialog, "Kopie");
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(editor.service.calls.some((call) => call.method === "POST")).toBe(true);
    });
    expect(editor.service.calls.find((call) => call.method === "POST")?.body).toMatchObject({
      baseProfileId: "als-training",
      name: "Kopie",
    });
  });

  it("ST-07 renames a custom profile with its current name as the start", async () => {
    const service = createFakeProfileService([
      { id: "custom-9", name: "Kurz ALS", profile: FACTORY },
    ]);
    const editor = renderEditor({ service, device: testDevice("custom-9") });
    await editorReady();
    chooseProfileAction(/Rename/u);
    const dialog = await screen.findByRole("dialog", { name: "Rename the profile" });
    const input = within(dialog).getByLabelText("Profile name");
    expect(input instanceof HTMLInputElement ? input.value : "").toBe("Kurz ALS");
    typeName(dialog, "Kurz ACLS");
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(service.calls.find((call) => call.method === "PUT")?.body).toEqual({
        name: "Kurz ACLS",
      });
    });
    await waitFor(() => {
      expect(selectedProfileLabel()).toBe("Kurz ACLS (custom)");
    });
    expect(editor.onProfilesChanged).toHaveBeenCalled();
  });

  it("ST-07 maps a duplicate name of a rename to the name field and refuses a name that is too long", async () => {
    const service = createFakeProfileService([
      { id: "custom-8", name: "Jiný", profile: FACTORY },
      { id: "custom-9", name: "Kurz ALS", profile: FACTORY },
    ]);
    renderEditor({ service, device: testDevice("custom-9") });
    await editorReady();
    chooseProfileAction(/Rename/u);
    const dialog = await screen.findByRole("dialog", { name: "Rename the profile" });
    typeName(dialog, "x".repeat(41));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(within(dialog).getByText("Enter a name of 1 to 40 characters.")).toBeTruthy();
    typeName(dialog, "jiný");
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(
      await within(dialog).findByText("A profile with this name already exists."),
    ).toBeTruthy();
  });

  it("ST-07 asks before it deletes and goes back to the profile the editor opened with", async () => {
    const service = createFakeProfileService([
      { id: "custom-8", name: "Jiný", profile: FACTORY },
      { id: "custom-9", name: "Kurz ALS", profile: FACTORY },
    ]);
    const editor = renderEditor({ service, device: testDevice("custom-8") });
    await editorReady();
    fireEvent.change(profileSelect(), { target: { value: "custom-9" } });
    await waitFor(() => {
      expect(service.calls.some((call) => call.profileId === "custom-9")).toBe(true);
    });
    await editorReady();
    chooseProfileAction(/Delete/u);
    const dialog = await screen.findByRole("dialog", { name: "Delete the profile?" });
    expect(within(dialog).getByText(/Kurz ALS will be deleted/u)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => {
      expect(service.calls.some((call) => call.method === "DELETE")).toBe(true);
    });
    await waitFor(() => {
      expect(profileSelect().value).toBe("custom-8");
    });
    expect(editor.onProfilesChanged).toHaveBeenCalled();
    expect([...profileSelect().options].map((option) => option.value)).not.toContain("custom-9");
  });

  it("ST-07 keeps a deleted profile that the device still uses and labels it Custom profile (deleted)", async () => {
    const service = createFakeProfileService([
      { id: "custom-9", name: "Kurz ALS", profile: FACTORY },
    ]);
    renderEditor({ service, device: testDevice("custom-9"), locale: "cs" });
    await screen.findByRole("heading", { level: 3, name: /Režim startu/u });
    chooseProfileAction(/Smazat/u);
    const dialog = await screen.findByRole("dialog", { name: "Smazat profil?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Smazat" }));
    await waitFor(() => {
      expect(selectedProfileLabel()).toBe("Vlastní profil (smazaný)");
    });
    expect(profileSelect().value).toBe("custom-9");
    await screen.findByRole("heading", { level: 3, name: /Režim startu/u });
    expect(screen.getByText("Beze změn")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Správa profilů" }));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      "Nový profil…",
    ]);
  });

  it("ST-07 opens on a deleted profile with the factory values and saves them as a new profile", async () => {
    const editor = renderEditor({ device: testDevice("custom-gone") });
    await editorReady();
    expect(selectedProfileLabel()).toBe("Custom profile (deleted)");
    fireEvent.click(screen.getByRole("button", { name: "Profile actions" }));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      "New profile…",
    ]);
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    fireEvent.click(saveButton());
    const dialog = await nameDialog();
    typeName(dialog, "Nový");
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(editor.service.calls.find((call) => call.method === "POST")?.body).toMatchObject({
        baseProfileId: "factory",
      });
    });
  });
});

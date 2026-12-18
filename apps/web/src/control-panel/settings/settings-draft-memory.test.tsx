import { cleanup, fireEvent, screen, waitFor, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { builtinSetupProfilesOf } from "@openresus/protocol";

import { TEST_DEVICE_INSTANCE_ID } from "../../session/fixtures.test-support.js";
import { createDraftMemory } from "./draft-memory.js";
import { readPath, writePath } from "./profile-path.js";
import {
  createFakeProfileService,
  editorReady,
  expectChangeCount,
  renderEditor,
  selectGroup,
  profileSelect,
  testDevice,
} from "./settings.test-support.js";

import type { DraftMemory, RememberedDraft } from "./draft-memory.js";
import type { JsonValue } from "./json-value.js";
import type { ProfileApi } from "./profile-api.js";

afterEach(() => {
  cleanup();
});

const STACKED_SHOCKS = "aed.stackedShocks";

function profileOf(id: string): JsonValue {
  return structuredClone(
    builtinSetupProfilesOf("monitor-l15").find((entry) => entry.id === id)?.profile ?? {},
  );
}

/** The profile with the stacked shocks toggle flipped, which is valid whatever the value. */
function withFlippedStackedShocks(profile: JsonValue): JsonValue {
  return writePath(profile, STACKED_SHOCKS, readPath(profile, STACKED_SHOCKS) !== true);
}

function flipStackedShocks(): void {
  selectGroup(/^AED\d/u);
  fireEvent.click(within(screen.getByTestId(`setting-${STACKED_SHOCKS}`)).getByRole("button"));
}

/** A memory and the draft that the editors on screen keep now. */
interface RecordingMemory {
  readonly memory: DraftMemory;
  readonly kept: () => RememberedDraft | undefined;
}

/** A memory that also tells what the editors on screen keep now (`peek` shows only released drafts). */
function recordingMemory(): RecordingMemory {
  const inner = createDraftMemory();
  const live = new Map<symbol, RememberedDraft>();
  const memory: DraftMemory = {
    ...inner,
    remember: (deviceInstanceId, owner, entry) => {
      live.delete(owner);
      if (entry !== undefined) {
        live.set(owner, entry);
      }
      inner.remember(deviceInstanceId, owner, entry);
    },
  };
  return { memory, kept: () => [...live.values()].at(-1) };
}

describe("settings editor: draft memory", () => {
  it("ST-05 keeps the unsaved draft in the memory and forgets it when it is thrown away", async () => {
    const { memory, kept } = recordingMemory();
    renderEditor({ memory });
    await editorReady();
    expect(kept()).toBeUndefined();
    flipStackedShocks();
    expect(kept()).toEqual({
      profileId: "factory",
      draft: withFlippedStackedShocks(profileOf("factory")),
    });
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(kept()).toBeUndefined();
  });

  it("ST-05 forgets the draft when the instructor leaves the editor and discards it", async () => {
    const { memory, kept } = recordingMemory();
    const editor = renderEditor({ memory });
    await editorReady();
    flipStackedShocks();
    fireEvent.click(screen.getByRole("button", { name: /Back to the run/u }));
    fireEvent.click(
      within(await screen.findByRole("dialog", { name: "Discard changes?" })).getByRole("button", {
        name: "Discard",
      }),
    );
    expect(editor.onClose).toHaveBeenCalledTimes(1);
    expect(kept()).toBeUndefined();
  });

  it("ST-05 forgets the draft after it was saved to the profile", async () => {
    const { memory, kept } = recordingMemory();
    const service = createFakeProfileService([
      { id: "custom-1", name: "Kurz", profile: profileOf("factory") },
    ]);
    renderEditor({ memory, service, device: testDevice("custom-1") });
    await editorReady();
    flipStackedShocks();
    expect(kept()?.profileId).toBe("custom-1");
    fireEvent.click(screen.getByRole("button", { name: "Save to profile" }));
    await screen.findByText("No changes");
    expect(kept()).toBeUndefined();
  });

  it("ST-05 opens on the remembered profile with the remembered draft, still marked changed", async () => {
    const memory = createDraftMemory();
    const earlier = Symbol("earlier editor");
    memory.remember(TEST_DEVICE_INSTANCE_ID, earlier, {
      profileId: "als-training",
      draft: withFlippedStackedShocks(profileOf("als-training")),
    });
    memory.release(earlier);
    renderEditor({ memory, device: testDevice("aed-training") });
    await editorReady();
    expect(profileSelect().value).toBe("als-training");
    expectChangeCount(1);
    expect(screen.getByText(/^1 change · applies/u)).toBeTruthy();
    selectGroup(/^AED\d/u);
    expect(
      within(screen.getByTestId(`setting-${STACKED_SHOCKS}`)).getByText("• changed"),
    ).toBeTruthy();
  });

  it("ST-05 forgets the draft that a profile switch discarded, also when the other profile cannot be loaded", async () => {
    const { memory, kept } = recordingMemory();
    const service = createFakeProfileService();
    const api: ProfileApi = {
      ...service.api,
      get: (profileId, deviceId) =>
        profileId === "aed-training"
          ? Promise.resolve({ ok: false, failure: { code: "network", message: undefined } })
          : service.api.get(profileId, deviceId),
    };
    renderEditor({ memory, api });
    await editorReady();
    flipStackedShocks();
    expect(kept()?.profileId).toBe("factory");
    fireEvent.change(profileSelect(), { target: { value: "aed-training" } });
    fireEvent.click(
      within(await screen.findByRole("dialog", { name: "Discard changes?" })).getByRole("button", {
        name: "Discard",
      }),
    );
    await screen.findByText("The profile could not be loaded.");
    await waitFor(() => {
      expect(kept()).toBeUndefined();
    });
  });

  it("ST-05 starts from the loaded profile when nothing is remembered", async () => {
    renderEditor({ memory: createDraftMemory(), device: testDevice("als-training") });
    await editorReady();
    expectChangeCount(0);
  });
});

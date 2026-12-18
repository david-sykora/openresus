import { cleanup, fireEvent, render, screen, waitFor } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { AudioError, createRecordingAudioService } from "@openresus/device-sdk";
import type { AudioService, RecordingAudioService } from "@openresus/device-sdk";
import { catalogues, createTranslator } from "@openresus/i18n";
import { createFakeClock } from "@openresus/kernel";

import { TranslatorContext } from "../i18n/translator-context.js";
import { createRecordingLogger } from "../session/fixtures.test-support.js";
import { AudioUnlockHint } from "./AudioUnlockHint.js";

const HINT = "Click anywhere to enable sound";

afterEach(cleanup);

/** An audio service whose unlock the browser refuses a given number of times. */
interface RefusingAudio extends AudioService {
  readonly attempts: () => number;
}

function createRefusingAudio(refusals: number, error: Error): RefusingAudio {
  const base = createRecordingAudioService(createFakeClock(0));
  let attempts = 0;
  let unlocked = false;
  return {
    ...base,
    get isUnlocked(): boolean {
      return unlocked;
    },
    unlock: (): Promise<void> => {
      attempts += 1;
      if (attempts <= refusals) {
        return Promise.reject(error);
      }
      unlocked = true;
      return Promise.resolve();
    },
    attempts: (): number => attempts,
  };
}

function renderHint(audio: AudioService, locale = "en"): ReturnType<typeof createRecordingLogger> {
  const logger = createRecordingLogger();
  render(() => (
    <TranslatorContext.Provider value={createTranslator({ locale, catalogues })}>
      <AudioUnlockHint audio={audio} logger={logger} />
    </TranslatorContext.Provider>
  ));
  return logger;
}

function recordingAudio(): RecordingAudioService {
  return createRecordingAudioService(createFakeClock(0));
}

describe("audio unlock hint", () => {
  it("L15-SND-005 OQ-205 shows a one-line hint while audio is locked", () => {
    renderHint(recordingAudio());
    expect(screen.getByText(HINT)).toBeTruthy();
  });

  it("OQ-205 shows the hint in Czech for a Czech translator", () => {
    renderHint(recordingAudio(), "cs");
    const czech = createTranslator({ locale: "cs", catalogues }).t("common.deviceHost.audioHint");
    expect(czech).not.toBe(HINT);
    expect(screen.getByText(czech)).toBeTruthy();
    expect(screen.queryByText(HINT)).toBeNull();
  });

  it("L15-SND-005 unlocks audio and hides the hint on the first pointer event", async () => {
    const audio = recordingAudio();
    renderHint(audio);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByText(HINT)).toBeNull();
    await waitFor(() => {
      expect(audio.isUnlocked).toBe(true);
    });
  });

  it("L15-SND-005 unlocks audio and hides the hint on the first key event", async () => {
    const audio = recordingAudio();
    renderHint(audio);
    fireEvent.keyDown(document.body, { key: "a" });
    expect(screen.queryByText(HINT)).toBeNull();
    await waitFor(() => {
      expect(audio.isUnlocked).toBe(true);
    });
  });

  it("unlocks once and stops listening after the unlock succeeded", async () => {
    const audio = recordingAudio();
    renderHint(audio);
    fireEvent.pointerDown(document.body);
    await waitFor(() => {
      expect(audio.isUnlocked).toBe(true);
    });
    fireEvent.pointerUp(document.body);
    fireEvent.keyDown(document.body, { key: "b" });
    expect(audio.calls.filter((call) => call.type === "unlock")).toHaveLength(1);
  });

  it("ignores events of the same gesture while the unlock is pending", () => {
    const audio = createRefusingAudio(0, new Error("never used"));
    renderHint(audio);
    fireEvent.pointerDown(document.body);
    fireEvent.pointerUp(document.body);
    expect(audio.attempts()).toBe(1);
  });

  it("OQ-207 logs a refused unlock without its message and tries again on the next event", async () => {
    const audio = createRefusingAudio(1, new AudioError("CONTEXT_UNAVAILABLE", "secret detail"));
    const logger = renderHint(audio);
    fireEvent.pointerDown(document.body);
    await waitFor(() => {
      expect(logger.entries).toHaveLength(1);
    });
    expect(logger.entries[0]).toEqual({
      message: "Audio could not be unlocked",
      fields: { code: "CONTEXT_UNAVAILABLE" },
    });
    expect(screen.queryByText(HINT)).toBeNull();
    fireEvent.keyDown(document.body, { key: "c" });
    await waitFor(() => {
      expect(audio.isUnlocked).toBe(true);
    });
    expect(audio.attempts()).toBe(2);
  });

  it("OQ-207 logs an unknown failure with the code unknown", async () => {
    const logger = renderHint(createRefusingAudio(1, new Error("boom")));
    fireEvent.pointerDown(document.body);
    await waitFor(() => {
      expect(logger.entries).toHaveLength(1);
    });
    expect(logger.entries[0]?.fields).toEqual({ code: "unknown" });
  });

  it("stops listening when the hint is removed", () => {
    const audio = createRefusingAudio(0, new Error("never used"));
    renderHint(audio);
    cleanup();
    fireEvent.pointerDown(document.body);
    expect(audio.attempts()).toBe(0);
  });
});

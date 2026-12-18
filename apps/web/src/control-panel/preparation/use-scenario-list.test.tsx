import { cleanup, render, screen, waitFor } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, describe, expect, it } from "vitest";

import { catalogues } from "@openresus/i18n";
import type { TextLocale } from "@openresus/protocol";
import type { ScenarioListItem } from "@openresus/scenario-engine/authoring";

import { createTestServices } from "../../device-host/services.test-support.js";
import { createReactiveTranslator } from "../../i18n/reactive-translator.js";
import { TranslatorContext } from "../../i18n/translator-context.js";
import { createFakeInstructorClient } from "../client/fake-instructor-client.test-support.js";
import { detailOf, listItemOf } from "../scenario/scenario-fixtures.test-support.js";
import { createScenarioDetail, createScenarioList } from "./use-scenario-list.js";

import type { ScenarioCatalogue, ScenarioDetail } from "../client/scenario-catalogue.js";
import type { Component } from "solid-js";

afterEach(() => {
  cleanup();
});

/** A catalogue that answers in the language it is asked for and remembers what it was asked. */
function recordingCatalogue(asked: string[]): ScenarioCatalogue {
  return {
    list: (locale: TextLocale): Promise<readonly ScenarioListItem[]> => {
      asked.push(`list ${locale}`);
      return Promise.resolve([listItemOf("als-adult", { title: `title-${locale}` })]);
    },
    detail: (id: string, locale: TextLocale): Promise<ScenarioDetail> => {
      asked.push(`detail ${id} ${locale}`);
      return Promise.resolve(detailOf(id, { title: `detail-${locale}` }));
    },
  };
}

interface Rendered {
  readonly setLocale: (locale: "en" | "cs") => void;
  readonly asked: string[];
}

function renderLists(): Rendered {
  const asked: string[] = [];
  const base = createTestServices({ devices: [] });
  const fake = createFakeInstructorClient({
    clock: base.clock,
    startedAtMs: null,
    scenarios: recordingCatalogue(asked),
  });
  const [locale, setLocale] = createSignal<"en" | "cs">("en");
  const Probe: Component = () => {
    const list = createScenarioList(fake.client);
    const detail = createScenarioDetail(fake.client, () => "als-adult");
    return (
      <p>
        {list.status()}|
        {list
          .items()
          .map((item) => item.title)
          .join(",")}
        |{detail.detail()?.title ?? "-"}
      </p>
    );
  };
  render(() => (
    <TranslatorContext.Provider value={createReactiveTranslator(locale, () => catalogues)}>
      <Probe />
    </TranslatorContext.Provider>
  ));
  return { setLocale, asked };
}

describe("the scenario list and detail follow the language", () => {
  it("reads the list and the detail in the language of the app", async () => {
    const { asked } = renderLists();

    await waitFor(() => {
      expect(screen.getByText("ready|title-en|detail-en")).toBeTruthy();
    });
    expect(asked).toEqual(["list en", "detail als-adult en"]);
  });

  it("reads both again when the language changes and shows the new texts", async () => {
    const { asked, setLocale } = renderLists();
    await waitFor(() => {
      expect(screen.getByText("ready|title-en|detail-en")).toBeTruthy();
    });

    setLocale("cs");

    await waitFor(() => {
      expect(screen.getByText("ready|title-cs|detail-cs")).toBeTruthy();
    });
    expect(asked).toEqual(["list en", "detail als-adult en", "list cs", "detail als-adult cs"]);
  });
});

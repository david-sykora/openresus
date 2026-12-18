import { render } from "@solidjs/testing-library";
import { untrack } from "solid-js";

import { catalogues, createTranslator } from "@openresus/i18n";
import { findBuiltinScenario } from "@openresus/scenario-engine";
import { withImportedId } from "@openresus/scenario-engine/authoring";
import type { ScenarioDefinition } from "@openresus/scenario-engine/authoring";

import { createTestServices } from "../../device-host/services.test-support.js";
import { deviceRegistry } from "../../devices/registry.js";
import { TranslatorContext } from "../../i18n/translator-context.js";
import { ServicesContext } from "../../services/services-context.js";
import { testSnapshot } from "../../session/fixtures.test-support.js";
import {
  createFakeImports,
  createFakeInstructorClient,
} from "../client/fake-instructor-client.test-support.js";
import { catalogueOf, detailOf, listItemOf } from "../scenario/scenario-fixtures.test-support.js";
import { NOW_MS } from "../scenario/scenario.test-support.js";
import { monitor } from "./scenario-section.test-support.js";
import { ScenarioSection } from "./ScenarioSection.js";
import { createParticipants } from "./use-participants.js";
import { createScenarioList } from "./use-scenario-list.js";

import type {
  HttpPost,
  HttpPostOptions,
  HttpResponse,
  MediaQuery,
} from "../../services/app-services.js";
import type { FakeClient, FakeImports } from "../client/fake-instructor-client.test-support.js";
import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { ImportedScenarioEntry } from "../client/scenario-catalogue.js";
import type { Component } from "solid-js";

/** A request the test panel sent with `httpPost`. */
export interface PostCall {
  readonly path: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: unknown;
}

/** An answer of the fake server: a status and a JSON body. */
export interface PostReply {
  readonly status: number;
  readonly body: unknown;
}

/** The network fails before an answer arrives. */
export interface PostNetworkFailure {
  readonly network: true;
}

/** What the fake server answers to a post: a status and a JSON body, or a failure of the network. */
export type PostAnswer = PostReply | PostNetworkFailure;

/** What a test sets before it renders the setup section with the import. */
export interface ImportRenderOptions {
  /** The window is wider than `--split`: the drop area (SI-61). */
  readonly desktop?: boolean;
  readonly locale?: "en" | "cs" | "uk";
  /** The imports of the training at the start. */
  readonly imports?: readonly ImportedScenarioEntry[];
  /** `session:state.scenario` and the rest of the fake client. */
  readonly client?: Readonly<Record<string, unknown>> | undefined;
  /** The models of the connected monitors. */
  readonly models?: readonly string[];
  /** Decides the answer of each post; the default is a plain `404`. */
  readonly answer?: (call: PostCall, imports: FakeImports) => PostAnswer | Promise<PostAnswer>;
}

/** The mounted section and the handles of its fake world. */
export interface ImportRendered {
  readonly fake: FakeClient;
  readonly imports: FakeImports;
  readonly posts: PostCall[];
  readonly unmount: () => void;
}

/** A definition of a built-in scenario with the id of an import, as the client reads it back. */
export function importedDefinition(scenarioId: string, from = "als-adult"): ScenarioDefinition {
  const definition = findBuiltinScenario(from);
  if (definition === undefined) {
    throw new Error(`The built-in scenario ${from} does not exist`);
  }
  return withImportedId(definition, scenarioId);
}

/** An import entry of a test: a built-in definition under an import id. */
export function importedEntry(
  scenarioId: string,
  overrides: Partial<ImportedScenarioEntry> = {},
): ImportedScenarioEntry {
  return {
    scenarioId,
    fileName: "my-case.yaml",
    languages: ["cs"],
    warnings: [],
    definition: importedDefinition(scenarioId),
    ...overrides,
  };
}

/** Props of the component that mounts the section. */
interface SectionProps {
  readonly client: InstructorSessionClient;
}

/** A media query that matches. */
function matching(): MediaQuery {
  return {
    matches: true,
    addEventListener: (): void => undefined,
    removeEventListener: (): void => undefined,
  };
}

/** The built-in scenarios of the section tests. */
const ITEMS = [
  listItemOf("als-adult", { title: "ALS dospělý", summary: "Muž se zhroutil." }),
  listItemOf("post-rosc-adult", { title: "Péče po ROSC", category: "postRosc" }),
];

/** A file as the browser gives it: a name and the text, with a size that can be set apart. */
export function fileOf(name: string, text: string, size?: number): File {
  const file = new File([text], name, { type: "application/x-yaml" });
  if (size !== undefined) {
    Object.defineProperty(file, "size", { value: size });
  }
  return file;
}

/**
 * Mounts the section "Scenario" of the setup on a fake client with a fake server for the import:
 * the run has not started, no scenario is chosen unless the options say so, and each post is
 * answered by `options.answer` (tests only).
 *
 * @param options - The width, the language, the imports and the answers.
 */
export function renderImportSection(options: ImportRenderOptions = {}): ImportRendered {
  const base = createTestServices({ devices: deviceRegistry });
  base.clock.advanceBy(NOW_MS - base.clock.now());
  const posts: PostCall[] = [];
  const imports = createFakeImports(options.imports ?? []);
  const catalogue = catalogueOf(
    ITEMS,
    ITEMS.map((item) => detailOf(item.id, { title: item.title })),
  );
  const fake = createFakeInstructorClient({
    clock: base.clock,
    startedAtMs: null,
    scenario: null,
    snapshot: testSnapshot(1),
    scenarios: catalogue,
    imports,
    devices: (options.models ?? []).map((model, index) => monitor(model, index)),
    ...options.client,
  });
  const httpPost: HttpPost = (path, post: HttpPostOptions): Promise<HttpResponse> => {
    const call: PostCall = { path, headers: post.headers ?? {}, body: post.body };
    posts.push(call);
    const given = options.answer?.(call, imports) ?? { status: 404, body: { error: "notFound" } };
    return Promise.resolve(given).then((answer): HttpResponse => {
      if ("network" in answer) {
        throw new Error("The network is down");
      }
      return { status: answer.status, json: () => Promise.resolve(answer.body) };
    });
  };
  const services = {
    ...base.services,
    httpPost,
    matchMedia: options.desktop === true ? matching : base.services.matchMedia,
  };
  const translator = createTranslator({ locale: options.locale ?? "en", catalogues });
  const Section: Component<SectionProps> = (props) => {
    const client = untrack(() => props.client);
    return (
      <ScenarioSection
        client={client}
        list={createScenarioList(client)}
        participants={createParticipants(client)}
        token={"T".repeat(43)}
      />
    );
  };
  const rendered = render(() => (
    <TranslatorContext.Provider value={translator}>
      <ServicesContext.Provider value={services}>
        <Section client={fake.client} />
      </ServicesContext.Provider>
    </TranslatorContext.Provider>
  ));
  return { fake, imports, posts, unmount: rendered.unmount };
}

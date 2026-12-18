import { untrack } from "solid-js";

import { testSnapshot } from "../../session/fixtures.test-support.js";
import { deviceWire } from "../patient/pacing/pacing.test-support.js";
import { renderWithClient } from "../scenario/scenario.test-support.js";
import { ScenarioSection } from "./ScenarioSection.js";
import { createParticipants } from "./use-participants.js";
import { createScenarioList } from "./use-scenario-list.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { ScenarioCatalogue } from "../client/scenario-catalogue.js";
import type { Rendered } from "../scenario/scenario.test-support.js";
import type { Component } from "solid-js";

/** What a test sets about the section before it renders. */
export interface SectionOptions {
  readonly catalogue: ScenarioCatalogue;
  /** The models of the connected monitors, in join order; none by default. */
  readonly models?: readonly string[];
  /** `session:state.scenario` and the rest of the fake client; the manual mode by default. */
  readonly client?: Readonly<Record<string, unknown>>;
  readonly locale?: "en" | "cs";
}

/** Props of the component that mounts the section. */
interface SectionProps {
  readonly client: InstructorSessionClient;
}

/** A device of the session: joined and, unless said otherwise, connected. */
export function monitor(
  model: string,
  index: number,
  connected = true,
): Readonly<Record<string, unknown>> {
  return {
    ...deviceWire(`323e4567-e89b-42d3-a456-42661417400${String(index)}`, connected),
    deviceId: model,
  };
}

/**
 * Mounts the section "Scenario" on a fake client in the preparation (tests only): the run has not
 * started, no scenario is chosen unless the options say so and each given monitor model has a
 * connected device. The fake client records the commands and does not change `session:state`; a
 * test moves it with `fake.setScenario`, as the server's answer would.
 *
 * @param options - The catalogue, the monitors and the client state.
 */
export function renderSection(options: SectionOptions): Rendered {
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
  return renderWithClient((fake) => <Section client={fake.client} />, {
    ...(options.locale === undefined ? {} : { locale: options.locale }),
    client: {
      startedAtMs: null,
      scenario: null,
      snapshot: testSnapshot(1),
      scenarios: options.catalogue,
      devices: (options.models ?? []).map((model, index) => monitor(model, index)),
      ...options.client,
    },
  });
}

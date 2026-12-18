import { afterEach, describe, expect, it } from "vitest";

import { EventLogEntrySchema, PROTOCOL_VERSION, ScenarioProgressSchema } from "@openresus/protocol";
import type { ScenarioProgress, TextLocale } from "@openresus/protocol";

import { send } from "../run-record-fixtures.test-support.js";
import {
  advance,
  lastProgress,
  scenarioRoom,
  shock,
  storedLog,
} from "./scenario-room.test-support.js";

import type { GatewayHarness, TestClient } from "../fixtures.test-support.js";
import type { ScenarioRoom } from "./scenario-room.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

const SELECT_ALS = { type: "selectScenario", scenarioId: "als-adult" };

/** The `scenario:progress` views a client received so far, oldest first. */
async function viewsOf(client: TestClient): Promise<readonly ScenarioProgress[]> {
  await client.roundTrip();
  return client
    .payloads("scenario:progress")
    .map((payload) => ScenarioProgressSchema.parse(payload));
}

async function lastViewOf(client: TestClient): Promise<ScenarioProgress> {
  const last = (await viewsOf(client)).at(-1);
  if (last === undefined) {
    throw new Error("no scenario:progress was received");
  }
  return last;
}

/** A room with a second instructor. */
interface TwoInstructors {
  readonly room: ScenarioRoom;
  readonly second: TestClient;
}

/** A room with `als-adult` selected and a second instructor who joined in a language. */
async function roomWithSecondInstructor(locale?: TextLocale): Promise<TwoInstructors> {
  const room = await scenarioRoom(OPEN);
  await send(room, SELECT_ALS);
  const second = await room.harness.joinInstructor(room.session, locale);
  await second.roundTrip();
  return { room, second };
}

describe("the language of an instructor (SL-06)", () => {
  it("SL-06 an instructor that names no language gets the scenario in English", async () => {
    const { room } = await roomWithSecondInstructor();

    expect(await lastProgress(room)).toMatchObject({
      title: "ALS adult",
      clockName: "since the collapse",
    });
  });

  it("SL-06 an instructor that joins in Czech gets the whole view in Czech with its join", async () => {
    const { second } = await roomWithSecondInstructor("cs");

    const view = await lastViewOf(second);
    expect(view).toMatchObject({
      title: "ALS dospělý",
      clockName: "od kolapsu",
      status: "selected",
    });
    expect(view.current.title).toBe("VF – 1. cyklus");
    expect(view.phases.map((phase) => phase.title)[0]).toBe("VF – 1. cyklus");
  });

  it("SL-06 a refused language in the join is refused as an invalid payload", async () => {
    const { room } = await roomWithSecondInstructor();
    const client = await room.harness.connect();

    const result = await client.join({
      protocolVersion: PROTOCOL_VERSION,
      role: "instructor",
      sessionId: room.session.sessionId,
      instructorToken: room.session.instructorToken,
      locale: "de",
    });

    expect(result).toMatchObject({ ok: false, error: "invalidPayload" });
  });

  it("SL-06 a reconnect that joins again with its language gets the view in that language", async () => {
    const { room, second } = await roomWithSecondInstructor("cs");
    second.close();

    const again = await room.harness.joinInstructor(room.session, "cs");

    expect((await lastViewOf(again)).title).toBe("ALS dospělý");
  });

  it("SL-06 instructor:locale answers ok and the whole view in the new language at once", async () => {
    const { room } = await roomWithSecondInstructor();
    const before = (await viewsOf(room.instructor)).length;

    const result = await room.instructor.request("instructor:locale", { locale: "cs" });

    expect(result).toEqual({ ok: true });
    const views = await viewsOf(room.instructor);
    expect(views).toHaveLength(before + 1);
    expect(views.at(-1)).toMatchObject({ title: "ALS dospělý", status: "selected" });
  });

  it("SL-06 instructor:locale back to English gives the English view again", async () => {
    const { room } = await roomWithSecondInstructor();
    await room.instructor.request("instructor:locale", { locale: "cs" });

    expect(await room.instructor.request("instructor:locale", { locale: "en" })).toEqual({
      ok: true,
    });

    expect((await lastViewOf(room.instructor)).title).toBe("ALS adult");
  });

  it("SL-06 instructor:locale in the manual mode answers ok and sends no view", async () => {
    const room = await scenarioRoom(OPEN);
    await room.instructor.roundTrip();

    expect(await room.instructor.request("instructor:locale", { locale: "cs" })).toEqual({
      ok: true,
    });

    expect(await viewsOf(room.instructor)).toEqual([]);
  });

  it.each([
    { locale: "de" },
    { locale: "" },
    { locale: null },
    {},
    { locale: "cs", extra: 1 },
    "cs",
  ])("SL-06 SE-01 instructor:locale refuses the payload %j as invalid", async (payload) => {
    const { room } = await roomWithSecondInstructor();

    expect(await room.instructor.request("instructor:locale", payload)).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });
    expect((await lastViewOf(room.instructor)).title).toBe("ALS adult");
  });

  it("SL-06 SE-04 a device socket may not send instructor:locale", async () => {
    const { room } = await roomWithSecondInstructor();

    expect(await room.first.request("instructor:locale", { locale: "cs" })).toMatchObject({
      ok: false,
      error: "unauthorized",
    });
    expect(room.first.payloads("scenario:progress")).toEqual([]);
  });

  it("SL-06 a socket that has not joined may not send instructor:locale", async () => {
    const { room } = await roomWithSecondInstructor();
    const stranger = await room.harness.connect();

    expect(await stranger.request("instructor:locale", { locale: "cs" })).toMatchObject({
      ok: false,
      error: "unauthorized",
    });
  });

  it("SL-06 the language is not written to the run record", async () => {
    const { room } = await roomWithSecondInstructor("cs");
    const before = storedLog(room).length;

    await room.instructor.request("instructor:locale", { locale: "cs" });
    await room.instructor.request("instructor:locale", { locale: "en" });

    expect(storedLog(room)).toHaveLength(before);
    expect(JSON.stringify(storedLog(room))).not.toContain("locale");
  });
});

describe("one emission per language", () => {
  it("two instructors of different languages each get their own view of a change, once", async () => {
    const { room, second } = await roomWithSecondInstructor("cs");
    advance(room, 1000);
    const englishBefore = (await viewsOf(room.instructor)).length;
    const czechBefore = (await viewsOf(second)).length;

    await send(room, { type: "startRun" });
    advance(room, 5000);
    await shock(room, 150);

    const english = (await viewsOf(room.instructor)).slice(englishBefore);
    const czech = (await viewsOf(second)).slice(czechBefore);
    expect(english.length).toBeGreaterThan(0);
    expect(czech).toHaveLength(english.length);
    expect(english.at(-1)?.pending).toMatchObject({
      toTitle: "VF – cycle 2",
      reason: "Shock 150 J, condition ≥ 150 J",
    });
    expect(czech.at(-1)?.pending).toMatchObject({
      toTitle: "VF – 2. cyklus",
      reason: "Výboj 150 J, podmínka ≥ 150 J",
    });
    expect(czech.map((view) => view.status)).toEqual(english.map((view) => view.status));
  });

  it("the run log entry is one entry for both instructors, with the texts in every language", async () => {
    const { room, second } = await roomWithSecondInstructor("cs");
    advance(room, 1000);
    await send(room, { type: "startRun" });
    advance(room, 5000);
    await shock(room, 150);
    await room.instructor.roundTrip();
    await second.roundTrip();

    const proposedOf = (client: TestClient): readonly unknown[] =>
      client
        .payloads("event:logged")
        .map((payload) => EventLogEntrySchema.parse(payload))
        .filter((entry) => entry.type === "scenarioTransitionProposed");
    expect(proposedOf(second)).toEqual(proposedOf(room.instructor));
    expect(proposedOf(room.instructor)).toMatchObject([
      {
        payload: {
          toTitle: { en: "VF – cycle 2", cs: "VF – 2. cyklus" },
          reason: { en: "Shock 150 J, condition ≥ 150 J", cs: "Výboj 150 J, podmínka ≥ 150 J" },
        },
      },
    ]);
  });

  it("after a switch to Czech the instructor gets the changes in Czech only", async () => {
    const { room } = await roomWithSecondInstructor();
    await room.instructor.request("instructor:locale", { locale: "cs" });
    advance(room, 1000);
    const before = (await viewsOf(room.instructor)).length;

    await send(room, { type: "startRun" });
    advance(room, 5000);

    const after = (await viewsOf(room.instructor)).slice(before);
    expect(after.length).toBeGreaterThan(0);
    expect(after.every((view) => view.title === "ALS dospělý")).toBe(true);
  });

  it("when the Czech instructor leaves, the English one still gets every change", async () => {
    const { room, second } = await roomWithSecondInstructor("cs");
    second.close();
    advance(room, 1000);
    const before = (await viewsOf(room.instructor)).length;

    await send(room, { type: "startRun" });

    const after = (await viewsOf(room.instructor)).slice(before);
    expect(after.length).toBeGreaterThan(0);
    expect(after.every((view) => view.title === "ALS adult")).toBe(true);
  });

  it("a language switch in a running scenario keeps the phase, the marks and the timers", async () => {
    const { room } = await roomWithSecondInstructor();
    advance(room, 1000);
    await send(room, { type: "startRun" });
    advance(room, 5000);
    await shock(room, 150);
    const english = await lastProgress(room);

    await room.instructor.request("instructor:locale", { locale: "cs" });
    const czech = await lastViewOf(room.instructor);

    expect(czech.current.id).toBe(english.current.id);
    expect(czech.summary).toEqual(english.summary);
    expect(czech.pending?.transitionIndex).toBe(english.pending?.transitionIndex);
    expect(czech.pending?.remainingMs).toBe(english.pending?.remainingMs);
    expect(czech.current.tasks.map((task) => [task.id, task.state])).toEqual(
      english.current.tasks.map((task) => [task.id, task.state]),
    );
    expect(czech.current.title).not.toBe(english.current.title);
  });
});

describe("no view twice to the socket that asks", () => {
  it("a single instructor that switches away, lets the view change and switches back gets one view for the switch back", async () => {
    const room = await scenarioRoom(OPEN);
    await send(room, SELECT_ALS);
    await room.instructor.request("instructor:locale", { locale: "cs" });
    advance(room, 1000);
    await send(room, { type: "startRun" });
    advance(room, 5000);
    const before = (await viewsOf(room.instructor)).length;

    await room.instructor.request("instructor:locale", { locale: "en" });

    const after = await viewsOf(room.instructor);
    expect(after).toHaveLength(before + 1);
    expect(after.at(-1)).toMatchObject({ title: "ALS adult", status: "running" });
  });

  it("a single instructor that reconnects after the view changed gets one view with the join", async () => {
    const room = await scenarioRoom(OPEN);
    await send(room, SELECT_ALS);
    const second = await room.harness.joinInstructor(room.session, "cs");
    second.close();
    advance(room, 1000);
    await send(room, { type: "startRun" });
    advance(room, 5000);

    const again = await room.harness.joinInstructor(room.session, "cs");

    expect(await viewsOf(again)).toHaveLength(1);
  });

  it("with two instructors of the language the one that switches back gets one view and the other gets none it does not need", async () => {
    const { room, second } = await roomWithSecondInstructor();
    await room.instructor.request("instructor:locale", { locale: "cs" });
    advance(room, 1000);
    await send(room, { type: "startRun" });
    advance(room, 5000);
    const before = (await viewsOf(room.instructor)).length;
    const otherBefore = (await viewsOf(second)).length;

    await room.instructor.request("instructor:locale", { locale: "en" });

    expect(await viewsOf(room.instructor)).toHaveLength(before + 1);
    expect(await viewsOf(second)).toHaveLength(otherBefore);
  });
});

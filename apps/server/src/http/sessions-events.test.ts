import { afterEach, describe, expect, it } from "vitest";

import {
  ApiErrorSchema,
  CreateSessionResponseSchema,
  DeviceInstanceIdSchema,
  EventHistoryResponseSchema,
  SessionTimeMsSchema,
} from "@openresus/protocol";
import type { CreateSessionResponse, EventHistoryResponse } from "@openresus/protocol";

import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";
import { createTestServer } from "./fixtures.test-support.js";
import { EVENT_HISTORY_LIMIT, RATE_LIMIT_WINDOW_MS } from "./rate-limit.js";

import type { TestServer } from "./fixtures.test-support.js";
import type { LightMyRequestResponse } from "fastify";

const OPEN_SERVERS: TestServer[] = [];
const UNKNOWN_ID = "00000000-0000-4000-8000-000000000999";

afterEach(async () => {
  for (const server of OPEN_SERVERS.splice(0)) {
    await server.close();
  }
});

interface HistoryFixture {
  readonly server: TestServer;
  readonly session: CreateSessionResponse;
}

async function addSession(server: TestServer): Promise<CreateSessionResponse> {
  const response = await server.app.inject({
    method: "POST",
    url: "/api/sessions",
    payload: JSON.stringify({ allowedDevices: [FIXTURE_DEVICE_ID] }),
    headers: { "content-type": "application/json" },
  });
  return CreateSessionResponseSchema.parse(JSON.parse(response.body));
}

async function startSession(entries = 0): Promise<HistoryFixture> {
  const server = createTestServer();
  OPEN_SERVERS.push(server);
  const session = await addSession(server);
  for (let index = 0; index < entries; index += 1) {
    server.storage.eventLog.append(session.sessionId, {
      sessionTimeMs: SessionTimeMsSchema.parse(index * 10),
      source: "instructor",
      type: "runPaused",
      payload: {},
    });
  }
  return { server, session };
}

async function history(
  fixture: HistoryFixture,
  query = "",
  authorization: string | null = `Bearer ${fixture.session.instructorToken}`,
  id: string = fixture.session.sessionId,
): Promise<LightMyRequestResponse> {
  return fixture.server.app.inject({
    method: "GET",
    url: `/api/sessions/${id}/events${query}`,
    ...(authorization === null ? {} : { headers: { authorization } }),
  });
}

function pageOf(response: LightMyRequestResponse): EventHistoryResponse {
  expect(response.statusCode).toBe(200);
  return EventHistoryResponseSchema.parse(JSON.parse(response.body));
}

function seqs(page: EventHistoryResponse): readonly number[] {
  return page.entries.map((entry) => entry.seq);
}

describe("GET /api/sessions/:id/events paging", () => {
  it("answers an empty log with no entries and no next page", async () => {
    const fixture = await startSession();
    expect(pageOf(await history(fixture))).toEqual({ entries: [], nextAfterSeq: null });
  });

  it("answers a log that fits one page with all entries and no next page", async () => {
    const fixture = await startSession(3);
    const page = pageOf(await history(fixture));
    expect(seqs(page)).toEqual([1, 2, 3]);
    expect(page.nextAfterSeq).toBeNull();
  });

  it("answers a log of exactly one page with no next page", async () => {
    const fixture = await startSession(4);
    const page = pageOf(await history(fixture, "?limit=4"));
    expect(seqs(page)).toEqual([1, 2, 3, 4]);
    expect(page.nextAfterSeq).toBeNull();
  });

  it("names the afterSeq of the next page when the log goes on", async () => {
    const fixture = await startSession(5);
    const page = pageOf(await history(fixture, "?limit=2"));
    expect(seqs(page)).toEqual([1, 2]);
    expect(page.nextAfterSeq).toBe(2);
  });

  it("pages through several pages to every entry exactly once, in seq order", async () => {
    const fixture = await startSession(7);
    const all: number[] = [];
    let afterSeq: number | null = 0;
    let pages = 0;
    while (afterSeq !== null) {
      const page = pageOf(await history(fixture, `?afterSeq=${String(afterSeq)}&limit=3`));
      all.push(...seqs(page));
      afterSeq = page.nextAfterSeq;
      pages += 1;
    }
    expect(all).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(pages).toBe(3);
  });

  it("answers an afterSeq beyond the end with an empty page", async () => {
    const fixture = await startSession(3);
    expect(pageOf(await history(fixture, "?afterSeq=3"))).toEqual({
      entries: [],
      nextAfterSeq: null,
    });
    expect(pageOf(await history(fixture, "?afterSeq=1000000"))).toEqual({
      entries: [],
      nextAfterSeq: null,
    });
  });

  it("starts after the given seq", async () => {
    const fixture = await startSession(5);
    expect(seqs(pageOf(await history(fixture, "?afterSeq=2")))).toEqual([3, 4, 5]);
  });

  it("returns 200 entries at most when no limit is given", async () => {
    const fixture = await startSession(205);
    const page = pageOf(await history(fixture));
    expect(page.entries).toHaveLength(200);
    expect(page.nextAfterSeq).toBe(200);
  });

  it("accepts a limit of 1 and of 500", async () => {
    const fixture = await startSession(3);
    expect(pageOf(await history(fixture, "?limit=1")).entries).toHaveLength(1);
    expect(pageOf(await history(fixture, "?limit=500")).entries).toHaveLength(3);
  });

  it.each([
    ["a limit of 0", "?limit=0"],
    ["a limit of 501", "?limit=501"],
    ["a negative afterSeq", "?afterSeq=-1"],
    ["an afterSeq that is not a number", "?afterSeq=abc"],
    ["a limit with a fraction", "?limit=1.5"],
    ["an empty limit", "?limit="],
    ["an unknown parameter", "?offset=1"],
  ])("rejects %s with invalidPayload", async (_name, query) => {
    const fixture = await startSession(2);
    const response = await history(fixture, query);
    expect(response.statusCode).toBe(400);
    expect(ApiErrorSchema.parse(JSON.parse(response.body)).error).toBe("invalidPayload");
  });

  it("gives the entries the log has, with their payloads", async () => {
    const fixture = await startSession(1);
    const page = pageOf(await history(fixture));
    expect(page.entries[0]).toEqual({
      seq: 1,
      sessionTimeMs: 0,
      source: "instructor",
      type: "runPaused",
      payload: {},
    });
  });

  it("also works for an ended session that was not purged", async () => {
    const fixture = await startSession(2);
    fixture.server.storage.sessions.updateStatus(fixture.session.sessionId, "ended");
    expect(seqs(pageOf(await history(fixture)))).toEqual([1, 2]);
  });

  it("asks caches not to store the answer", async () => {
    const fixture = await startSession(1);
    expect((await history(fixture)).headers["cache-control"]).toBe("no-store");
  });
});

describe("GET /api/sessions/:id/events authorization", () => {
  function expectUnauthorized(response: LightMyRequestResponse): void {
    expect(response.statusCode).toBe(401);
    expect(ApiErrorSchema.parse(JSON.parse(response.body)).error).toBe("unauthorized");
  }

  it("answers unauthorized without an Authorization header", async () => {
    const fixture = await startSession(1);
    expectUnauthorized(await history(fixture, "", null));
  });

  it.each([
    ["a wrong token", "Bearer wrong"],
    ["an empty token", "Bearer "],
    ["another scheme", "Basic dXNlcjpwYXNz"],
  ])("answers unauthorized for %s", async (_name, header) => {
    const fixture = await startSession(1);
    expectUnauthorized(await history(fixture, "", header));
  });

  it("answers unauthorized for the token of another session", async () => {
    const fixture = await startSession(1);
    const other = await addSession(fixture.server);
    expectUnauthorized(await history(fixture, "", `Bearer ${other.instructorToken}`));
  });

  it("answers unauthorized, not notFound, for an unknown session", async () => {
    const fixture = await startSession();
    expectUnauthorized(await history(fixture, "", null, UNKNOWN_ID));
    expectUnauthorized(
      await history(fixture, "", `Bearer ${fixture.session.instructorToken}`, UNKNOWN_ID),
    );
  });

  it("does not accept the token in the query string", async () => {
    const fixture = await startSession(1);
    const response = await history(fixture, `?token=${fixture.session.instructorToken}`, null);
    expect(response.statusCode).toBe(400);
  });

  it("answers invalidPayload for an id that is not a UUID", async () => {
    const fixture = await startSession();
    const response = await history(fixture, "", `Bearer ${fixture.session.instructorToken}`, "x");
    expect(response.statusCode).toBe(400);
  });
});

describe("GET /api/sessions/:id/events rate limit", () => {
  it("allows 120 requests per minute and IP and rejects the 121st with rateLimited", async () => {
    const fixture = await startSession();
    expect(EVENT_HISTORY_LIMIT).toBe(120);
    for (let count = 0; count < 120; count += 1) {
      expect((await history(fixture)).statusCode).toBe(200);
    }
    const rejected = await history(fixture);
    expect(rejected.statusCode).toBe(429);
    expect(ApiErrorSchema.parse(JSON.parse(rejected.body)).error).toBe("rateLimited");
  });

  it("allows requests again when the minute is over", async () => {
    const fixture = await startSession();
    for (let count = 0; count < 121; count += 1) {
      await history(fixture);
    }
    fixture.server.clock.advanceBy(RATE_LIMIT_WINDOW_MS - 1);
    expect((await history(fixture)).statusCode).toBe(429);
    fixture.server.clock.advanceBy(1);
    expect((await history(fixture)).statusCode).toBe(200);
  });

  it("counts requests with a wrong token too", async () => {
    const fixture = await startSession();
    for (let count = 0; count < 120; count += 1) {
      await history(fixture, "", "Bearer wrong");
    }
    expect((await history(fixture)).statusCode).toBe(429);
  });
});

describe("GET /api/sessions/:id/events with the entries of the pause, the analysis and the hemodynamic state", () => {
  it("RP-08 returns runPaused, runResumed, rhythmAnalysed and hemodynamicsChanged unchanged", async () => {
    const fixture = await startSession();
    const instance = DeviceInstanceIdSchema.parse("223e4567-e89b-42d3-a456-426614174001");
    const entries = [
      { source: "instructor", type: "runPaused", payload: {} },
      { source: "instructor", type: "runResumed", payload: {} },
      { source: "instructor", type: "rhythmAnalysed", payload: { source: "instructor" } },
      {
        source: "device",
        type: "rhythmAnalysed",
        deviceInstanceId: instance,
        payload: { source: "device", deviceInstanceId: instance },
      },
      { source: "instructor", type: "hemodynamicsChanged", payload: { value: "unstable" } },
    ] as const;
    for (const [index, entry] of entries.entries()) {
      fixture.server.storage.eventLog.append(fixture.session.sessionId, {
        sessionTimeMs: SessionTimeMsSchema.parse(index * 1000),
        ...entry,
      });
    }

    const page = pageOf(await history(fixture));

    expect(
      page.entries.map(({ source, type, payload, deviceInstanceId }) => ({
        source,
        type,
        payload,
        ...(deviceInstanceId === undefined ? {} : { deviceInstanceId }),
      })),
    ).toEqual(entries);
  });
});

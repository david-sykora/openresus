import { describe, expect, it } from "vitest";

import { SessionIdSchema } from "@openresus/protocol";

import { createSessionEndFeed } from "./session-end-feed.js";

const FIRST = SessionIdSchema.parse("00000001-0000-4000-8000-000000000001");
const SECOND = SessionIdSchema.parse("00000001-0000-4000-8000-000000000002");

describe("createSessionEndFeed", () => {
  it("tells every listener which session ended", () => {
    const feed = createSessionEndFeed(() => undefined);
    const first: string[] = [];
    const second: string[] = [];
    feed.subscribe((sessionId) => first.push(sessionId));
    feed.subscribe((sessionId) => second.push(sessionId));
    feed.publish(FIRST);
    feed.publish(SECOND);
    expect(first).toEqual([FIRST, SECOND]);
    expect(second).toEqual([FIRST, SECOND]);
  });

  it("stops telling a listener that unsubscribed, also when it unsubscribes twice", () => {
    const feed = createSessionEndFeed(() => undefined);
    const heard: string[] = [];
    const stop = feed.subscribe((sessionId) => heard.push(sessionId));
    feed.publish(FIRST);
    stop();
    stop();
    feed.publish(SECOND);
    expect(heard).toEqual([FIRST]);
  });

  it("publishing without listeners does nothing", () => {
    expect(() => {
      createSessionEndFeed(() => undefined).publish(FIRST);
    }).not.toThrow();
  });

  it("reports a listener that throws and still tells the others", () => {
    const errors: unknown[] = [];
    const feed = createSessionEndFeed((error) => errors.push(error));
    const heard: string[] = [];
    const failure = new Error("listener failed");
    feed.subscribe(() => {
      throw failure;
    });
    feed.subscribe((sessionId) => heard.push(sessionId));
    feed.publish(FIRST);
    expect(errors).toEqual([failure]);
    expect(heard).toEqual([FIRST]);
  });
});

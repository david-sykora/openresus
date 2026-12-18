import { describe, expect, it } from "vitest";

import { DeviceInstanceIdSchema, SessionIdSchema } from "@openresus/protocol";

import { SessionPresence } from "./presence.js";

const SESSION = SessionIdSchema.parse("00000001-0000-4000-8000-000000000001");
const OTHER_SESSION = SessionIdSchema.parse("00000001-0000-4000-8000-000000000002");
const FIRST = DeviceInstanceIdSchema.parse("00000002-0000-4000-8000-000000000001");
const SECOND = DeviceInstanceIdSchema.parse("00000002-0000-4000-8000-000000000002");

describe("SessionPresence", () => {
  it("knows which device instances are connected, per session", () => {
    const presence = new SessionPresence();
    presence.addDevice(SESSION, FIRST, "socket-1");
    expect(presence.isDeviceConnected(SESSION, FIRST)).toBe(true);
    expect(presence.isDeviceConnected(SESSION, SECOND)).toBe(false);
    expect(presence.isDeviceConnected(OTHER_SESSION, FIRST)).toBe(false);
  });

  it("keeps an instance connected until its last socket is gone", () => {
    const presence = new SessionPresence();
    presence.addDevice(SESSION, FIRST, "socket-1");
    presence.addDevice(SESSION, FIRST, "socket-2");
    expect(presence.removeDevice(SESSION, FIRST, "socket-1")).toBe(false);
    expect(presence.isDeviceConnected(SESSION, FIRST)).toBe(true);
    expect(presence.removeDevice(SESSION, FIRST, "socket-2")).toBe(true);
    expect(presence.isDeviceConnected(SESSION, FIRST)).toBe(false);
  });

  it("removing an unknown socket or session changes nothing", () => {
    const presence = new SessionPresence();
    expect(presence.removeDevice(SESSION, FIRST, "socket-1")).toBe(false);
    presence.addDevice(SESSION, FIRST, "socket-1");
    expect(presence.removeDevice(SESSION, SECOND, "socket-1")).toBe(false);
    expect(presence.removeDevice(SESSION, FIRST, "socket-9")).toBe(false);
    expect(presence.isDeviceConnected(SESSION, FIRST)).toBe(true);
  });

  it("allows devices up to the limit and refuses one more", () => {
    const presence = new SessionPresence();
    expect(presence.canAddDevice(SESSION, FIRST, 1)).toBe(true);
    presence.addDevice(SESSION, FIRST, "socket-1");
    expect(presence.canAddDevice(SESSION, SECOND, 1)).toBe(false);
    expect(presence.canAddDevice(SESSION, SECOND, 2)).toBe(true);
  });

  it("does not count an instance that is already connected twice", () => {
    const presence = new SessionPresence();
    presence.addDevice(SESSION, FIRST, "socket-1");
    expect(presence.canAddDevice(SESSION, FIRST, 1)).toBe(true);
  });

  it("counts the devices of each session on their own", () => {
    const presence = new SessionPresence();
    presence.addDevice(SESSION, FIRST, "socket-1");
    expect(presence.canAddDevice(OTHER_SESSION, SECOND, 1)).toBe(true);
  });

  it("allows instructors up to the limit, and frees a place when one leaves", () => {
    const presence = new SessionPresence();
    expect(presence.canAddInstructor(SESSION, 2)).toBe(true);
    presence.addInstructor(SESSION, "socket-1", "en");
    presence.addInstructor(SESSION, "socket-2", "cs");
    expect(presence.canAddInstructor(SESSION, 2)).toBe(false);
    expect(presence.canAddInstructor(OTHER_SESSION, 2)).toBe(true);
    presence.removeInstructor(SESSION, "socket-1");
    presence.removeInstructor(OTHER_SESSION, "socket-1");
    expect(presence.canAddInstructor(SESSION, 2)).toBe(true);
  });

  it("clear forgets a session's clients", () => {
    const presence = new SessionPresence();
    presence.addDevice(SESSION, FIRST, "socket-1");
    presence.addInstructor(SESSION, "socket-2", "en");
    presence.clear(SESSION);
    expect(presence.isDeviceConnected(SESSION, FIRST)).toBe(false);
    expect(presence.canAddInstructor(SESSION, 1)).toBe(true);
  });

  it("lists the languages in use, once each, in the order of TEXT_LOCALES", () => {
    const presence = new SessionPresence();
    expect(presence.instructorLocales(SESSION)).toEqual([]);
    presence.addInstructor(SESSION, "socket-1", "cs");
    presence.addInstructor(SESSION, "socket-2", "cs");
    expect(presence.instructorLocales(SESSION)).toEqual(["cs"]);
    presence.addInstructor(SESSION, "socket-3", "en");
    expect(presence.instructorLocales(SESSION)).toEqual(["en", "cs"]);
    expect(presence.instructorLocales(OTHER_SESSION)).toEqual([]);
  });

  it("SL-06 changes the language of one socket, and a language nobody uses is gone", () => {
    const presence = new SessionPresence();
    presence.addInstructor(SESSION, "socket-1", "en");
    presence.addInstructor(SESSION, "socket-2", "cs");

    presence.setInstructorLocale(SESSION, "socket-2", "en");

    expect(presence.instructorLocale(SESSION, "socket-1")).toBe("en");
    expect(presence.instructorLocale(SESSION, "socket-2")).toBe("en");
    expect(presence.instructorLocales(SESSION)).toEqual(["en"]);
    presence.removeInstructor(SESSION, "socket-1");
    presence.removeInstructor(SESSION, "socket-2");
    expect(presence.instructorLocales(SESSION)).toEqual([]);
  });

  it("SL-06 ignores a language change of a socket that is not recorded and answers English for it", () => {
    const presence = new SessionPresence();

    presence.setInstructorLocale(SESSION, "unknown", "cs");

    expect(presence.instructorLocale(SESSION, "unknown")).toBe("en");
    expect(presence.instructorLocales(SESSION)).toEqual([]);
  });
});

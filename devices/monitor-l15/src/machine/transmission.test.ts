import { describe, expect, it } from "vitest";

import { factoryProfile } from "../setup-profile.js";
import { messageKeys, send, snapshotOf } from "./harness.test-support.js";
import { tap } from "./therapy-rig.test-support.js";
import {
  completeTwelveLead,
  openMenuOf,
  pressDial,
  startAcquisition,
  turnDial,
  twelveLeadMachine,
} from "./twelve-lead-rig.test-support.js";

import type { SetupProfile } from "../setup-profile.js";
import type { Harness } from "./harness.test-support.js";
import type { ActiveTransmission } from "./transmission-context.js";

/** The factory profile with transmission settings and the automatic transmission switched as given. */
function profile(
  transmission: Partial<SetupProfile["transmission"]>,
  autoTransmit = false,
): SetupProfile {
  return {
    ...factoryProfile,
    transmission: { ...factoryProfile.transmission, ...transmission },
    twelveLead: { ...factoryProfile.twelveLead, autoTransmit },
  };
}

const TWO_SITES: Partial<SetupProfile["transmission"]> = {
  sites: ["Cardiac centre", "Dispatch"],
  defaultSite: "Cardiac centre",
};

/** A device with a 12-lead behind it, so the 12-lead can be sent. */
function withAcquiredTwelveLead(setup: SetupProfile): Harness {
  const harness = twelveLeadMachine({}, { setup });
  startAcquisition(harness);
  completeTwelveLead(harness);
  return harness;
}

/** Presses TRANSMIT and `Send` (the first row). */
function transmitMenuSend(harness: Harness): void {
  tap(harness, "transmit");
  pressDial(harness);
}

function active(harness: Harness): ActiveTransmission | undefined {
  return snapshotOf(harness).context.transmission.active;
}

const keys = (harness: Harness): readonly string[] =>
  messageKeys(harness).filter((key) => /ransmi|onnecting|ttempting|noSites/.test(key));

describe("the Transmit menu (TX01, L15-REP-020)", () => {
  it("L15-REP-020 L15-CTL-041 TX01 TRANSMIT opens the Transmit menu, not the Not Implemented panel", () => {
    const harness = twelveLeadMachine({}, { setup: profile(TWO_SITES) });
    tap(harness, "transmit");
    expect(openMenuOf(harness)).toBe("transmit");
  });

  it("L15-REP-020 the report defaults to the profile (12-Lead) and the site to the default site", () => {
    const harness = withAcquiredTwelveLead(
      profile({ ...TWO_SITES, defaultReport: "eventSummary" }),
    );
    tap(harness, "transmit");
    transmitMenuSend(harness);
    harness.clock.advanceBy(10_000);
    expect(harness.actions.at(-1)).toMatchObject({
      type: "reportTransmitted",
      reportKind: "eventSummary",
      site: "Cardiac centre",
    });
  });

  it("L15-REP-020 the Site row offers the profile sites and the choice is used by the next Send", () => {
    const harness = withAcquiredTwelveLead(profile(TWO_SITES));
    tap(harness, "transmit");
    turnDial(harness, 1, 2);
    pressDial(harness);
    turnDial(harness, 1);
    pressDial(harness);
    expect(snapshotOf(harness).context.transmission.site).toBe("Dispatch");
    turnDial(harness, -1, 2);
    pressDial(harness);
    harness.clock.advanceBy(10_000);
    expect(harness.actions.at(-1)).toMatchObject({ site: "Dispatch" });
  });

  it("L15-REP-020 the default site is the first site when the profile has no default site", () => {
    const harness = withAcquiredTwelveLead(profile({ ...TWO_SITES, defaultSite: null }));
    transmitMenuSend(harness);
    expect(active(harness)?.site).toBe("Cardiac centre");
  });

  it("L15-REP-020 the menu closes after 30 s without input", () => {
    const harness = twelveLeadMachine({}, { setup: profile(TWO_SITES) });
    tap(harness, "transmit");
    harness.clock.advanceBy(29_999);
    expect(openMenuOf(harness)).toBe("transmit");
    harness.clock.advanceBy(1);
    expect(openMenuOf(harness)).toBeUndefined();
  });

  it("L15-REP-021 OQ-379 Send is not selectable for the 12-lead without an acquired 12-lead", () => {
    const harness = twelveLeadMachine({}, { setup: profile(TWO_SITES) });
    transmitMenuSend(harness);
    expect(openMenuOf(harness)).toBe("transmit");
    expect(active(harness)).toBeUndefined();
    expect(keys(harness)).toEqual([]);
  });

  it("L15-REP-021 OQ-379 the Event Summary can be sent without a 12-lead", () => {
    const harness = twelveLeadMachine({}, { setup: profile(TWO_SITES) });
    tap(harness, "transmit");
    turnDial(harness, 1);
    pressDial(harness);
    turnDial(harness, 1);
    pressDial(harness);
    turnDial(harness, -1);
    pressDial(harness);
    expect(active(harness)?.report).toBe("eventSummary");
  });
});

describe("the phases of a transmission (TX03, TX05, TX06, TX07, TX10, L15-REP-021)", () => {
  it("L15-REP-021 TX03 Send closes the menu and shows Attempting to Transmit for 2 s", () => {
    const harness = withAcquiredTwelveLead(profile(TWO_SITES));
    transmitMenuSend(harness);
    expect(openMenuOf(harness)).toBeUndefined();
    expect(keys(harness)).toEqual(["attemptingToTransmit"]);
    harness.clock.advanceBy(1999);
    expect(keys(harness)).toEqual(["attemptingToTransmit"]);
  });

  it("L15-REP-021 TX05 at 2 s Connecting to <site> follows for 3 s", () => {
    const harness = withAcquiredTwelveLead(profile(TWO_SITES));
    transmitMenuSend(harness);
    harness.clock.advanceBy(2000);
    expect(keys(harness)).toEqual(["connectingTo"]);
    const connecting = snapshotOf(harness).context.messages.active.find(
      (message) => message.key === "connectingTo",
    );
    expect(connecting?.params).toEqual({ site: "Cardiac centre" });
    harness.clock.advanceBy(2999);
    expect(keys(harness)).toEqual(["connectingTo"]);
  });

  it("L15-REP-021 TX06 TX10 OQ-194 at 5 s Transmitting to <site> shows with 0, 20, 40, 60 and 80 percent", () => {
    const harness = withAcquiredTwelveLead(profile(TWO_SITES));
    transmitMenuSend(harness);
    harness.clock.advanceBy(5000);
    const percents: number[] = [];
    const percentNow = (): number => {
      const message = snapshotOf(harness).context.messages.active.find(
        (entry) => entry.key === "transmittedPercent",
      );
      return Number(message?.params["percent"]);
    };
    expect(keys(harness)).toEqual(expect.arrayContaining(["transmittingTo", "transmittedPercent"]));
    percents.push(percentNow());
    for (let second = 1; second <= 4; second += 1) {
      harness.clock.advanceBy(999);
      expect(percentNow()).toBe(percents.at(-1));
      harness.clock.advanceBy(1);
      percents.push(percentNow());
    }
    expect(percents).toEqual([0, 20, 40, 60, 80]);
  });

  it("L15-REP-021 TX07 at 10 s Transmission Completed shows for 3 s and reportTransmitted goes to the server once", () => {
    const harness = withAcquiredTwelveLead(profile(TWO_SITES));
    const before = harness.actions.length;
    transmitMenuSend(harness);
    harness.clock.advanceBy(9999);
    expect(harness.actions).toHaveLength(before);
    harness.clock.advanceBy(1);
    expect(keys(harness)).toEqual(["transmissionCompleted"]);
    const sent = harness.actions.slice(before);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      type: "reportTransmitted",
      reportKind: "twelveLead",
      site: "Cardiac centre",
    });
    harness.clock.advanceBy(2999);
    expect(keys(harness)).toEqual(["transmissionCompleted"]);
    harness.clock.advanceBy(1);
    expect(keys(harness)).toEqual([]);
    harness.clock.advanceBy(30_000);
    expect(harness.actions.slice(before)).toHaveLength(1);
  });

  it("L15-REP-021 the report is sent at 13 s from the press, then the region is idle again", () => {
    const harness = withAcquiredTwelveLead(profile(TWO_SITES));
    transmitMenuSend(harness);
    harness.clock.advanceBy(13_000);
    expect(snapshotOf(harness).matches({ on: { transmission: "idle" } })).toBe(true);
    expect(active(harness)).toBeUndefined();
  });

  it("L15-REP-024 TX07 the device log gets Transmission complete", () => {
    const harness = withAcquiredTwelveLead(profile(TWO_SITES));
    transmitMenuSend(harness);
    harness.clock.advanceBy(10_000);
    expect(harness.logs.map((entry) => entry.text)).toContain("Transmission complete");
  });

  it("L15-REP-021 a second Send while a transmission runs does nothing", () => {
    const harness = withAcquiredTwelveLead(profile(TWO_SITES));
    transmitMenuSend(harness);
    harness.clock.advanceBy(3000);
    transmitMenuSend(harness);
    expect(keys(harness)).toEqual(["connectingTo"]);
  });
});

describe("cancel, no sites and power off (TX02, TX09, L15-REP-022, L15-REP-023)", () => {
  it.each([
    ["attempting", 1000],
    ["connecting", 3000],
    ["transmitting", 7000],
  ] as const)(
    "L15-REP-022 TX09 Cancel... while %s ends it with Transmission Cancelled for 3 s and logs it",
    (_state, atMs) => {
      const harness = withAcquiredTwelveLead(profile(TWO_SITES));
      const before = harness.actions.length;
      transmitMenuSend(harness);
      harness.clock.advanceBy(atMs);
      tap(harness, "transmit");
      turnDial(harness, 1, 3);
      pressDial(harness);
      expect(openMenuOf(harness)).toBeUndefined();
      expect(keys(harness)).toEqual(["transmissionCancelled"]);
      expect(harness.logs.map((entry) => entry.text)).toContain("Transmission cancelled");
      harness.clock.advanceBy(3000);
      expect(keys(harness)).toEqual([]);
      harness.clock.advanceBy(30_000);
      expect(harness.actions.slice(before)).toHaveLength(0);
    },
  );

  it("L15-REP-022 OQ-380 Cancel... with no transmission closes the menu and does nothing else", () => {
    const harness = twelveLeadMachine({}, { setup: profile(TWO_SITES) });
    tap(harness, "transmit");
    turnDial(harness, 1, 3);
    pressDial(harness);
    expect(openMenuOf(harness)).toBeUndefined();
    expect(keys(harness)).toEqual([]);
    expect(harness.logs.map((entry) => entry.text)).not.toContain("Transmission cancelled");
  });

  it("L15-REP-023 TX02 Send with no sites shows No Sites Defined for 3 s", () => {
    const harness = withAcquiredTwelveLead(profile({ sites: [], defaultSite: null }));
    transmitMenuSend(harness);
    expect(openMenuOf(harness)).toBeUndefined();
    expect(keys(harness)).toEqual(["noSitesDefined"]);
    expect(active(harness)).toBeUndefined();
    harness.clock.advanceBy(2999);
    expect(keys(harness)).toEqual(["noSitesDefined"]);
    harness.clock.advanceBy(1);
    expect(keys(harness)).toEqual([]);
  });

  it("L15-REP-021 a power off ends a transmission without a report", () => {
    const harness = withAcquiredTwelveLead(profile(TWO_SITES));
    const before = harness.actions.filter((action) => action.type === "reportTransmitted").length;
    transmitMenuSend(harness);
    harness.clock.advanceBy(4000);
    send(harness, { type: "press.on" });
    harness.clock.advanceBy(3000);
    send(harness, { type: "release.on" });
    harness.clock.advanceBy(60_000);
    expect(harness.actions.filter((action) => action.type === "reportTransmitted")).toHaveLength(
      before,
    );
  });
});

describe("the automatic transmission (L15-SET-080, AQ15)", () => {
  it("L15-SET-080 L15-L12-011 on, with a default site, a finished 12-lead starts a transmission to the default site without the menu", () => {
    const harness = twelveLeadMachine({}, { setup: profile(TWO_SITES, true) });
    startAcquisition(harness);
    completeTwelveLead(harness);
    expect(openMenuOf(harness)).toBeUndefined();
    expect(keys(harness)).toEqual(["attemptingToTransmit"]);
    harness.clock.advanceBy(10_000);
    expect(harness.actions.at(-1)).toMatchObject({
      type: "reportTransmitted",
      reportKind: "twelveLead",
      site: "Cardiac centre",
    });
  });

  it("L15-SET-080 off: nothing is sent", () => {
    const harness = twelveLeadMachine({}, { setup: profile(TWO_SITES, false) });
    startAcquisition(harness);
    completeTwelveLead(harness);
    expect(keys(harness)).toEqual([]);
    expect(active(harness)).toBeUndefined();
  });

  it("L15-SET-080 on but without a default site: nothing is sent", () => {
    const harness = twelveLeadMachine(
      {},
      { setup: profile({ ...TWO_SITES, defaultSite: null }, true) },
    );
    startAcquisition(harness);
    completeTwelveLead(harness);
    expect(keys(harness)).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  DeviceActionSchema,
  EventLogEntrySchema,
  InstructorCommandSchema,
  SOCKET_EVENTS,
} from "@openresus/protocol";

import { forwardedEventName, MAX_EVENT_NAME_LENGTH } from "./event-names.js";
import { ALLOWED_PROPERTY_KEYS, EXCLUDED_PROPERTY_KEYS } from "./property-allowlist.js";
import {
  entryPayloadFields,
  entryPayloadLeaves,
  isBoundedValue,
  messageFields,
  messageLeaves,
  payloadFields,
  payloadLeaves,
  staleKeys,
  typeOf,
  undecidedFields,
  unboundedAllowedFields,
  variantsOf,
} from "./schema-walk.test-support.js";

/** Every field of every forwarded message, with the schema of its value. */
const PROTOCOL_LEAVES = [
  ...messageLeaves(InstructorCommandSchema),
  ...messageLeaves(DeviceActionSchema),
  ...entryPayloadLeaves(EventLogEntrySchema),
  ...payloadLeaves(SOCKET_EVENTS.clientToServer["instructor:locale"].payload),
];

/**
 * Allowed fields whose string is bounded by a refinement function, not by a pattern the walk can see:
 * `ChecklistIdSchema` accepts a catalogue key or `scenario:<key>:v<n>` (`isChecklistKey`). The test
 * fails when an entry is no longer unbounded, so the list cannot go stale.
 */
const REVIEWED_BY_REFINEMENT: readonly string[] = ["checklistId"];

const DECIDED: readonly string[] = [...ALLOWED_PROPERTY_KEYS, ...EXCLUDED_PROPERTY_KEYS];

const LOCALE_PAYLOAD = SOCKET_EVENTS.clientToServer["instructor:locale"].payload;

/** Every field of every message the app forwards, as the allowlist names it. */
const PROTOCOL_FIELDS: readonly string[] = [
  ...new Set([
    ...messageFields(InstructorCommandSchema),
    ...messageFields(DeviceActionSchema),
    ...entryPayloadFields(EventLogEntrySchema),
    ...payloadFields(LOCALE_PAYLOAD),
  ]),
];

describe("the allowlist and the protocol schemas", () => {
  it("AE-03 walks every variant of the three unions and the language announcement", () => {
    expect(variantsOf(InstructorCommandSchema).length).toBeGreaterThan(30);
    expect(variantsOf(DeviceActionSchema)).toHaveLength(12);
    expect(variantsOf(EventLogEntrySchema).length).toBeGreaterThan(50);
    expect(PROTOCOL_FIELDS).toEqual(
      expect.arrayContaining(["vitals.hr", "outcome.kind", "locale"]),
    );
    expect(PROTOCOL_FIELDS.filter((field) => field.split(".").length > 2)).toEqual([]);
  });

  it("AE-03 decides every field of the instructor commands, the device actions, the entries of the event log and the language announcement", () => {
    expect(undecidedFields(PROTOCOL_FIELDS, DECIDED)).toEqual([]);
  });

  it("AE-03 names no field that no schema has", () => {
    expect(staleKeys(PROTOCOL_FIELDS, DECIDED)).toEqual([]);
  });

  it("AE-03 fails for a field that the allowlist does not decide (a fixture schema)", () => {
    const fixture = z.discriminatedUnion("type", [
      z.strictObject({ type: z.literal("known"), rateBpm: z.number() }),
      z.strictObject({
        type: z.literal("novelty"),
        brandNewField: z.string(),
        nested: z.strictObject({ undecidedChild: z.number(), rateBpm: z.number() }),
      }),
    ]);
    expect(undecidedFields(messageFields(fixture), DECIDED)).toEqual([
      "brandNewField",
      "nested.undecidedChild",
      "nested.rateBpm",
    ]);
  });

  it("AE-03 fails for a decided key that a fixture schema does not have", () => {
    const fixture = z.discriminatedUnion("type", [
      z.strictObject({ type: z.literal("known"), rateBpm: z.number() }),
    ]);
    const stale = staleKeys(messageFields(fixture), ["rateBpm", "removedField"]);
    expect(stale).toEqual(["removedField"]);
  });

  it("AE-03 sees through optional, nullable and union wrappers, and treats a list or a record as one field", () => {
    const fixture = z.strictObject({
      a: z.number().optional(),
      b: z.string().nullable(),
      c: z.array(z.string()),
      d: z.record(z.string(), z.number()),
      e: z.union([z.literal(1), z.literal(2)]),
      f: z.union([z.strictObject({ x: z.number() }), z.strictObject({ y: z.number() })]),
      g: z.strictObject({ deeper: z.strictObject({ leaf: z.number() }) }),
    });
    expect(payloadFields(fixture)).toEqual(["a", "b", "c", "d", "e", "f.x", "f.y", "g.deeper"]);
  });

  it("AE-03 decides every key exactly once", () => {
    expect(new Set(DECIDED).size).toBe(DECIDED.length);
  });

  it("AE-02 gives every event the protocol can produce a name of at most 50 characters", () => {
    const names = [
      ...variantsOf(InstructorCommandSchema).map((variant) =>
        forwardedEventName("instructor", typeOf(variant)),
      ),
      forwardedEventName("instructor", "locale"),
      ...variantsOf(DeviceActionSchema).map((variant) =>
        forwardedEventName("device", typeOf(variant)),
      ),
      ...variantsOf(EventLogEntrySchema).map((variant) =>
        forwardedEventName("device-event", typeOf(variant)),
      ),
    ];
    // `setAttachment` has two variants with the same type.
    expect(new Set(names).size).toBeGreaterThan(90);
    expect(names.filter((name) => name.length > MAX_EVENT_NAME_LENGTH)).toEqual([]);
  });

  it("AE-03 allows no key that any message fills with unbounded text: every allowed field is a boolean, a number, an enum, a literal or a string with a pattern, but the reviewed refinement", () => {
    expect(unboundedAllowedFields(PROTOCOL_LEAVES, ALLOWED_PROPERTY_KEYS)).toEqual(
      REVIEWED_BY_REFINEMENT,
    );
  });

  it("AE-03 fails for an allowed key that a fixture message fills with free text", () => {
    const fixture = z.discriminatedUnion("type", [
      z.strictObject({ type: z.literal("known"), kind: z.enum(["a", "b"]), value: z.boolean() }),
      z.strictObject({
        type: z.literal("novelty"),
        value: z.string(),
        mode: z.string().max(10),
        source: z.array(z.string()),
        nested: z.strictObject({ rateBpm: z.record(z.string(), z.string()) }),
      }),
    ]);
    expect(
      unboundedAllowedFields(messageLeaves(fixture), [
        "kind",
        "value",
        "mode",
        "source",
        "nested.rateBpm",
      ]),
    ).toEqual(["value", "mode", "source", "nested.rateBpm"]);
  });

  it("AE-03 accepts the bounded kinds of value, also behind optional, nullable and a union", () => {
    const pattern = z.string().regex(/^[a-z-]+$/u);
    expect(isBoundedValue(z.boolean())).toBe(true);
    expect(isBoundedValue(z.int().min(0))).toBe(true);
    expect(isBoundedValue(z.enum(["a", "b"]))).toBe(true);
    expect(isBoundedValue(z.literal("x"))).toBe(true);
    expect(isBoundedValue(pattern.optional())).toBe(true);
    expect(isBoundedValue(pattern.nullable())).toBe(true);
    expect(
      isBoundedValue(z.union([z.literal(1), z.number().min(0).max(100), z.literal("absent")])),
    ).toBe(true);
    expect(isBoundedValue(z.uuid())).toBe(true);
    expect(isBoundedValue(z.string())).toBe(false);
    expect(isBoundedValue(z.string().max(5))).toBe(false);
    expect(isBoundedValue(z.union([z.literal(1), z.string()]))).toBe(false);
    expect(isBoundedValue(z.array(z.number()))).toBe(false);
  });

  it("AE-03 throws for a payload it cannot read, so that no field is skipped without a decision", () => {
    const intersection = z.intersection(
      z.strictObject({ a: z.number() }),
      z.strictObject({ b: z.number() }),
    );
    const lazy = z.lazy(() => z.strictObject({ a: z.number() }));
    expect(() => payloadFields(intersection)).toThrow(/cannot read/u);
    expect(() => payloadFields(lazy)).toThrow(/cannot read/u);
    expect(() => payloadFields(z.record(z.string(), z.number()))).toThrow(/cannot read/u);
    expect(() => payloadLeaves(z.string())).toThrow(/cannot read/u);
    expect(() => variantsOf(z.union([z.strictObject({ a: z.number() }), z.string()]))).toThrow(
      /cannot read/u,
    );
    const entries = z.discriminatedUnion("type", [
      z.strictObject({ type: z.literal("e"), payload: intersection }),
    ]);
    expect(() => entryPayloadFields(entries)).toThrow(/cannot read/u);
    expect(() => messageFields(z.number())).toThrow(/cannot read/u);
  });

  it("AE-03 reads an object without fields and a union of objects", () => {
    expect(payloadFields(z.strictObject({}))).toEqual([]);
    expect(
      payloadFields(
        z.union([z.strictObject({ a: z.number() }), z.strictObject({ b: z.number() })]),
      ),
    ).toEqual(["a", "b"]);
  });
});

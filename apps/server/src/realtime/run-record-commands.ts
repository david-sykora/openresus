import type { AckFailure, Checklist, InstructorCommand, SessionTimeMs } from "@openresus/protocol";
import { findBuiltinCatalogueItem } from "@openresus/timeline";

import { rejection } from "./ack.js";
import { refuseCorrectionTarget } from "./run-record-targets.js";

import type { GatewayContext } from "./gateway-context.js";
import type { JoinedInstructor } from "./socket-types.js";

/** The instructor commands that write to the run record. */
export type RunRecordCommandType =
  | "recordEvent"
  | "amendEvent"
  | "retractEvent"
  | "annotateEvent"
  | "markCriterion"
  | "setCategoryNote";

interface RunRecordCommandTag {
  readonly type: RunRecordCommandType;
}

/** An instructor command that writes to the run record. */
export type RunRecordCommand = Extract<InstructorCommand, RunRecordCommandTag>;

const RUN_RECORD_COMMAND_TYPES: ReadonlySet<string> = new Set<RunRecordCommandType>([
  "recordEvent",
  "amendEvent",
  "retractEvent",
  "annotateEvent",
  "markCriterion",
  "setCategoryNote",
]);

/**
 * Tells whether an instructor command writes to the run record.
 *
 * @param command - A validated command.
 * @returns `true` for `recordEvent`, the corrections, the checklist commands and `setCategoryNote`.
 */
export function isRunRecordCommand(command: InstructorCommand): command is RunRecordCommand {
  return RUN_RECORD_COMMAND_TYPES.has(command.type);
}

/**
 * The time a command says something happened at must not be in the future of the session, nor
 * before the run started once it has.
 */
function refuseTime(
  instructor: JoinedInstructor,
  stated: SessionTimeMs | undefined,
): AckFailure | undefined {
  if (stated === undefined) {
    return undefined;
  }
  if (stated > instructor.active.time.now()) {
    return rejection("invalidPayload", "The time is in the future");
  }
  const { startedAtMs } = instructor.active.run.state();
  return startedAtMs !== null && stated < startedAtMs
    ? rejection("invalidPayload", "The time is before the run started")
    : undefined;
}

interface RecordEventTag {
  readonly type: "recordEvent";
}

function refuseRecordEvent(
  instructor: JoinedInstructor,
  command: Extract<RunRecordCommand, RecordEventTag>,
): AckFailure | undefined {
  if (command.catalogueItemId !== undefined) {
    const item = findBuiltinCatalogueItem(command.catalogueItemId);
    if (item === undefined) {
      return rejection("notFound", "Unknown catalogue item");
    }
    if (command.route !== undefined && !item.routes.includes(command.route)) {
      return rejection("invalidPayload", "This item has no such route");
    }
    if (item.freeText === true && command.text === undefined) {
      return rejection("invalidPayload", "This item needs a text");
    }
  }
  return refuseTime(instructor, command.occurredAtMs);
}

/** The checklist of the run: the one the selected scenario compiles to, none without a scenario. */
function selectedChecklist(
  context: GatewayContext,
  instructor: JoinedInstructor,
): Checklist | undefined {
  return context.scenarios.find(instructor.sessionId)?.checklist;
}

function refuseMarkCriterion(
  context: GatewayContext,
  instructor: JoinedInstructor,
  criterionId: string,
  atMs: SessionTimeMs | undefined,
): AckFailure | undefined {
  if (instructor.active.checklist.id() === null) {
    return rejection("conflict", "No checklist is selected");
  }
  const checklist = selectedChecklist(context, instructor);
  if (!(checklist?.items.some((item) => item.id === criterionId) ?? false)) {
    return rejection("notFound", "Unknown criterion");
  }
  return refuseTime(instructor, atMs);
}

function refuseSetCategoryNote(
  context: GatewayContext,
  instructor: JoinedInstructor,
  categoryId: string,
): AckFailure | undefined {
  const checklist = selectedChecklist(context, instructor);
  return (checklist?.categories.some((category) => category.id === categoryId) ?? false)
    ? undefined
    : rejection("notFound", "Unknown category");
}

/**
 * The refusals of a command that writes to the run record, checked against the session before the
 * command is logged. The messages are fixed text: they never echo what the instructor sent.
 *
 * - `recordEvent`: an unknown catalogue item is `notFound`; a route the item does not list, or no
 *   text for an item that needs one, is `invalidPayload`; so is a time (`occurredAtMs`) after the
 *   session time or before the run started.
 * - `amendEvent`, `retractEvent`, `annotateEvent`: see `refuseCorrectionTarget`; an amended time
 *   follows the rule of `occurredAtMs`.
 * - `markCriterion`: no selected checklist is `conflict`; a criterion the checklist does not have
 *   is `notFound`; `atMs` follows the rule of `occurredAtMs`. With a scenario selected the
 *   checklist is the one the scenario compiles to.
 * - `setCategoryNote`: the category must belong to the checklist of the selected scenario (the
 *   phases and the extra groups), else `notFound`; without a scenario there is none.
 *
 * @param context - The gateway.
 * @param instructor - The sender.
 * @param command - A validated command that writes to the run record.
 * @returns The failure to send, or `undefined` when the command may be logged.
 */
export function refuseRunRecordCommand(
  context: GatewayContext,
  instructor: JoinedInstructor,
  command: RunRecordCommand,
): AckFailure | undefined {
  const { eventLog } = context.storage;
  switch (command.type) {
    case "recordEvent":
      return refuseRecordEvent(instructor, command);
    case "amendEvent":
      return (
        refuseCorrectionTarget(eventLog, instructor.sessionId, command.type, command.targetSeq) ??
        refuseTime(instructor, command.occurredAtMs)
      );
    case "retractEvent":
    case "annotateEvent":
      return refuseCorrectionTarget(
        eventLog,
        instructor.sessionId,
        command.type,
        command.targetSeq,
      );
    case "markCriterion":
      return refuseMarkCriterion(context, instructor, command.criterionId, command.atMs);
    case "setCategoryNote":
      return refuseSetCategoryNote(context, instructor, command.categoryId);
  }
}

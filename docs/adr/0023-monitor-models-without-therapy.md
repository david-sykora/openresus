# 0023 Monitor models without therapy and the scenarios they can run

Status: accepted (2026-12-13); decision 4 superseded by 0028

## Context

Both monitors of 1.0 are monitor/defibrillators. The protocol, the control panel and the scenarios
assume that the session's monitor can shock, pace, synchronise and analyse:

- `DEVICE_ACTION_LIMITS` requires pacing and shock ranges for every model;
- the control panel always shows the pacing card, the next-shock section, the pads switch, the
  therapy cable control and the energy and metronome chips;
- 9 of the 26 built-in scenarios wait for therapy events (`defibrillate`, `syncChanged`,
  `pacingCaptured`, `analysisStarted`).

MonitorB8 is a bedside patient monitor without therapy and without batteries
(`docs/devices/monitor-b8/`, MD-2 and MD-6). Nothing in the platform states what a model can do;
the only per-model capability tables are `ALLOWED_DEVICE_ACTIONS`, `DEVICE_KINDS` and the battery
slots of `CONDITIONS_VIEWS`.

## Decision

1. `@openresus/protocol` gets an explicit table
   `MONITOR_CAPABILITIES: Record<DeviceId, MonitorCapabilities>` (`shock`, `pacing`, `sync`,
   `analysis`, `metronome`, `therapyCable`, `batteries`). A new model does not compile without a
   conscious entry, and a test ties every flag to `ALLOWED_DEVICE_ACTIONS`, the conditions schema
   and the battery slots, so the table cannot drift from the registries the server already
   enforces.
2. `DEVICE_ACTION_LIMITS` allows a model without pacing or shock ranges (`null`); the server's
   checks skip a missing range as they already do for an action the model may not send.
3. The control panel hides the therapy parts for a session in which no monitor of the session can
   use them (the union of the session's model and the models of the joined devices): the pacing
   card, the next-shock section, the pads switch, the therapy cable control and the energy and
   metronome chips of the profile card. It hides the battery levels for a model without batteries.
   The CPR switch and the dock's analysis row stay: they are team actions, not functions of the
   monitor.
4. A scenario's required device actions are derived from its matchers (`pacingCaptured` counts as
   `pacingChanged`), never from a hand-written list. The server refuses to select a scenario whose
   required actions the session's monitor model cannot send, and refuses to change the monitor
   model to one that cannot run the selected scenario, each with its own refusal reason. The
   scenario picker shows such scenarios disabled, with an explanation that names what is missing.
5. A model without therapy sends no therapy action; `ALLOWED_DEVICE_ACTIONS` already enforces it.

## Consequences

- MonitorL15 and MonitorC3 behave exactly as before; their baselines do not change.
- A session with MonitorB8 offers 17 of the 26 built-in scenarios (the 7 that wait only for
  `twelveLeadAcquired` stay available).
- Later models (a pump, a ventilator, a defibrillator-only device) state their capabilities in the
  same table.

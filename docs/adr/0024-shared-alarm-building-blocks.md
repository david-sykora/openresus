# 0024 Shared alarm building blocks in the device SDK

Status: accepted (2026-12-13)

## Context

The alarm systems of MonitorL15 and MonitorC3 are specified but deferred (both behave as with the
alarms off). MonitorB8 has an alarm system
(`docs/devices/monitor-b8/05-alarms.md`). The pieces that are naturally shared belong into
`packages/device-sdk`, without changing the behaviour of the other two monitors. The SDK offers the
audio service, tone tables and sound status, a list menu reducer and the rotary control; it has no
alarm or blink helper (MonitorL15 has its own flash phase).

## Decision

1. A new pure subpath `@openresus/device-sdk/alarms` holds the model-independent parts:
   - the limit check of a value against a low and a high limit (with `OFF`);
   - the alarm evaluator (onset delay, latching, priority, from the injected clock);
   - the ranking of active alarms (priority, then newest first);
   - the audio-pause state (duration, remaining time, cancel, breakthrough);
   - the selection of the tone of the highest active priority;
   - the blink phase from the clock.
2. These functions are pure and take time from the injected `Clock`; they know no device texts,
   colours or tone frequencies. A device supplies its alarm catalogue, priorities, delays, tones
   and look.
3. MonitorB8 is the first user. MonitorL15 and MonitorC3 do not import the subpath, so
   their behaviour and baselines are unchanged; they can use it when their alarm systems are
   implemented.
4. Alarm state is device-side state (ADR 0004). Alarms are not sent to the server; no new
   device action.

## Consequences

- The subpath has its own tests and counts towards the coverage of `packages/device-sdk`.
- `docs/architecture/device-sdk.md` lists the subpath next to `/stage`, `/controls`, `/sweep`,
  `/twelve-lead` and `/shock-advisory`.
- Showing alarms in the run record or the debriefing needs a new decision.

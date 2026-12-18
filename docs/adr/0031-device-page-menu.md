# 0031 A menu on the device page and a free bar under the portrait stage

Status: accepted (2026-12-13)

Supersedes: nothing. It adds to ADR 0003, 0026 and 0029: the device page gets one control of the
app outside the device, and `FixedStage` gets one optional input for the portrait stage.

## Context

A participant's device page (`/d/:code/:deviceId`) shows only the device. Outside the stage the
host draws three texts that let pointer events through: the connection state (top left), "Sound
off" (top right, `?sound=off`) and the audio unlock hint (bottom right). To change the device,
leave the training, go back to the home page or mute the sound, a participant today has to edit
the address or close the tab. A button in the bottom-left corner of every monitor can open a
menu with these four things, in the look of the participant's picker.

The bottom-left corner is free on every device with art: the stage is letterboxed in a neutral
margin at most window shapes, and at a window of exactly its aspect the corner of the stage is the
device frame. MonitorG1 has no art (ADR 0029): its landscape stage reaches the bottom-left corner
with the NIBP card, and its portrait stage has no free area at all (G1-STG-018), so a button in
the corner would cover the pacing block.

## Decision

1. **The menu belongs to the page, not to the device.** `DeviceHost` draws a round menu button
   44 x 44 px, 12 px from the bottom-left corner of the window, after the device stage and outside
   every stage, in app CSS with design tokens (CSS Modules, not the device rules UI-01..UI-06). It
   opens the shared `Dialog` in the `adaptive` presentation. No device package, device
   specification, machine or protocol message changes: the menu uses what the page already has
   (the audio service of the page, the router, `SessionClient.leave()`).
2. **Leaving uses the existing disconnect.** "Leave training" and "Home page" end the page's
   session client with `leave()` (the socket disconnects and the server marks the device not
   connected, as when a tab is closed). Joining again uses the existing join with the same client
   id. The server and the protocol do not change.
3. **A free bar under the portrait stage.** `FixedStage` takes an optional `portraitReserveBottom`
   (px). While the portrait stage is in force, the stage is scaled and centred into the host minus
   that bar at the bottom. The orientation is still chosen from the whole host, so the bar cannot
   switch the orientation back and forth near a square window. A landscape stage and every device
   without a `portraitStage` ignore it. `DeviceHost` passes the bar that the menu button needs.
   `FixedStage` stays the only code that reads the viewport (UI-04), and the stage itself (its
   size, layout and `pxPerMm`) does not change.

## Consequences

- Every device page has the menu, also on the Raspberry Pi appliance (no kiosk special case).
- The visual baselines of the device pages keep their pixels: the existing captures hide the
  button with a screenshot stylesheet, and the menu has baselines of its own. The MonitorG1
  portrait baselines change once, because the portrait stage is scaled a little smaller.
- On a MonitorG1 in landscape the translucent button lies over the bottom-left corner of the NIBP
  card (the start of the cuff pressure bar); no control is covered.
- A later change that adds a page control near the bottom-left corner, or a device whose art has a
  control in that corner, must check the overlap guard of the menu.

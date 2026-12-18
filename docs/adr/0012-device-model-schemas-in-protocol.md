# 0012 Device model schemas live in the protocol package

Status: accepted

## Context

The server owns the sessions, the storage and the routing of what the instructor sends to a device.
To store a setup profile, send one to a device or check a device command, it has to validate
content that is specific to a device model (a MonitorL15 profile has MonitorL15 fields). The
setup profile schema lived in the device package. The dependency rules
(`server-has-no-ui`, `devices-are-isolated`) forbid the server to import a device package, because
it holds Solid components, the statechart and the screen. So the server could only store a profile
as unchecked JSON, and a device command had one union for every model.

## Decision

- The content a server must validate for a device model lives in `@openresus/protocol` under
  `src/devices/<device-id>/`: the setup profile schema (with its groups and value lists), the
  built-in setup profiles and the device commands of the model. The device status and the device
  conditions stay with the other protocol schemas.
- Three registries tie the models together: `SETUP_PROFILE_SCHEMAS`, `BUILTIN_SETUP_PROFILES` and
  `DEVICE_COMMAND_SCHEMAS`. Each `satisfies Readonly<Record<DeviceId, ...>>`, so a new device id
  without an entry does not compile. The server and the session client look up the schema by the
  device id of the instance they handle.
- A device package re-exports what it needs under the names it always used, so its code keeps its
  imports. It keeps everything the server does not need: the machine, the screen, and later the
  field descriptors of its settings editor.
- Moving a schema is a pure move: the tests move with the code, and nothing in the behaviour of a
  device changes.
- Built-in profile ids are kebab-case (`factory`, `aed-training`), like every other setup profile
  id, so that the one id schema validates built-in and custom ids.

## Consequences

- The server validates profiles, stores them with a schema check on write and read, and sends a
  snapshot of the values to the device.
- The protocol package grows by the schema of every device model, and a change to a model's profile
  is a protocol change (the version is incremented when the wire format changes). Device-specific
  rules stay in the device package.
- The device SDK hands the command type of its model to the device (`DeviceCommands`), and the
  session client validates `device:command` with the schema of the model it joined as.
- A second device model adds a folder under `src/devices/` and one entry in each registry; nothing
  else in the protocol changes.
- See "Device commands" in `docs/architecture/protocol.md` and "Setup profiles" in
  `docs/architecture/persistence-and-auth.md`.

## Notes

**Note (1.0).** Adding a device model takes more than the folder and one entry per
registry that the last consequence names. The protocol part is step 3 of "Adding a device
(checklist)" in `docs/architecture/device-sdk.md`. A model also needs its entry in the device
registry of the web app and in two per-model tables of the control panel (`readerOf` and
`LEVEL_HINTS`). The checklist lists every place.

import { describe, expect, it } from "vitest";

import { chargeTimeMs } from "../therapy/charge-time.js";
import { MANUAL_ENERGIES_J } from "../therapy/energy-list.js";
import {
  actionsOfType,
  chargeFully,
  hold,
  letGo,
  manualRig,
  selectEnergy,
  shockLit,
  soundLog,
  tapKey,
  therapyOf,
} from "./manual-rig.test-support.js";

describe("MonitorD3 charging", () => {
  it.each(MANUAL_ENERGIES_J)(
    "D3-MAN-029 D3-MAN-033 charge done at the charge time of %i J and not 1 ms before",
    (energy) => {
      const rig = manualRig();
      selectEnergy(rig, energy);
      tapKey(rig, "charge");
      rig.advance(chargeTimeMs(energy) - 1);
      expect(therapyOf(rig).charge?.phase).toBe("charging");
      rig.advance(1);
      expect(therapyOf(rig).charge?.phase).toBe("charged");
    },
  );

  it("D3-MAN-025 D3-MAN-030 charge starts charging and tone-charging with the charge time as the sweep length at the charge-tone volume", () => {
    const rig = manualRig({ manual: { chargeToneVolume: "high" } });
    tapKey(rig, "charge");
    expect(therapyOf(rig).charge).toMatchObject({ phase: "charging", energyJ: 200 });
    expect(rig.sound.chargings).toEqual([{ chargeTimeS: 2.9, volume: "high" }]);
  });

  it.each(["high", "med", "low"] as const)(
    "D3-SET-454 D3-SND-018 the charge tones play at the volume %s",
    (volume) => {
      const rig = manualRig({ manual: { chargeToneVolume: volume } });
      chargeFully(rig);
      expect(rig.sound.chargings.at(0)?.volume).toBe(volume);
      expect(
        rig.sound.plays.filter((play) => play.id === "tone-charge-done").map((play) => play.volume),
      ).toEqual([volume]);
    },
  );

  it("D3-MAN-033 at charge done tone-charging stops and tone-charge-done starts at once, in this order", () => {
    const rig = manualRig();
    tapKey(rig, "charge");
    rig.advance(2900);
    const log = soundLog(rig);
    expect(log.slice(-2)).toEqual(["stop tone-charging", "play tone-charge-done"]);
  });

  it("D3-MAN-035 the Shock key light flashes at 2 Hz from charge done: lit 0.25 s, dark 0.25 s, dark before and after", () => {
    const rig = manualRig();
    tapKey(rig, "charge");
    rig.advance(2899);
    expect(shockLit(rig)).toBe(false);
    rig.advance(1);
    expect(shockLit(rig)).toBe(true);
    rig.advance(249);
    expect(shockLit(rig)).toBe(true);
    rig.advance(1);
    expect(shockLit(rig)).toBe(false);
    rig.advance(250);
    expect(shockLit(rig)).toBe(true);
    rig.send({ type: "therapy.disarm" });
    expect(shockLit(rig)).toBe(false);
  });

  it("D3-MAN-026 charge with the pads cable unplugged does nothing: no charging, no tone, no text", () => {
    const rig = manualRig({ simulation: { therapyCable: false } });
    const before = rig.log.length;
    tapKey(rig, "charge");
    rig.advance(10_000);
    expect(therapyOf(rig).charge).toBeUndefined();
    expect(therapyOf(rig).manual?.message).toBeUndefined();
    expect(rig.log.slice(before)).toEqual([]);
  });

  it("D3-MAN-026 D3-SET-042 the instructor's cable condition decides: unplugged gives no charge, plugged again charges", () => {
    const rig = manualRig();
    rig.send({ type: "server.setTherapyCable", connected: false, source: "instructor" });
    tapKey(rig, "charge");
    expect(therapyOf(rig).charge).toBeUndefined();
    rig.send({ type: "server.setTherapyCable", connected: true, source: "instructor" });
    tapKey(rig, "charge");
    expect(therapyOf(rig).charge?.phase).toBe("charging");
  });

  it("D3-MAN-032 charge while charging or charged has no effect: no restart, no tone, the auto-disarm time is not restarted", () => {
    const rig = manualRig();
    tapKey(rig, "charge");
    rig.advance(1000);
    const filling = therapyOf(rig).charge;
    const before = rig.log.length;
    tapKey(rig, "charge");
    expect(therapyOf(rig).charge).toBe(filling);
    rig.advance(1900);
    expect(therapyOf(rig).charge?.phase).toBe("charged");
    const disarmAt = therapyOf(rig).charge?.doneAtMs;
    rig.advance(30_000);
    tapKey(rig, "charge");
    expect(therapyOf(rig).charge?.doneAtMs).toBe(disarmAt);
    expect(rig.sound.chargings).toHaveLength(1);
    expect(rig.log.slice(before).filter((line) => line === "play tone-key")).toEqual([]);
  });

  it.each([30, 120] as const)(
    "D3-MAN-036 D3-MAN-037 D3-SET-452 the auto disarm after %i s from charge done removes the charge at its exact edge and shows Charge Removed",
    (seconds) => {
      const rig = manualRig({ manual: { autoDisarmS: seconds } });
      chargeFully(rig);
      rig.advance(seconds * 1000 - 1);
      expect(therapyOf(rig).charge?.phase).toBe("charged");
      rig.advance(1);
      expect(therapyOf(rig).charge).toBeUndefined();
      expect(therapyOf(rig).manual?.message?.kind).toBe("chargeRemoved");
      expect(soundLog(rig)).toContain("stop tone-charge-done");
      expect(shockLit(rig)).toBe(false);
      expect(actionsOfType(rig, "defibrillate")).toEqual([]);
    },
  );

  it("D3-MAN-036 keys, steps at the end of the list and Enter Sync do not restart the auto-disarm time", () => {
    const rig = manualRig({ manual: { autoDisarmS: 30, defaultEnergyAdu: 360 } });
    chargeFully(rig);
    rig.advance(20_000);
    tapKey(rig, "energyUp");
    rig.send({ type: "sync.enter" });
    rig.send({ type: "sync.confirm" });
    rig.send({ type: "sync.exit" });
    rig.advance(10_000);
    expect(therapyOf(rig).charge).toBeUndefined();
    expect(therapyOf(rig).manual?.message?.kind).toBe("chargeRemoved");
  });

  it("D3-MAN-041 Charge Removed shows for 5 s and then the ready state, at the exact edge", () => {
    const rig = manualRig();
    chargeFully(rig);
    rig.send({ type: "therapy.disarm" });
    rig.advance(4999);
    expect(therapyOf(rig).manual?.message?.kind).toBe("chargeRemoved");
    rig.advance(1);
    expect(therapyOf(rig).manual?.message).toBeUndefined();
  });

  it.each(["charging", "charged"] as const)(
    "D3-MAN-038 D3-MAN-040 D3-MAN-060 Disarm while %s removes the charge, stops the tone, switches the light off and sends no action",
    (phase) => {
      const rig = manualRig();
      tapKey(rig, "charge");
      rig.advance(phase === "charging" ? 1000 : 2900);
      rig.send({ type: "press.soft1" });
      rig.send({ type: "release.soft1" });
      expect(therapyOf(rig).charge).toBeUndefined();
      expect(therapyOf(rig).manual?.message?.kind).toBe("chargeRemoved");
      expect(soundLog(rig)).toContain(
        phase === "charging" ? "stop tone-charging" : "stop tone-charge-done",
      );
      expect(shockLit(rig)).toBe(false);
      expect(rig.actions.filter((action) => action.type !== "powerChanged")).toEqual([]);
    },
  );

  it.each(["charging", "charged"] as const)(
    "D3-MAN-039 unplugging the pads cable while %s removes the charge and shows Charge Removed",
    (phase) => {
      const rig = manualRig();
      tapKey(rig, "charge");
      rig.advance(phase === "charging" ? 1000 : 2900);
      rig.send({ type: "server.setTherapyCable", connected: false, source: "instructor" });
      expect(therapyOf(rig).charge).toBeUndefined();
      expect(therapyOf(rig).manual?.message?.kind).toBe("chargeRemoved");
      rig.advance(10_000);
      expect(rig.actions.filter((action) => action.type !== "powerChanged")).toEqual([]);
    },
  );

  it("D3-MAN-060 charge, charge done and every removal send no device action", () => {
    const rig = manualRig();
    chargeFully(rig);
    rig.advance(70_000);
    expect(rig.actions.filter((action) => action.type !== "powerChanged")).toEqual([]);
  });

  it("D3-MAN-040 a setting change exactly at charge done: the energy key at that moment sees the charge done and removes it with the tone stop", () => {
    const rig = manualRig();
    tapKey(rig, "charge");
    rig.advance(2899);
    rig.advance(1);
    hold(rig, "energyUp");
    letGo(rig, "energyUp");
    expect(therapyOf(rig).charge).toBeUndefined();
    expect(soundLog(rig).filter((line) => line.startsWith("stop"))).toEqual([
      "stop tone-charging",
      "stop tone-charge-done",
    ]);
  });

  it("D3-MAN-024 a category change at charge done minus 1 ms and at charge done: the charge of the same energy stays and the tones are those of the state at that moment", () => {
    for (const lead of [1, 0]) {
      const rig = manualRig({ manual: { defaultEnergyAdu: 100, defaultEnergyPed: 100 } });
      tapKey(rig, "charge");
      rig.advance(1240 - lead);
      rig.send({ type: "category.set", category: "pediatric" });
      expect(therapyOf(rig).charge?.phase).toBe(lead === 1 ? "charging" : "charged");
      rig.advance(lead);
      expect(therapyOf(rig).charge?.phase).toBe("charged");
      expect(soundLog(rig).filter((line) => line === "play tone-charge-done")).toHaveLength(1);
      expect(soundLog(rig).filter((line) => line.startsWith("stop"))).toEqual([
        "stop tone-charging",
      ]);
    }
  });

  it("D3-MAN-037 D3-MAN-039 the pads cable unplugged exactly when the auto disarm is due: one removal, one Charge Removed and one stop of the tone", () => {
    const rig = manualRig({ manual: { autoDisarmS: 30 } });
    chargeFully(rig);
    rig.advance(30_000);
    rig.send({ type: "server.setTherapyCable", connected: false, source: "instructor" });
    expect(therapyOf(rig).charge).toBeUndefined();
    expect(therapyOf(rig).manual?.message?.kind).toBe("chargeRemoved");
    expect(soundLog(rig).filter((line) => line === "stop tone-charge-done")).toHaveLength(1);
    rig.advance(60_000);
    expect(therapyOf(rig).manual?.message).toBeUndefined();
  });

  it("D3-MAN-007 the mode knob turned exactly at charge done: the charge is removed and tone-charge-done stops after it started", () => {
    const rig = manualRig();
    tapKey(rig, "charge");
    rig.advance(2900);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(soundLog(rig).slice(-3)).toEqual([
      "stop tone-charging",
      "play tone-charge-done",
      "stop tone-charge-done",
    ]);
    expect(therapyOf(rig).manual).toBeUndefined();
    rig.advance(120_000);
    expect(rig.actions.some((action) => action.type === "defibrillate")).toBe(false);
  });

  it("D3-MAN-044 D3-MAN-041 a message that ends exactly when a key acts: the ready state shows with the new energy and the old timer does not end the next message early", () => {
    const rig = manualRig();
    chargeFully(rig);
    tapKey(rig, "shock");
    rig.advance(5000);
    expect(therapyOf(rig).manual?.message).toBeUndefined();
    chargeFully(rig);
    rig.send({ type: "therapy.disarm" });
    rig.advance(4999);
    expect(therapyOf(rig).manual?.message?.kind).toBe("chargeRemoved");
    rig.advance(1);
    expect(therapyOf(rig).manual?.message).toBeUndefined();
  });
});

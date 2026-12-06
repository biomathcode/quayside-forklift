import test from "node:test";
import assert from "node:assert/strict";
import { createSimulation, FORK_CENTER } from "../src/simulation.js";
import {
  createTelemetry,
  TELEMETRY_EVENT_CAPACITY,
  TELEMETRY_SAMPLE_CAPACITY,
} from "../src/telemetry.js";

function step(sim, telemetry, input = {}, steps = 1) {
  for (let index = 0; index < steps; index += 1) {
    sim.update(1 / 60, input);
    telemetry.update(input);
  }
}

function driveTo(sim, telemetry, z) {
  for (let index = 0; index < 900 && Math.abs(z - sim.player.z) > 0.07; index += 1) {
    const offset = z - sim.player.z;
    step(sim, telemetry, { drive: Math.sign(offset) * Math.min(1, Math.abs(offset) * 0.33) });
  }
  step(sim, telemetry, {}, 24);
  assert.ok(Math.abs(z - sim.player.z) < 0.15);
}

function interact(sim, telemetry) {
  const result = sim.interact();
  telemetry.recordInteraction(result);
  return result;
}

test("exports versioned SI stage data and samples at exactly five Hz of simulation time", () => {
  const sim = createSimulation(2);
  const telemetry = createTelemetry(sim, { now: () => new Date("2026-01-01T00:00:00Z") });
  for (const duration of [0.13, 0.07, 0.11, 0.12, 0.14, 0.13]) {
    sim.update(duration, { lift: 1 });
    telemetry.update({ lift: 1 });
  }
  telemetry.update();
  const data = JSON.parse(telemetry.toJSON());
  assert.equal(data.schema, "quayside.shift.telemetry");
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.shift.stageId, 3);
  assert.equal(data.shift.startedAtUtc, "2026-01-01T00:00:00.000Z");
  assert.deepEqual(data.samples.map((sample) => sample.simTimeSeconds), [0, 0.2, 0.4, 0.6]);
  assert.equal(data.coordinateFrame.positionUnit, "m");
  assert.equal(data.coordinateFrame.yawUnit, "rad");
  assert.equal(data.samples.at(-1).forklift.liftSpeedMetersPerSecond, 1.6);
  assert.equal(data.samples.at(-1).controls.lift, 1);
  assert.equal(data.world.initialCargo.length, 4);
  assert.equal(data.world.obstacles.find(({ id }) => id === "high-rack-out").heightMeters, 1.15);
  assert.equal(data.latestSnapshot.bays.find(({ id }) => id === "C3↑").status, "awaiting_support");
  assert.deepEqual(data.events.map(({ type }) => type), ["start"]);

  const lines = telemetry.toCSV().trimEnd().split("\r\n");
  const headers = lines[0].split(",");
  assert.ok(headers.includes("sim_time_s"));
  assert.ok(headers.includes("lift_speed_m_s"));
  assert.equal(lines.length, data.samples.length + 1);
  assert.equal(lines.at(-1).split(",")[headers.indexOf("sim_time_s")], "0.6");
});

test("records pickup, staging and delivery once and calculates handling KPIs", () => {
  const sim = createSimulation();
  const telemetry = createTelemetry(sim);
  const warning = interact(sim, telemetry);
  assert.equal(warning.kind, "warning");
  telemetry.recordInteraction(warning);
  interact(sim, telemetry);
  assert.equal(telemetry.getEvents().filter(({ type }) => type === "warning").length, 1);

  driveTo(sim, telemetry, -FORK_CENTER);
  assert.match(interact(sim, telemetry).text, /secured/);
  assert.equal(telemetry.getSnapshot().cargo[0].status, "carried");
  driveTo(sim, telemetry, 5 - FORK_CENTER);
  assert.match(interact(sim, telemetry).text, /set down/);
  assert.equal(telemetry.getSnapshot().cargo[0].status, "staged");
  assert.match(interact(sim, telemetry).text, /secured/);
  driveTo(sim, telemetry, 14 - FORK_CENTER);
  const delivery = interact(sim, telemetry);
  assert.equal(delivery.kind, "success");
  telemetry.recordInteraction(delivery);

  const summary = telemetry.getSummary();
  const events = telemetry.getEvents();
  assert.deepEqual(events.map(({ type }) => type), ["start", "warning", "pickup", "set_down", "pickup", "place"]);
  assert.equal(summary.placedLoads, 1);
  assert.equal(summary.completedCycles, 1);
  assert.ok(summary.distanceMeters > summary.loadedDistanceMeters);
  assert.ok(summary.loadedDistanceMeters > 13.5);
  assert.ok(summary.averageHandlingCycleSeconds > 0);
  assert.equal(telemetry.getSnapshot().bays[0].occupiedByCargoId, "AL-01");
  assert.equal(events.at(-1).cargoId, "AL-01");
  assert.equal(events.at(-1).bayId, "A1");
});

test("reports one contact for sustained pressure and another after backing away", () => {
  const sim = createSimulation(1);
  Object.assign(sim.player, { x: 0, z: -5, yaw: 0 });
  const telemetry = createTelemetry(sim);
  step(sim, telemetry, { drive: 1 }, 240);
  assert.equal(telemetry.getSummary().contacts, 1);
  assert.ok(telemetry.getSummary().impactCount >= 1);
  step(sim, telemetry, { drive: -1 }, 55);
  step(sim, telemetry, { drive: 1 }, 200);
  assert.equal(telemetry.getSummary().contacts, 2);
  assert.equal(telemetry.getEvents().filter(({ type }) => type === "contact").length, 2);
});

test("bounds samples and events while retaining chronological history and lifetime KPIs", () => {
  const sim = createSimulation(0);
  const telemetry = createTelemetry(sim);
  const count = TELEMETRY_SAMPLE_CAPACITY + 12;
  for (let tick = 1; tick <= count; tick += 1) {
    sim.elapsed = tick / 5;
    sim.player.x = tick / 10;
    telemetry.update();
    if (tick <= TELEMETRY_EVENT_CAPACITY + 7) {
      telemetry.recordInteraction({ kind: "warning", serial: tick, text: `Test warning ${tick}` });
    }
  }
  const data = telemetry.getExport();
  assert.equal(data.samples.length, TELEMETRY_SAMPLE_CAPACITY);
  assert.equal(data.sampling.droppedSamples, 13);
  assert.equal(data.samples[0].simTimeSeconds, 2.6);
  assert.equal(data.samples.at(-1).simTimeSeconds, count / 5);
  assert.equal(data.events.length, TELEMETRY_EVENT_CAPACITY);
  assert.equal(data.sampling.droppedEvents, 8);
  assert.equal(data.events[0].sequence, 9);
  assert.equal(data.events.at(-1).sequence, TELEMETRY_EVENT_CAPACITY + 8);
  assert.equal(data.summary.distanceMeters, count / 10);
});

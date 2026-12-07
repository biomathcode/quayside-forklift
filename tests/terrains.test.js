import assert from 'node:assert/strict';
import test from 'node:test';
import { CARGO, STAGES, TERRAINS } from '../src/stages.js';
import { createSimulation, FORK_CENTER, MIN_LIFT } from '../src/simulation.js';

function step(sim, input, frames = 1) {
  for (let i = 0; i < frames; i += 1) {
    sim.update(1 / 60, input);
  }
}

test('all six stages have valid terrain definitions and unobstructed spawns', () => {
  assert.equal(STAGES.length, 6);
  for (let index = 0; index < STAGES.length; index += 1) {
    const stage = STAGES[index];
    assert.ok(TERRAINS[stage.terrain], `Stage ${stage.id} terrain should exist`);
    const sim = createSimulation(index);
    step(sim, { drive: 0.1 }, 1);
    assert.equal(sim.blocked, false, `Stage ${stage.id} spawn should not be blocked`);
  }
});

test('wet tarmac puddles reduce braking grip and report slick surface label', () => {
  const concrete = createSimulation(0);
  Object.assign(concrete.player, { x: 6, z: -8, yaw: 0 });
  step(concrete, { drive: 1 }, 90);
  const concreteSpeedBeforeBrake = concrete.player.speed;
  step(concrete, { drive: 0 }, 15);
  const concreteDecel = concreteSpeedBeforeBrake - concrete.player.speed;

  const rain = createSimulation(3);
  assert.equal(rain.surfaceLabel, 'WET TARMAC');
  Object.assign(rain.player, { x: -6.8, z: 4.0, yaw: 0 });
  step(rain, { drive: 1 }, 45);
  assert.equal(rain.surfaceLabel, 'SLICK PATCH');
  const slickSpeedBeforeBrake = rain.player.speed;
  step(rain, { drive: 0 }, 15);
  const slickDecel = slickSpeedBeforeBrake - rain.player.speed;

  assert.ok(concreteDecel > 0.5);
  assert.ok(slickDecel < concreteDecel, 'braking deceleration on a slick puddle should be gentler than on concrete');
});

test('gravel rolling resistance lowers top speed compared to compacted concrete pads', () => {
  const gravel = createSimulation(4);
  assert.equal(gravel.surfaceLabel, 'CONCRETE PAD');

  // Drive onto open gravel lane on the west side
  Object.assign(gravel.player, { x: -8.5, z: -2.0, yaw: 0 });
  step(gravel, { drive: 1 }, 120);
  assert.equal(gravel.surfaceLabel, 'GRAVEL');
  const gravelTopSpeed = gravel.player.speed;

  const concrete = createSimulation(0);
  Object.assign(concrete.player, { x: 6, z: -8, yaw: 0 });
  step(concrete, { drive: 1 }, 120);
  const concreteTopSpeed = concrete.player.speed;

  assert.ok(concreteTopSpeed > 5.0);
  assert.ok(gravelTopSpeed < concreteTopSpeed * 0.9, 'gravel top speed should be lower than concrete');
});

test('steel wharf ramp elevates the forklift, pitches smoothly, and supports upper-deck placement', () => {
  const wharf = createSimulation(5);
  assert.equal(wharf.surfaceLabel, 'STEEL DECK');
  assert.equal(wharf.player.y, 0);

  // Pick up SW-51 at (-5.5, -2.0) and haul it up the central steel ramp to upper deck
  Object.assign(wharf.player, { x: -5.5, z: -2.0 - FORK_CENTER, yaw: 0 });
  const pickup = wharf.interact();
  assert.match(pickup.text, /secured/);

  // Steer onto center ramp lane (x = 0) and climb onto the ramp
  Object.assign(wharf.player, { x: 0, z: 5.5, yaw: 0, liftHeight: MIN_LIFT });
  step(wharf, { drive: 1 }, 20);
  assert.equal(wharf.surfaceLabel, 'STEEL RAMP');
  assert.ok(wharf.player.y > 0 && wharf.player.y < 0.85);
  assert.ok(wharf.player.pitch < -0.05, 'climbing ramp should pitch nose upward');
  assert.ok(wharf.carried.y > 0, 'carried cargo should elevate with the forklift');

  // Reach the upper steel deck
  step(wharf, { drive: 1 }, 120);
  assert.equal(wharf.surfaceLabel, 'UPPER DECK');
  assert.equal(wharf.player.y, 0.85);
  assert.equal(wharf.player.pitch, 0);

  // Place SW-51 on upper deck bay F1 at (8.5, 18.8, y=0.85)
  Object.assign(wharf.player, { x: 8.5, z: 18.8 - FORK_CENTER, yaw: 0, speed: 0, liftHeight: MIN_LIFT });
  const place = wharf.interact();
  assert.equal(place.kind, 'success');
  assert.equal(wharf.cargo[0].y, 0.85);
  assert.equal(wharf.cargo[0].delivered, true);

  // Guard barrier should block driving off the upper deck side ledge
  Object.assign(wharf.player, { x: -10.5, z: 12.2, yaw: Math.PI, speed: 0 });
  step(wharf, { drive: 1 }, 90);
  assert.equal(wharf.blocked, true);
  assert.ok(wharf.player.z > 10.5);
});

test('render pose interpolates smoothly at 120 Hz without step judder', () => {
  const sim = createSimulation(0);
  Object.assign(sim.player, { x: 6, z: -8, yaw: 0 });
  for (let i = 0; i < 60; i += 1) sim.update(1 / 60, { drive: 1 });

  const deltas = [];
  const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, speed: 0, steer: 0, liftHeight: 0 };
  sim.getRenderPose(pose);
  let prevZ = pose.z;

  for (let i = 0; i < 12; i += 1) {
    sim.update(1 / 120, { drive: 1 });
    sim.getRenderPose(pose);
    deltas.push(pose.z - prevZ);
    prevZ = pose.z;
  }

  for (const delta of deltas) {
    assert.ok(delta > 0.03 && delta < 0.06, `expected smooth 120 Hz step delta, got ${delta}`);
  }
});

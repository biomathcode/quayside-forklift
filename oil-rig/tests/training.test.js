import assert from 'node:assert/strict';
import test from 'node:test';
import { approach, createNavigation, walkable } from '../src/navigation.js';
import { createTraining, scenarios, stations } from '../src/training.js';

test('each drill requires reaching both stations and answering both checks correctly', () => {
  const training = createTraining();
  const navigation = createNavigation();
  for (const [index, scenario] of scenarios.entries()) {
    navigation.reset();
    training.start(index, 1000);
    training.inspect(10);
    assert.equal(training.state.mode, 'walk');
    for (const step of scenario.steps) {
      const station = stations[step.station];
      const path = navigation.pathTo(...approach(station));
      assert.ok(path.length, `Path to ${station.name}`);
      for (const [x, , z] of path) {
        for (let tries = 0; tries < 400; tries++) {
          const [px, , pz] = navigation.position;
          const remaining = Math.hypot(x - px, z - pz);
          if (remaining < .08) break;
          const scale = Math.min(.31 / remaining, 1);
          navigation.move((x - px) * scale, (z - pz) * scale);
        }
      }
      const [x, , z] = navigation.position;
      training.inspect(Math.hypot(x - station.x, z - station.z));
      assert.equal(training.state.mode, 'question', station.name);
      training.answer((step.answer + 1) % step.choices.length);
      training.next(3400);
      assert.equal(training.state.mode, 'question', 'Wrong choices require a retry');
      training.answer(step.answer);
      training.next(3400);
    }
    assert.equal(training.state.mode, 'result');
    assert.equal(training.state.mistakes, 2);
    assert.equal(training.state.seconds, 2);
    training.exit();
    assert.equal(training.state.mode, 'overview');
    assert.equal(training.state.completed.size, index + 1);
  }
});

test('direct movement stays within the marked deck and out of station footprints', () => {
  const navigation = createNavigation();
  for (let i = 0; i < 120; i++) navigation.move(-.18, -.18);
  const [x, , z] = navigation.position;
  assert.ok(walkable.some(([x0, x1, z0, z1]) => x > x0 && x < x1 && z > z0 && z < z1));
  navigation.reset();
  for (let i = 0; i < 50; i++) navigation.move(0, -.2);
  assert.ok(navigation.position[2] > stations.ppe.z + .45);
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSimulation } from '../src/simulation.js';

const fixtures = JSON.parse(readFileSync(new URL('./fixtures/shifts.json', import.meta.url), 'utf8'));

for (const [index, fixture] of fixtures.entries()) {
  test(`complete ${fixture.stage} through fixed-step driving controls`, () => {
    const sim = createSimulation(index);
    for (const action of fixture.actions) {
      if (typeof action === 'string') {
        assert.equal(sim.interact().text, action);
        continue;
      }
      const [frames, drive, turn, lift] = action;
      for (let frame = 0; frame < frames; frame += 1) {
        sim.update(1 / 60, { drive, turn, lift });
        assert.equal(sim.blocked, false, 'the replay path should avoid contact');
      }
    }
    assert.equal(sim.complete, true);
    assert.equal(sim.delivered, sim.cargo.length);
    assert.equal(sim.bumps, 0);
  });
}

test('different render rates produce the same fixed-step driving pose', () => {
  const run = (frequency) => {
    const sim = createSimulation();
    for (let frame = 0; frame < frequency; frame += 1) {
      sim.update(1 / frequency, { drive: 1, turn: 0.4, lift: 0.1 });
    }
    return { ...sim.player, elapsed: sim.elapsed };
  };

  assert.deepEqual(run(30), run(60));
  assert.deepEqual(run(120), run(60));
});

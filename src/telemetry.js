import { CARGO } from "./stages.js";
import { FORK_CENTER, MAX_LIFT, MIN_LIFT } from "./simulation.js";

export const TELEMETRY_SAMPLE_RATE_HZ = 5;
export const TELEMETRY_SAMPLE_CAPACITY = 6000;
export const TELEMETRY_EVENT_CAPACITY = 512;

const TELEMETRY_SCHEMA = "quayside.shift.telemetry";
const CONTACT_DEBOUNCE_SECONDS = 0.35;
const WARNING_DEBOUNCE_SECONDS = 0.75;
const ZERO_CONTROLS = { drive: 0, turn: 0, lift: 0 };

function rounded(value, decimals = 3) {
  const scale = 10 ** decimals;
  return Math.round(value * scale) / scale || 0;
}

function angleDifference(left, right) {
  return Math.atan2(Math.sin(left - right), Math.cos(left - right));
}

function interpolate(from, to, progress) {
  const blend = (left, right) => left + (right - left) * progress;
  return {
    x: blend(from.x, to.x),
    y: blend(from.y ?? 0, to.y ?? 0),
    z: blend(from.z, to.z),
    yaw: from.yaw + angleDifference(to.yaw, from.yaw) * progress,
    speed: blend(from.speed, to.speed),
    steer: blend(from.steer, to.steer),
    liftHeight: blend(from.liftHeight, to.liftHeight),
  };
}

function boundedHistory(capacity) {
  const entries = [];
  let oldest = 0;
  let dropped = 0;
  return {
    push(entry) {
      if (entries.length < capacity) {
        entries.push(entry);
        return;
      }
      entries[oldest] = entry;
      oldest = (oldest + 1) % capacity;
      dropped += 1;
    },
    read() {
      return entries.slice(oldest).concat(entries.slice(0, oldest));
    },
    get count() {
      return entries.length;
    },
    get dropped() {
      return dropped;
    },
  };
}

function command(value) {
  return Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
}

function csvCell(value) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function position(pose) {
  return {
    xMeters: rounded(pose.x),
    yMeters: rounded(pose.y ?? 0),
    zMeters: rounded(pose.z),
    yawRadians: rounded(angleDifference(pose.yaw ?? 0, 0), 6),
  };
}

export function createTelemetry(sim, { now = () => new Date() } = {}) {
  const shiftStartedAtUtc = new Date(now()).toISOString();
  const shiftId = globalThis.crypto?.randomUUID?.()
    ?? `shift-${sim.stage.id}-${Date.parse(shiftStartedAtUtc).toString(36)}`;
  const history = boundedHistory(TELEMETRY_SAMPLE_CAPACITY);
  const eventHistory = boundedHistory(TELEMETRY_EVENT_CAPACITY);
  const deliveredIds = new Set(sim.cargo.filter((item) => item.delivered).map((item) => item.id));
  const stagedIds = new Set();
  const initialBumps = sim.bumps;
  let controls = ZERO_CONTROLS;
  let previous = { ...sim.player };
  let previousTime = sim.elapsed;
  let nextSample = Math.floor(previousTime * TELEMETRY_SAMPLE_RATE_HZ + 1e-7) + 1;
  let carriedId = sim.carried?.id ?? null;
  let pickedUpAt = carriedId ? sim.elapsed : null;
  let liftSpeed = 0;
  let distance = 0;
  let loadedDistance = 0;
  let contacts = 0;
  let lastBlockedAt = -Infinity;
  let completedCycles = 0;
  let cycleSeconds = 0;
  let sequence = 0;
  let lastFeedbackSerial = sim.feedback?.serial ?? 0;
  let lastWarning = { text: "", at: -Infinity };

  function forklift(pose) {
    return {
      ...position(pose),
      speedMetersPerSecond: rounded(pose.speed),
      steering: rounded(pose.steer),
      liftHeightMeters: rounded(pose.liftHeight),
      liftSpeedMetersPerSecond: rounded(liftSpeed),
      carriedCargoId: sim.carried?.id ?? null,
      blocked: sim.blocked,
      liftBlocked: sim.liftBlocked,
    };
  }

  function cargoStatus(item) {
    if (item.delivered) return "placed";
    if (item === sim.carried) return "carried";
    return stagedIds.has(item.id) ? "staged" : "waiting";
  }

  function cargoPose(item, vehiclePose) {
    if (item !== sim.carried) return item;
    return {
      x: vehiclePose.x + Math.sin(vehiclePose.yaw) * FORK_CENTER,
      y: (vehiclePose.y ?? 0) + vehiclePose.liftHeight - CARGO.pickupHeight,
      z: vehiclePose.z + Math.cos(vehiclePose.yaw) * FORK_CENTER,
      yaw: vehiclePose.yaw + angleDifference(item.yaw, sim.player.yaw),
    };
  }

  function snapshotCore(time, pose) {
    return {
      simTimeSeconds: rounded(time, 6),
      forklift: forklift(pose),
      controls: { ...controls },
      cargo: sim.cargo.map((item) => ({
        id: item.id,
        label: item.label,
        ...position(cargoPose(item, pose)),
        status: cargoStatus(item),
        targetBayId: item.target.id,
      })),
      counters: {
        contacts,
        impactCount: sim.bumps - initialBumps,
        placedLoads: sim.delivered,
      },
    };
  }

  function bayLayout(item) {
    return {
      id: item.target.id,
      cargoId: item.id,
      ...position(item.target),
      supportCargoId: item.target.support ?? null,
    };
  }

  function getSnapshot() {
    return {
      ...snapshotCore(sim.elapsed, sim.player),
      stageId: sim.stage.id,
      complete: sim.complete,
      bays: sim.cargo.map((item) => {
        const available = !item.target.support || deliveredIds.has(item.target.support);
        return {
          ...bayLayout(item),
          occupiedByCargoId: item.delivered ? item.id : null,
          status: item.delivered ? "occupied" : available ? "available" : "awaiting_support",
        };
      }),
    };
  }

  function appendEvent(type, message, cargoId = null, bayId = null) {
    eventHistory.push({
      sequence: ++sequence,
      type,
      simTimeSeconds: rounded(sim.elapsed, 6),
      message,
      cargoId,
      bayId,
      forklift: forklift(sim.player),
    });
  }

  function update(input = ZERO_CONTROLS) {
    const time = sim.elapsed;
    const elapsed = time - previousTime;
    if (elapsed <= 0) return;

    controls = {
      drive: rounded(command(input.drive)),
      turn: rounded(command(input.turn)),
      lift: rounded(command(input.lift)),
    };
    const pose = sim.player;
    const traveled = Math.hypot(pose.x - previous.x, pose.z - previous.z);
    distance += traveled;
    if (sim.carried) loadedDistance += traveled;
    liftSpeed = (pose.liftHeight - previous.liftHeight) / elapsed;

    if (sim.blocked) {
      if (time - lastBlockedAt > CONTACT_DEBOUNCE_SECONDS) {
        contacts += 1;
        appendEvent("contact", "Driving contact", sim.carried?.id, sim.carried?.target.id);
      }
      lastBlockedAt = time;
    }

    const lastSample = Math.floor(time * TELEMETRY_SAMPLE_RATE_HZ + 1e-7);
    while (nextSample <= lastSample) {
      const sampleTime = nextSample / TELEMETRY_SAMPLE_RATE_HZ;
      const progress = Math.max(0, Math.min(1, (sampleTime - previousTime) / elapsed));
      history.push(snapshotCore(sampleTime, interpolate(previous, pose, progress)));
      nextSample += 1;
    }
    previous = { ...pose };
    previousTime = time;
  }

  function recordInteraction(feedback) {
    if (!Number.isInteger(feedback?.serial) || feedback.serial <= lastFeedbackSerial) return;
    lastFeedbackSerial = feedback.serial;
    const item = sim.carried;

    if (feedback.kind === "warning" || feedback.kind === "error") {
      if (lastWarning.text !== feedback.text || sim.elapsed - lastWarning.at >= WARNING_DEBOUNCE_SECONDS) {
        const subject = item ?? sim.alignment?.cargo;
        appendEvent("warning", feedback.text, subject?.id, subject?.target.id);
        lastWarning = { text: feedback.text, at: sim.elapsed };
      }
      return;
    }

    if (sim.player.liftHeight !== previous.liftHeight) liftSpeed = 0;
    previous = { ...sim.player };
    previousTime = sim.elapsed;
    lastWarning = { text: "", at: -Infinity };

    if (item && item.id !== carriedId) {
      stagedIds.delete(item.id);
      pickedUpAt = sim.elapsed;
      appendEvent("pickup", feedback.text, item.id, item.target.id);
    } else if (!item && carriedId) {
      const released = sim.cargo.find((candidate) => candidate.id === carriedId);
      if (released.delivered) {
        deliveredIds.add(released.id);
        if (pickedUpAt !== null) {
          completedCycles += 1;
          cycleSeconds += sim.elapsed - pickedUpAt;
        }
        appendEvent("place", feedback.text, released.id, released.target.id);
        if (sim.complete) appendEvent("complete", "Shift completed");
      } else {
        stagedIds.add(released.id);
        appendEvent("set_down", feedback.text, released.id, released.target.id);
      }
      pickedUpAt = null;
    }
    carriedId = item?.id ?? null;
  }

  function getSummary() {
    return {
      elapsedSeconds: rounded(sim.elapsed, 6),
      simTimeSeconds: rounded(sim.elapsed, 6),
      distanceMeters: rounded(distance),
      loadedDistanceMeters: rounded(loadedDistance),
      placedLoads: sim.delivered,
      totalLoads: sim.cargo.length,
      contacts,
      impactCount: sim.bumps - initialBumps,
      completedCycles,
      averageHandlingCycleSeconds: completedCycles ? rounded(cycleSeconds / completedCycles) : null,
      sampleCount: history.count,
      eventCount: eventHistory.count,
      complete: sim.complete,
    };
  }

  function getExport() {
    const stage = sim.stage;
    return {
      schema: TELEMETRY_SCHEMA,
      schemaVersion: 1,
      shift: {
        id: shiftId,
        startedAtUtc: shiftStartedAtUtc,
        stageId: stage.id,
        stageName: stage.name,
      },
      coordinateFrame: {
        positionUnit: "m",
        speedUnit: "m/s",
        yawUnit: "rad",
        timeUnit: "s",
        upAxis: "+Y",
        forwardAxisAtZeroYaw: "+Z",
        positiveYawToward: "+X",
      },
      world: {
        boundsMeters: { ...stage.bounds },
        spawn: position(stage.spawn),
        liftRangeMeters: { min: MIN_LIFT, max: MAX_LIFT },
        cargoSizeMeters: { ...CARGO },
        initialCargo: stage.cargo.map((item) => ({
          id: item.id,
          label: item.label,
          ...position(item),
          targetBayId: item.target.id,
        })),
        bays: stage.cargo.map(bayLayout),
        obstacles: stage.obstacles.map((obstacle) => ({
          id: obstacle.id,
          type: obstacle.type,
          ...position(obstacle),
          widthMeters: obstacle.w,
          depthMeters: obstacle.d,
          heightMeters: obstacle.h,
        })),
      },
      sampling: {
        rateHz: TELEMETRY_SAMPLE_RATE_HZ,
        sampleCapacity: TELEMETRY_SAMPLE_CAPACITY,
        droppedSamples: history.dropped,
        eventCapacity: TELEMETRY_EVENT_CAPACITY,
        droppedEvents: eventHistory.dropped,
      },
      summary: getSummary(),
      latestSnapshot: getSnapshot(),
      samples: history.read(),
      events: eventHistory.read(),
    };
  }

  function toCSV() {
    const rows = [[
      "shift_id", "stage_id", "sim_time_s", "x_m", "y_m", "z_m", "yaw_rad", "speed_m_s",
      "steering", "lift_height_m", "lift_speed_m_s", "carried_cargo_id", "drive_command",
      "turn_command", "lift_command", "blocked", "lift_blocked", "placed_loads", "contacts", "impacts",
    ]];
    for (const sample of history.read()) {
      const { forklift: pose, controls: input, counters } = sample;
      rows.push([
        shiftId, sim.stage.id, sample.simTimeSeconds,
        pose.xMeters, pose.yMeters, pose.zMeters, pose.yawRadians, pose.speedMetersPerSecond, pose.steering,
        pose.liftHeightMeters, pose.liftSpeedMetersPerSecond, pose.carriedCargoId,
        input.drive, input.turn, input.lift, pose.blocked, pose.liftBlocked,
        counters.placedLoads, counters.contacts, counters.impactCount,
      ]);
    }
    return rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
  }

  history.push(snapshotCore(sim.elapsed, sim.player));
  appendEvent("start", `${sim.stage.name} opened`);

  return {
    get shiftId() { return shiftId; },
    update,
    recordInteraction,
    getSummary,
    getSnapshot,
    getEvents: () => eventHistory.read(),
    getSamples: () => history.read(),
    getExport,
    toJSON: () => JSON.stringify(getExport()),
    toCSV,
  };
}

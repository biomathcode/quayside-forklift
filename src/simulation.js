import { CARGO, STAGES, TERRAINS } from "./stages.js";

export const FORK_CENTER = 2.6;
export const MIN_LIFT = CARGO.pickupHeight;
export const MAX_LIFT = 4.2;

const BODY_WIDTH = 1.7;
const BODY_DEPTH = 2.9;
const BODY_HEIGHT = 2.7;
const POSITION_TOLERANCE = 0.74;
const ANGLE_TOLERANCE = Math.PI / 6;
const HEIGHT_TOLERANCE = 0.2;
const CLEARANCE = 0.02;
const STEP_SECONDS = 1 / 60;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function approach(value, goal, amount) {
  return value + clamp(goal - value, -amount, amount);
}

function offset(pose, distance) {
  return {
    x: pose.x + Math.sin(pose.yaw) * distance,
    z: pose.z + Math.cos(pose.yaw) * distance,
  };
}

function rectangle(x, z, width, depth, yaw = 0) {
  return { x, z, hw: width / 2, hd: depth / 2, sin: Math.sin(yaw), cos: Math.cos(yaw) };
}

function overlaps(a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const cos = Math.abs(a.cos * b.cos + a.sin * b.sin);
  const sin = Math.abs(a.cos * b.sin - a.sin * b.cos);

  return (
    Math.abs(dx * a.cos - dz * a.sin) < a.hw + b.hw * cos + b.hd * sin - CLEARANCE &&
    Math.abs(dx * a.sin + dz * a.cos) < a.hd + b.hw * sin + b.hd * cos - CLEARANCE &&
    Math.abs(dx * b.cos - dz * b.sin) < b.hw + a.hw * cos + a.hd * sin - CLEARANCE &&
    Math.abs(dx * b.sin + dz * b.cos) < b.hd + a.hw * sin + a.hd * cos - CLEARANCE
  );
}

function bodyRectangle(pose) {
  const center = offset(pose, 0.23);
  return rectangle(center.x, center.z, BODY_WIDTH, BODY_DEPTH, pose.yaw);
}

function cargoRectangle(pose) {
  return rectangle(pose.x, pose.z, CARGO.width, CARGO.depth, pose.yaw);
}

function isInBounds(rect, bounds) {
  const xExtent = rect.hw * Math.abs(rect.cos) + rect.hd * Math.abs(rect.sin);
  const zExtent = rect.hw * Math.abs(rect.sin) + rect.hd * Math.abs(rect.cos);
  return (
    rect.x - xExtent >= bounds.minX &&
    rect.x + xExtent <= bounds.maxX &&
    rect.z - zExtent >= bounds.minZ &&
    rect.z + zExtent <= bounds.maxZ
  );
}

function intersects(rect, bottom, top, otherRect, otherBottom, otherTop) {
  return bottom < otherTop - CLEARANCE && top > otherBottom + CLEARANCE && overlaps(rect, otherRect);
}

function axis(input, key) {
  const value = input[key];
  return Number.isFinite(value) ? clamp(value, -1, 1) : 0;
}

export function createSimulation(stageIndex = 0) {
  const stage = STAGES[stageIndex] ?? STAGES[0];
  const terrain = TERRAINS[stage.terrain ?? "concrete"] ?? TERRAINS.concrete;
  const patches = stage.patches ?? [];
  const elevations = stage.elevations ?? [];
  const obstacles = stage.obstacles.map((obstacle) => ({
    ...obstacle,
    y: obstacle.y ?? 0,
    rect: rectangle(obstacle.x, obstacle.z, obstacle.w, obstacle.d, obstacle.yaw),
  }));

  function elevationAt(x, z) {
    let height = 0;
    let label = null;
    let onRamp = false;
    for (const zone of elevations) {
      if (x < zone.minX || x > zone.maxX || z < zone.minZ || z > zone.maxZ) continue;
      if (zone.type === "ramp") {
        const span = zone.maxZ - zone.minZ || 1;
        const t = clamp((z - zone.minZ) / span, 0, 1);
        const h = zone.startY + (zone.endY - zone.startY) * t;
        if (h >= height) {
          height = h;
          label = zone.label ?? null;
          onRamp = true;
        }
      } else if (zone.type === "platform" && zone.y >= height) {
        height = zone.y;
        label = zone.label ?? null;
        onRamp = false;
      }
    }
    return { height, label, onRamp };
  }

  function groundHeightAt(x, z) {
    return elevationAt(x, z).height;
  }

  function surfaceAt(x, z) {
    const elev = elevationAt(x, z);
    for (const patch of patches) {
      const hit = patch.shape === "ellipse"
        ? ((x - patch.x) / patch.rx) ** 2 + ((z - patch.z) / patch.rz) ** 2 <= 1
        : Math.abs(x - patch.x) <= patch.w / 2 && Math.abs(z - patch.z) <= patch.d / 2;
      if (hit) {
        return {
          speedFactor: patch.speedFactor ?? terrain.speedFactor,
          accelFactor: patch.accelFactor ?? terrain.accelFactor,
          brakeFactor: patch.brakeFactor ?? terrain.brakeFactor,
          steerFactor: patch.steerFactor ?? terrain.steerFactor,
          label: patch.label ?? terrain.label,
        };
      }
    }
    return {
      speedFactor: terrain.speedFactor,
      accelFactor: terrain.accelFactor,
      brakeFactor: terrain.brakeFactor,
      steerFactor: terrain.steerFactor,
      label: elev.label ?? terrain.label,
    };
  }

  function pitchAt(pose) {
    if (!elevations.length) return 0;
    const front = offset(pose, 0.95);
    const rear = offset(pose, -0.95);
    return Math.atan2(groundHeightAt(rear.x, rear.z) - groundHeightAt(front.x, front.z), 1.9);
  }

  const spawnY = groundHeightAt(stage.spawn.x, stage.spawn.z);
  const player = {
    ...stage.spawn,
    y: spawnY,
    pitch: pitchAt(stage.spawn),
    speed: 0,
    steer: 0,
    liftHeight: MIN_LIFT,
  };
  const previousPlayer = { ...player };
  const cargo = stage.cargo.map((item) => ({ ...item, delivered: false }));
  const previousCarried = { x: 0, y: 0, z: 0, yaw: 0 };
  let previousCarriedId = null;
  let lastBump = -Infinity;
  let carryFlip = 0;
  let feedbackSerial = 0;
  let timeToSimulate = 0;

  function syncPreviousPose() {
    Object.assign(previousPlayer, player);
    previousCarriedId = sim.carried?.id ?? null;
    if (sim.carried) {
      previousCarried.x = sim.carried.x;
      previousCarried.y = sim.carried.y;
      previousCarried.z = sim.carried.z;
      previousCarried.yaw = sim.carried.yaw;
    }
  }

  function lerpAngle(from, to, t) {
    return from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * t;
  }

  function getRenderPose(outPlayer, outCarried) {
    const t = sim.complete ? 1 : clamp(timeToSimulate / STEP_SECONDS, 0, 1);
    const blend = (from, to) => from + (to - from) * t;
    outPlayer.x = blend(previousPlayer.x, player.x);
    outPlayer.y = blend(previousPlayer.y, player.y);
    outPlayer.z = blend(previousPlayer.z, player.z);
    outPlayer.yaw = lerpAngle(previousPlayer.yaw, player.yaw, t);
    outPlayer.pitch = lerpAngle(previousPlayer.pitch, player.pitch, t);
    outPlayer.speed = blend(previousPlayer.speed, player.speed);
    outPlayer.steer = blend(previousPlayer.steer, player.steer);
    outPlayer.liftHeight = blend(previousPlayer.liftHeight, player.liftHeight);

    if (outCarried && sim.carried) {
      if (previousCarriedId === sim.carried.id) {
        outCarried.x = blend(previousCarried.x, sim.carried.x);
        outCarried.y = blend(previousCarried.y, sim.carried.y);
        outCarried.z = blend(previousCarried.z, sim.carried.z);
        outCarried.yaw = lerpAngle(previousCarried.yaw, sim.carried.yaw, t);
      } else {
        outCarried.x = sim.carried.x;
        outCarried.y = sim.carried.y;
        outCarried.z = sim.carried.z;
        outCarried.yaw = sim.carried.yaw;
      }
    }
    return outPlayer;
  }

  const sim = {
    stage,
    terrain,
    player,
    cargo,
    carried: null,
    elapsed: 0,
    bumps: 0,
    delivered: 0,
    complete: false,
    blocked: false,
    liftBlocked: false,
    feedback: null,
    surfaceLabel: surfaceAt(player.x, player.z).label,
    get activeCargo() {
      return this.carried ?? cargo.find((item) => !item.delivered) ?? null;
    },
    get alignment() {
      return getAlignment();
    },
    getRenderPose,
    update,
    interact,
  };

  function feedback(kind, text) {
    sim.feedback = { kind, text, serial: ++feedbackSerial };
    return sim.feedback;
  }

  function carriedPose(pose, liftHeight, flip = carryFlip) {
    const baseY = pose.y ?? groundHeightAt(pose.x, pose.z);
    return {
      ...offset(pose, FORK_CENTER),
      y: baseY + liftHeight - CARGO.pickupHeight,
      yaw: pose.yaw + flip,
    };
  }

  function hitsObstacles(rect, bottom, top) {
    return obstacles.some((obstacle) =>
      intersects(rect, bottom, top, obstacle.rect, obstacle.y, obstacle.y + obstacle.h),
    );
  }

  function hitsCargo(rect, bottom, top, except, palletClearance = 0) {
    return cargo.some((item) =>
      item !== except &&
      intersects(rect, bottom, top, cargoRectangle(item), item.y + palletClearance, item.y + CARGO.height),
    );
  }

  function canPlaceLoad(pose, item) {
    const rect = cargoRectangle(pose);
    const top = pose.y + CARGO.height;
    return (
      isInBounds(rect, stage.bounds) &&
      !hitsObstacles(rect, pose.y, top) &&
      !hitsCargo(rect, pose.y, top, item) &&
      !intersects(rect, pose.y, top, bodyRectangle(player), 0, BODY_HEIGHT)
    );
  }

  function canMove(pose, liftHeight) {
    const poseY = pose.y ?? groundHeightAt(pose.x, pose.z);
    const body = bodyRectangle(pose);
    if (
      !isInBounds(body, stage.bounds) ||
      hitsObstacles(body, poseY, poseY + BODY_HEIGHT) ||
      hitsCargo(body, poseY, poseY + BODY_HEIGHT, sim.carried)
    ) return false;

    const forkCenter = offset(pose, 2.3);
    const forks = rectangle(forkCenter.x, forkCenter.z, 1.22, 1, pose.yaw);
    const worldForkHeight = poseY + liftHeight;
    if (
      !isInBounds(forks, stage.bounds) ||
      hitsObstacles(forks, worldForkHeight - 0.05, worldForkHeight) ||
      hitsCargo(forks, worldForkHeight - 0.05, worldForkHeight, sim.carried, CARGO.palletHeight)
    ) return false;

    if (!sim.carried) return true;
    const load = carriedPose({ ...pose, y: poseY }, liftHeight);
    const footprint = cargoRectangle(load);
    const top = load.y + CARGO.height;
    return (
      isInBounds(footprint, stage.bounds) &&
      !hitsObstacles(footprint, load.y, top) &&
      !hitsCargo(footprint, load.y, top, sim.carried)
    );
  }

  function step(dt, drive, turn, lift) {
    const surface = surfaceAt(player.x, player.z);
    sim.surfaceLabel = surface.label;
    player.steer = approach(player.steer, turn * surface.steerFactor, dt * 8);
    const loadFactor = sim.carried ? 0.76 : 1;
    const highFactor = player.liftHeight > 1.35 ? 0.68 : 1;
    const slopeFactor = player.pitch < -0.02 && drive > 0 ? 0.88 : 1;
    const maxSpeed = drive < 0 ? 3.4 : 5.3;
    const goal = drive * maxSpeed * loadFactor * highFactor * surface.speedFactor * slopeFactor;
    const braking = !drive || Math.sign(drive) !== Math.sign(player.speed);
    const rate = braking ? 12 * surface.brakeFactor : 5.2 * surface.accelFactor;
    player.speed = approach(player.speed, goal, dt * rate);

    if (lift) {
      const nextHeight = clamp(player.liftHeight + lift * dt * 1.6, MIN_LIFT, MAX_LIFT);
      if (nextHeight !== player.liftHeight) {
        if (canMove(player, nextHeight)) player.liftHeight = nextHeight;
        else sim.liftBlocked = true;
      }
    }

    if (player.speed) {
      const distance = player.speed * dt;
      const radius = sim.carried ? 2.35 : 2.05;
      const angle = distance * player.steer / radius;
      const nextPos = offset({ ...player, yaw: player.yaw + angle / 2 }, distance);
      const nextYaw = Math.atan2(Math.sin(player.yaw + angle), Math.cos(player.yaw + angle));
      const next = {
        ...nextPos,
        y: groundHeightAt(nextPos.x, nextPos.z),
        yaw: nextYaw,
      };
      next.pitch = pitchAt(next);

      if (canMove(next, player.liftHeight)) {
        Object.assign(player, next);
      } else {
        sim.blocked = true;
        if (Math.abs(player.speed) > 0.45 && sim.elapsed - lastBump > 0.55) {
          sim.bumps += 1;
          lastBump = sim.elapsed;
        }
        player.speed = 0;
      }
    }

    if (sim.carried) Object.assign(sim.carried, carriedPose(player, player.liftHeight));
  }

  function update(dt, input = {}) {
    if (sim.complete || !Number.isFinite(dt) || dt <= 0) return;
    timeToSimulate += Math.min(dt, 0.15);
    if (timeToSimulate + 1e-9 < STEP_SECONDS) return;
    sim.blocked = false;
    sim.liftBlocked = false;
    const drive = axis(input, "drive");
    const turn = axis(input, "turn");
    const lift = axis(input, "lift");
    while (timeToSimulate + 1e-9 >= STEP_SECONDS) {
      syncPreviousPose();
      sim.elapsed += STEP_SECONDS;
      step(STEP_SECONDS, drive, turn, lift);
      timeToSimulate = Math.max(0, timeToSimulate - STEP_SECONDS);
    }
  }

  function supportReady(target) {
    return !target.support || cargo.some((item) => item.id === target.support && item.delivered);
  }

  function getAlignment() {
    const fork = offset(player, FORK_CENTER);
    const item = sim.carried ?? cargo
      .filter((candidate) => !candidate.delivered)
      .reduce((closest, candidate) => {
        const distance = Math.hypot(candidate.x - fork.x, candidate.z - fork.z);
        const closestDistance = closest ? Math.hypot(closest.x - fork.x, closest.z - fork.z) : Infinity;
        return distance < closestDistance ? candidate : closest;
      }, null);
    if (!item) return null;

    const dropping = Boolean(sim.carried);
    const pose = dropping ? item.target : item;
    const dx = fork.x - pose.x;
    const dz = fork.z - pose.z;
    const lateral = dx * Math.cos(pose.yaw) - dz * Math.sin(pose.yaw);
    const longitudinal = dx * Math.sin(pose.yaw) + dz * Math.cos(pose.yaw);
    const angle = Math.acos(Math.min(1, Math.abs(Math.cos(player.yaw - pose.yaw))));
    const height = (player.y + player.liftHeight) - (pose.y + CARGO.pickupHeight);
    const positionReady = Math.abs(lateral) <= POSITION_TOLERANCE && Math.abs(longitudinal) <= POSITION_TOLERANCE;
    let reason = "";

    if (dropping && !supportReady(item.target)) reason = `Deliver ${item.target.support} first to support this stack.`;
    else if (!positionReady) reason = dropping ? "Center the load over its marked bay." : "Drive the forks up to the pallet.";
    else if (angle > ANGLE_TOLERANCE) reason = "Line up with the fork pockets.";
    else if (height > HEIGHT_TOLERANCE) reason = dropping ? "Lower the load to the bay surface." : "Lower the forks to the pallet.";
    else if (height < -HEIGHT_TOLERANCE) reason = dropping ? "Raise the load to the bay surface." : "Raise the forks to the pallet.";
    else if (dropping && !canPlaceLoad(pose, item)) reason = "Give the bay more room.";

    return {
      kind: dropping ? "drop" : "pickup",
      cargo: item,
      target: item.target,
      distance: Math.hypot(dx, dz),
      lateral,
      longitudinal,
      angle,
      height,
      targetForkHeight: clamp(pose.y - player.y + CARGO.pickupHeight, MIN_LIFT, MAX_LIFT),
      positionReady,
      ready: !reason,
      reason,
    };
  }

  function restingHeight(item) {
    const footprint = cargoRectangle(item);
    const ground = elevationAt(item.x, item.z);
    const surfaces = ground.onRamp ? [] : [{ height: ground.height }];

    for (const obstacle of obstacles) {
      const xExtent = footprint.hw * Math.abs(footprint.cos) + footprint.hd * Math.abs(footprint.sin);
      const zExtent = footprint.hw * Math.abs(footprint.sin) + footprint.hd * Math.abs(footprint.cos);
      if (
        obstacle.type === "rack" &&
        Math.abs(item.x - obstacle.x) + xExtent <= obstacle.w / 2 + CLEARANCE &&
        Math.abs(item.z - obstacle.z) + zExtent <= obstacle.d / 2 + CLEARANCE
      ) surfaces.push({ height: obstacle.y + obstacle.h });
    }

    for (const surface of surfaces) {
      if (Math.abs(item.y - surface.height) <= HEIGHT_TOLERANCE &&
        canPlaceLoad({ ...item, y: surface.height }, item)) return surface.height;
    }
    return null;
  }

  function release(item, pose) {
    item.x = pose.x;
    item.z = pose.z;
    item.y = pose.y;
    item.yaw = pose.yaw;
    player.liftHeight = clamp(pose.y - player.y + CARGO.pickupHeight, MIN_LIFT, MAX_LIFT);
    sim.carried = null;
  }

  function interact() {
    if (sim.complete) return sim.feedback;
    if (Math.abs(player.speed) > 1.15) return feedback("warning", "Slow down to handle the load.");

    const alignment = getAlignment();
    if (!alignment) return sim.feedback;
    const { cargo: item, target, ready, reason } = alignment;

    if (!sim.carried) {
      if (!ready) return feedback("warning", reason);
      const flip = Math.cos(player.yaw - item.yaw) < 0 ? Math.PI : 0;
      const height = clamp(item.y - player.y + CARGO.pickupHeight, MIN_LIFT, MAX_LIFT);
      const load = carriedPose(player, height, flip);
      if (!canPlaceLoad(load, item)) return feedback("warning", "Give the pallet more room.");
      player.liftHeight = height;
      carryFlip = flip;
      sim.carried = item;
      Object.assign(item, load);
      syncPreviousPose();
      return feedback("info", `${item.id} secured. Take it to bay ${target.id}.`);
    }

    if (ready) {
      const flip = Math.cos(item.yaw - target.yaw) < 0 ? Math.PI : 0;
      release(item, { ...target, yaw: target.yaw + flip });
      item.delivered = true;
      sim.delivered += 1;
      sim.complete = sim.delivered === cargo.length;
      if (sim.complete) player.speed = 0;
      syncPreviousPose();
      return feedback("success", `${item.id} delivered to bay ${target.id}.`);
    }

    if (alignment.positionReady && (Math.abs(alignment.height) > HEIGHT_TOLERANCE || !supportReady(target))) {
      return feedback("warning", reason);
    }
    const surface = restingHeight(item);
    if (surface === null) return feedback("warning", alignment.positionReady ? reason : "Lower the load to a clear surface before releasing.");
    release(item, { ...item, y: surface });
    syncPreviousPose();
    return feedback("info", `${item.id} set down. Pick it up again to finish the delivery.`);
  }

  return sim;
}

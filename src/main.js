import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createForklift } from './forklift.js';
import { createSimulation, MAX_LIFT } from './simulation.js';
import { CARGO, STAGES } from './stages.js';
import { createTelemetry } from './telemetry.js';
import { clockText, drawMap, icon, setupInterface, showDialog, updateManifest } from './ui.js';
import { createCargoMesh, createYard } from './yard.js';
import './styles.css';

const ui = setupInterface();
const touchQuery = matchMedia('(pointer: coarse), (max-width: 760px)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const completed = loadCompleted();
const keys = new Set();
const touches = new Map();
const cameraNames = ['YARD VIEW', 'CHASE VIEW', 'OVERHEAD'];
const controls = {
  forward: ['KeyW', 'ArrowUp'],
  reverse: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  raise: ['KeyQ'],
  lower: ['KeyE'],
};
const driveKeys = new Set(Object.values(controls).flat());

let simulation = createSimulation();
let telemetry = createTelemetry(simulation);
let stageIndex = 0;
let cameraIndex = 0;
let cameraSnap = true;
let started = false;
let ready = false;
let showing = '';
let lastFeedbackUntil = 0;
let lastFrame = 0;
let lastHUD = -Infinity;
let hadReadyAction = false;
let scene;
let renderer;
let yard;
let forklift;
let camera;
let cargoGroup;
let cargoMeshes = [];
let targetMeshes = [];
let pickupMarker;

const cameraPosition = new THREE.Vector3();
const lookPosition = new THREE.Vector3();
const lookTarget = new THREE.Vector3();
const screenPoint = new THREE.Vector3();
const labelPose = { x: 0, y: 0, z: 0 };
const activeTouchNames = new Set();
const inputState = { drive: 0, turn: 0, lift: 0 };
const cargoById = new Map();
const inFlightSubmitTimes = [];
const MAX_IN_FLIGHT_FRAMES = 2;
const MAX_IN_FLIGHT_AGE_MS = 50;

const markerWidth = CARGO.width + 0.36;
const markerDepth = CARGO.depth + 0.32;
const markerFillGeometry = new THREE.PlaneGeometry(markerWidth, markerDepth);
markerFillGeometry.rotateX(-Math.PI / 2);

function createMarkerCornersGeometry(width, depth) {
  const parts = [];
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const horiz = new THREE.PlaneGeometry(0.46, 0.07);
      horiz.rotateX(-Math.PI / 2);
      horiz.translate(x * (width / 2 - 0.23), 0.011, z * depth / 2);
      parts.push(horiz);

      const vert = new THREE.PlaneGeometry(0.07, 0.49);
      vert.rotateX(-Math.PI / 2);
      vert.translate(x * width / 2, 0.011, z * (depth / 2 - 0.24));
      parts.push(vert);
    }
  }
  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  return merged;
}

const markerCornersGeometry = createMarkerCornersGeometry(markerWidth, markerDepth);
const targetPaint = new THREE.MeshBasicMaterial({
  color: 0x92e3c5, side: THREE.DoubleSide, transparent: true, opacity: 0.8, depthWrite: false,
});
const targetFill = new THREE.MeshBasicMaterial({
  color: 0x83dfb9, side: THREE.DoubleSide, transparent: true, opacity: 0.16, depthWrite: false,
});
const pickupPaint = targetPaint.clone();
pickupPaint.color.setHex(0xffc05a);
const pickupFill = targetFill.clone();
pickupFill.color.copy(pickupPaint.color);

let lastClock = '';
let lastSpeed = '';
let lastHeight = '';
let lastHeightPct = '';
let lastAction = '';
let lastCanHandle = null;
let lastGuideKind = '';
let lastGuideTitle = '';
let lastGuideCopy = '';
let lastMapKey = '';
let lastLabelHidden = true;
let lastLabelTransform = '';
let lastLabelKind = '';
let lastLabelName = '';

updateManifest(ui, simulation, stageIndex, completed);
drawMap(ui['yard-map'], simulation);

function loadCompleted() {
  try {
    const data = JSON.parse(localStorage.getItem('quayside-completed') ?? '[]');
    return new Set(Array.isArray(data) ? data.filter((index) => Number.isInteger(index) && index >= 0 && index < STAGES.length) : []);
  } catch {
    return new Set();
  }
}

function saveCompleted() {
  completed.add(stageIndex);
  try {
    localStorage.setItem('quayside-completed', JSON.stringify([...completed]));
  } catch {
    // The current shift stays playable when browser storage is unavailable.
  }
}

function makeMarker(paint, fill) {
  const marker = new THREE.Group();
  const fillMesh = new THREE.Mesh(markerFillGeometry, fill);
  fillMesh.matrixAutoUpdate = false;
  fillMesh.updateMatrix();
  const cornersMesh = new THREE.Mesh(markerCornersGeometry, paint);
  cornersMesh.matrixAutoUpdate = false;
  cornersMesh.updateMatrix();
  marker.add(fillMesh, cornersMesh);
  return marker;
}

function rebuildCargo() {
  if (cargoGroup) {
    cargoGroup.traverse((object) => {
      if (object.isInstancedMesh) object.dispose();
    });
    scene.remove(cargoGroup);
  }

  cargoById.clear();
  for (const item of simulation.cargo) {
    cargoById.set(item.id, item);
  }

  cargoGroup = new THREE.Group();
  cargoMeshes = simulation.cargo.map((item) => createCargoMesh(item));
  targetMeshes = simulation.cargo.map((item) => {
    const marker = makeMarker(targetPaint, targetFill);
    const { x, y, z, yaw } = item.target;
    marker.position.set(x, y + 0.023, z);
    marker.rotation.y = yaw;
    return marker;
  });
  pickupMarker = makeMarker(pickupPaint, pickupFill);
  cargoGroup.add(...cargoMeshes, ...targetMeshes, pickupMarker);
  scene.add(cargoGroup);
}

async function boot() {
  try {
    renderer = new THREE.WebGPURenderer({
      canvas: ui['game-canvas'],
      antialias: true,
      powerPreference: 'high-performance',
    });
    await renderer.init();
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, touchQuery.matches ? 1.35 : 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(47, 1, 0.14, 240);
    resize();

    forklift = await createForklift();
    yard = createYard(scene, simulation.stage, { mobile: touchQuery.matches });
    scene.add(forklift.group);
    rebuildCargo();
    await renderer.compileAsync(scene, camera);

    new ResizeObserver(resize).observe(ui.viewport);
    ui['game-canvas'].addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      showLoadError('The graphics context was lost. Reload the game to return to the yard.');
    });
    renderer.backend.device?.lost?.then((info) => {
      if (info.reason !== 'destroyed') {
        showLoadError('The WebGPU device was lost. Reload the game to return to the yard.');
      }
    });

    ready = true;
    updateHUD(performance.now());
    updateGraphics(0, performance.now());
    ui.loading.hidden = true;
    requestAnimationFrame(frame);
  } catch (error) {
    console.error(error);
    showLoadError('The yard couldn’t start. Reload the game in a browser with WebGPU or WebGL 2 enabled.');
  }
}

function showLoadError(message) {
  ready = false;
  clearInputs();
  ui.loading.hidden = false;
  ui['loading-title'].textContent = 'Yard unavailable';
  ui['loading-copy'].textContent = message;
  ui['loading-retry'].hidden = false;
}

function resize() {
  const width = ui.viewport.clientWidth;
  const height = ui.viewport.clientHeight;
  if (!width || !height) return;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.fov = width / height < 1.1 ? 56 : 47;
  camera.updateProjectionMatrix();
  if (ready) {
    cameraSnap = true;
    lastMapKey = '';
    drawMap(ui['yard-map'], simulation);
    updateGraphics(0, performance.now());
  }
}

function moveCamera(dt, snap) {
  const { x, z, yaw } = simulation.player;
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const narrow = camera.aspect < 1.1;
  const side = narrow ? 3.6 : 8.7;

  if (cameraIndex === 0) {
    cameraPosition.set(x + side, narrow ? 8.4 : 8.7, z - (narrow ? 11.5 : 10.8));
    lookPosition.set(x + (narrow ? 0 : 0.5), narrow ? 1.1 : 2.25, z + (narrow ? 4.8 : 8.1));
  } else if (cameraIndex === 1) {
    cameraPosition.set(x - sin * 7.3 + cos * 2.2, 4.7, z - cos * 7.3 - sin * 2.2);
    lookPosition.set(x + sin * 4.4, 1.5, z + cos * 4.4);
  } else {
    cameraPosition.set(x + 1.6, narrow ? 22 : 21, z - 6.5);
    lookPosition.set(x, 0, z + 3.8);
  }

  if (snap || reducedMotion.matches) {
    camera.position.copy(cameraPosition);
    lookTarget.copy(lookPosition);
  } else {
    const weight = 1 - Math.exp(-dt * 6.5);
    camera.position.lerp(cameraPosition, weight);
    lookTarget.lerp(lookPosition, weight);
  }
  camera.lookAt(lookTarget);
  camera.updateMatrixWorld();
}

function updateGraphics(dt, now) {
  const { player, cargo, carried, activeCargo } = simulation;
  forklift.group.position.set(player.x, 0, player.z);
  forklift.group.rotation.y = player.yaw;
  forklift.update(player, dt);

  let hasLabelPose = false;
  for (let index = 0; index < cargo.length; index += 1) {
    const item = cargo[index];
    cargoMeshes[index].position.set(item.x, item.y, item.z);
    cargoMeshes[index].rotation.y = item.yaw;
    const support = item.target.support ? cargoById.get(item.target.support) : null;
    const targetAvailable = !support || support.delivered;
    targetMeshes[index].visible = !item.delivered && targetAvailable;
    if (item === activeCargo) {
      hasLabelPose = true;
      if (!carried) {
        labelPose.x = item.x;
        labelPose.y = item.y + CARGO.height + 0.48;
        labelPose.z = item.z;
      } else if (targetAvailable) {
        labelPose.x = item.target.x;
        labelPose.y = item.target.y + 0.63;
        labelPose.z = item.target.z;
      } else {
        labelPose.x = support.target.x;
        labelPose.y = support.target.y + 0.63;
        labelPose.z = support.target.z;
      }
    }
  }
  pickupMarker.visible = Boolean(activeCargo && !carried);
  if (pickupMarker.visible) {
    pickupMarker.position.set(activeCargo.x, activeCargo.y + 0.022, activeCargo.z);
    pickupMarker.rotation.y = activeCargo.yaw;
  }

  moveCamera(dt, cameraSnap);
  cameraSnap = false;
  projectWorldLabel(hasLabelPose ? labelPose : null);
  if (!reducedMotion.matches) yard.update(now / 1000);
  yard.updateShadows?.(player, carried);
  renderer.render(scene, camera);

  const queue = renderer.backend.device?.queue;
  if (queue) {
    inFlightSubmitTimes.push(now);
    queue.onSubmittedWorkDone().then(() => {
      inFlightSubmitTimes.shift();
    }).catch(() => {
      inFlightSubmitTimes.length = 0;
    });
  }
}

function projectWorldLabel(pose) {
  const label = ui['world-label'];
  const item = simulation.activeCargo;
  if (!pose || !item || showing || !ready) {
    if (!lastLabelHidden) {
      label.hidden = true;
      lastLabelHidden = true;
    }
    return;
  }
  const { clientWidth: width, clientHeight: height } = ui.viewport;
  screenPoint.set(pose.x, pose.y, pose.z).project(camera);
  const x = Math.round((screenPoint.x + 1) * 0.5 * width * 2) / 2;
  const y = Math.round((1 - screenPoint.y) * 0.5 * height * 2) / 2;
  const hidden = screenPoint.z < -1 || screenPoint.z > 1 || x < 35 || x > width - 35 || y < 55 || y > height - 65;
  if (hidden !== lastLabelHidden) {
    label.hidden = hidden;
    lastLabelHidden = hidden;
  }
  if (hidden) return;
  const transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -100%)`;
  if (transform !== lastLabelTransform) {
    label.style.transform = transform;
    lastLabelTransform = transform;
  }
  const kind = simulation.carried ? 'drop' : 'pickup';
  if (kind !== lastLabelKind) {
    label.dataset.kind = kind;
    lastLabelKind = kind;
  }
  const name = simulation.carried ? `BAY ${item.target.id}` : item.id;
  if (name !== lastLabelName) {
    label.lastElementChild.textContent = name;
    lastLabelName = name;
  }
}

function updateHUD(now) {
  const { player, activeCargo, carried, blocked, liftBlocked, feedback, alignment } = simulation;
  const clock = clockText(simulation.elapsed);
  if (clock !== lastClock) {
    ui.clock.textContent = clock;
    lastClock = clock;
  }
  const speed = `${(Math.abs(player.speed) * 3.6).toFixed(1)} `;
  if (speed !== lastSpeed) {
    ui.speed.firstChild.nodeValue = speed;
    lastSpeed = speed;
  }
  const height = `${player.liftHeight.toFixed(2)} `;
  if (height !== lastHeight) {
    ui.height.firstChild.nodeValue = height;
    lastHeight = height;
  }
  const heightPct = `${(player.liftHeight / MAX_LIFT) * 100}%`;
  if (heightPct !== lastHeightPct) {
    ui['height-fill'].style.height = heightPct;
    lastHeightPct = heightPct;
  }
  const mapKey = `${simulation.stage.id}:${player.x.toFixed(2)}:${player.z.toFixed(2)}:${player.yaw.toFixed(3)}:${simulation.delivered}:${carried?.id ?? ''}`;
  if (mapKey !== lastMapKey) {
    drawMap(ui['yard-map'], simulation);
    lastMapKey = mapKey;
  }

  const action = carried ? 'Place' : 'Grab';
  const canHandle = Boolean(alignment?.ready && Math.abs(player.speed) <= 1.15);
  if (action !== lastAction) {
    ui['touch-action-label'].textContent = action.toUpperCase();
  }
  if (canHandle !== lastCanHandle) {
    ui['touch-action'].classList.toggle('ready', canHandle);
    ui['action-prompt'].hidden = !canHandle;
    lastCanHandle = canHandle;
  }
  if (canHandle && !hadReadyAction && now >= lastFeedbackUntil) {
    ui['announcement'].textContent = `Ready to ${action.toLowerCase()}.`;
  }
  if (canHandle && (!hadReadyAction || action !== lastAction)) {
    const prompt = ui['action-prompt'];
    if (!prompt.firstElementChild) {
      const kbd = document.createElement('kbd');
      kbd.textContent = 'Space';
      const span = document.createElement('span');
      prompt.replaceChildren(kbd, span);
    }
    prompt.lastElementChild.textContent = action;
  }
  lastAction = action;
  hadReadyAction = canHandle;

  let title = 'All loads placed';
  let copy = 'Shift complete.';
  let kind = 'success';
  if (activeCargo) {
    kind = carried ? 'drop' : 'pickup';
    title = carried ? `Deliver to bay ${activeCargo.target.id}` : `Pick up ${activeCargo.id}`;
    const targetHeight = (carried ? activeCargo.target.y : activeCargo.y) + CARGO.pickupHeight;
    copy = carried
      ? `Line up with the bay and set the forks to ${targetHeight.toFixed(2)} m.`
      : `Approach the fork pockets at ${targetHeight.toFixed(2)} m.`;

    if (alignment?.cargo === activeCargo && alignment.distance <= 2.35) {
      if (canHandle) copy = touchQuery.matches ? `Tap ${action} when stopped.` : `Press Space to ${action.toLowerCase()}.`;
      else if (alignment.ready) copy = 'Stop the forklift to handle the load.';
      else copy = alignment.reason;
    }
    if (blocked) copy = 'Path blocked. Reverse and line up again.';
    else if (liftBlocked) copy = 'Back clear before changing fork height.';
    if (feedback && now < lastFeedbackUntil) {
      copy = feedback.text;
      if (feedback.kind === 'success') kind = 'success';
    }
  }
  if (kind !== lastGuideKind) {
    ui.guidance.dataset.kind = kind;
    lastGuideKind = kind;
  }
  if (title !== lastGuideTitle) {
    ui['guide-title'].textContent = title;
    lastGuideTitle = title;
  }
  if (copy !== lastGuideCopy) {
    ui['guide-copy'].textContent = copy;
    lastGuideCopy = copy;
  }
}

function shouldPaceGpuFrame(now) {
  return inFlightSubmitTimes.length >= MAX_IN_FLIGHT_FRAMES
    && (now - inFlightSubmitTimes[0]) >= MAX_IN_FLIGHT_AGE_MS;
}

function frame(now) {
  if (!ready) return;
  const dt = lastFrame ? Math.min(0.1, (now - lastFrame) / 1000) : 0;
  lastFrame = now;

  if (!document.hidden) {
    const input = readInput();
    const live = !showing && !simulation.complete;
    if (live && (input.drive || input.turn || input.lift)) started = true;
    if (live && started && dt > 0) {
      simulation.update(dt, input);
      telemetry.update(input);
    }
    if (!showing && now - lastHUD >= 65) {
      updateHUD(now);
      lastHUD = now;
    }
    if ((!showing || cameraSnap || live) && !shouldPaceGpuFrame(now)) {
      updateGraphics(live ? dt : 0, now);
    }
  }

  requestAnimationFrame(frame);
}

function readInput() {
  activeTouchNames.clear();
  for (const touch of touches.values()) {
    activeTouchNames.add(touch.name);
    if (touch.steer) activeTouchNames.add(touch.steer);
  }
  const pressed = (name) => activeTouchNames.has(name) || controls[name].some((key) => keys.has(key));
  inputState.drive = Number(pressed('forward')) - Number(pressed('reverse'));
  inputState.turn = Number(pressed('left')) - Number(pressed('right'));
  inputState.lift = Number(pressed('raise')) - Number(pressed('lower'));
  return inputState;
}

function interact() {
  if (!ready || showing || simulation.complete) return;
  started = true;
  const feedback = simulation.interact();
  telemetry.recordInteraction(feedback);
  if (feedback) {
    lastFeedbackUntil = performance.now() + (feedback.kind === 'warning' ? 1900 : 2400);
    ui['announcement'].textContent = feedback.text;
  }
  if (simulation.complete) saveCompleted();
  updateManifest(ui, simulation, stageIndex, completed);
  updateHUD(performance.now());
  if (simulation.complete) {
    updateGraphics(0, performance.now());
    openDialog('complete');
  }
}

function startStage(index) {
  if (!ready || index < 0 || index >= STAGES.length) return;
  closeDialog();
  clearInputs();
  simulation = createSimulation(index);
  telemetry = createTelemetry(simulation);
  stageIndex = index;
  started = false;
  cameraSnap = true;
  lastFeedbackUntil = 0;
  hadReadyAction = false;
  yard.setStage(simulation.stage);
  rebuildCargo();
  updateManifest(ui, simulation, stageIndex, completed);
  updateHUD(performance.now());
  syncShiftStatus();
  ui['game-canvas'].focus({ preventScroll: true });
}

function clearInputs() {
  keys.clear();
  for (const { button } of touches.values()) button.classList.remove('held');
  touches.clear();
}

function syncShiftStatus() {
  const state = simulation.complete ? 'cleared' : showing ? 'paused' : 'live';
  ui['shift-status'].dataset.state = state;
  ui['shift-status'].lastElementChild.textContent = state === 'live' ? 'ON SHIFT' : state === 'cleared' ? 'CLEARED' : 'PAUSED';
}

function openDialog(mode) {
  if (!ready) return;
  showing = mode;
  clearInputs();
  syncShiftStatus();
  showDialog(ui, mode, simulation, telemetry);
}

function closeDialog() {
  if (ui['game-dialog'].open) {
    ui['game-dialog'].close();
    ui['game-canvas'].focus({ preventScroll: true });
  }
  showing = '';
  syncShiftStatus();
}

function leavePanel() {
  if (showing === 'telemetry' && simulation.complete) openDialog('complete');
  else closeDialog();
}

function exportTelemetry(format) {
  const json = format === 'json';
  const data = json ? telemetry.toJSON() : telemetry.toCSV();
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob([data], { type: json ? 'application/json' : 'text/csv;charset=utf-8' }));
  link.href = url;
  link.download = `quayside-shift-${simulation.stage.id}-telemetry.${format}`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function togglePause() {
  if (showing === 'complete') return;
  if (showing) closeDialog();
  else if (simulation.complete) openDialog('complete');
  else openDialog('pause');
}

function nextCamera() {
  if (!ready || showing) return;
  cameraIndex = (cameraIndex + 1) % cameraNames.length;
  ui['view-label'].textContent = cameraNames[cameraIndex];
}

function toggleExpanded() {
  const expanded = document.body.classList.toggle('expanded');
  ui['expand-button'].setAttribute('aria-pressed', String(expanded));
  ui['expand-button'].setAttribute('aria-label', expanded ? 'Exit expanded game view' : 'Expand game view');
}

for (const button of document.querySelectorAll('[data-stage]')) {
  button.addEventListener('click', () => {
    const index = Number(button.dataset.stage);
    if (index !== stageIndex) startStage(index);
  });
}
for (const button of document.querySelectorAll('[data-hold]')) {
  button.addEventListener('pointerdown', (event) => {
    if (!ready || showing || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    touches.set(event.pointerId, { name: button.dataset.hold, button, startX: event.clientX });
    button.classList.add('held');
  });
  button.addEventListener('pointermove', (event) => {
    const touch = touches.get(event.pointerId);
    if (!touch || (touch.name !== 'forward' && touch.name !== 'reverse')) return;
    const distance = event.clientX - touch.startX;
    touch.steer = distance < -16 ? 'left' : distance > 16 ? 'right' : null;
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(type, (event) => {
      touches.delete(event.pointerId);
      if (![...touches.values()].some((held) => held.button === button)) button.classList.remove('held');
    });
  }
}

ui['touch-action'].addEventListener('click', interact);
ui['camera-button'].addEventListener('click', () => {
  nextCamera();
  ui['game-canvas'].focus({ preventScroll: true });
});
ui['expand-button'].addEventListener('click', () => {
  toggleExpanded();
  ui['game-canvas'].focus({ preventScroll: true });
});
ui['pause-button'].addEventListener('click', togglePause);
ui['help-button'].addEventListener('click', () => openDialog('controls'));
ui['telemetry-button'].addEventListener('click', () => openDialog('telemetry'));
ui['restart-button'].addEventListener('click', () => startStage(stageIndex));
ui['loading-retry'].addEventListener('click', () => location.reload());
ui['game-dialog'].addEventListener('cancel', (event) => {
  event.preventDefault();
  if (showing !== 'complete') leavePanel();
});
ui['dialog-content'].addEventListener('click', (event) => {
  const command = event.target.closest('[data-command]')?.dataset.command;
  if (command === 'close') leavePanel();
  else if (command === 'restart') startStage(stageIndex);
  else if (command === 'next') startStage(stageIndex + 1);
  else if (command === 'telemetry') openDialog('telemetry');
  else if (command === 'export-json') exportTelemetry('json');
  else if (command === 'export-csv') exportTelemetry('csv');
});

window.addEventListener('keydown', (event) => {
  if (!ready || event.altKey || event.metaKey || event.ctrlKey || showing) return;
  const { code } = event;
  const focusedButton = event.target instanceof Element && event.target.closest('button, a');
  if (driveKeys.has(code)) {
    event.preventDefault();
    keys.add(code);
    return;
  }
  if (event.repeat) return;
  if (code === 'Space' && !focusedButton) {
    event.preventDefault();
    interact();
  } else if (code === 'KeyC') {
    nextCamera();
  } else if (code === 'Escape') {
    if (document.body.classList.contains('expanded')) toggleExpanded();
    else togglePause();
  }
});
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', clearInputs);
document.addEventListener('visibilitychange', () => {
  clearInputs();
  lastFrame = 0;
});

boot();

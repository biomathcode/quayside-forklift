import * as THREE from 'three';
import { createHud } from './hud.js';
import { approach, createNavigation, walkable } from './navigation.js';
import { createTraining, deckHeight, stations } from './training.js';
import { createWorld } from './world.js';

const canvas = document.querySelector('#viewport');
const failure = document.querySelector('#failure');
const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

function showFailure(message) {
  failure.hidden = false;
  failure.textContent = message;
  const retry = document.createElement('button');
  retry.textContent = 'Reload simulator';
  retry.style.display = 'block';
  retry.style.marginTop = '1rem';
  retry.onclick = () => location.reload();
  failure.append(retry);
  retry.focus();
}

function boot() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !phone, powerPreference: phone ? 'low-power' : 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.15 : 1.65));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  renderer.autoClear = false;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, .11, 1500);
  const world = createWorld(scene, phone);
  const nav = createNavigation();
  const training = createTraining();
  const held = new Set();
  const route = [];
  const routeLine = new THREE.Line(new THREE.BufferGeometry(),
    new THREE.LineDashedMaterial({ color: 0x90eed9, dashSize: .30, gapSize: .22, depthTest: true }));
  routeLine.frustumCulled = false;
  scene.add(routeLine);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const clickPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -deckHeight);
  const intersection = new THREE.Vector3();
  const desiredCamera = new THREE.Vector3();
  const lookAt = new THREE.Vector3();
  const desiredLook = new THREE.Vector3();
  const position = new THREE.Vector3();
  const projected = new THREE.Vector3();

  let width, height;
  let overviewOrbit = .70;
  let overviewElevation = .245;
  let deckOrbit = -1.05;
  let deckElevation = .37;
  let brief = null;
  let ready = false;
  let loadingPete = false;
  let contextLost = false;
  let bootFailed = false;
  let notice = '';
  let noticeUntil = 0;
  let previous = 0;
  let time = 0;
  let snapCamera = true;
  let drag = null;
  let announcedMode = '';

  const hud = createHud(renderer, phone, {
    brief(index) {
      if (ready) brief = index;
    },
    close() { brief = null; },
    async start(index) {
      if (loadingPete || index === null) return;
      loadingPete = true;
      try {
        await world.loadCharacter();
        if (brief !== index) return;
        nav.reset();
        setRoute([]);
        world.player.rotation.y = Math.PI / 2;
        deckOrbit = -1.05;
        deckElevation = .37;
        training.start(index, performance.now());
        brief = null;
        snapCamera = true;
      } catch (error) {
        console.error(error);
        showNotice('Pete could not load. Select Enter main deck to retry.');
      } finally {
        loadingPete = false;
      }
    },
    exit() {
      setRoute([]);
      held.clear();
      training.exit();
      snapCamera = true;
    },
    guide() {
      const [x, z] = approach(stations[training.state.step.station]);
      setRoute(nav.pathTo(x, z));
      if (!route.length && distanceToStation() > 2.35) showNotice('No route found from here. Try tapping the marked lane.');
    },
    inspect() {
      training.inspect(distanceToStation());
      if (training.state.mode === 'question') setRoute([]);
    },
    answer(index) { training.answer(index); },
    next() { training.next(performance.now()); },
  });

  function showNotice(text) {
    notice = text;
    noticeUntil = performance.now() + 3500;
  }

  function setRoute(points) {
    route.splice(0, route.length, ...points);
    refreshRoute();
  }

  function refreshRoute() {
    routeLine.visible = route.length > 0;
    if (!route.length) return;
    const oldGeometry = routeLine.geometry;
    const points = [nav.position, ...route].map(([x, , z]) => new THREE.Vector3(x, deckHeight + .043, z));
    routeLine.geometry = new THREE.BufferGeometry().setFromPoints(points);
    routeLine.computeLineDistances();
    oldGeometry.dispose();
  }

  function distanceToStation() {
    const station = stations[training.state.step.station];
    return Math.hypot(nav.position[0] - station.x, nav.position[2] - station.z);
  }

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    hud.resize(width, height);
    snapCamera = true;
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  const controls = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright']);
  addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (controls.has(key) && training.state.mode === 'walk') {
      event.preventDefault();
      if (!held.size) setRoute([]);
      held.add(key);
    }
    if (event.repeat || contextLost) return;
    if (key === 'escape') {
      if (brief !== null) brief = null;
      else if (training.state.mode !== 'overview') {
        training.exit();
        setRoute([]);
        held.clear();
        snapCamera = true;
      }
    }
    if (key === 'e' && training.state.mode === 'walk') {
      training.inspect(distanceToStation());
      if (training.state.mode === 'question') setRoute([]);
    }
    if (/^[123]$/.test(key)) training.answer(Number(key) - 1);
  });
  addEventListener('keyup', (event) => held.delete(event.key.toLowerCase()));
  function releaseInput() { drag = null; held.clear(); hud.pointer(-1, -1); }
  addEventListener('blur', releaseInput);
  document.addEventListener('visibilitychange', () => {
    previous = 0;
    if (document.hidden) releaseInput();
  });

  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || contextLost) return;
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.offsetX, y: event.offsetY, moved: false, ui: Boolean(hud.hit(event.offsetX, event.offsetY)) };
  });
  canvas.addEventListener('pointermove', (event) => {
    const x = event.offsetX;
    const y = event.offsetY;
    hud.pointer(x, y);
    canvas.style.cursor = hud.hit(x, y) ? 'pointer' : drag?.moved ? 'grabbing' : 'grab';
    if (drag?.id !== event.pointerId || drag.ui || brief !== null) return;
    const dx = x - drag.x;
    const dy = y - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = true;
    drag.x = x;
    drag.y = y;
    if (training.state.mode === 'overview') {
      overviewOrbit -= dx * .008;
      overviewElevation = THREE.MathUtils.clamp(overviewElevation + dy * .005, .15, .82);
    } else if (training.state.mode === 'walk') {
      deckOrbit -= dx * .009;
      deckElevation = THREE.MathUtils.clamp(deckElevation + dy * .005, .19, 1.32);
    }
  });
  canvas.addEventListener('pointerup', (event) => {
    if (drag?.id !== event.pointerId) return;
    const moved = drag.moved;
    drag = null;
    if (event.pointerType === 'touch') hud.pointer(-1, -1);
    if (moved) return;
    const x = event.offsetX;
    const y = event.offsetY;
    const target = hud.hit(x, y);
    if (target) { target.run(); return; }
    if (training.state.mode !== 'walk') return;
    pointer.set(x / width * 2 - 1, 1 - y / height * 2);
    raycaster.setFromCamera(pointer, camera);
    if (raycaster.ray.intersectPlane(clickPlane, intersection)) {
      const { x: wx, z: wz } = intersection;
      if (walkable.some(([a, b, c, d]) => wx >= a && wx <= b && wz >= c && wz <= d)) {
        setRoute(nav.pathTo(wx, wz));
      }
    }
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, (event) => { if (drag?.id === event.pointerId) drag = null; });
  }
  canvas.addEventListener('pointerleave', () => hud.pointer(-1, -1));

  function move(dt) {
    let x = Number(held.has('a') || held.has('arrowright')) - Number(held.has('d') || held.has('arrowleft'));
    let z = Number(held.has('w') || held.has('arrowdown')) - Number(held.has('s') || held.has('arrowup'));
    const start = nav.position;
    if (x || z) {
      const magnitude = Math.hypot(x, z);
      const [rightX, , rightZ] = camera.matrixWorld.elements;
      [x, z] = [(x * rightX - z * rightZ) / magnitude, (x * rightZ + z * rightX) / magnitude];
    } else if (route.length) {
      const [tx, , tz] = route[0];
      x = tx - start[0];
      z = tz - start[2];
      const length = Math.hypot(x, z);
      if (length < .09) {
        route.shift();
        refreshRoute();
        return 0;
      }
      const distance = Math.max(length, 3.85 * dt);
      x /= distance;
      z /= distance;
    }
    if (!x && !z) return 0;
    nav.move(x * dt * 3.85, z * dt * 3.85);
    const end = nav.position;
    const dx = end[0] - start[0];
    const dz = end[2] - start[2];
    const speed = Math.hypot(dx, dz) / Math.max(dt, .001);
    if (speed < .05 && route.length) setRoute([]);
    if (speed > .05) {
      const target = Math.atan2(dx, dz);
      const current = world.player.rotation.y;
      const delta = Math.atan2(Math.sin(target - current), Math.cos(target - current));
      world.player.rotation.y += delta * Math.min(1, dt * 13);
    }
    return speed;
  }

  function updateCamera(overview, dt) {
    if (overview) {
      const portrait = width / height < 1;
      const radius = portrait ? 86 : 95;
      const spread = Math.cos(overviewElevation) * radius;
      desiredCamera.set(spread * Math.sin(overviewOrbit), 17 + radius * Math.sin(overviewElevation), spread * Math.cos(overviewOrbit));
      desiredLook.set(0, portrait ? 24 : 22.5, 0);
      camera.fov = portrait ? 56 : 42;
      camera.setViewOffset(width, height, -width * (portrait ? .095 : .205), -height * (portrait ? .055 : .023), width, height);
    } else {
      const radius = 6.5;
      const spread = Math.cos(deckElevation) * radius;
      desiredCamera.set(position.x + Math.sin(deckOrbit) * spread, deckHeight + 1.45 + radius * Math.sin(deckElevation),
        position.z + Math.cos(deckOrbit) * spread);
      // The inboard camera boundary keeps the view above the modeled deck.
      desiredCamera.z = Math.min(desiredCamera.z, position.x > -4 ? 15.7 : 20.1);
      desiredLook.set(position.x - Math.sin(deckOrbit) * 2.1, deckHeight + 1.18, position.z - Math.cos(deckOrbit) * 2.1);
      camera.fov = width / height < 1 ? 58 : 53;
      camera.clearViewOffset();
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
    const blend = snapCamera || reducedMotion ? 1 : 1 - Math.exp(-8 * dt);
    camera.position.lerp(desiredCamera, blend);
    lookAt.lerp(desiredLook, blend);
    camera.lookAt(lookAt);
    camera.updateMatrixWorld();
    snapCamera = false;
  }

  function project(x, y, z) {
    projected.set(x, y, z).project(camera);
    if (projected.z >= 1 || projected.z < -1) return null;
    return { x: (projected.x + 1) * width / 2, y: (1 - projected.y) * height / 2 };
  }

  function frame(now) {
    if (contextLost || bootFailed || document.hidden) return;
    const dt = previous ? Math.min(.116, (now - previous) / 1000) : 1 / 60;
    previous = now;
    if (!reducedMotion) time = (time + dt) % 6000;
    const state = training.state;
    const overview = state.mode === 'overview';
    const speed = state.mode === 'walk' ? move(dt) : 0;
    position.set(nav.position[0], deckHeight, nav.position[2]);
    world.player.position.copy(position);
    world.player.visible = !overview;
    const target = stations[state.step.station];
    const [tx, tz] = approach(target);
    const ringSize = 1 + Math.sin(time * 3) * .09;
    world.marker.visible = state.mode === 'walk';
    world.marker.material.color.set(target.color);
    world.marker.position.set(tx, deckHeight + .032, tz);
    world.marker.scale.setScalar(ringSize);
    if (state.mode !== announcedMode) {
      announcedMode = state.mode;
      held.clear();
    }
    updateCamera(overview, dt);
    world.update(time, camera, dt, speed);
    renderer.clear();
    renderer.render(scene, camera);
    hud.render(state, {
      ready, brief, loadingPete,
      distance: distanceToStation(), guiding: route.length > 0,
      marker: overview ? null : project(target.x, deckHeight + 1.95, target.z),
      rigLabel: overview ? project(21, 28, -6) : null,
      notice: now < noticeUntil ? notice : '',
    });
  }

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    contextLost = true;
    releaseInput();
    showFailure('The graphics connection was interrupted. Waiting for WebGL to recover.');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    failure.hidden = true;
    previous = 0;
  });
  world.ready.then(() => { ready = true; }).catch((error) => {
    console.error(error);
    bootFailed = true;
    showFailure('The rig could not load. Reload the simulator to try again.');
  });
  renderer.setAnimationLoop(frame);
}

try {
  boot();
} catch (error) {
  console.error(error);
  showFailure('This browser could not start the simulator. Enable hardware acceleration or try another browser with WebGL 2.');
}

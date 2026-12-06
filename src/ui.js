import { STAGES } from './stages.js';

const icons = {
  forklift: '<circle cx="7" cy="18" r="2"/><circle cx="14" cy="18" r="2"/><path d="M5 18H3V13h12v3M6 13V5h6l2 8M17 4v14h4m-4-3h4"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4.3 1.7c-1 1-1.8 1.3-1.8 2.8m0 3.1h.01"/>',
  pause: '<path d="M9 5v14m6-14v14"/>',
  play: '<path d="M8 5l12 7-12 7V5Z"/>',
  camera: '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="3"/>',
  restart: '<path d="M4.5 11A7.5 7.5 0 1 1 7 18m-2.5-7V5m0 6h6"/>',
  crate: '<rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="M8 8v8m4-8v8m4-8v8"/>',
  manifest: '<path d="M9 5H6v16h12V5h-3M9 3h6v5H9zm0 9h6m-6 4h6"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>',
  up: '<path d="m7 14 5-5 5 5"/>',
  down: '<path d="m7 10 5 5 5-5"/>',
  left: '<path d="m14 7-5 5 5 5"/>',
  right: '<path d="m10 7 5 5-5 5"/>',
  go: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  lift: '<path d="M4 18h16M12 5v10m-4-6 4-4 4 4"/>',
  lower: '<path d="M4 6h16m-8 3v10m-4-4 4 4 4-4"/>',
  map: '<path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2V6Zm6-2v14m6-12v14"/>',
  target: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  expand: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  signal: '<path d="M5 17v2m5-6v6m5-10v10m5-14v14"/>',
  pulse: '<path d="M2 12h5l3-7 4 14 3-7h5"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M5 17v4h14v-4"/>',
  speed: '<path d="M4 18a8 8 0 1 1 16 0H4Zm8-2 4-5"/>',
  sound: '<path d="M11 5 6 9H3v6h3l5 4V5Zm4.5 3.5a5 5 0 0 1 0 7m2.8-9.8a9 9 0 0 1 0 12.6"/>',
  mute: '<path d="M11 5 6 9H3v6h3l5 4V5Zm5 4 6 6m0-6-6 6"/>',
  star: '<path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1-4.4-4.3 6.1-.9L12 3Z"/>',
  terrain: '<path d="m3 18 5-7 4 5 3-4 6 6H3Z"/>',
};

export function icon(name, size = 19) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
}

function createIconNode(name, size = 19) {
  const template = document.createElement('template');
  template.innerHTML = icon(name, size);
  return template.content.firstElementChild;
}

const key = (name) => `<kbd>${name}</kbd>`;
const touch = (name, label, symbol) => `<button type="button" class="touch-key touch-${name}" data-hold="${name}" aria-label="${label}">${icon(symbol, 24)}</button>`;
const stageNumber = (index) => String(index + 1).padStart(2, '0');

export function setupInterface() {
  document.querySelector('#app').innerHTML = `
    <header class="app-header">
      <div class="header-inner">
        <div class="brand">
          <span class="brand-icon">${icon('forklift', 26)}</span>
          <span class="brand-text"><strong>QUAYSIDE</strong><small>FORKLIFT OPERATOR</small></span>
        </div>
        <div class="header-actions">
          <span id="shift-status" class="shift-status"><i></i> <span>ON SHIFT</span></span>
          <button type="button" class="toolbar-button" id="audio-button" aria-label="Toggle sound" aria-pressed="false">${icon('sound', 18)}<span>Sound</span></button>
          <button type="button" class="toolbar-button" id="telemetry-button" aria-label="Telemetry">${icon('pulse', 18)}<span>Telemetry</span></button>
          <button type="button" class="toolbar-button" id="help-button" aria-label="Controls">${icon('help', 18)}<span>Controls</span></button>
          <button type="button" class="toolbar-button" id="pause-button" aria-label="Pause">${icon('pause', 18)}<span>Pause</span></button>
        </div>
      </div>
    </header>

    <main class="workspace">
      <section class="workspace-head" aria-labelledby="page-title">
        <div>
          <p class="terminal-label">${icon('signal', 15)} NORTH QUAY TERMINAL</p>
          <h1 id="page-title">Cargo shift<span>.</span></h1>
        </div>
        <nav class="stage-selector" aria-label="Choose a stage">
          ${STAGES.map((stage, index) => `<button type="button" data-stage="${index}"><span>${stageNumber(index)}</span>${stage.name}</button>`).join('')}
        </nav>
      </section>

      <section class="game-layout" aria-label="Forklift game">
        <div class="viewport" id="viewport">
          <canvas id="game-canvas" tabindex="0" aria-label="3D container yard"></canvas>
          <div class="viewport-shade" aria-hidden="true"></div>

          <div class="scene-top">
            <div class="scene-badges">
              <div class="view-label"><i></i><span id="view-label">YARD VIEW</span></div>
              <div class="terrain-label" id="terrain-badge">${icon('terrain', 13)}<span id="terrain-label">CONCRETE</span></div>
            </div>
            <div class="scene-tools">
              <span class="clock">${icon('clock', 15)} <span id="clock">00:00</span></span>
              <button id="camera-button" class="scene-button" aria-label="Change camera" title="Change camera (C)">${icon('camera', 17)}</button>
              <button id="expand-button" class="scene-button" aria-pressed="false" aria-label="Expand game view" title="Expand game view">${icon('expand', 16)}</button>
            </div>
          </div>

          <div id="world-label" class="world-label" hidden aria-hidden="true"><i></i><span></span></div>

          <div class="scene-bottom">
            <div class="guidance" id="guidance">
              <span class="guidance-icon" id="guidance-icon">${icon('target', 21)}</span>
              <div><strong id="guide-title">Line up with the load</strong><span id="guide-copy">Drive to the marked container.</span></div>
            </div>
            <div class="instrument" aria-label="Forklift instruments">
              <div class="instrument-reading">
                <span class="instrument-symbol">${icon('speed', 18)}</span>
                <div><strong id="speed">0.0 <small>km/h</small></strong><span>SPEED</span></div>
              </div>
              <div class="instrument-reading">
                <span class="instrument-symbol">${icon('lift', 18)}</span>
                <div><strong id="height">0.12 <small>m</small></strong><span>FORK HEIGHT</span></div>
                <div class="height-meter" aria-hidden="true"><i id="height-fill"></i><b id="height-target" hidden></b></div>
              </div>
            </div>
          </div>

          <span class="action-prompt" id="action-prompt" hidden aria-hidden="true"></span>

          <div class="touch-controls" aria-label="Touch driving controls">
            <div class="touch-drive">
              ${touch('forward', 'Drive forward', 'up')}
              ${touch('left', 'Steer left', 'left')}
              ${touch('reverse', 'Reverse', 'down')}
              ${touch('right', 'Steer right', 'right')}
            </div>
            <div class="touch-work">
              ${touch('raise', 'Raise forks', 'lift')}
              ${touch('lower', 'Lower forks', 'lower')}
              <button class="touch-key touch-action" type="button" id="touch-action" aria-label="Pick up or place container">${icon('crate', 21)} <span id="touch-action-label">GRAB</span></button>
            </div>
          </div>

          <div class="loading" id="loading" role="status"><span class="loading-graphic">${icon('forklift', 32)}</span><strong id="loading-title">Opening the yard</strong><span id="loading-copy">Loading the forklift…</span><button type="button" id="loading-retry" class="primary-button" hidden>Reload game</button></div>
        </div>

        <aside class="dispatch" aria-label="Dispatch">
          <div class="dispatch-head"><div>${icon('manifest', 19)} <h2>Dispatch</h2></div><span id="stage-count">SHIFT 01 / 03</span></div>
          <div class="dispatch-section manifest-section">
            <div class="manifest-heading"><h3>Load manifest</h3><span><strong id="placed-count">0</strong><i>/</i><span id="total-count">2</span></span></div>
            <div class="manifest-progress" id="manifest-progress" aria-hidden="true"></div>
            <ul id="manifest"></ul>
          </div>
          <div class="dispatch-section brief-section">
            <h3 id="brief-name">Ground handling</h3>
            <p id="brief-text"></p>
          </div>
          <div class="dispatch-section map-section">
            <div class="map-heading"><h3>${icon('map', 16)} Yard map</h3><span>▲ N</span></div>
            <canvas id="yard-map" aria-label="Yard map showing the forklift, containers, and delivery bays"></canvas>
            <div class="map-key"><span><i class="key-player"></i> Forklift</span><span><i class="key-load"></i> Load</span><span><i class="key-bay"></i> Bay</span></div>
          </div>
        </aside>
      </section>

      <footer class="control-bar" aria-label="Keyboard shortcuts">
        <div class="control-list">
          <span>${key('W')}${key('A')}${key('S')}${key('D')} <b>Drive</b></span>
          <span>${key('Q')}${key('E')} <b>Forks</b></span>
          <span>${key('Space')} <b>Grab / place</b></span>
          <span>${key('C')} <b>Camera</b></span>
          <span>${key('M')} <b>Sound</b></span>
          <span>${key('R')} <b>Restart</b></span>
        </div>
        <button type="button" id="restart-button" class="restart-button">${icon('restart', 18)} Restart shift</button>
      </footer>
    </main>

    <div role="status" aria-live="polite" class="screen-reader" id="announcement"></div>

    <dialog class="game-dialog" id="game-dialog" aria-labelledby="dialog-title">
      <div id="dialog-content"></div>
    </dialog>
  `;

  return Object.fromEntries(
    [...document.querySelectorAll('[id]')].map((element) => [element.id, element]),
  );
}

export function showDialog(ui, mode, state, telemetry, summaryExtra = {}) {
  const dialog = ui['game-dialog'];
  const close = `<button type="button" class="toolbar-button dialog-close" data-command="close" aria-label="Close">${icon('close')}</button>`;
  let content;

  if (mode === 'controls') {
    content = `
      ${close}
      <span class="dialog-icon">${icon('help', 24)}</span>
      <h2 id="dialog-title">Controls</h2>
      <div class="help-controls">
        <div><span>Drive and steer</span><span>${key('W')}${key('A')}${key('S')}${key('D')} or arrows</span></div>
        <div><span>Raise / lower forks</span><span>${key('Q')}${key('E')}</span></div>
        <div><span>Grab / place a load</span><span>${key('Space')}</span></div>
        <div><span>Change camera</span><span>${key('C')}</span></div>
        <div><span>Mute / unmute sound</span><span>${key('M')}</span></div>
        <div><span>Restart current shift</span><span>${key('R')}</span></div>
        <div><span>Pause or resume</span><span>${key('Esc')}</span></div>
      </div>
      <p>Line up with a load’s fork pockets and match its height. Grab, raise for clearance, then lower into the matching bay. On touchscreens, hold a drive arrow and slide left or right to steer with one thumb.</p>
      <button type="button" class="primary-button" data-command="close">Back to yard ${icon('go', 17)}</button>
      <a class="asset-credit" href="${import.meta.env.BASE_URL}assets/forklift-attribution.txt" target="_blank" rel="noopener">Forklift model credits</a>
    `;
  } else if (mode === 'telemetry') {
    const { distanceMeters, loadedDistanceMeters, contacts, averageHandlingCycleSeconds } = telemetry.getSummary();
    const heading = (Math.round(state.player.yaw * -180 / Math.PI + 360) + 360) % 360;
    const events = telemetry.getEvents().slice(-7).reverse();
    content = `
      ${close}
      <span class="dialog-icon">${icon('pulse', 24)}</span>
      <h2 id="dialog-title">Shift telemetry</h2>
      <p>${state.stage.name} · ${state.delivered} of ${state.cargo.length} loads placed · ${clockText(state.elapsed)}</p>
      <div class="telemetry-stats">
        <div><strong>${distanceMeters.toFixed(1)} <small>m</small></strong><span>Distance</span></div>
        <div><strong>${loadedDistanceMeters.toFixed(1)} <small>m</small></strong><span>With load</span></div>
        <div><strong>${contacts}</strong><span>Contacts</span></div>
        <div><strong>${averageHandlingCycleSeconds == null ? '–' : `${averageHandlingCycleSeconds.toFixed(1)} <small>s</small>`}</strong><span>Avg. cycle</span></div>
      </div>
      <div class="telemetry-pose"><span>FORKLIFT POSITION</span><strong>X ${state.player.x.toFixed(2)} m · Z ${state.player.z.toFixed(2)} m · ${heading}°</strong></div>
      <h3 class="event-heading">Recent events</h3>
      <ul class="telemetry-events" id="telemetry-events"></ul>
      <div class="export-actions">
        <button type="button" class="primary-button" data-command="export-json">${icon('download', 16)} Export JSON</button>
        <button type="button" class="toolbar-button" data-command="export-csv">${icon('download', 16)} Export CSV</button>
      </div>
    `;
    ui['dialog-content'].innerHTML = content;
    const log = ui['dialog-content'].querySelector('#telemetry-events');
    for (const event of events) {
      const item = document.createElement('li');
      const time = document.createElement('time');
      time.textContent = clockText(event.simTimeSeconds);
      item.append(time, document.createTextNode(event.message));
      log.append(item);
    }
    if (!events.length) {
      const item = document.createElement('li');
      item.textContent = 'Events appear as you operate the forklift.';
      log.append(item);
    }
    dialog.dataset.mode = mode;
    if (!dialog.open) dialog.showModal();
    else ui['dialog-content'].querySelector('button').focus();
    return;
  } else if (mode === 'complete') {
    const next = state.stage.id < STAGES.length;
    const stars = summaryExtra.stars ?? 1;
    const bestTime = summaryExtra.bestTime;
    const contacts = telemetry.getSummary().contacts;
    const starRow = [1, 2, 3].map((n) => `<span class="${n <= stars ? 'lit' : ''}">${icon('star', 18)}</span>`).join('');
    content = `
      <span class="dialog-icon">${icon('check', 24)}</span>
      <h2 id="dialog-title">${next ? 'Shift complete' : 'All shifts complete'}</h2>
      <div class="result-stars" aria-label="${stars} of 3 stars">${starRow}</div>
      <p>All ${state.cargo.length} loads are in their assigned bays on ${state.stage.name}.</p>
      <div class="result-stats">
        <div><strong>${clockText(state.elapsed)}</strong><span>SHIFT TIME</span></div>
        <div><strong>${contacts}</strong><span>CONTACTS</span></div>
        <div><strong>${bestTime == null ? clockText(state.elapsed) : clockText(bestTime)}</strong><span>BEST TIME</span></div>
      </div>
      <button type="button" class="primary-button" data-command="${next ? 'next' : 'restart'}">${next ? 'Next shift' : 'Replay shift'} ${icon('go', 17)}</button>
      <button type="button" class="dialog-secondary" data-command="telemetry">View telemetry</button>
      ${next ? '<button type="button" class="dialog-secondary" data-command="restart">Replay shift</button>' : ''}
    `;
  } else {
    content = `
      ${close}
      <span class="dialog-icon">${icon('pause', 24)}</span>
      <h2 id="dialog-title">Shift paused</h2>
      <p>Resume the ${state.stage.name.toLowerCase()} shift when you’re ready.</p>
      <button type="button" class="primary-button" data-command="close">Resume shift ${icon('play', 17)}</button>
      <button type="button" class="dialog-secondary" data-command="restart">Restart shift</button>
    `;
  }

  dialog.dataset.mode = mode;
  ui['dialog-content'].innerHTML = content;
  if (!dialog.open) dialog.showModal();
  else ui['dialog-content'].querySelector('button').focus();
}

export function clockText(duration) {
  const seconds = Math.floor(duration);
  return [Math.floor(seconds / 60), seconds % 60].map((part) => String(part).padStart(2, '0')).join(':');
}

export function updateManifest(ui, simulation, stageIndex, completed, records = new Map()) {
  for (const button of document.querySelectorAll('[data-stage]')) {
    const index = Number(button.dataset.stage);
    if (index === stageIndex) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
    button.classList.toggle('cleared', completed.has(index));
    const record = records.get(index);
    let badge = button.querySelector('.stage-stars');
    if (record?.stars) {
      if (!badge) {
        badge = document.createElement('small');
        badge.className = 'stage-stars';
        button.append(badge);
      }
      badge.textContent = `${'★'.repeat(record.stars)}`;
    } else if (badge) {
      badge.remove();
    }
  }

  ui['stage-count'].textContent = `SHIFT ${stageNumber(stageIndex)} / ${stageNumber(STAGES.length - 1)}`;
  ui['placed-count'].textContent = simulation.delivered;
  ui['total-count'].textContent = simulation.cargo.length;
  ui['brief-name'].textContent = simulation.stage.subtitle;
  ui['brief-text'].textContent = simulation.stage.brief;
  ui['yard-map'].dataset.cargoCount = simulation.cargo.length;
  ui['manifest-progress'].replaceChildren(
    ...simulation.cargo.map((_, index) => {
      const dot = document.createElement('i');
      if (index < simulation.delivered) dot.className = 'filled';
      return dot;
    }),
  );
  ui.manifest.replaceChildren(
    ...simulation.cargo.map((cargo) => {
      const item = document.createElement('li');
      if (cargo === simulation.activeCargo) item.classList.add('current');
      if (cargo.delivered) item.classList.add('delivered');

      const containerIcon = document.createElement('span');
      containerIcon.className = 'container-icon';
      containerIcon.style.setProperty('--cargo-color', cargo.color);
      containerIcon.append(createIconNode('crate', 18));

      const cargoText = document.createElement('span');
      cargoText.className = 'cargo-text';
      const idStrong = document.createElement('strong');
      idStrong.textContent = cargo.id;
      const statusSmall = document.createElement('small');
      statusSmall.textContent = cargo.delivered ? 'Placed' : cargo === simulation.carried ? 'On forks' : 'Container';
      cargoText.append(idStrong, statusSmall);

      const cargoBay = document.createElement('span');
      cargoBay.className = 'cargo-bay';
      if (cargo.delivered) {
        cargoBay.append(createIconNode('check', 15));
      } else {
        const bayLabel = document.createElement('small');
        bayLabel.textContent = 'BAY';
        cargoBay.append(bayLabel, document.createTextNode(` ${cargo.target.id}`));
      }

      item.append(containerIcon, cargoText, cargoBay);
      return item;
    }),
  );
}

export function drawMap(canvas, simulation) {
  const width = Math.round(canvas.clientWidth);
  const height = Math.round(canvas.clientHeight);
  if (!width || !height) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }

  const context = canvas.getContext('2d');
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  const { minX, maxX, minZ, maxZ } = simulation.stage.bounds;
  const scale = Math.min((width - 44) / (maxX - minX), (height - 18) / (maxZ - minZ));
  const x = (value) => width / 2 - (value - (minX + maxX) / 2) * scale;
  const y = (value) => height / 2 - (value - (minZ + maxZ) / 2) * scale;

  context.strokeStyle = '#303830';
  context.setLineDash([3, 4]);
  context.strokeRect(x(maxX), y(maxZ), x(minX) - x(maxX), y(minZ) - y(maxZ));
  context.setLineDash([]);

  for (const patch of simulation.stage.patches ?? []) {
    context.fillStyle = patch.shape === 'ellipse' ? 'rgba(92, 148, 182, 0.28)' : 'rgba(130, 136, 126, 0.28)';
    if (patch.shape === 'ellipse') {
      context.beginPath();
      context.ellipse(x(patch.x), y(patch.z), patch.rx * scale, patch.rz * scale, 0, 0, Math.PI * 2);
      context.fill();
    } else {
      context.fillRect(x(patch.x + patch.w / 2), y(patch.z + patch.d / 2), patch.w * scale, patch.d * scale);
    }
  }

  for (const zone of simulation.stage.elevations ?? []) {
    const w = (zone.maxX - zone.minX) * scale;
    const d = (zone.maxZ - zone.minZ) * scale;
    context.fillStyle = zone.type === 'ramp' ? 'rgba(217, 156, 59, 0.18)' : 'rgba(91, 118, 128, 0.28)';
    context.fillRect(x(zone.maxX), y(zone.maxZ), w, d);
    context.strokeStyle = zone.type === 'ramp' ? '#b88332' : '#587480';
    context.strokeRect(x(zone.maxX), y(zone.maxZ), w, d);
  }

  context.fillStyle = '#4d5149';
  for (const obstacle of simulation.stage.obstacles) {
    context.fillRect(x(obstacle.x + obstacle.w / 2), y(obstacle.z + obstacle.d / 2), obstacle.w * scale, obstacle.d * scale);
  }

  for (const cargo of simulation.cargo) {
    const target = cargo.target;
    context.save();
    context.translate(x(target.x), y(target.z));
    context.rotate(-(target.yaw ?? 0));
    context.strokeStyle = cargo.delivered ? '#54665b' : '#8cd9be';
    context.strokeRect(-4, -3, 8, 6);
    context.restore();
    if (cargo.delivered || cargo === simulation.carried) continue;
    context.save();
    context.translate(x(cargo.x), y(cargo.z));
    context.rotate(-(cargo.yaw ?? 0));
    context.fillStyle = '#eddecd';
    context.fillRect(-3, -3, 6, 6);
    context.restore();
  }

  const { player } = simulation;
  context.save();
  context.translate(x(player.x), y(player.z));
  context.rotate(-player.yaw);
  context.beginPath();
  context.moveTo(0, -7);
  context.lineTo(5, 5);
  context.lineTo(0, 3);
  context.lineTo(-5, 5);
  context.closePath();
  context.fillStyle = '#ffc05b';
  context.fill();
  context.restore();
}

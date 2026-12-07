import * as THREE from 'three';
import { scenarios, stations } from './training.js';

const ink = '#071f24';
const mint = '#81f0d1';
const white = '#eff7f3';
const light = '#afc5c4';
const mono = 'ui-monospace, Menlo, monospace';
const sans = 'Inter, system-ui, sans-serif';

export function createHud(renderer, mobile, actions) {
  const surface = document.createElement('canvas');
  const ctx = surface.getContext('2d');
  const texture = new THREE.CanvasTexture(surface);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  const renderScene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  camera.position.z = 1;
  renderScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2),
    new THREE.MeshBasicMaterial({ map: texture, depthTest: false, depthWrite: false, transparent: true, toneMapped: false })));

  const commands = document.querySelector('#commands');
  const announcement = document.querySelector('#announcement');
  let width, height, ratio;
  let pointer = [-1, -1];
  let hits = [];
  let focus = '';
  let commandSignature = '';
  let lastAnnouncement = '';
  let lastFrame = '';

  function resize(w, h) {
    width = w;
    height = h;
    ratio = Math.min(devicePixelRatio, mobile ? 1.4 : 2);
    surface.width = Math.round(w * ratio);
    surface.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    lastFrame = '';
  }

  function text(value, x, y, size = 14, color = white, weight = 500, family = sans, align = 'left') {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px ${family}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = align;
    ctx.fillText(value, x, y);
  }

  function wrap(value, x, y, maxWidth, lineHeight, size = 14, color = light, weight = 500) {
    ctx.font = `${weight} ${size}px ${sans}`;
    let line = '';
    for (const word of value.split(' ')) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(candidate).width > maxWidth) {
        text(line, x, y, size, color, weight);
        line = word;
        y += lineHeight;
      } else line = candidate;
    }
    text(line, x, y, size, color, weight);
    return y;
  }

  function rect(x, y, w, h, fill, border, rad = 10) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, rad);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (border) { ctx.strokeStyle = border; ctx.lineWidth = 1; ctx.stroke(); }
  }

  function line(x1, y1, x2, y2, color) {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function icon(type, x, y, size, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 24, size / 24);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.65;
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.beginPath();
    const route = (...points) => {
      ctx.moveTo(...points[0]);
      for (const p of points.slice(1)) ctx.lineTo(...p);
    };
    switch (type) {
      case 'shield':
        route([12, 2], [20, 5], [20, 12], [18, 17], [12, 22], [6, 17], [4, 12], [4, 5], [12, 2]);
        route([8, 12], [11, 15], [16, 9]);
        break;
      case 'hazard':
        route([12, 3], [22, 20], [2, 20], [12, 3]);
        route([12, 9], [12, 13]);
        route([12, 16], [12, 16.2]);
        break;
      case 'permit':
        route([6, 3], [15, 3], [19, 7], [19, 21], [5, 21], [5, 3], [6, 3]);
        route([15, 3], [15, 8], [19, 8]);
        route([8, 12], [16, 12]);
        route([8, 16], [14, 16]);
        break;
      case 'muster':
        route([2, 2], [8, 8], [8, 3]);
        route([8, 8], [3, 8]);
        route([22, 2], [16, 8], [21, 8]);
        route([16, 8], [16, 3]);
        route([2, 22], [8, 16], [3, 16]);
        route([8, 16], [8, 21]);
        route([22, 22], [16, 16], [16, 21]);
        route([16, 16], [21, 16]);
        break;
      case 'arrow':
        route([4, 12], [19, 12], [13, 6]);
        route([19, 12], [13, 18]);
        break;
      case 'compass':
        route([12, 1], [14, 10], [23, 12], [14, 14], [12, 23], [10, 14], [1, 12], [10, 10], [12, 1]);
        break;
      case 'check':
        route([4, 12], [9, 17], [20, 6]);
        break;
      case 'close':
        route([5, 5], [19, 19]); route([19, 5], [5, 19]);
        break;
      case 'route':
        route([3, 19], [8, 19], [8, 7], [18, 7], [15, 4]);
        route([18, 7], [15, 10]);
        break;
    }
    ctx.stroke();
    ctx.restore();
  }

  function register(id, label, x, y, w, h, run) {
    hits.push({ id, label, x, y, w, h, run });
    return (pointer[0] >= x && pointer[0] <= x + w && pointer[1] >= y && pointer[1] <= y + h) || focus === id;
  }

  function button(id, label, x, y, w, h, run, primary = false, glyph = 'arrow') {
    const active = register(id, label, x, y, w, h, run);
    rect(x, y, w, h, primary ? (active ? '#b0ffe8' : mint) : (active ? '#1e444b' : '#112c33'),
      focus === id ? white : primary ? null : '#507175', 7);
    text(label, x + 15, y + h / 2, 13, primary ? ink : white, 760);
    if (glyph) icon(glyph, x + w - 30, y + h / 2 - 9, 18, primary ? ink : mint);
  }

  function brand(x, y) {
    rect(x, y, 36, 36, '#123237', '#438478', 8);
    icon('compass', x + 8, y + 8, 20, mint);
    text('NORTHSTAR', x + 48, y + 12, 16, white, 850);
    text('OFFSHORE TRAINING', x + 49, y + 27, 9, '#9bbcb9', 750, mono);
  }

  function overview(state, view) {
    const compact = width < 780;
    const inset = compact ? 21 : Math.max(35, Math.min(width * .048, 78));
    const headerY = compact ? 17 : 24;
    const lower = ctx.createLinearGradient(0, height * .42, 0, height);
    lower.addColorStop(0, '#06191f00');
    lower.addColorStop(.62, '#06191fd6');
    lower.addColorStop(1, '#07191f');
    ctx.fillStyle = lower;
    ctx.fillRect(0, 0, width, height);
    const side = ctx.createLinearGradient(0, 0, width, 0);
    side.addColorStop(0, '#03151eea');
    side.addColorStop(compact ? .65 : .39, '#0418217d');
    side.addColorStop(1, '#04182100');
    ctx.fillStyle = side;
    ctx.fillRect(0, 0, width, height);
    const top = ctx.createLinearGradient(0, 0, 0, 115);
    top.addColorStop(0, '#06191fb5');
    top.addColorStop(1, '#06191f00');
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, width, 115);

    brand(inset, headerY);
    const headerRight = width - inset;
    const label = compact ? 'RIG A-07' : 'NORTH SEA  /  RIG A-07';
    text(label, headerRight, headerY + 13, 10, light, 750, mono, 'right');
    text(view.ready ? '●  SIMULATION READY' : '●  LOADING RIG', headerRight, headerY + 29, compact ? 8 : 10, mint, 750, mono, 'right');
    line(inset, headerY + 55, headerRight, headerY + 55, '#a6e6dd31');

    const short = height < 540;
    const cardsH = short ? 57 : compact ? 67 : 104;
    const gap = compact ? 8 : 12;
    const cardY = height - (compact ? cardsH * 2 + gap + (short ? 13 : 37) : cardsH + (short ? 18 : 59));
    const eyebrow = short ? 88 : compact ? Math.max(91, Math.min(131, height * .17)) : Math.max(118, Math.min(194, height * .216));
    line(inset, eyebrow, inset + 22, eyebrow, mint);
    text('OFFSHORE SAFETY SIMULATION', inset + 32, eyebrow, compact ? 9 : 11, mint, 750, mono);
    const titleSize = short ? (compact ? 34 : 46) : compact ? Math.min(width * .135, 72) : Math.min(width * .074, height * .111, 109);
    if (short) text('Oil rig simulator.', inset - 2, eyebrow + titleSize * .83, titleSize, white, 780);
    else {
      text('Oil rig', inset - 3, eyebrow + titleSize * .71, titleSize, white, 780);
      text('simulator.', inset - 3, eyebrow + titleSize * 1.54, titleSize, white, 780);
    }
    const desc = 'Step onto Northstar A-07 and practice the safety decisions that keep an offshore crew safe.';
    const descY = eyebrow + titleSize * (short ? 1.38 : 2.14);
    const descBottom = wrap(desc, inset, descY, compact ? Math.min(width * .84, 295) : 335, compact ? 19 : 24,
      compact ? 13 : 16, '#dae8e4', 490);
    const startY = short && !compact ? eyebrow + 84 : Math.min(descBottom + 20, cardY - 76);
    const startX = short && !compact ? inset + 375 : inset;
    if (view.ready) button('start', 'Begin training', startX, startY, compact ? 155 : 175, compact ? 43 : 49, () => actions.brief(0), true);
    else rect(startX, startY, 154, 44, '#153a40', '#447d74', 7);
    if (!view.ready) text('Loading platform…', startX + 13, startY + 22, 13, white, 650);

    if (!compact && view.rigLabel && height > 690) {
      const { x, y } = view.rigLabel;
      const bx = Math.min(width - inset - 134, Math.max(width * .75, x + 38));
      const by = Math.max(110, Math.min(cardY - 140, y - 41));
      if (bx > x + 12) {
        line(x, y, bx - 16, by, '#b5e4da8a');
        line(bx - 16, by, bx + 8, by, '#b5e4da8a');
        rect(bx + 11, by - 17, 123, 36, '#0b272ebf', '#83b9b470', 6);
        text('RIG A-07', bx + 20, by - 3, 10, white, 800, mono);
        text('TRAINING PLATFORM', bx + 20, by + 9, 7.5, light, 700, mono);
      }
    }

    text('TRAINING SCENARIOS', inset, cardY - 18, compact ? 10 : 12, white, 770, mono);
    text(`${state.completed.size} / ${scenarios.length} COMPLETE`, headerRight, cardY - 18, compact ? 9 : 11, light, 700, mono, 'right');
    const columns = compact ? 2 : 4;
    const cardWidth = (width - inset * 2 - gap * (columns - 1)) / columns;
    scenarios.forEach((scenario, i) => {
      const x = inset + (i % columns) * (cardWidth + gap);
      const y = cardY + Math.floor(i / columns) * (cardsH + gap);
      const finished = state.completed.has(i);
      const active = view.ready && register(`scenario-${i}`, scenario.name, x, y, cardWidth, cardsH, () => actions.brief(i));
      rect(x, y, cardWidth, cardsH, active ? '#17383eea' : '#0d252ce8', active || focus === `scenario-${i}` ? scenario.color : '#46676a82', 9);
      const badge = short ? 23 : compact ? 24 : 33;
      rect(x + 12, y + 11, badge, badge, `${scenario.color}21`, null, 6);
      icon(scenario.icon, x + 17, y + 16, badge - 10, scenario.color);
      icon(finished ? 'check' : 'arrow', x + cardWidth - (compact ? 23 : 32), y + (compact ? 15 : 19), compact ? 13 : 17, finished ? mint : light);
      text(scenario.name, x + 12, y + (short ? 38 : compact ? 46 : 62), compact ? (cardWidth < 150 ? 12 : 14) : short ? 14 : 17, white, 750);
      text(scenario.category, x + 12, y + (short ? 49 : compact ? 58 : 84), compact ? 7.3 : 9, scenario.color, 750, mono);
    });
    if (!compact && !short) {
      text('PRACTICE SIMULATION', inset, height - 25, 9, '#83a5a6', 750, mono);
      text('DRAG TO ORBIT', headerRight, height - 25, 9, '#a9c5c2', 750, mono, 'right');
    }
  }

  function training(state, view) {
    const compact = width < 650;
    const inset = compact ? 12 : 25;
    const panelW = Math.min(width - inset * 2, 376);
    const station = stations[state.step.station];
    rect(inset, inset, panelW, 117, '#09232ce9', '#5b837d8c', 10);
    text(state.scenario.category, inset + 15, inset + 19, 9, station.color, 770, mono);
    text(state.scenario.name, inset + 15, inset + 42, 20, white, 760);
    line(inset + 15, inset + 59, inset + panelW - 15, inset + 59, '#63898756');
    text(state.step.task, inset + 15, inset + 78, 13, white, 680);
    text(`CHECK ${state.stepIndex + 1} / ${state.scenario.steps.length}   ·   ${view.distance.toFixed(1)} M`,
      inset + 15, inset + 100, 10, light, 700, mono);
    if (state.mode !== 'walk') return;
    const exitX = compact ? inset : width - inset - 97;
    const exitY = compact ? inset + 128 : inset;
    button('exit', 'Exit drill', exitX, exitY, 97, 40, actions.exit, false, 'close');
    if (view.marker) {
      const x = Math.min(width - 19, Math.max(19, view.marker.x));
      const y = Math.min(height - 102, Math.max(compact ? 179 : 96, view.marker.y));
      ctx.beginPath();
      ctx.moveTo(x, y + 13);
      ctx.lineTo(x + 10, y);
      ctx.lineTo(x, y - 11);
      ctx.lineTo(x - 10, y);
      ctx.closePath();
      ctx.fillStyle = '#0a2529';
      ctx.fill();
      ctx.strokeStyle = station.color;
      ctx.lineWidth = 2;
      ctx.stroke();
      rect(x - 2, y - 2, 4, 4, station.color, null, 1);
    }

    const footerY = height - (compact ? 80 : 105);
    const actionW = Math.min(315, width - 24);
    const actionX = (width - actionW) / 2;
    if (view.distance <= 2.35) {
      button('inspect', `Inspect ${station.name}`, actionX, footerY, actionW, 48, actions.inspect, true);
    } else {
      button('guide', view.guiding ? 'Following route…' : 'Walk to objective', actionX, footerY, actionW, 48, actions.guide, false, 'route');
    }
    if (!compact) {
      text('↑ ↓ ← →  CAMERA-RELATIVE    ·    WASD  INVERTED',
        width / 2, footerY + 62, 11, white, 750, mono, 'center');
    }
    text(compact ? 'Tap the deck to walk · Drag to look' : 'Click deck to walk   ·   Drag to look   ·   E to inspect',
      width / 2, footerY + (compact ? 62 : 80), compact ? 10 : 11, white, 650, mono, 'center');
  }

  function modal(state, view) {
    ctx.fillStyle = '#04151cc2';
    ctx.fillRect(0, 0, width, height);
    const brief = view.brief !== null;
    const result = state.mode === 'result';
    const scenario = brief ? scenarios[view.brief] : state.scenario;
    const compact = width < 610;
    const small = height < 500;
    const gap = compact ? 19 : 30;
    const w = Math.min(width - (compact ? 20 : 40), 575);
    const h = brief ? (small ? 276 : 300) : result ? 272 : (small ? Math.min(365, height - 12) : 392);
    const x = (width - w) / 2;
    const y = (height - h) / 2;
    const contentX = x + gap;
    const contentW = w - gap * 2;
    rect(x, y, w, h, '#102a32', '#527e80', 13);
    const iconColor = result ? mint : scenario.color;
    rect(contentX, y + 17, 32, 32, `${iconColor}23`, null, 7);
    icon(result ? 'check' : scenario.icon, contentX + 7, y + 24, 18, iconColor);
    text(brief ? scenario.category : result ? 'DRILL DEBRIEF' : `CHECK ${state.stepIndex + 1} / ${scenario.steps.length}`,
      contentX + 45, y + 33, 10, iconColor, 760, mono);
    const closeX = x + w - 47;
    const active = register('close', brief ? 'Close briefing' : 'Exit drill', closeX, y + 12, 35, 36, brief ? actions.close : actions.exit);
    if (active) rect(closeX, y + 12, 35, 36, '#284e55', '#8ebeb8', 6);
    icon('close', closeX + 9, y + 21, 17, white);
    if (brief || result) {
      text(brief ? scenario.name : 'Drill complete', contentX, y + 77, compact ? 27 : 33, white, 790);
      if (brief) {
        wrap(scenario.description, contentX, y + 112, contentW, 20, 15);
        text(`${scenario.steps.length} FIELD CHECKS  /  MAIN DECK`, contentX, y + 171, 10, iconColor, 750, mono);
        button('deploy', view.loadingPete ? 'Loading crew…' : 'Enter main deck', contentX, y + h - 73, contentW, 48,
          () => actions.start(view.brief), true);
      } else {
        const retry = state.mistakes === 1 ? '1 retry' : `${state.mistakes} retries`;
        text(`${scenario.name} · ${scenario.steps.length} checks passed · ${retry}`, contentX, y + 121, compact ? 13 : 16, light, 600);
        text(`TIME ON DRILL  ${Math.floor(state.seconds / 60)}M ${state.seconds % 60}S`, contentX, y + 159, 10, mint, 700, mono);
        button('return', 'Return to scenarios', contentX, y + h - 72, contentW, 47, actions.exit, true);
      }
      return;
    }

    const lastLine = wrap(state.step.question, contentX, y + (small ? 66 : 79), contentW, 23, compact ? 17 : 20, white, 760);
    const optionH = small ? 42 : 46;
    const choicesY = lastLine + (small ? 13 : 21);
    state.step.choices.forEach((choice, i) => {
      const yy = choicesY + i * (optionH + 6);
      const selected = state.feedback?.choice === i;
      const shade = !state.feedback?.correct && register(`choice-${i}`, choice, contentX, yy, contentW, optionH, () => actions.answer(i));
      rect(contentX, yy, contentW, optionH, selected ? state.feedback.correct ? '#205049' : '#4b302f' : shade ? '#21454d' : '#14343d',
        selected ? state.feedback.correct ? mint : '#ff998d' : shade ? mint : '#3e666c', 7);
      text(String(i + 1), contentX + 12, yy + optionH / 2, 11, selected ? white : mint, 750, mono);
      ctx.font = `600 ${compact ? 12 : 14}px ${sans}`;
      const wrapped = ctx.measureText(choice).width > contentW - 44;
      wrap(choice, contentX + 32, yy + optionH / 2 - (wrapped ? 6 : 0), contentW - 44, 14, compact ? 12 : 14, white, 600);
    });
    if (state.feedback) {
      const color = state.feedback.correct ? mint : '#ffb0a4';
      const feedbackText = small && state.feedback.correct ? 'Correct. Continue to the next stop.' : state.feedback.text;
      const feedbackY = choicesY + 3 * (optionH + 6) + (small ? 4 : 9);
      wrap(feedbackText, contentX, feedbackY, contentW, 15, 12, color, 620);
      if (state.feedback.correct) {
        button('next', state.stepIndex + 1 === scenario.steps.length ? 'View debrief' : 'Continue drill',
          contentX, y + h - 49, contentW, 36, actions.next, true);
      }
    }
  }

  function syncAccessibility(state, view) {
    const signature = hits.map(({ id, label }) => `${id}:${label}`).join('|');
    if (signature !== commandSignature) {
      commandSignature = signature;
      const saved = document.activeElement?.dataset.control;
      commands.replaceChildren(...hits.map(({ id, label }) => {
        const node = document.createElement('button');
        node.textContent = label;
        node.dataset.control = id;
        node.addEventListener('focus', () => { focus = id; });
        node.addEventListener('blur', () => { focus = ''; });
        node.addEventListener('click', () => hits.find((hit) => hit.id === id)?.run());
        return node;
      }));
      if (saved) (commands.querySelector(`[data-control="${saved}"]`) || commands.firstElementChild)?.focus({ preventScroll: true });
    }
    let message = state.mode === 'overview' ? 'Choose a training scenario' : state.step.task;
    if (view.brief !== null) message = scenarios[view.brief].description;
    if (state.mode === 'question') message = state.feedback?.text || state.step.question;
    if (state.mode === 'result') message = `Drill complete with ${state.mistakes} retries`;
    if (view.notice) message = view.notice;
    if (lastAnnouncement !== message) {
      lastAnnouncement = message;
      announcement.textContent = message;
    }
  }

  function paint(state, view) {
    const roundPoint = (p) => p ? `${Math.round(p.x)},${Math.round(p.y)}` : '';
    const hover = hits.find(({ x, y, w, h }) => pointer[0] >= x && pointer[0] <= x + w &&
      pointer[1] >= y && pointer[1] <= y + h)?.id;
    const key = [
      state.mode, state.index, state.stepIndex, state.feedback?.choice, state.mistakes, state.completed.size,
      state.seconds, view.ready, view.brief, view.loadingPete, view.guiding, view.distance.toFixed(1),
      roundPoint(view.marker), roundPoint(view.rigLabel), view.notice, hover, focus,
    ].join('|');
    if (key === lastFrame) return;
    lastFrame = key;
    ctx.clearRect(0, 0, width, height);
    hits = [];
    if (state.mode === 'overview') overview(state, view);
    else training(state, view);
    if (view.brief !== null || state.mode === 'question' || state.mode === 'result') {
      hits = [];
      modal(state, view);
    }
    if (view.notice) {
      const w = Math.min(width - 30, 435);
      rect((width - w) / 2, height - 42, w, 30, '#39282c', '#9b665f', 6);
      text(view.notice, width / 2, height - 27, 11, '#ffd0bd', 650, sans, 'center');
    }
    syncAccessibility(state, view);
    texture.needsUpdate = true;
  }

  return {
    resize,
    pointer(x, y) { pointer = [x, y]; },
    hit(x, y) {
      return hits.find((hit) => x >= hit.x && x <= hit.x + hit.w && y >= hit.y && y <= hit.y + hit.h);
    },
    render(state, view) {
      paint(state, view);
      renderer.clearDepth();
      renderer.render(renderScene, camera);
    },
  };
}

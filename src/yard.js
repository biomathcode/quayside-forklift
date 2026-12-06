import * as THREE from 'three/webgpu';
import {
  atan,
  cameraPosition,
  dot,
  float,
  floor,
  Fn,
  fract,
  length,
  max,
  mix,
  modelViewProjection,
  normalize,
  positionLocal,
  positionWorld,
  pow,
  sin,
  smoothstep,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { CARGO, STAGES } from './stages.js';

const STEEL = 0x304d58;
const DARK_STEEL = 0x26343b;
const LIGHT_STEEL = 0x5b7680;
const AMBER = 0xd99c3b;
const CREAM = 0xe7ddbf;
const RUST = 0x9d5749;
const CONCRETE = 0x878780;
const HORIZON = 0xdac9af;
const box = new THREE.BoxGeometry(1, 1, 1);
const cylinder = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const cone = new THREE.CylinderGeometry(0.11, 0.5, 1, 12);
const standard = new THREE.MeshStandardMaterial({ roughness: 0.74, metalness: 0.06 });
const matrices = new THREE.Object3D();
const color = new THREE.Color();
const trimColor = new THREE.Color();
const lightColor = new THREE.Color();
const roofColor = new THREE.Color();
const mixBase = new THREE.Color(0xcdd0bc);
const identity = new THREE.Quaternion();
const scratchQuat = new THREE.Quaternion();
const scratchSideQuat = new THREE.Quaternion();
const scratchDir = new THREE.Vector3();
const scratchCenter = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);
const xAxis = new THREE.Vector3(1, 0, 0);
const zAxis = new THREE.Vector3(0, 0, 1);
const signMaterials = new Map();
const signGeometries = new Map();

class Batch {
  constructor() {
    this.groups = new Map();
  }

  add(x, y, z, w, h, d, tint, options = {}) {
    const { shape = box, shadow = true, rotation = identity } = options;
    const key = `${shape.uuid}:${shadow}`;
    if (!this.groups.has(key)) this.groups.set(key, { shape, shadow, items: [] });
    matrices.position.set(x, y, z);
    matrices.scale.set(w, h, d);
    matrices.quaternion.copy(rotation);
    matrices.updateMatrix();
    this.groups.get(key).items.push({ matrix: matrices.matrix.clone(), tint });
  }

  beam(start, end, w, d, tint, shadow = true) {
    scratchDir.subVectors(end, start);
    scratchCenter.addVectors(start, end).multiplyScalar(0.5);
    const height = scratchDir.length();
    scratchQuat.setFromUnitVectors(up, scratchDir.normalize());
    this.add(scratchCenter.x, scratchCenter.y, scratchCenter.z, w, height, d, tint, { shadow, rotation: scratchQuat });
  }

  build() {
    const group = new THREE.Group();
    group.matrixAutoUpdate = false;
    group.updateMatrix();
    for (const { shape, shadow, items } of this.groups.values()) {
      const mesh = new THREE.InstancedMesh(shape, standard, items.length);
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      items.forEach(({ matrix, tint }, index) => {
        mesh.setMatrixAt(index, matrix);
        mesh.setColorAt(index, color.set(tint));
      });
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
    return group;
  }
}

function randomSource(seed) {
  let value = seed;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function paintTexture(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function signMaterial(lines, ink, paper) {
  const key = JSON.stringify([lines, ink, paper]);
  if (signMaterials.has(key)) return signMaterials.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (paper) {
    ctx.fillStyle = paper;
    ctx.fillRect(1, 1, canvas.width - 2, canvas.height - 2);
  }
  ctx.fillStyle = ink;
  ctx.textBaseline = 'middle';
  ctx.font = '900 74px "Arial Narrow", Impact, sans-serif';
  ctx.fillText(lines[0], 25, lines[1] ? 71 : 88, 460);
  if (lines[1]) {
    ctx.font = '600 20px monospace';
    ctx.fillText(lines[1], 27, 129, 457);
  }
  const material = new THREE.MeshStandardMaterial({
    map: paintTexture(canvas), roughness: 0.88, transparent: !paper, alphaTest: 0.30,
    polygonOffset: true, polygonOffsetFactor: -1,
  });
  signMaterials.set(key, material);
  return material;
}

function sign(parent, lines, x, y, z, w, h, rotation, { ink = '#e8e2ce', paper = null, floor = false } = {}) {
  const key = `${w}:${h}`;
  if (!signGeometries.has(key)) signGeometries.set(key, new THREE.PlaneGeometry(w, h));
  const mesh = new THREE.Mesh(signGeometries.get(key), signMaterial(lines, ink, paper));
  mesh.position.set(x, y, z);
  mesh.rotation.set(floor ? -Math.PI / 2 : 0, floor ? 0 : rotation, floor ? rotation : 0);
  mesh.receiveShadow = true;
  mesh.updateMatrix();
  mesh.matrixAutoUpdate = false;
  parent.add(mesh);
}

function concreteTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  const rng = randomSource(1290);
  ctx.fillStyle = '#a09f99';
  ctx.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 230; i++) {
    const x = rng() * 1024;
    const y = rng() * 1024;
    const size = 18 + rng() * 175;
    const gradient = ctx.createRadialGradient(x, y, 1, x, y, size);
    gradient.addColorStop(0, rng() > 0.5 ? 'rgba(54,57,57,0.085)' : 'rgba(230,219,199,0.12)');
    gradient.addColorStop(1, 'rgba(91,90,86,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(x - size, y - size, size * 2, size * 2);
  }
  const pixels = ctx.getImageData(0, 0, 1024, 1024);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const grain = (rng() - 0.5) * 18;
    pixels.data[i] += grain;
    pixels.data[i + 1] += grain;
    pixels.data[i + 2] += grain;
  }
  ctx.putImageData(pixels, 0, 0);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(63,63,58,0.27)';
  for (let i = 0; i < 1024; i += 256) {
    ctx.beginPath();
    ctx.moveTo(0, i + 12.5);
    ctx.lineTo(1024, i + 12.5);
    ctx.moveTo(i + 29.5, 0);
    ctx.lineTo(i + 29.5, 1024);
    ctx.stroke();
  }
  const texture = paintTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3.2, 3.4);
  return texture;
}

const hash2 = Fn(([p]) => {
  const q = fract(p.mul(vec2(123.34, 456.21))).toVar();
  q.addAssign(dot(q, q.add(45.32)));
  return fract(q.x.mul(q.y));
});

const valueNoise = Fn(([p]) => {
  const base = floor(p).toVar();
  const f = fract(p).toVar();
  f.assign(f.mul(f).mul(float(3.0).sub(f.mul(2.0))));
  return mix(
    mix(hash2(base), hash2(base.add(vec2(1.0, 0.0))), f.x),
    mix(hash2(base.add(vec2(0.0, 1.0))), hash2(base.add(vec2(1.0, 1.0))), f.x),
    f.y,
  );
});

function makeSky() {
  const horizon = uniform(new THREE.Color(HORIZON));
  const zenith = uniform(new THREE.Color(0x548da6));
  const sunDirection = uniform(new THREE.Vector3(0.52, 0.21, 0.83).normalize());

  const material = new THREE.MeshBasicNodeMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
  });

  material.vertexNode = Fn(() => vec4(modelViewProjection.xy, modelViewProjection.w, modelViewProjection.w))();

  material.colorNode = Fn(() => {
    const dir = normalize(positionLocal).toVar();
    const height = max(dir.y, 0.0);
    const tint = mix(horizon, zenith, pow(smoothstep(0.0, 0.80, height), 0.54)).toVar();
    const sun = max(dot(dir, sunDirection), 0.0);
    tint.addAssign(vec3(0.21, 0.093, 0.032).mul(pow(sun, 12.0)));
    tint.addAssign(vec3(0.8, 0.44, 0.13).mul(pow(sun, 93.0)));
    tint.addAssign(vec3(2.2, 1.7, 1.03).mul(smoothstep(0.9996, 0.99983, sun)));
    const cloudUv = vec2(atan(dir.x, dir.z).mul(8.0), dir.y.mul(40.0)).toVar();
    const clouds = valueNoise(cloudUv).mul(0.59)
      .add(valueNoise(cloudUv.mul(2.61).add(9.0)).mul(0.28))
      .add(valueNoise(cloudUv.mul(5.21)).mul(0.13));
    const cloudMask = smoothstep(0.51, 0.73, clouds)
      .mul(smoothstep(0.03, 0.18, dir.y))
      .mul(float(1.0).sub(smoothstep(0.5, 0.9, dir.y)));
    const cloudTint = vec3(0.91, 0.82, 0.71).add(float(0.11).mul(pow(sun, 3.0)));
    return mix(tint, cloudTint, cloudMask.mul(0.57));
  })();

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(130, 36, 24), material);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  return mesh;
}

function makeWater() {
  const time = uniform(0);
  const horizon = uniform(new THREE.Color(HORIZON));

  const material = new THREE.MeshBasicNodeMaterial({ fog: false });
  material.colorNode = Fn(() => {
    const p = positionWorld.xz;
    const swell = valueNoise(p.mul(vec2(0.3, 0.65)).add(vec2(time.mul(0.15), 0.0)));
    const ripples = sin(p.y.mul(5.0).add(p.x.mul(0.45)).add(swell.mul(5.0)).sub(time.mul(1.1)));
    const shine = smoothstep(0.43, 0.97, ripples).mul(smoothstep(0.35, 0.88, swell));
    const distanceToEye = length(positionWorld.sub(cameraPosition));
    const water = mix(vec3(0.083, 0.24, 0.29), vec3(0.3, 0.45, 0.46), swell.mul(0.5)).toVar();
    water.addAssign(vec3(0.24, 0.2, 0.14).mul(shine).mul(float(1.0).sub(smoothstep(37.0, 100.0, distanceToEye))));
    return mix(water, horizon, smoothstep(38.0, 155.0, distanceToEye));
  })();

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(320, 320), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(-40, -0.85, 35);
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  mesh.userData.timeUniform = time;
  return mesh;
}

function paint(batch, x, z, w, d, tint = CREAM, rotation = 0) {
  scratchQuat.setFromAxisAngle(up, rotation);
  batch.add(x, 0.013, z, w, 0.012, d, tint, { shadow: false, rotation: scratchQuat });
}

function addSafetyBlock(batch, { x, y = 0, z, w, d, h }) {
  batch.add(x, y + h * 0.5, z, w, h, d, CONCRETE);
  batch.add(x, y + h * 0.83, z, w, h * 0.33, d + 0.007, AMBER);
  const length = Math.max(w, d);
  const steps = Math.ceil(length / 0.48);
  scratchQuat.setFromAxisAngle(zAxis, -0.49);
  scratchSideQuat.setFromAxisAngle(xAxis, 0.49);
  for (let i = 0; i < steps; i++) {
    const along = length * ((i + 0.5) / steps - 0.5);
    for (const side of [-1, 1]) {
      if (w >= d) batch.add(x + along, y + h * 0.82, z + side * (d * 0.5 + 0.006), 0.17, h * 0.29, 0.018, DARK_STEEL, { rotation: scratchQuat, shadow: false });
      else batch.add(x + side * (w * 0.5 + 0.006), y + h * 0.82, z + along, 0.018, h * 0.29, 0.17, DARK_STEEL, { rotation: scratchSideQuat, shadow: false });
    }
  }
}

function container(batch, { x = 0, y = 0, z = 0, w, d, h, tint, palletHeight = 0, shadow = true, detailed = true }) {
  const options = { shadow };
  const ribOptions = { shadow: false };
  const trim = trimColor.set(tint).multiplyScalar(0.65).getHex();
  const light = lightColor.set(tint).lerp(mixBase, 0.27).getHex();
  const roof = roofColor.set(tint).lerp(mixBase, 0.13).getHex();
  const shellHeight = h - palletHeight;
  const yCenter = y + h / 2 + palletHeight / 2;
  batch.add(x, yCenter, z, w - 0.09, shellHeight, d - 0.08, tint, options);
  for (const zSide of [-1, 1]) {
    batch.add(x, y + h - 0.05, z + zSide * (d / 2 - 0.033), w, 0.10, 0.066, light, options);
    batch.add(x, y + palletHeight + 0.05, z + zSide * (d / 2 - 0.033), w, 0.10, 0.066, trim, options);
    for (const xSide of [-1, 1]) {
      batch.add(x + xSide * (w / 2 - 0.047), yCenter, z + zSide * (d / 2 - 0.039), 0.094, shellHeight, 0.078, trim, options);
    }
    const ribCount = detailed ? Math.floor(w / 0.23) : Math.floor(w / 0.42);
    for (let i = 1; i < ribCount; i++) {
      const offset = w * (i / ribCount - 0.5);
      batch.add(x + offset, yCenter, z + zSide * (d / 2 - 0.019), 0.043, shellHeight - 0.19, 0.035, light, ribOptions);
    }
  }
  for (const xSide of [-1, 1]) {
    batch.add(x + xSide * (w / 2 - 0.033), y + h - 0.05, z, 0.066, 0.10, d, light, options);
    batch.add(x + xSide * (w / 2 - 0.033), y + palletHeight + 0.05, z, 0.066, 0.10, d, trim, options);
    const ribCount = detailed ? Math.floor(d / 0.25) : Math.floor(d / 0.42);
    for (let i = 1; i < ribCount; i++) {
      const offset = d * (i / ribCount - 0.5);
      batch.add(x + xSide * (w / 2 - 0.019), yCenter, z + offset, 0.035, shellHeight - 0.19, 0.045, light, ribOptions);
    }
  }
  const roofRibs = Math.floor(Math.max(w, d) / 0.40);
  for (let i = 1; detailed && i < roofRibs; i++) {
    const offset = i / roofRibs - 0.5;
    if (d > w) batch.add(x, y + h, z + offset * d, w - 0.22, 0.015, 0.074, roof, ribOptions);
    else batch.add(x + offset * w, y + h, z, 0.074, 0.015, d - 0.22, roof, ribOptions);
  }
  if (palletHeight > 0) {
    for (const offset of [-0.43, 0, 0.43]) {
      batch.add(x + w * offset, y + palletHeight / 2, z, w * 0.11, palletHeight, d * 0.97, DARK_STEEL, options);
    }
    for (const xSide of [-1, 1]) {
      batch.add(x + xSide * (w / 2 - 0.07), y + palletHeight - 0.035, z, 0.14, 0.07, d, trim, options);
      for (const zSide of [-1, 1]) {
        batch.add(x + xSide * w * 0.22, y + palletHeight + 0.041, z + zSide * (d / 2 + 0.006), w * 0.19, 0.041, 0.021, CREAM, ribOptions);
      }
    }
  }
}

export function createCargoMesh({ color: tint, label }) {
  const batch = new Batch();
  const { width: w, depth: d, height: h, palletHeight } = CARGO;
  const cargoColor = tint ?? AMBER;
  container(batch, { w, d, h, tint: cargoColor, palletHeight });
  const group = batch.build();
  const paper = `#${new THREE.Color(cargoColor).multiplyScalar(0.71).getHexString()}`;
  for (const side of [-1, 1]) {
    sign(group, [label, 'NORTH QUAY / FREIGHT'], 0, h * 0.58, side * (d / 2 + 0.012), 1.35, 0.42, side < 0 ? Math.PI : 0, { paper });
    sign(group, [label], side * (w / 2 + 0.012), h * 0.59, 0, 1.11, 0.35, side * Math.PI / 2, { paper });
  }
  return group;
}

function rack(batch, { x, z, w, d, h, y = 0 }) {
  batch.add(x, y + h - 0.08, z, w, 0.16, d, STEEL);
  for (const side of [-1, 1]) {
    batch.add(x + side * (w / 2 - 0.12), y + h * 0.45, z, 0.24, h * 0.9, d - 0.07, DARK_STEEL);
    batch.add(x, y + h - 0.12, z + side * (d / 2 - 0.019), w, 0.12, 0.05, AMBER);
    for (let i = 1; i < 9; i++) {
      batch.add(x + w * (i / 9 - 0.5), y + h - 0.12, z + side * (d / 2 + 0.009), 0.14, 0.12, 0.018, DARK_STEEL, { shadow: false });
    }
  }
}

function buildStage(stage) {
  const batch = new Batch();
  stage.obstacles.forEach((obstacle, i) => {
    const { type, x, z, w, d, h, y = 0 } = obstacle;
    if (type === 'rack') {
      rack(batch, obstacle);
    } else if (type === 'barrier') {
      addSafetyBlock(batch, obstacle);
    } else {
      const rows = Math.max(1, Math.ceil(h / 2.7));
      for (let row = 0; row < rows; row++) {
        const tint = [STEEL, RUST, 0x867d63, 0x526b63][(i + row) % 4];
        container(batch, { x, y: y + row * h / rows, z, w, d, h: h / rows, tint });
      }
    }
  });
  return batch.build();
}

function lamp(batch, x, z, h, direction = 1) {
  batch.add(x, 0.2, z, 0.7, 0.4, 0.7, CONCRETE);
  batch.add(x, h / 2, z, 0.15, h, 0.15, STEEL, { shape: cylinder });
  batch.add(x + direction * 0.43, h - 0.05, z, 0.95, 0.12, 0.11, STEEL);
  batch.add(x + direction * 0.87, h - 0.06, z, 0.4, 0.12, 0.32, DARK_STEEL);
  batch.add(x + direction * 0.87, h - 0.13, z, 0.34, 0.025, 0.25, 0xffe0a7);
}

function gantry(batch, details, x, z, width, height, depth, distant = false) {
  const shadow = !distant;
  const options = { shadow };
  const accents = distant ? LIGHT_STEEL : CREAM;
  for (const xSide of [-1, 1]) {
    const baseX = x + xSide * width / 2;
    const topX = x + xSide * (width / 2 - 1.1);
    for (const zSide of [-1, 1]) {
      const legZ = z + zSide * depth / 2;
      batch.add(baseX, 0.23, legZ, 2.10, 0.46, 1.1, DARK_STEEL, options);
      batch.beam(new THREE.Vector3(baseX, 0.40, legZ), new THREE.Vector3(topX, height, legZ), 0.68, 0.61, STEEL, shadow);
      batch.add(baseX - xSide * 0.11, 1.05, legZ, 0.78, 1.2, 0.77, AMBER, options);
      batch.beam(new THREE.Vector3(baseX - xSide * 0.35, height * 0.24, legZ), new THREE.Vector3(topX - xSide * 3.0, height * 0.90, legZ), 0.25, 0.25, LIGHT_STEEL, shadow);
    }
    batch.add(baseX - xSide * 0.4, height * 0.35, z, 0.35, 0.23, depth, LIGHT_STEEL, options);
    batch.add(topX, height - 0.3, z, 1.15, 0.2, depth + 0.6, AMBER, options);
  }
  for (const zSide of [-1, 1]) {
    const beamZ = z + zSide * depth / 2;
    batch.add(x, height, beamZ, width + 6.8, 0.91, 0.55, STEEL, options);
    batch.add(x, height + 0.48, beamZ + 0.12, width + 6.6, 0.07, 0.76, LIGHT_STEEL, options);
    batch.add(x, height + 1.38, beamZ, width + 6.5, 0.16, 0.18, STEEL, options);
    const sections = Math.floor(width / 2.15);
    for (let i = 0; i < sections; i++) {
      const firstX = x - width / 2 + i * width / sections;
      const secondX = firstX + width / sections;
      const levels = i % 2 === 0 ? [height + 0.48, height + 1.35] : [height + 1.35, height + 0.48];
      batch.beam(new THREE.Vector3(firstX, levels[0], beamZ), new THREE.Vector3(secondX, levels[1], beamZ), 0.1, 0.15, LIGHT_STEEL, shadow);
    }
  }
  const trolleyX = x - width * 0.11;
  batch.add(trolleyX, height - 0.91, z, 2.2, 0.54, depth + 0.25, AMBER, options);
  batch.add(trolleyX + 0.63, height - 1.39, z - depth * 0.35, 1.15, 0.92, 0.85, STEEL, options);
  batch.add(trolleyX + 0.63, height - 1.29, z - depth * 0.35 - 0.43, 0.81, 0.45, 0.024, 0x88aab0, options);
  for (const railX of [-0.35, 0.35]) batch.add(trolleyX + railX, height - 2.23, z, 0.055, 2.7, 0.055, DARK_STEEL, options);
  batch.add(trolleyX, height - 3.6, z, 2.1, 0.26, 1.0, AMBER, options);
  if (!distant) {
    sign(details, ['NORTH QUAY', 'GANTRY CRANE 04'], x + width * 0.29, height + 0.04, z - depth / 2 - 0.285, 5.3, 1.19, Math.PI, { ink: `#${accents.toString(16)}`, paper: '#304d58' });
  }
}

function warehouse(batch, details) {
  batch.add(28, 3.3, 9, 11.2, 6.6, 37, 0x8b958a);
  batch.add(28, 6.72, 9, 11.7, 0.30, 37.4, STEEL);
  batch.add(22.38, 5.40, 9, 0.10, 0.28, 37, STEEL);
  batch.add(22.36, 0.55, 9, 0.16, 1.10, 37.1, CONCRETE);
  for (let i = 0; i < 102; i++) batch.add(22.36, 3.27, -9.3 + i * 0.36, 0.072, 6.4, 0.052, 0xa0a79b, { shadow: false });
  for (const z of [-3.8, 6, 15.8, 25.6]) {
    batch.add(22.27, 2.08, z, 0.12, 4.16, 4.55, DARK_STEEL);
    batch.add(22.18, 1.99, z, 0.10, 3.98, 4.1, LIGHT_STEEL);
    for (let row = 1; row < 14; row++) batch.add(22.12, row * 0.28, z, 0.045, 0.055, 4.16, STEEL, { shadow: false });
    batch.add(21.75, 4.36, z, 1.10, 0.14, 4.8, STEEL);
  }
  sign(details, ['NORTH QUAY TERMINAL', '04 / CARGO HANDLING'], 22.30, 5.83, 9.6, 10, 0.78, -Math.PI / 2, { paper: '#526b70' });
}

function ship(batch, details, mobile) {
  const z = 37;
  const x = -27.0;
  const profile = new THREE.Shape();
  profile.moveTo(-6.2, -14);
  profile.lineTo(0.4, -14);
  profile.lineTo(4, -10);
  profile.lineTo(4, 11.5);
  profile.lineTo(0, 19);
  profile.lineTo(-2.8, 15.8);
  profile.lineTo(-6.2, 11.5);
  profile.closePath();
  const hullGeometry = new THREE.ExtrudeGeometry(profile, { depth: 2.45, bevelEnabled: true, bevelThickness: 0.22, bevelSize: 0.27, bevelSegments: 1 });
  const hull = new THREE.Mesh(hullGeometry, new THREE.MeshStandardMaterial({ color: 0x374f5d, roughness: 0.64 }));
  hull.rotation.x = Math.PI / 2;
  hull.position.set(x, 1.75, z);
  hull.matrixAutoUpdate = false;
  hull.updateMatrix();
  details.add(hull);
  batch.add(x - 0.9, 1.76, z + 1.5, 9.95, 0.31, 23.3, 0x756f62, { shadow: false });
  batch.add(x - 0.8, 3.6, z - 8.5, 7.7, 3.6, 4.5, 0xcac1a5, { shadow: false });
  batch.add(x - 0.8, 5.35, z - 7.7, 8.2, 0.2, 5.0, CREAM, { shadow: false });
  batch.add(x - 3.3, 5.85, z - 10.5, 1.25, 2.7, 1.25, RUST, { shadow: false });
  batch.add(x - 3.3, 7.20, z - 10.5, 1.30, 0.22, 1.32, DARK_STEEL, { shadow: false });
  for (let i = 0; i < 7; i++) batch.add(x - 3.82 + i * 1.01, 4.64, z - 6.23, 0.72, 0.36, 0.08, STEEL, { shadow: false });
  for (let i = 0; i < 4; i++) batch.add(x + 3.13, 4.64, z - 10.27 + i * 1.02, 0.07, 0.35, 0.67, STEEL, { shadow: false });
  batch.add(x + 4.27, 0.37, z + 0.7, 0.056, 0.13, 19.4, 0xad765d, { shadow: false });
  batch.add(x + 4.24, 1.53, z + 0.6, 0.07, 0.14, 20.7, 0x658191, { shadow: false });
  for (const mooringZ of [z - 11, z + 8]) {
    batch.beam(new THREE.Vector3(x + 3.8, 1.83, mooringZ), new THREE.Vector3(-20.3, 0.55, Math.min(36, mooringZ - 2)), 0.059, 0.059, DARK_STEEL, false);
  }
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 3; j++) {
      const tint = [0x9a6358, 0x676e5d, 0x597180, 0xa49464][(i + j) % 4];
      const dimensions = { x: x - 3.4 + j * 2.9, z: z - 3.6 + i * 3.75, w: 2.78, h: 1.7, d: 3.62, shadow: false, detailed: !mobile };
      container(batch, { ...dimensions, y: 1.95, tint });
      if ((i + 2 * j) % 3 !== 0) container(batch, { ...dimensions, y: 3.65, tint: tint ^ 0x192e10 });
    }
  }
}

function buildDock(mobile) {
  const group = new THREE.Group();
  group.matrixAutoUpdate = false;
  group.updateMatrix();
  const batch = new Batch();
  const slab = new THREE.Mesh(new THREE.PlaneGeometry(54, 66), new THREE.MeshStandardMaterial({ map: concreteTexture(), roughness: 0.94 }));
  slab.rotation.x = -Math.PI / 2;
  slab.position.set(6, 0, 6);
  slab.receiveShadow = true;
  slab.matrixAutoUpdate = false;
  slab.updateMatrix();
  group.add(slab);
  batch.add(6, -0.45, 6, 54, 0.88, 66, 0x646762, { shadow: false });
  batch.add(-20.87, 0.035, 6, 0.34, 0.09, 65.8, 0xbbb49c, { shadow: false });
  batch.add(6, 0.035, 38.8, 53.9, 0.09, 0.35, 0xbbb49c, { shadow: false });

  for (const x of [-18.2, 18.2]) {
    paint(batch, x, 7, 0.11, 40.4, 0xe0be76);
    paint(batch, x + Math.sign(x) * 0.29, 7, 0.055, 40.4, 0xe0be76);
  }
  for (const z of [-13.2, 27.2]) {
    paint(batch, 0, z, 36.6, 0.105, 0xe0be76);
    for (let i = -16; i <= 16; i += 2) paint(batch, i, z + Math.sign(z) * 0.66, 0.08, 0.79, 0xc8aa6b, Math.PI / 4);
  }
  for (const x of [-12, 12]) {
    for (let z = -10; z <= 25; z += 4) paint(batch, x, z, 0.085, 1.7, 0xaaa99d);
  }
  for (const x of [-6, 6]) {
    for (const z of [-11, 24]) {
      paint(batch, x, z, 0.095, 1.7, 0xbcb8a3);
      paint(batch, x + 0.23, z + 0.62, 0.086, 0.65, 0xbcb8a3, -Math.PI / 4);
      paint(batch, x - 0.23, z + 0.62, 0.086, 0.65, 0xbcb8a3, Math.PI / 4);
    }
  }
  sign(group, ['04', 'SERVICE LANE'], -4.85, 0.024, -8, 3.5, 1.7, Math.PI, { ink: '#c4c0ac', floor: true });

  for (const z of [-21, -10, 2, 14, 26, 36]) {
    batch.add(-20.25, 0.24, z, 0.62, 0.48, 0.62, CONCRETE, { shape: cylinder });
    batch.add(-20.25, 0.53, z, 0.31, 0.30, 0.31, AMBER, { shape: cylinder });
    batch.add(-21.03, -0.33, z, 0.34, 1.04, 1.30, DARK_STEEL, { shadow: false });
  }
  for (const [x, z, direction] of [[-19.52, -10, 1], [-19.52, 11, 1], [-19.52, 29, 1], [20.41, 2, -1], [20.41, 22, -1]]) lamp(batch, x, z, 5.7, direction);
  for (const z of [-7, -5.7, 18.0, 19.3]) {
    batch.add(19.7, 0.07, z, 0.5, 0.14, 0.5, DARK_STEEL);
    batch.add(19.7, 0.31, z, 0.43, 0.55, 0.43, 0xe29050, { shape: cone });
    batch.add(19.7, 0.39, z, 0.31, 0.083, 0.31, CREAM, { shape: cone });
  }

  warehouse(batch, group);
  gantry(batch, group, -3, 34.5, 22, 8.6, 4.5);
  for (const [x, z, rotation] of [[10.2, 36.9, 0], [17.0, 36.9, 1], [11.1, 31, 3], [18.4, 31, 2], [-16.75, 34.9, 2], [-17.2, 32, 1]]) {
    for (let y = 0; y <= rotation % 2; y++) {
      container(batch, { x, y: y * 2.3, z, w: 6.0, h: 2.3, d: 2.28, tint: [RUST, STEEL, 0x948263, 0x6c7c70][(rotation + y) % 4] });
    }
  }

  const offshoreBatch = new Batch();
  offshoreBatch.add(-23, -0.52, 63, 28, 1.02, 10.5, 0x8d9285, { shadow: false });
  gantry(offshoreBatch, group, -23, 63, 20, 13.6, 4.9, true);
  ship(offshoreBatch, group, mobile);

  batch.add(0, -0.59, 111, 160, 0.92, 10, 0x9eaa9f, { shadow: false });
  batch.add(4, 0.12, 119.5, 155, 1.8, 17.2, 0x8a9d99, { shadow: false });
  const rng = randomSource(730);
  for (let i = 0; i < (mobile ? 18 : 36); i++) {
    const x = -71 + 144 * rng();
    const h = 1.4 + 6.9 * rng();
    const z = 114 + rng() * 12;
    const tint = [0x81999a, 0x849396, 0x9babaa][i % 3];
    batch.add(x, h / 2 - 0.18, z, 2.9 + 7.6 * rng(), h, 2.9 + 4.0 * rng(), tint, { shadow: false });
  }

  group.add(batch.build(), offshoreBatch.build());
  return group;
}

export function createYard(scene, initialStage, { mobile = false } = {}) {
  scene.fog = new THREE.Fog(HORIZON, 43, 150);
  const sun = new THREE.DirectionalLight(0xffe9ce, 2.50);
  sun.position.set(27, 24, -13);
  sun.target.position.set(0, 0, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(mobile ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 27, bottom: -27, near: 3, far: 73 });
  sun.shadow.bias = -0.00024;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 2.0;
  sun.shadow.autoUpdate = false;
  sun.shadow.needsUpdate = true;
  const fill = new THREE.DirectionalLight(0xaacedd, 0.26);
  fill.position.set(-11, 8, 19);
  const skyLight = new THREE.HemisphereLight(0xe0eef3, 0x99a1a1, 1.02);
  const water = makeWater();
  scene.add(sun, sun.target, fill, skyLight, makeSky(), water, buildDock(mobile));

  const stageGroups = new Map();
  let activeStage;
  let stageGroup;
  let previousX;
  let previousZ;
  let previousYaw;
  let previousHeight;
  let previousLoad;
  let previousSteer = 0;
  let steerSettlesAt = 0;

  function setStage(stage) {
    sun.shadow.needsUpdate = true;
    if (activeStage === stage) return;
    if (stageGroup) {
      scene.remove(stageGroup);
      if (!stageGroups.has(activeStage)) {
        for (const mesh of stageGroup.children) mesh.dispose();
      }
    }
    activeStage = stage;
    stageGroup = stageGroups.get(stage) ?? buildStage(stage);
    if (STAGES.includes(stage)) stageGroups.set(stage, stageGroup);
    scene.add(stageGroup);
  }

  function updateShadows({ x, z, yaw, liftHeight, steer }, carried) {
    const load = carried?.id;
    const now = performance.now();
    if (previousSteer !== steer) steerSettlesAt = now + 460;
    if (previousX !== x || previousZ !== z || previousYaw !== yaw || previousHeight !== liftHeight ||
        previousLoad !== load || now < steerSettlesAt || !sun.shadow.map) {
      sun.shadow.needsUpdate = true;
    }
    previousX = x;
    previousZ = z;
    previousYaw = yaw;
    previousHeight = liftHeight;
    previousLoad = load;
    previousSteer = steer;
  }

  if (initialStage) setStage(initialStage);
  return {
    setStage,
    updateShadows,
    update(elapsed) {
      water.userData.timeUniform.value = elapsed;
    },
  };
}

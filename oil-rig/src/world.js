import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createOcean, sunDirection } from './ocean.js';
import { deckHeight, stations } from './training.js';

const models = `${import.meta.env.BASE_URL}models/`;
const materials = new Map();

function metal(color) {
  if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({ color, roughness: .77, metalness: .16 }));
  return materials.get(color);
}

function box(group, size, center, color) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), metal(color));
  mesh.position.set(...center);
  group.add(mesh);
  return mesh;
}

function sign(text, color, width = 2) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 80;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0d2429';
  ctx.fillRect(0, 0, 256, 80);
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.strokeRect(3, 3, 250, 74);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 34px system-ui';
  ctx.fillText(text, 128, 40, 228);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, width * .3125),
    new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }));
}

function batch(group) {
  const batches = new Map();
  for (const mesh of [...group.children]) {
    mesh.updateMatrix();
    const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrix);
    if (!batches.has(mesh.material)) batches.set(mesh.material, []);
    batches.get(mesh.material).push(geometry);
    mesh.geometry.dispose();
    group.remove(mesh);
  }
  for (const [material, geometries] of batches) {
    group.add(new THREE.Mesh(mergeGeometries(geometries), material));
    for (const geometry of geometries) geometry.dispose();
  }
}

function styleDeck(object) {
  object.traverse((node) => {
    if (!node.isMesh || node.material.name !== 'Rig steel 465b61') return;
    node.material.onBeforeCompile = (shader) => {
      shader.vertexShader = 'varying vec3 vDeckPoint;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nvDeckPoint = (modelMatrix * vec4(position, 1.)).xyz;');
      shader.fragmentShader = 'varying vec3 vDeckPoint;\n' + shader.fragmentShader.replace(
        '#include <color_fragment>', `
          #include <color_fragment>
          vec2 p = vDeckPoint.xz;
          vec2 plate = abs(fract(p / vec2(4.1, 2.3)) - .5);
          float seam = smoothstep(.479, .495, max(plate.x, plate.y));
          float textureGrain = sin(p.x*16.+sin(p.y*8.)) * sin(p.y*14.+sin(p.x*9.));
          float weathering = sin(p.x*.53 + p.y*.74) * sin(p.y*.38 - p.x*.45);
          diffuseColor.rgb *= .99 - seam*.16 + textureGrain*.034*(1.-smoothstep(.025,.12,length(fwidth(p)))) + weathering*.095;
        `);
    };
  });
}

function outfitRig(scene) {
  const fixtures = new THREE.Group();
  const plates = new THREE.Group();
  scene.add(fixtures, plates);
  const y = deckHeight;
  const padX = 20.56;
  const padY = 23.39;
  for (const z of [-5.8, 5.8]) box(fixtures, [12, .025, .13], [padX, padY, z], 0xc4b276);
  for (const dx of [-6, 6]) box(fixtures, [.13, .025, 11.6], [padX + dx, padY, 0], 0xc4b276);
  for (const dx of [-.92, .92]) box(fixtures, [.29, .026, 2.7], [padX + dx, padY, 0], 0xd4e7ca);
  box(fixtures, [1.9, .026, .29], [padX, padY, 0], 0xd4e7ca);

  // Deck striping and tactile fixtures share geometries by material after batching.
  for (const z of [9.05, 13.63]) {
    box(fixtures, [34.8, .022, .07], [-.95, y, z], 0xb9b891);
  }
  box(fixtures, [.065, .022, 4.55], [-18.53, y, 15.9], 0xb9b891);
  box(fixtures, [13.5, .022, .075], [-11.75, y, 18.1], 0xb9b891);
  for (let x = -17.8; x < 16; x += 1.48) {
    box(fixtures, [.64, .023, .075], [x, y, 11.35], 0x7e9a93);
  }

  for (const [key, station] of Object.entries(stations)) {
    const { x, z, color, label } = station;
    const tint = Number.parseInt(color.slice(1), 16);
    if (key === 'cargo') {
      for (const offset of [-1.26, 1.26]) {
        box(fixtures, [.105, 1.36, .105], [x + offset, y + .68, z - .25], 0xc28636);
        box(fixtures, [.38, .12, .42], [x + offset, y + .06, z - .25], 0x47555a);
      }
      box(fixtures, [2.7, .16, .12], [x, y + .83, z - .25], 0xc28636);
      for (let i = 0; i < 8; i++) {
        const stripe = box(fixtures, [.12, .153, .014], [x - 1.1 + i * .31, y + .83, z - .182], 0x242f32);
        stripe.rotation.z = -.24;
      }
      box(fixtures, [.39, .26, .24], [x + .68, y + 2.83, z - .9], 0xc47539);
      box(fixtures, [2.85, .11, .59], [x, y + 2.61, z - 1.02], 0x59666b);
      for (const offset of [-1.34, 1.34]) box(fixtures, [.11, 2.65, .12], [x + offset, y + 1.33, z - 1.2], 0x59666b);
    } else {
      const board = key === 'muster' || key === 'induction';
      box(fixtures, [.13, 1.43, .14], [x, y + .715, z], 0x536e71);
      box(fixtures, [1.2, board ? .61 : .9, .36], [x, y + (board ? 1.42 : .9), z], 0x28454a);
      box(fixtures, [.99, .087, .09], [x, y + .53, z + .19], tint);
      box(fixtures, [.46, .09, .46], [x, y + .047, z], 0x3a5359);
      if (key === 'muster') box(fixtures, [2.6, .025, 1.8], [x, y, z], 0x397462);
    }
    const plate = sign(label, color, key === 'cargo' ? 1.55 : 1.04);
    plate.position.set(x, y + (key === 'cargo' ? 1.08 : key === 'induction' || key === 'muster' ? 1.47 : 1.13), z + .205);
    plates.add(plate);
  }

  const name = sign('NORTHSTAR  /  A-07', '#c8e8de', 9);
  name.position.set(-10.5, y - 1.0, 19.45);
  plates.add(name);
  batch(fixtures);
}

function animatePete(root, clips) {
  root.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(root, true);
  root.scale.setScalar(1.78 / (bounds.max.y - bounds.min.y));
  root.position.y = -bounds.min.y * root.scale.y;
  root.updateMatrixWorld(true);
  const mixer = new THREE.AnimationMixer(root);
  const idleClip = THREE.AnimationClip.findByName(clips, 'Idle');
  const walkClip = THREE.AnimationClip.findByName(clips, 'Walk');
  if (!idleClip || !walkClip) throw new Error('Pete is missing a retargeted movement clip.');
  const idle = mixer.clipAction(idleClip).setEffectiveWeight(1).play();
  const walk = mixer.clipAction(walkClip).setEffectiveWeight(0).play();
  let gait = 0;
  return (dt, speed) => {
    gait = THREE.MathUtils.damp(gait, speed > .13 ? 1 : 0, 10, dt);
    idle.setEffectiveWeight(1 - gait);
    walk.setEffectiveWeight(gait);
    walk.setEffectiveTimeScale(THREE.MathUtils.clamp(speed / 1.85, .62, 1.63));
    mixer.update(dt);
  };
}

export function createWorld(scene, mobile) {
  scene.background = new THREE.Color(0x172e3a);
  scene.fog = new THREE.FogExp2(0x637e82, .00255);
  scene.add(new THREE.HemisphereLight(0xcfe8ef, 0x63706d, 2.1));
  const sun = new THREE.DirectionalLight(0xffd4a3, 2.65);
  sun.position.copy(sunDirection).multiplyScalar(100);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xbcdedf, 1.05);
  fill.position.set(31, 33, 64);
  scene.add(fill);
  const updateOcean = createOcean(scene, mobile);
  outfitRig(scene);

  const rig = new THREE.LOD();
  rig.autoUpdate = false;
  rig.scale.setScalar(10);
  scene.add(rig);
  const player = new THREE.Group();
  player.visible = false;
  scene.add(player);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(.46, 16), new THREE.MeshBasicMaterial({
    color: 0x122428, transparent: true, opacity: .31, depthWrite: false,
  }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = .01;
  player.add(shadow);
  const marker = new THREE.Mesh(new THREE.RingGeometry(.46, .51, 30),
    new THREE.MeshBasicMaterial({ color: 0x80efd4, transparent: true, opacity: .92, side: THREE.DoubleSide }));
  marker.rotation.x = -Math.PI / 2;
  marker.visible = false;
  scene.add(marker);

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  let characterRequest;
  let animate = () => {};
  function loadCharacter() {
    characterRequest ??= loader.loadAsync(`${models}pete.glb`).then(({ scene: pete, animations }) => {
      animate = animatePete(pete, animations);
      player.add(pete);
    }).catch((error) => {
      characterRequest = null;
      throw error;
    });
    return characterRequest;
  }
  const ready = Promise.all([
    loader.loadAsync(`${models}rig-far.glb`).then(({ scene: model }) => {
      styleDeck(model);
      rig.addLevel(model, mobile ? 53 : 72, .10);
    }),
    loader.loadAsync(`${models}rig.glb`).then(({ scene: model }) => {
      styleDeck(model);
      rig.addLevel(model, 0);
    }),
  ]);
  return {
    ready, loadCharacter, player, marker,
    update(time, camera, dt, speed) {
      updateOcean(time, camera);
      rig.update(camera);
      if (player.visible) animate(dt, speed);
    },
  };
}

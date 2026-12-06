import { MathUtils } from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

const TINE_REST_HEIGHT = 0.05;
const WHEEL_RADIUS = 0.33;

export async function createForklift() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene: group } = await loader.loadAsync(`${import.meta.env.BASE_URL}assets/forklift.glb`);
  const carriage = group.getObjectByName("ForkCarriage");
  const mast = group.getObjectByName("InnerMast");
  const frontWheels = ["FrontLeftWheel", "FrontRightWheel"].map((name) => group.getObjectByName(name));
  const rearWheels = ["RearLeftWheel", "RearRightWheel"].map((name) => group.getObjectByName(name));
  const wheels = [...frontWheels, ...rearWheels];

  const lampMaterials = {
    headlight: null,
    brake: null,
    reverse: null,
    beacon: null,
  };

  group.name = "Forklift";
  group.traverse((object) => {
    if (object.isMesh) {
      object.castShadow = true;
      object.receiveShadow = true;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (!material?.name) continue;
        if (material.name === "Light-01") lampMaterials.headlight = material;
        else if (material.name === "Light-02") lampMaterials.brake = material;
        else if (material.name === "Light-03") lampMaterials.reverse = material;
        else if (material.name === "Warning Light-01") lampMaterials.beacon = material;
      }
    }
  });

  if (lampMaterials.headlight) lampMaterials.headlight.emissiveIntensity = 1.6;

  let wheelRotation = 0;
  let steeringAngle = 0;
  let clock = 0;

  function update({ liftHeight, speed, steer }, deltaTime, { active = false, reducedMotion = false } = {}) {
    const travel = Math.max(0, liftHeight - TINE_REST_HEIGHT);
    carriage.position.y = travel;
    mast.position.y = MathUtils.clamp(travel - 0.72, 0, 1.72);
    wheelRotation = (wheelRotation + speed * deltaTime / WHEEL_RADIUS) % (Math.PI * 2);
    steeringAngle = MathUtils.damp(steeringAngle, -steer * 0.42, 9, deltaTime);
    clock += deltaTime;

    for (const wheel of wheels) {
      wheel.rotation.set(wheelRotation, 0, 0, "YXZ");
    }
    for (const wheel of rearWheels) {
      wheel.rotation.y = steeringAngle;
    }

    if (lampMaterials.brake) {
      const targetBrake = Math.abs(speed) < 0.15 ? 2.2 : 0.8;
      if (lampMaterials.brake.emissiveIntensity !== targetBrake) {
        lampMaterials.brake.emissiveIntensity = targetBrake;
      }
    }
    if (lampMaterials.reverse) {
      const targetReverse = speed < -0.15 ? 3.2 : 0.6;
      if (lampMaterials.reverse.emissiveIntensity !== targetReverse) {
        lampMaterials.reverse.emissiveIntensity = targetReverse;
      }
    }
    if (lampMaterials.beacon) {
      lampMaterials.beacon.emissiveIntensity = active && !reducedMotion
        ? 0.9 + 2.4 * (0.5 + 0.5 * Math.sin(clock * 8.5))
        : 0.9;
    }
  }

  return { group, update };
}

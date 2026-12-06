import { MathUtils } from "three";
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

  group.name = "Forklift";
  group.traverse((object) => {
    if (object.isMesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });

  let wheelRotation = 0;
  let steeringAngle = 0;

  function update({ liftHeight, speed, steer }, deltaTime) {
    const travel = Math.max(0, liftHeight - TINE_REST_HEIGHT);
    carriage.position.y = travel;
    mast.position.y = MathUtils.clamp(travel - 0.72, 0, 1.72);
    wheelRotation = (wheelRotation + speed * deltaTime / WHEEL_RADIUS) % (Math.PI * 2);
    steeringAngle = MathUtils.damp(steeringAngle, -steer * 0.42, 9, deltaTime);

    for (const wheel of wheels) {
      wheel.rotation.set(wheelRotation, 0, 0, "YXZ");
    }
    for (const wheel of rearWheels) {
      wheel.rotation.y = steeringAngle;
    }
  }

  return { group, update };
}

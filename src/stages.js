export const CARGO = {
  width: 2.3,
  depth: 1.6,
  height: 1.7,
  palletHeight: 0.22,
  pickupHeight: 0.12,
};

const bounds = { minX: -18, maxX: 18, minZ: -13, maxZ: 27 };

export const STAGES = [
  {
    id: 1,
    name: "Intake lane",
    subtitle: "Ground handling",
    brief: "Collect two containers and deliver them to their marked bays.",
    bounds,
    spawn: { x: 0, z: -7, yaw: 0 },
    obstacles: [
      { id: "intake-west", type: "stack", x: -14, z: 7, w: 4.4, d: 10.8, h: 3.4 },
      { id: "intake-east", type: "stack", x: 13.9, z: 5, w: 4.4, d: 11, h: 3.4 },
      { id: "intake-stop", type: "barrier", x: -6.3, z: 16.8, w: 3.3, d: 0.55, h: 0.72 },
    ],
    cargo: [
      {
        id: "AL-01", label: "AL-01", color: "#e89b38", x: 0, z: 0, y: 0, yaw: 0,
        target: { id: "A1", x: 0, z: 14, y: 0, yaw: 0 },
      },
      {
        id: "AL-02", label: "AL-02", color: "#64afcf", x: -7.7, z: 1.9, y: 0, yaw: 0,
        target: { id: "A2", x: 7.5, z: 14, y: 0, yaw: 0 },
      },
    ],
  },
  {
    id: 2,
    name: "Switchback",
    subtitle: "Cross-yard transfer",
    brief: "Thread three containers through the storage lanes to their assigned bays.",
    bounds,
    spawn: { x: -11.5, z: -8.2, yaw: 0 },
    obstacles: [
      { id: "switch-island", type: "stack", x: -0.3, z: 5, w: 6.5, d: 10.5, h: 3.4 },
      { id: "switch-east", type: "stack", x: 10.9, z: 9, w: 3.1, d: 9.8, h: 3.4 },
      { id: "switch-west", type: "stack", x: -14.2, z: 10.8, w: 3.2, d: 6.1, h: 1.7 },
      { id: "switch-dogleg", type: "barrier", x: -8.7, z: 4.7, w: 2.8, d: 0.55, h: 0.72 },
      { id: "switch-north", type: "barrier", x: 0.3, z: 16.8, w: 3.6, d: 0.55, h: 0.72 },
    ],
    cargo: [
      {
        id: "BX-11", label: "BX-11", color: "#e89b38", x: -11.5, z: -2.2, y: 0, yaw: 0,
        target: { id: "B1", x: 5.5, z: 18, y: 0, yaw: 0 },
      },
      {
        id: "BX-12", label: "BX-12", color: "#64afcf", x: 5.5, z: 3.2, y: 0, yaw: 0,
        target: { id: "B2", x: -10.5, z: 17.6, y: 0, yaw: 0 },
      },
      {
        id: "BX-13", label: "BX-13", color: "#dd7762", x: 13.8, z: -1.4, y: 0, yaw: 0,
        target: { id: "B3", x: 14, z: 18, y: 0, yaw: 0 },
      },
    ],
  },
  {
    id: 3,
    name: "High stack",
    subtitle: "Elevated handling",
    brief: "Unload the raised rack, fill the elevated bay, and build a two-container stack.",
    bounds,
    spawn: { x: -11, z: -8.3, yaw: 0 },
    obstacles: [
      { id: "high-island", type: "stack", x: 0, z: 5, w: 5.5, d: 10.2, h: 3.4 },
      { id: "high-west", type: "barrier", x: -10, z: 6.3, w: 2.7, d: 0.55, h: 0.72 },
      { id: "high-east", type: "stack", x: 13.8, z: 7, w: 3.4, d: 8, h: 3.4 },
      { id: "high-rack-out", type: "rack", x: -10.5, z: 17, w: 2.75, d: 1.75, h: 1.15 },
      { id: "high-rack-in", type: "rack", x: 7.2, z: 4, w: 2.75, d: 1.75, h: 1.35 },
      { id: "high-backstop", type: "barrier", x: 11.9, z: 21.3, w: 4.2, d: 0.55, h: 0.72 },
    ],
    cargo: [
      {
        id: "MX-21", label: "MX-21", color: "#e89b38", x: -11, z: -1.8, y: 0, yaw: 0,
        target: { id: "C1", x: -10.5, z: 17, y: 1.15, yaw: 0 },
      },
      {
        id: "MX-22", label: "MX-22", color: "#64afcf", x: 7.2, z: 4, y: 1.35, yaw: 0,
        target: { id: "C2", x: 11.8, z: 17.4, y: 0, yaw: 0 },
      },
      {
        id: "MX-23", label: "MX-23", color: "#65b9a0", x: -5.9, z: 2.2, y: 0, yaw: 0,
        target: { id: "C3", x: 4.6, z: 17.7, y: 0, yaw: 0 },
      },
      {
        id: "MX-24", label: "MX-24", color: "#b28ed3", x: 11.3, z: -3.5, y: 0, yaw: 0,
        target: { id: "C3↑", x: 4.6, z: 17.7, y: CARGO.height, yaw: 0, support: "MX-23" },
      },
    ],
  },
];

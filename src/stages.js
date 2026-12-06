export const CARGO = {
  width: 2.3,
  depth: 1.6,
  height: 1.7,
  palletHeight: 0.22,
  pickupHeight: 0.12,
};

const bounds = { minX: -18, maxX: 18, minZ: -13, maxZ: 27 };

export const TERRAINS = {
  concrete: {
    id: "concrete",
    label: "CONCRETE",
    speedFactor: 1,
    accelFactor: 1,
    brakeFactor: 1,
    steerFactor: 1,
  },
  "wet-asphalt": {
    id: "wet-asphalt",
    label: "WET TARMAC",
    speedFactor: 0.96,
    accelFactor: 0.9,
    brakeFactor: 0.74,
    steerFactor: 0.86,
  },
  gravel: {
    id: "gravel",
    label: "GRAVEL",
    speedFactor: 0.84,
    accelFactor: 0.78,
    brakeFactor: 0.92,
    steerFactor: 0.84,
  },
  "steel-deck": {
    id: "steel-deck",
    label: "STEEL DECK",
    speedFactor: 0.95,
    accelFactor: 0.95,
    brakeFactor: 0.95,
    steerFactor: 0.96,
  },
};

export const STAGES = [
  {
    id: 1,
    name: "Intake lane",
    subtitle: "Ground handling",
    brief: "Collect two containers and deliver them to their marked bays.",
    terrain: "concrete",
    parSeconds: 45,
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
    terrain: "concrete",
    parSeconds: 85,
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
    terrain: "concrete",
    parSeconds: 115,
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
  {
    id: 4,
    name: "Rain pier",
    subtitle: "Wet tarmac",
    brief: "Brake early across standing puddles, clear the rack, and align the rotated bay.",
    terrain: "wet-asphalt",
    parSeconds: 105,
    bounds,
    spawn: { x: -11.5, z: -8, yaw: 0 },
    patches: [
      { id: "puddle-west", shape: "ellipse", x: -6.8, z: 6.5, rx: 3.9, rz: 3.1, speedFactor: 0.92, brakeFactor: 0.48, steerFactor: 0.62, label: "SLICK PATCH" },
      { id: "puddle-north", shape: "ellipse", x: 7.5, z: 14.5, rx: 3.8, rz: 2.6, speedFactor: 0.92, brakeFactor: 0.48, steerFactor: 0.62, label: "SLICK PATCH" },
    ],
    obstacles: [
      { id: "rain-west-stack", type: "stack", x: -14.2, z: 5, w: 3.8, d: 9.5, h: 3.4 },
      { id: "rain-mid-stack", type: "stack", x: 0.5, z: 5.5, w: 5.2, d: 8.0, h: 3.4 },
      { id: "rain-east-rack", type: "rack", x: 11.5, z: 5.5, w: 2.75, d: 1.75, h: 1.15 },
      { id: "rain-barrier-north", type: "barrier", x: -3.5, z: 16.5, w: 4.2, d: 0.55, h: 0.72 },
      { id: "rain-barrier-east", type: "barrier", x: 13.5, z: 12.5, w: 0.55, d: 3.6, h: 0.72 },
    ],
    cargo: [
      {
        id: "RP-31", label: "RP-31", color: "#5cb8d1", x: -7.5, z: -2.0, y: 0, yaw: 0,
        target: { id: "D1", x: -10.5, z: 19.5, y: 0, yaw: 0 },
      },
      {
        id: "RP-32", label: "RP-32", color: "#e89b38", x: 11.5, z: 5.5, y: 1.15, yaw: 0,
        target: { id: "D2", x: 1.5, z: 20.5, y: 0, yaw: Math.PI / 2 },
      },
      {
        id: "RP-33", label: "RP-33", color: "#df7a63", x: 6.5, z: -2.5, y: 0, yaw: 0,
        target: { id: "D3", x: 11.5, z: 5.5, y: 1.15, yaw: 0 },
      },
    ],
  },
  {
    id: 5,
    name: "Gravel annex",
    subtitle: "Loose aggregate",
    brief: "Manage rolling resistance across gravel lanes and build a two-tier stack on the north pad.",
    terrain: "gravel",
    parSeconds: 130,
    bounds,
    spawn: { x: 0, z: -8.5, yaw: 0 },
    patches: [
      { id: "pad-south", shape: "rect", x: 0, z: -4.5, w: 12, d: 8, speedFactor: 1, accelFactor: 1, brakeFactor: 1, steerFactor: 1, label: "CONCRETE PAD" },
      { id: "pad-north", shape: "rect", x: 0, z: 18.5, w: 22, d: 9, speedFactor: 1, accelFactor: 1, brakeFactor: 1, steerFactor: 1, label: "CONCRETE PAD" },
    ],
    obstacles: [
      { id: "gravel-west", type: "stack", x: -12.5, z: 6.5, w: 4.2, d: 9.0, h: 3.4 },
      { id: "gravel-center-a", type: "stack", x: -2.6, z: 5.2, w: 3.4, d: 6.4, h: 1.7 },
      { id: "gravel-center-b", type: "stack", x: 4.8, z: 7.4, w: 3.4, d: 7.2, h: 3.4 },
      { id: "gravel-east-rack", type: "rack", x: 12.8, z: 6.5, w: 2.75, d: 1.75, h: 1.25 },
      { id: "gravel-curb", type: "barrier", x: 1.2, z: 13.5, w: 4.5, d: 0.55, h: 0.72 },
    ],
    cargo: [
      {
        id: "GV-41", label: "GV-41", color: "#d6923c", x: -6.2, z: -2.0, y: 0, yaw: 0,
        target: { id: "E1", x: -8.0, z: 19.2, y: 0, yaw: Math.PI / 2 },
      },
      {
        id: "GV-42", label: "GV-42", color: "#5e9eb8", x: 1.0, z: 0.2, y: 0, yaw: 0,
        target: { id: "E2", x: 12.8, z: 6.5, y: 1.25, yaw: 0 },
      },
      {
        id: "GV-43", label: "GV-43", color: "#68b59a", x: 12.8, z: 0.8, y: 0, yaw: 0,
        target: { id: "E3", x: 4.5, z: 19.2, y: 0, yaw: 0 },
      },
      {
        id: "GV-44", label: "GV-44", color: "#c97463", x: -12.8, z: -2.2, y: 0, yaw: 0,
        target: { id: "E3↑", x: 4.5, z: 19.2, y: CARGO.height, yaw: 0, support: "GV-43" },
      },
    ],
  },
  {
    id: 6,
    name: "Steel wharf",
    subtitle: "Ramp & upper deck",
    brief: "Climb the steel ramp to stack cargo on the raised deck and rotate the upper rack load.",
    terrain: "steel-deck",
    parSeconds: 145,
    bounds,
    spawn: { x: 0, z: -8.5, yaw: 0 },
    elevations: [
      { id: "wharf-ramp", type: "ramp", minX: -6.5, maxX: 6.5, minZ: 3.0, maxZ: 10.5, startY: 0, endY: 0.85, label: "STEEL RAMP" },
      { id: "wharf-deck", type: "platform", minX: -14.5, maxX: 14.5, minZ: 10.5, maxZ: 24.5, y: 0.85, label: "UPPER DECK" },
    ],
    obstacles: [
      { id: "wharf-west-stack", type: "stack", x: -13.0, z: 0.5, w: 4.0, d: 7.0, h: 3.4 },
      { id: "wharf-east-rack", type: "rack", x: 12.2, z: 1.5, w: 2.75, d: 1.75, h: 1.15 },
      { id: "wharf-upper-rack", type: "rack", x: -9.8, z: 19.5, w: 2.75, d: 1.75, h: 1.05, y: 0.85 },
      { id: "wharf-ramp-curb-w", type: "barrier", x: -6.72, z: 6.75, w: 0.44, d: 7.5, h: 1.15 },
      { id: "wharf-ramp-curb-e", type: "barrier", x: 6.72, z: 6.75, w: 0.44, d: 7.5, h: 1.15 },
      { id: "wharf-ledge-w", type: "barrier", x: -10.5, z: 10.5, w: 7.8, d: 0.55, h: 1.45 },
      { id: "wharf-ledge-e", type: "barrier", x: 10.5, z: 10.5, w: 7.8, d: 0.55, h: 1.45 },
      { id: "wharf-deck-w", type: "barrier", x: -14.5, z: 17.5, w: 0.55, d: 14.0, h: 1.45 },
      { id: "wharf-deck-e", type: "barrier", x: 14.5, z: 17.5, w: 0.55, d: 14.0, h: 1.45 },
      { id: "wharf-deck-n", type: "barrier", x: 0, z: 24.5, w: 29.0, d: 0.55, h: 1.45 },
    ],
    cargo: [
      {
        id: "SW-51", label: "SW-51", color: "#e89b38", x: -5.5, z: -2.0, y: 0, yaw: 0,
        target: { id: "F1", x: 8.5, z: 18.8, y: 0.85, yaw: 0 },
      },
      {
        id: "SW-52", label: "SW-52", color: "#64afcf", x: 5.5, z: -2.0, y: 0, yaw: 0,
        target: { id: "F1↑", x: 8.5, z: 18.8, y: 0.85 + CARGO.height, yaw: 0, support: "SW-51" },
      },
      {
        id: "SW-53", label: "SW-53", color: "#65b9a0", x: -9.8, z: 19.5, y: 1.9, yaw: 0,
        target: { id: "F2", x: 12.2, z: 1.5, y: 1.15, yaw: 0 },
      },
      {
        id: "SW-54", label: "SW-54", color: "#d57463", x: 12.2, z: -4.2, y: 0, yaw: 0,
        target: { id: "F3", x: -9.8, z: 19.5, y: 1.9, yaw: 0 },
      },
    ],
  },
];

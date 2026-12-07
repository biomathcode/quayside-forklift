import { DEFAULT_QUERY_FILTER, createFindNearestPolyResult, findNearestPoly, findPath, moveAlongSurface } from 'navcat';
import { generateSoloNavMesh } from 'navcat/blocks';
import { deckHeight, spawn, stations } from './training.js';

// A narrow marked training route on the main deck. Obstacles are cut out of the
// walkable surface so clicks and direct movement obey the same boundaries.
export const walkable = [[-18.6, 16.6, 8.95, 13.75], [-18.6, -5, 13.75, 18.2]];
const obstacles = Object.values(stations).map(({ x, z }) => [x - .62, x + .62, z - .43, z + .43]);

export function createNavigation() {
  const positions = [];
  const indices = [];
  const xEdges = [...new Set([...walkable, ...obstacles].flatMap(([a, b]) => [a, b]))].sort((a, b) => a - b);
  const zEdges = [...new Set([...walkable, ...obstacles].flatMap(([, , a, b]) => [a, b]))].sort((a, b) => a - b);
  for (let i = 1; i < xEdges.length; i++) {
    for (let j = 1; j < zEdges.length; j++) {
      const [x0, x1] = [xEdges[i - 1], xEdges[i]];
      const [z0, z1] = [zEdges[j - 1], zEdges[j]];
      const x = (x0 + x1) / 2;
      const z = (z0 + z1) / 2;
      const contains = ([a, b, c, d]) => x > a && x < b && z > c && z < d;
      if (!walkable.some(contains) || obstacles.some(contains)) continue;
      const base = positions.length / 3;
      positions.push(x0, deckHeight, z0, x0, deckHeight, z1, x1, deckHeight, z1, x1, deckHeight, z0);
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }

  const { navMesh } = generateSoloNavMesh({ positions, indices }, {
    cellSize: .19, cellHeight: .12, walkableRadiusWorld: .38, walkableRadiusVoxels: 2,
    walkableHeightWorld: 1.9, walkableHeightVoxels: 16, walkableClimbWorld: .24,
    walkableClimbVoxels: 2, walkableSlopeAngleDegrees: 30, borderSize: 0,
    minRegionArea: 8, mergeRegionArea: 20, maxSimplificationError: 1, maxEdgeLength: 24,
    maxVerticesPerPoly: 6, detailSampleDistance: 1, detailSampleMaxError: .12,
  });
  const nearest = createFindNearestPolyResult();
  const extents = [1.5, 1, 1.5];
  const filter = DEFAULT_QUERY_FILTER;
  let position = [...spawn];
  let nodeRef;

  function reset() {
    findNearestPoly(nearest, navMesh, spawn, extents, filter);
    if (!nearest.success) throw new Error('The training spawn is outside the deck navigation mesh.');
    nodeRef = nearest.nodeRef;
    position = [...nearest.position];
  }
  reset();

  return {
    reset,
    get position() { return position; },
    move(x, z) {
      const result = moveAlongSurface(navMesh, nodeRef, position, [position[0] + x, deckHeight, position[2] + z], filter);
      if (result.success && result.nodeRef) {
        position = result.position;
        nodeRef = result.nodeRef;
      }
    },
    pathTo(x, z) {
      const result = findPath(navMesh, position, [x, deckHeight, z], extents, filter);
      return result.success ? result.path.slice(1).map((point) => point.position) : [];
    },
  };
}

export function approach({ x, z }) {
  return [x, z < 10 ? z + 1.45 : z - 1.4];
}

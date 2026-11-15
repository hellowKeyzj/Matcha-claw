import type { GraphLayoutDirection, GraphLayoutNode, GraphLayoutShape, GraphNodeSize, GraphPoint } from './team-graph-layout-types';

export function sameGraphShape(a: GraphLayoutShape, b: GraphLayoutShape): boolean {
  return a === b || (a.direction === b.direction
    && (a.nodes === b.nodes || a.nodes.length === b.nodes.length && a.nodes.every((node, index) => {
      const other = b.nodes[index];
      return node.id === other.id && node.width === other.width && node.height === other.height
        && node.sourcePorts.length === other.sourcePorts.length && node.sourcePorts.every((port, portIndex) => port === other.sourcePorts[portIndex]);
    })) && (a.edges === b.edges || a.edges.length === b.edges.length && a.edges.every((edge, index) => {
      const other = b.edges[index];
      return edge.id === other.id && edge.source === other.source && edge.target === other.target && edge.sourcePort === other.sourcePort && edge.rework === other.rework;
    })));
}

export function sameGraphPoint(a: GraphPoint | undefined, b: GraphPoint): boolean {
  return a === b || (a !== undefined && a.x === b.x && a.y === b.y);
}

export function coversGraphPositions(base: Record<string, GraphPoint>, positions: Record<string, GraphPoint>): boolean {
  return base === positions || Object.keys(positions).every((id) => Object.hasOwn(base, id) && sameGraphPoint(base[id], positions[id]));
}

export function sameGraphPositions(a: Record<string, GraphPoint>, b: Record<string, GraphPoint>): boolean {
  return a === b || Object.keys(a).length === Object.keys(b).length && coversGraphPositions(a, b);
}

export function mergeGraphPositions(base: Record<string, GraphPoint>, overrides: Record<string, GraphPoint>): Record<string, GraphPoint> {
  let merged = base;
  for (const id of Object.keys(overrides)) {
    const point = overrides[id];
    if (Object.hasOwn(base, id) && sameGraphPoint(base[id], point)) continue;
    if (merged === base) merged = Object.assign(Object.create(null), base);
    merged[id] = point;
  }
  return merged;
}

export function positionedGraphShape(shape: GraphLayoutShape, positions: Record<string, GraphPoint>): GraphLayoutShape {
  const nodes = shape.nodes.filter((node) => Object.hasOwn(positions, node.id));
  const edges = shape.edges.filter((edge) => Object.hasOwn(positions, edge.source) && Object.hasOwn(positions, edge.target));
  return nodes.length === shape.nodes.length && edges.length === shape.edges.length ? shape : { ...shape, nodes, edges };
}

// Saved positions retain their horizontal coordinate basis; the vertical view swaps axes.
export function graphPositionForDirection(point: GraphPoint, direction: GraphLayoutDirection): GraphPoint {
  return direction === 'vertical' ? { x: point.y, y: point.x } : point;
}

export function graphPortPosition(
  node: GraphNodeSize & Pick<GraphLayoutNode, 'sourcePorts'>,
  direction: GraphLayoutDirection,
  sourcePort?: string,
): GraphPoint {
  const vertical = direction === 'vertical';
  const offset = sourcePort === undefined ? 0
    : (Math.max(0, node.sourcePorts.indexOf(sourcePort)) - (node.sourcePorts.length - 1) / 2) * 36;
  return vertical
    ? { x: node.width / 2 + offset, y: sourcePort === undefined ? 0 : node.height }
    : { x: sourcePort === undefined ? 0 : node.width, y: node.height / 2 + offset };
}

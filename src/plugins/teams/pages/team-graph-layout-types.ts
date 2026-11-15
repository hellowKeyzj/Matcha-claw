export type GraphPoint = { x: number; y: number };
export type GraphNodeSize = { width: number; height: number };
export type GraphLayoutDirection = 'vertical' | 'horizontal';

export type GraphLayoutNode = Readonly<GraphNodeSize & {
  id: string;
  sourcePorts: readonly string[];
}>;

export type GraphLayoutEdge = Readonly<{
  id: string;
  source: string;
  target: string;
  sourcePort: string;
  rework: boolean;
}>;

export type GraphLayoutShape = Readonly<{
  direction: GraphLayoutDirection;
  nodes: readonly GraphLayoutNode[];
  edges: readonly GraphLayoutEdge[];
}>;

export type GraphLayoutInput = GraphLayoutShape & {
  fixedPositions: Record<string, GraphPoint>;
  previousPositions?: Record<string, GraphPoint>;
};

export type GraphEdgeRoute = {
  points: GraphPoint[];
  label: GraphPoint;
};

export type GraphLayoutResult = {
  positions: Record<string, GraphPoint>;
  routes: Record<string, GraphEdgeRoute>;
  bounds: { x: number; y: number; width: number; height: number };
};

export type GraphEdgeRouter = (
  input: GraphLayoutShape,
  positions: Record<string, GraphPoint>,
) => GraphLayoutResult;

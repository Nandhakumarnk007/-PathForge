/* PathForge — Type Definitions */

export interface Position {
  row: number;
  col: number;
}

export interface EnvironmentConfig {
  connectivity: number;
  resolution: number;
  diagonal_cost_factor: number;
}

export interface EnvironmentData {
  id?: string;
  grid: number[][];
  rows: number;
  cols: number;
  config: EnvironmentConfig;
  start: [number, number] | null;
  goal: [number, number] | null;
  name: string;
  forbidden_zones: [number, number][];
  required_waypoints: [number, number][];
}

export interface StepData {
  step: number;
  node: [number, number];
  frontier: Array<[number, [number, number]]>;
  visited: [number, number][];
  path: [number, number][];
  event: string;
}

export interface PathResultData {
  path: [number, number][];
  cost: number;
  nodes_explored: number;
  planning_time_ms: number;
  algorithm: string;
  heuristic: string;
  success: boolean;
  metadata: Record<string, unknown>;
  expansion_log_length: number;
  expansion_log?: StepData[];
}

export interface PlanRequest {
  algorithm: string;
  start: [number, number];
  goal: [number, number];
  environment: {
    grid: number[][];
    connectivity: number;
  };
  heuristic?: string;
  weight?: number;
  include_expansion_log?: boolean;
}

export interface ScenarioPreset {
  id: string;
  name: string;
  description: string;
  type: string;
  rows: number;
  cols: number;
  obstacle_density?: number;
  seed?: number;
}

export type AlgorithmId = 'dijkstra' | 'astar' | 'dstar_lite' | 'rrt' | 'rrt_star' | 'prm' | 'apf';
export type HeuristicId = 'euclidean' | 'manhattan' | 'chebyshev' | 'octile' | 'zero';
export type ToolMode = 'start' | 'goal' | 'obstacle' | 'erase' | 'pan';

export interface AlgorithmConfig {
  id: AlgorithmId;
  name: string;
  color: string;
  description: string;
}

export const ALGORITHMS: AlgorithmConfig[] = [
  {
    id: 'dijkstra',
    name: 'Dijkstra',
    color: '#06d6a0',
    description: 'Optimal shortest path. Explores all directions equally.',
  },
  {
    id: 'astar',
    name: 'A*',
    color: '#6366f1',
    description: 'Heuristic-guided search. Faster than Dijkstra for most maps.',
  },
  {
    id: 'dstar_lite',
    name: 'D* Lite',
    color: '#f72585',
    description: 'Dynamic replanning. Efficient when obstacles change.',
  },
  {
    id: 'rrt',
    name: 'RRT',
    color: '#f59e0b',
    description: 'Rapidly-exploring Random Tree. For high-dimensional spaces.',
  },
  {
    id: 'rrt_star',
    name: 'RRT*',
    color: '#eab308',
    description: 'Asymptotically optimal RRT with rewiring.',
  },
  {
    id: 'prm',
    name: 'PRM',
    color: '#3b82f6',
    description: 'Probabilistic Roadmap. Build once, query many times.',
  },
  {
    id: 'apf',
    name: 'APF',
    color: '#ec4899',
    description: 'Artificial Potential Field. Reactive, may get stuck.',
  },
];

export const HEURISTICS: { id: HeuristicId; name: string; description: string }[] = [
  { id: 'euclidean', name: 'Euclidean', description: 'Straight-line distance' },
  { id: 'manhattan', name: 'Manhattan', description: 'Axis-aligned distance (4-connected optimal)' },
  { id: 'chebyshev', name: 'Chebyshev', description: 'Max of axis distances (uniform 8-connected)' },
  { id: 'octile', name: 'Octile', description: 'Optimal for 8-connected with √2 diagonals' },
  { id: 'zero', name: 'Zero (Dijkstra)', description: 'No heuristic — degenerates to Dijkstra' },
];



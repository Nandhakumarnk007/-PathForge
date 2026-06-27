/* PathForge — API Service */

const API_BASE = 'http://localhost:8000/api';

export async function generateEnvironment(params: {
  type: string;
  rows: number;
  cols: number;
  connectivity: number;
  obstacle_density?: number;
  seed?: number;
}) {
  const res = await fetch(`${API_BASE}/environment/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) throw new Error(`Failed to generate environment: ${res.statusText}`);
  return res.json();
}

export async function runPlan(params: {
  algorithm: string;
  start: [number, number];
  goal: [number, number];
  environment: { grid: number[][]; connectivity: number };
  heuristic?: string;
  weight?: number;
  include_expansion_log?: boolean;
}) {
  const res = await fetch(`${API_BASE}/plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) throw new Error(`Planning failed: ${res.statusText}`);
  return res.json();
}

export async function compareAlgorithms(params: {
  algorithms: Array<{ algorithm: string; heuristic?: string; weight?: number }>;
  start: [number, number];
  goal: [number, number];
  environment: { grid: number[][]; connectivity: number };
}) {
  const res = await fetch(`${API_BASE}/plan/compare`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) throw new Error(`Comparison failed: ${res.statusText}`);
  return res.json();
}

export async function getPrebuiltScenarios() {
  const res = await fetch(`${API_BASE}/scenarios/prebuilt`);
  if (!res.ok) throw new Error('Failed to fetch scenarios');
  return res.json();
}

export async function uploadMap(file: File, connectivity: number = 8, maxSize: number = 100) {
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch(
    `${API_BASE}/environment/upload?connectivity=${connectivity}&max_size=${maxSize}`,
    { method: 'POST', body: formData }
  );
  if (!res.ok) throw new Error('Failed to upload map');
  return res.json();
}

export function createPlanningWebSocket(): WebSocket {
  return new WebSocket('ws://localhost:8000/ws/plan');
}

export async function runMultiAgentPlan(params: {
  starts: [number, number][];
  goals: [number, number][];
  environment: { grid: number[][]; connectivity: number };
}) {
  const res = await fetch(`${API_BASE}/plan/multiagent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) throw new Error(`Multi-agent planning failed: ${res.statusText}`);
  return res.json();
}

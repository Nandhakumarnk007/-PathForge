"""
PathForge — Probabilistic Roadmap Method (PRM)
================================================
Multi-query planner for static environments.

Phase 1 (Offline): Sample N random collision-free configurations,
                    connect k-nearest neighbors with collision-free edges.
Phase 2 (Online):  Connect start/goal to roadmap, run Dijkstra.

PRM is ideal when you have a static environment and need to answer
many start-goal queries — the roadmap is built once and reused.
"""

from __future__ import annotations

import heapq
import math
import random
from typing import Any, Dict, List, Optional, Set, Tuple

from .base import PathResult, PlannerInterface, PlanningTimer, StepRecord


class PRMPlanner(PlannerInterface):
    """
    Probabilistic Roadmap Method.

    Parameters
    ----------
    num_samples : int
        Number of random samples in the roadmap.
    k_neighbors : int
        Number of nearest neighbors to attempt connections with.
    seed : int, optional
        Random seed for reproducibility.
    """

    def __init__(
        self,
        num_samples: int = 300,
        k_neighbors: int = 8,
        seed: Optional[int] = None,
    ):
        self._num_samples = num_samples
        self._k = k_neighbors
        self._rng = random.Random(seed)
        self._roadmap_nodes: List[Tuple[float, float]] = []
        self._roadmap_edges: Dict[int, List[Tuple[int, float]]] = {}
        self._built = False

    @property
    def name(self) -> str:
        return "PRM"

    def _build_roadmap(self, env: Any) -> List[StepRecord]:
        """Build the roadmap by sampling and connecting nodes."""
        construction_log: List[StepRecord] = []
        self._roadmap_nodes = []
        self._roadmap_edges = {}

        # Sample collision-free configurations
        attempts = 0
        while len(self._roadmap_nodes) < self._num_samples and attempts < self._num_samples * 10:
            r = self._rng.uniform(0, env.rows - 1)
            c = self._rng.uniform(0, env.cols - 1)
            if env.is_free(int(round(r)), int(round(c))):
                self._roadmap_nodes.append((r, c))
                self._roadmap_edges[len(self._roadmap_nodes) - 1] = []
            attempts += 1

        # Connect k-nearest neighbors
        for i, node_i in enumerate(self._roadmap_nodes):
            # Find k nearest
            distances = []
            for j, node_j in enumerate(self._roadmap_nodes):
                if i == j:
                    continue
                d = math.sqrt((node_i[0] - node_j[0]) ** 2 + (node_i[1] - node_j[1]) ** 2)
                distances.append((d, j))
            distances.sort()

            for d, j in distances[:self._k]:
                # Check collision along edge
                if self._collision_free(env, node_i, self._roadmap_nodes[j]):
                    self._roadmap_edges[i].append((j, d))
                    # Ensure bidirectional
                    if (i, d) not in [(n, c) for n, c in self._roadmap_edges.get(j, [])]:
                        self._roadmap_edges.setdefault(j, []).append((i, d))

            # Log construction progress
            if i % max(1, len(self._roadmap_nodes) // 20) == 0:
                construction_log.append(StepRecord(
                    step_number=i,
                    node_dequeued=(int(node_i[0]), int(node_i[1])),
                    frontier_state=[],
                    visited_set=[(int(n[0]), int(n[1])) for n in self._roadmap_nodes[:i + 1]],
                    current_distances={},
                    current_path=[],
                    event_type="construct",
                ))

        self._built = True
        return construction_log

    def plan(
        self,
        start: Tuple[int, int],
        goal: Tuple[int, int],
        environment: Any,
    ) -> PathResult:
        env = environment
        timer = PlanningTimer()

        with timer:
            # Build roadmap if not already built
            construction_log = []
            if not self._built:
                construction_log = self._build_roadmap(env)

            start_f = (float(start[0]), float(start[1]))
            goal_f = (float(goal[0]), float(goal[1]))

            # Add start and goal to roadmap temporarily
            start_idx = len(self._roadmap_nodes)
            goal_idx = start_idx + 1
            self._roadmap_nodes.append(start_f)
            self._roadmap_nodes.append(goal_f)
            self._roadmap_edges[start_idx] = []
            self._roadmap_edges[goal_idx] = []

            # Connect start and goal to nearest roadmap nodes
            for idx, ref in [(start_idx, start_f), (goal_idx, goal_f)]:
                distances = []
                for j in range(start_idx):  # original nodes only
                    d = math.sqrt((ref[0] - self._roadmap_nodes[j][0]) ** 2 +
                                  (ref[1] - self._roadmap_nodes[j][1]) ** 2)
                    distances.append((d, j))
                distances.sort()

                for d, j in distances[:self._k * 2]:
                    if self._collision_free(env, ref, self._roadmap_nodes[j]):
                        self._roadmap_edges[idx].append((j, d))
                        self._roadmap_edges[j].append((idx, d))

            # Run Dijkstra on the roadmap
            dist = {start_idx: 0.0}
            prev: Dict[int, int] = {}
            visited: Set[int] = set()
            heap = [(0.0, 0, start_idx)]
            counter = 1
            expansion_log = list(construction_log)
            step_offset = len(construction_log)

            while heap:
                current_dist, _, current = heapq.heappop(heap)
                if current in visited:
                    continue
                visited.add(current)

                node_pos = self._roadmap_nodes[current]

                if current == goal_idx:
                    # Reconstruct path
                    path_indices = []
                    idx = current
                    while idx in prev:
                        path_indices.append(idx)
                        idx = prev[idx]
                    path_indices.append(start_idx)
                    path_indices.reverse()

                    path = [(int(round(self._roadmap_nodes[i][0])),
                             int(round(self._roadmap_nodes[i][1])))
                            for i in path_indices]

                    expansion_log.append(StepRecord(
                        step_number=step_offset + len(visited),
                        node_dequeued=goal,
                        frontier_state=[],
                        visited_set=[(int(round(self._roadmap_nodes[v][0])),
                                       int(round(self._roadmap_nodes[v][1])))
                                      for v in visited],
                        current_distances={},
                        current_path=path,
                        event_type="goal_found",
                    ))

                    # Clean up temporary nodes
                    self._roadmap_nodes = self._roadmap_nodes[:start_idx]

                    return PathResult(
                        path=path,
                        cost=current_dist,
                        nodes_explored=len(visited),
                        planning_time_ms=timer.elapsed_ms,
                        expansion_log=expansion_log,
                        algorithm=self.name,
                        success=True,
                        metadata={
                            "roadmap_nodes": start_idx,
                            "roadmap_edges": sum(len(v) for v in self._roadmap_edges.values()) // 2,
                        },
                    )

                for neighbor, edge_cost in self._roadmap_edges.get(current, []):
                    if neighbor in visited:
                        continue
                    new_dist = current_dist + edge_cost
                    if new_dist < dist.get(neighbor, float("inf")):
                        dist[neighbor] = new_dist
                        prev[neighbor] = current
                        heapq.heappush(heap, (new_dist, counter, neighbor))
                        counter += 1

            # Clean up
            self._roadmap_nodes = self._roadmap_nodes[:start_idx]

        return PathResult(
            path=[],
            cost=float("inf"),
            nodes_explored=len(visited) if 'visited' in dir() else 0,
            planning_time_ms=timer.elapsed_ms,
            expansion_log=expansion_log if 'expansion_log' in dir() else [],
            algorithm=self.name,
            success=False,
        )

    def reset(self):
        self._built = False
        self._roadmap_nodes = []
        self._roadmap_edges = {}

    @staticmethod
    def _collision_free(env: Any, a: Tuple[float, float], b: Tuple[float, float], res: int = 15) -> bool:
        for i in range(res + 1):
            t = i / res
            r = int(round(a[0] + t * (b[0] - a[0])))
            c = int(round(a[1] + t * (b[1] - a[1])))
            if not env.is_free(r, c):
                return False
        return True

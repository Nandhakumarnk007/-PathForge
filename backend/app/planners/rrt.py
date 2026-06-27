"""
PathForge — RRT and RRT* Algorithms
======================================
Rapidly-exploring Random Trees for high-dimensional configuration spaces
where grid-based approaches are impractical.

RRT:  Grows a tree from start by random sampling. Fast but suboptimal.
RRT*: Extends RRT with rewiring — asymptotically converges to optimal path.

Key concepts for robotics students:
  - RRT is probabilistically complete: it WILL find a path if one exists,
    given enough time, but the path quality is random.
  - RRT* is asymptotically optimal: as samples → ∞, the path converges
    to the true shortest path. The rewiring step is what makes this work.
  - Step size controls exploration speed vs. path smoothness.

Complexity: O(n log n) per iteration with KD-tree nearest neighbor.
"""

from __future__ import annotations

import math
import random
from typing import Any, Dict, List, Optional, Set, Tuple

from .base import PathResult, PlannerInterface, PlanningTimer, StepRecord


class RRTPlanner(PlannerInterface):
    """
    RRT (Rapidly-exploring Random Tree) planner.

    Parameters
    ----------
    step_size : float
        Maximum distance to extend the tree per iteration.
    max_iterations : int
        Maximum number of random samples before giving up.
    goal_bias : float
        Probability of sampling the goal directly (0.0 to 1.0).
        Higher values make the tree grow toward the goal faster.
    use_rrt_star : bool
        If True, use RRT* with rewiring for asymptotic optimality.
    rewire_radius : float
        Neighborhood radius for RRT* rewiring.
    seed : int, optional
        Random seed for reproducibility.
    """

    def __init__(
        self,
        step_size: float = 2.0,
        max_iterations: int = 5000,
        goal_bias: float = 0.1,
        use_rrt_star: bool = False,
        rewire_radius: float = 5.0,
        seed: Optional[int] = None,
    ):
        self._step_size = step_size
        self._max_iterations = max_iterations
        self._goal_bias = goal_bias
        self._use_rrt_star = use_rrt_star
        self._rewire_radius = rewire_radius
        self._rng = random.Random(seed)

    @property
    def name(self) -> str:
        return "RRT*" if self._use_rrt_star else "RRT"

    def plan(
        self,
        start: Tuple[int, int],
        goal: Tuple[int, int],
        environment: Any,
    ) -> PathResult:
        env = environment
        timer = PlanningTimer()

        with timer:
            # Tree: each node stores (position, parent_index, cost_from_start)
            tree_nodes: List[Tuple[float, float]] = [(float(start[0]), float(start[1]))]
            tree_parents: List[int] = [-1]
            tree_costs: List[float] = [0.0]

            expansion_log: List[StepRecord] = []
            goal_index = -1
            goal_threshold = self._step_size * 1.5

            for iteration in range(self._max_iterations):
                # Sample random point (with goal bias)
                if self._rng.random() < self._goal_bias:
                    sample = (float(goal[0]), float(goal[1]))
                else:
                    sample = (
                        self._rng.uniform(0, env.rows - 1),
                        self._rng.uniform(0, env.cols - 1),
                    )

                # Find nearest node in tree
                nearest_idx = self._nearest(tree_nodes, sample)
                nearest = tree_nodes[nearest_idx]

                # Steer toward sample
                new_point = self._steer(nearest, sample, self._step_size)

                # Check collision along the edge
                if not self._collision_free(env, nearest, new_point):
                    continue

                new_idx = len(tree_nodes)
                edge_cost = self._distance(nearest, new_point)
                new_cost = tree_costs[nearest_idx] + edge_cost

                if self._use_rrt_star:
                    # RRT*: find nearby nodes and choose best parent
                    nearby = self._near(tree_nodes, new_point, self._rewire_radius)
                    best_parent = nearest_idx
                    best_cost = new_cost

                    for n_idx in nearby:
                        n_cost = tree_costs[n_idx] + self._distance(tree_nodes[n_idx], new_point)
                        if n_cost < best_cost and self._collision_free(env, tree_nodes[n_idx], new_point):
                            best_parent = n_idx
                            best_cost = n_cost

                    tree_nodes.append(new_point)
                    tree_parents.append(best_parent)
                    tree_costs.append(best_cost)

                    # Rewire: check if new node is a better parent for neighbors
                    for n_idx in nearby:
                        rewire_cost = best_cost + self._distance(new_point, tree_nodes[n_idx])
                        if rewire_cost < tree_costs[n_idx] and self._collision_free(env, new_point, tree_nodes[n_idx]):
                            tree_parents[n_idx] = new_idx
                            tree_costs[n_idx] = rewire_cost
                else:
                    tree_nodes.append(new_point)
                    tree_parents.append(nearest_idx)
                    tree_costs.append(new_cost)

                # Record step for visualization
                if iteration % max(1, self._max_iterations // 200) == 0 or iteration < 50:
                    current_path = self._extract_tree_path(tree_nodes, tree_parents, new_idx)
                    step = StepRecord(
                        step_number=iteration,
                        node_dequeued=(int(new_point[0]), int(new_point[1])),
                        frontier_state=[],
                        visited_set=[(int(n[0]), int(n[1])) for n in tree_nodes],
                        current_distances={},
                        current_path=[(int(p[0]), int(p[1])) for p in current_path],
                        event_type="extend",
                    )
                    expansion_log.append(step)

                # Check if we reached the goal
                if self._distance(new_point, (float(goal[0]), float(goal[1]))) < goal_threshold:
                    goal_index = new_idx
                    if not self._use_rrt_star:
                        break
                    # RRT* continues to improve

            # Extract path
            if goal_index >= 0:
                path_points = self._extract_tree_path(tree_nodes, tree_parents, goal_index)
                path = [(int(round(p[0])), int(round(p[1]))) for p in path_points]
                cost = tree_costs[goal_index]

                # Record final step
                expansion_log.append(StepRecord(
                    step_number=len(expansion_log),
                    node_dequeued=goal,
                    frontier_state=[],
                    visited_set=[(int(n[0]), int(n[1])) for n in tree_nodes],
                    current_distances={},
                    current_path=path,
                    event_type="goal_found",
                ))

                return PathResult(
                    path=path,
                    cost=cost,
                    nodes_explored=len(tree_nodes),
                    planning_time_ms=timer.elapsed_ms,
                    expansion_log=expansion_log,
                    algorithm=self.name,
                    success=True,
                    metadata={
                        "tree_size": len(tree_nodes),
                        "iterations": iteration + 1,
                        "step_size": self._step_size,
                        "tree_edges": [
                            {
                                "from": [tree_nodes[tree_parents[i]][0], tree_nodes[tree_parents[i]][1]],
                                "to": [tree_nodes[i][0], tree_nodes[i][1]],
                            }
                            for i in range(1, len(tree_nodes))
                        ],
                    },
                )

        return PathResult(
            path=[],
            cost=float("inf"),
            nodes_explored=len(tree_nodes),
            planning_time_ms=timer.elapsed_ms,
            expansion_log=expansion_log,
            algorithm=self.name,
            success=False,
            metadata={"tree_size": len(tree_nodes), "iterations": self._max_iterations},
        )

    # --- Helper methods ---

    @staticmethod
    def _distance(a: Tuple[float, float], b: Tuple[float, float]) -> float:
        return math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2)

    def _nearest(self, nodes: List[Tuple[float, float]], point: Tuple[float, float]) -> int:
        best_idx = 0
        best_dist = float("inf")
        for i, node in enumerate(nodes):
            d = self._distance(node, point)
            if d < best_dist:
                best_dist = d
                best_idx = i
        return best_idx

    def _near(self, nodes: List[Tuple[float, float]], point: Tuple[float, float], radius: float) -> List[int]:
        return [i for i, n in enumerate(nodes) if self._distance(n, point) <= radius]

    @staticmethod
    def _steer(from_pt: Tuple[float, float], to_pt: Tuple[float, float], step: float) -> Tuple[float, float]:
        d = math.sqrt((to_pt[0] - from_pt[0]) ** 2 + (to_pt[1] - from_pt[1]) ** 2)
        if d <= step:
            return to_pt
        ratio = step / d
        return (
            from_pt[0] + ratio * (to_pt[0] - from_pt[0]),
            from_pt[1] + ratio * (to_pt[1] - from_pt[1]),
        )

    @staticmethod
    def _collision_free(env: Any, a: Tuple[float, float], b: Tuple[float, float], resolution: int = 10) -> bool:
        for i in range(resolution + 1):
            t = i / resolution
            r = int(round(a[0] + t * (b[0] - a[0])))
            c = int(round(a[1] + t * (b[1] - a[1])))
            if not env.is_free(r, c):
                return False
        return True

    @staticmethod
    def _extract_tree_path(
        nodes: List[Tuple[float, float]],
        parents: List[int],
        idx: int,
    ) -> List[Tuple[float, float]]:
        path = []
        while idx >= 0:
            path.append(nodes[idx])
            idx = parents[idx]
        path.reverse()
        return path

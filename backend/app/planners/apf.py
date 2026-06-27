"""
PathForge — Artificial Potential Field (APF)
=============================================
Reactive local-planning baseline.

Goal emits attractive field, obstacles emit repulsive fields.
The agent follows the negative gradient (steepest descent).

Known failure modes (intentionally demonstrable):
  - Local minima: agent gets stuck in a valley between obstacles
  - Oscillation: agent bounces between two repulsive fields
  - No path in narrow passages: repulsive fields block the corridor

These failures are WHY global planners (Dijkstra, A*) exist.
APF is included so students can contrast local vs. global planning.
"""

from __future__ import annotations

import math
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

from .base import PathResult, PlannerInterface, PlanningTimer, StepRecord


class APFPlanner(PlannerInterface):
    """
    Artificial Potential Field planner.

    Parameters
    ----------
    attractive_gain : float
        Strength of the attractive force toward goal.
    repulsive_gain : float
        Strength of the repulsive force from obstacles.
    repulsive_range : float
        Maximum distance at which obstacles exert repulsive force.
    step_size : float
        Agent step size per iteration.
    max_iterations : int
        Maximum iterations before giving up.
    goal_threshold : float
        Distance to goal to consider "arrived."
    """

    def __init__(
        self,
        attractive_gain: float = 1.0,
        repulsive_gain: float = 100.0,
        repulsive_range: float = 5.0,
        step_size: float = 0.5,
        max_iterations: int = 2000,
        goal_threshold: float = 1.5,
    ):
        self._ka = attractive_gain
        self._kr = repulsive_gain
        self._rho0 = repulsive_range
        self._step = step_size
        self._max_iter = max_iterations
        self._goal_thresh = goal_threshold

    @property
    def name(self) -> str:
        return "APF"

    def compute_field(self, env: Any, goal: Tuple[int, int]) -> np.ndarray:
        """
        Compute the total potential field as a 2D array.
        Returns field values for visualization as a heatmap.
        """
        rows, cols = env.rows, env.cols
        field = np.zeros((rows, cols), dtype=float)
        goal_r, goal_c = goal

        # Build obstacle distance map
        obstacle_positions = []
        for r in range(rows):
            for c in range(cols):
                if not env.is_free(r, c):
                    obstacle_positions.append((r, c))

        for r in range(rows):
            for c in range(cols):
                if not env.is_free(r, c):
                    field[r, c] = float('nan')
                    continue

                # Attractive potential: 0.5 * ka * d_goal^2
                d_goal = math.sqrt((r - goal_r) ** 2 + (c - goal_c) ** 2)
                u_att = 0.5 * self._ka * d_goal ** 2

                # Repulsive potential from nearest obstacle
                u_rep = 0.0
                min_d_obs = float('inf')
                for or_, oc in obstacle_positions:
                    d = math.sqrt((r - or_) ** 2 + (c - oc) ** 2)
                    if d < min_d_obs:
                        min_d_obs = d

                if min_d_obs <= self._rho0 and min_d_obs > 0:
                    u_rep = 0.5 * self._kr * (1.0 / min_d_obs - 1.0 / self._rho0) ** 2

                field[r, c] = u_att + u_rep

        return field

    def plan(
        self,
        start: Tuple[int, int],
        goal: Tuple[int, int],
        environment: Any,
    ) -> PathResult:
        env = environment
        timer = PlanningTimer()

        with timer:
            # Pre-compute obstacle positions for gradient
            obstacle_positions = []
            for r in range(env.rows):
                for c in range(env.cols):
                    if not env.is_free(r, c):
                        obstacle_positions.append((float(r), float(c)))

            pos = [float(start[0]), float(start[1])]
            path = [(start[0], start[1])]
            expansion_log: List[StepRecord] = []
            visited_positions: set = {f"{start[0]},{start[1]}"}

            goal_f = (float(goal[0]), float(goal[1]))

            for iteration in range(self._max_iter):
                # Compute gradient (force)
                # Attractive force
                dx_att = -self._ka * (pos[0] - goal_f[0])
                dy_att = -self._ka * (pos[1] - goal_f[1])

                # Repulsive force from nearest obstacles
                dx_rep, dy_rep = 0.0, 0.0
                for obs_r, obs_c in obstacle_positions:
                    d = math.sqrt((pos[0] - obs_r) ** 2 + (pos[1] - obs_c) ** 2)
                    if 0 < d <= self._rho0:
                        factor = self._kr * (1.0 / d - 1.0 / self._rho0) / (d ** 3)
                        dx_rep += factor * (pos[0] - obs_r)
                        dy_rep += factor * (pos[1] - obs_c)

                # Total force
                fx = dx_att + dx_rep
                fy = dy_att + dy_rep

                # Normalize and step
                f_mag = math.sqrt(fx ** 2 + fy ** 2)
                if f_mag < 1e-8:
                    break  # Stuck in local minimum

                fx /= f_mag
                fy /= f_mag

                new_pos = [pos[0] + self._step * fx, pos[1] + self._step * fy]

                # Bounds check
                new_r = int(round(new_pos[0]))
                new_c = int(round(new_pos[1]))
                if not env.is_valid(new_r, new_c) or not env.is_free(new_r, new_c):
                    break  # Hit obstacle

                pos = new_pos
                path_point = (new_r, new_c)
                path.append(path_point)
                visited_positions.add(f"{new_r},{new_c}")

                # Record step
                if iteration % max(1, self._max_iter // 100) == 0 or iteration < 20:
                    expansion_log.append(StepRecord(
                        step_number=iteration,
                        node_dequeued=path_point,
                        frontier_state=[],
                        visited_set=[(int(p[0]), int(p[1])) for p in path],
                        current_distances={},
                        current_path=list(path),
                        event_type="follow_gradient",
                    ))

                # Goal reached?
                d_goal = math.sqrt((pos[0] - goal_f[0]) ** 2 + (pos[1] - goal_f[1]) ** 2)
                if d_goal < self._goal_thresh:
                    path.append(goal)
                    expansion_log.append(StepRecord(
                        step_number=iteration + 1,
                        node_dequeued=goal,
                        frontier_state=[],
                        visited_set=[(int(p[0]), int(p[1])) for p in path],
                        current_distances={},
                        current_path=list(path),
                        event_type="goal_found",
                    ))

                    # Compute path cost
                    cost = 0.0
                    for i in range(1, len(path)):
                        cost += math.sqrt((path[i][0] - path[i-1][0]) ** 2 +
                                         (path[i][1] - path[i-1][1]) ** 2)

                    return PathResult(
                        path=path,
                        cost=cost,
                        nodes_explored=len(path),
                        planning_time_ms=timer.elapsed_ms,
                        expansion_log=expansion_log,
                        algorithm=self.name,
                        success=True,
                        metadata={
                            "iterations": iteration + 1,
                            "attractive_gain": self._ka,
                            "repulsive_gain": self._kr,
                        },
                    )

        return PathResult(
            path=path,
            cost=float("inf"),
            nodes_explored=len(path),
            planning_time_ms=timer.elapsed_ms,
            expansion_log=expansion_log,
            algorithm=self.name,
            success=False,
            metadata={"failure": "local_minimum_or_collision", "iterations": self._max_iter},
        )

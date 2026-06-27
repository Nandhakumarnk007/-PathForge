"""
PathForge — A* Algorithm
=========================
Extends Dijkstra's with an admissible heuristic to guide search toward the goal.

Heuristics provided:
  - Euclidean distance    (optimal for any-angle movement)
  - Manhattan distance    (optimal for 4-connected grids)
  - Chebyshev distance    (optimal for 8-connected grids, uniform cost)
  - Octile distance       (optimal for 8-connected grids, √2 diagonal cost)
  - Zero heuristic        (degenerates to Dijkstra's)

The heuristic weight parameter controls the speed/optimality tradeoff:
  weight = 0   → Dijkstra's (no heuristic, optimal, slow)
  weight = 1   → standard A* (admissible heuristic, optimal, fast)
  weight > 1   → Weighted A* (inadmissible, faster but suboptimal)

Robotics context
----------------
In practice, most robots use A* with octile distance. The weight slider
lets students see exactly how much exploration they save by accepting
bounded suboptimality.
"""

from __future__ import annotations

import heapq
import math
from enum import Enum
from typing import Any, Callable, Dict, List, Optional, Set, Tuple

from .base import PathResult, PlannerInterface, PlanningTimer, StepRecord


class HeuristicType(str, Enum):
    """Available heuristic functions."""
    EUCLIDEAN = "euclidean"
    MANHATTAN = "manhattan"
    CHEBYSHEV = "chebyshev"
    OCTILE = "octile"
    ZERO = "zero"


def euclidean_heuristic(node: Tuple[int, int], goal: Tuple[int, int]) -> float:
    """Straight-line distance. Admissible for any movement model."""
    return math.sqrt((node[0] - goal[0]) ** 2 + (node[1] - goal[1]) ** 2)


def manhattan_heuristic(node: Tuple[int, int], goal: Tuple[int, int]) -> float:
    """Sum of horizontal and vertical distances. Admissible for 4-connected."""
    return abs(node[0] - goal[0]) + abs(node[1] - goal[1])


def chebyshev_heuristic(node: Tuple[int, int], goal: Tuple[int, int]) -> float:
    """Maximum of horizontal and vertical distances. Admissible for 8-connected, uniform cost."""
    return max(abs(node[0] - goal[0]), abs(node[1] - goal[1]))


def octile_heuristic(node: Tuple[int, int], goal: Tuple[int, int]) -> float:
    """
    Optimal heuristic for 8-connected grids with diagonal cost √2.
    More informative than Euclidean → A* expands fewer nodes.
    """
    dx = abs(node[0] - goal[0])
    dy = abs(node[1] - goal[1])
    return max(dx, dy) + (math.sqrt(2) - 1) * min(dx, dy)


def zero_heuristic(node: Tuple[int, int], goal: Tuple[int, int]) -> float:
    """Always returns 0. A* degenerates to Dijkstra's."""
    return 0.0


HEURISTIC_MAP = {
    HeuristicType.EUCLIDEAN: euclidean_heuristic,
    HeuristicType.MANHATTAN: manhattan_heuristic,
    HeuristicType.CHEBYSHEV: chebyshev_heuristic,
    HeuristicType.OCTILE: octile_heuristic,
    HeuristicType.ZERO: zero_heuristic,
}


class AStarPlanner(PlannerInterface):
    """
    A* search algorithm with configurable heuristic and weight.

    Parameters
    ----------
    heuristic_type : HeuristicType
        Which heuristic function to use (default: octile)
    weight : float
        Heuristic weight. 0=Dijkstra, 1=A*, >1=Weighted A* (default: 1.0)
    custom_heuristic : callable, optional
        A custom heuristic function(node, goal) → float.
        Used for the ML-learned heuristic (Feature 3).
    """

    def __init__(
        self,
        heuristic_type: HeuristicType = HeuristicType.OCTILE,
        weight: float = 1.0,
        custom_heuristic: Optional[Callable] = None,
    ):
        self._heuristic_type = heuristic_type
        self._weight = max(0.0, weight)  # clamp to non-negative
        self._custom_heuristic = custom_heuristic

        if custom_heuristic is not None:
            self._h = custom_heuristic
        else:
            self._h = HEURISTIC_MAP.get(heuristic_type, octile_heuristic)

    @property
    def name(self) -> str:
        if self._weight == 0:
            return "A* (weight=0, Dijkstra mode)"
        suffix = f"{self._heuristic_type.value}, w={self._weight}"
        if self._custom_heuristic:
            suffix = f"learned, w={self._weight}"
        return f"A* ({suffix})"

    def plan(
        self,
        start: Tuple[int, int],
        goal: Tuple[int, int],
        environment: Any,
    ) -> PathResult:
        """
        Run A* from start to goal.

        Priority: f(n) = g(n) + weight × h(n, goal)
        where g(n) is the cost from start, h is the heuristic.
        """
        env = environment
        timer = PlanningTimer()

        with timer:
            g_score: Dict[Tuple[int, int], float] = {start: 0.0}
            prev: Dict[Tuple[int, int], Tuple[int, int]] = {}
            visited: Set[Tuple[int, int]] = set()

            counter = 0
            h_start = self._weight * self._h(start, goal)
            heap = [(h_start, counter, start)]
            counter += 1

            expansion_log: List[StepRecord] = []
            nodes_explored = 0

            while heap:
                f_val, _, current = heapq.heappop(heap)

                if current in visited:
                    continue

                visited.add(current)
                nodes_explored += 1

                current_g = g_score[current]
                current_path = self._reconstruct_path(prev, current)

                step = StepRecord(
                    step_number=nodes_explored - 1,
                    node_dequeued=current,
                    frontier_state=[(f, n) for f, _, n in heap[:30]],
                    visited_set=list(visited),
                    current_distances=dict(list(g_score.items())[:100]),
                    current_path=current_path,
                    event_type="goal_found" if current == goal else "dequeue",
                )
                expansion_log.append(step)

                if current == goal:
                    return PathResult(
                        path=current_path,
                        cost=current_g,
                        nodes_explored=nodes_explored,
                        planning_time_ms=timer.elapsed_ms,
                        expansion_log=expansion_log,
                        algorithm=self.name,
                        heuristic=self._heuristic_type.value if not self._custom_heuristic else "learned",
                        success=True,
                        metadata={"weight": self._weight},
                    )

                for neighbor, edge_cost in env.neighbors(*current):
                    if neighbor in visited:
                        continue

                    tentative_g = current_g + edge_cost

                    if tentative_g < g_score.get(neighbor, float("inf")):
                        g_score[neighbor] = tentative_g
                        prev[neighbor] = current
                        f = tentative_g + self._weight * self._h(neighbor, goal)
                        heapq.heappush(heap, (f, counter, neighbor))
                        counter += 1

        return PathResult(
            path=[],
            cost=float("inf"),
            nodes_explored=nodes_explored,
            planning_time_ms=timer.elapsed_ms,
            expansion_log=expansion_log,
            algorithm=self.name,
            heuristic=self._heuristic_type.value,
            success=False,
            metadata={"weight": self._weight},
        )

    def plan_step(
        self,
        start: Tuple[int, int],
        goal: Tuple[int, int],
        environment: Any,
    ):
        """Generator for step-through debugger."""
        env = environment
        g_score = {start: 0.0}
        prev = {}
        visited = set()
        counter = 0
        h_start = self._weight * self._h(start, goal)
        heap = [(h_start, counter, start)]
        counter += 1
        step_num = 0

        while heap:
            f_val, _, current = heapq.heappop(heap)

            if current in visited:
                continue

            visited.add(current)
            current_g = g_score[current]
            current_path = self._reconstruct_path(prev, current)

            step = StepRecord(
                step_number=step_num,
                node_dequeued=current,
                frontier_state=[(f, n) for f, _, n in heap[:30]],
                visited_set=list(visited),
                current_distances=dict(list(g_score.items())[:100]),
                current_path=current_path,
                event_type="goal_found" if current == goal else "dequeue",
            )
            yield step
            step_num += 1

            if current == goal:
                return

            for neighbor, edge_cost in env.neighbors(*current):
                if neighbor in visited:
                    continue
                tentative_g = current_g + edge_cost
                if tentative_g < g_score.get(neighbor, float("inf")):
                    g_score[neighbor] = tentative_g
                    prev[neighbor] = current
                    f = tentative_g + self._weight * self._h(neighbor, goal)
                    heapq.heappush(heap, (f, counter, neighbor))
                    counter += 1

    @staticmethod
    def _reconstruct_path(prev, current):
        path = [current]
        while current in prev:
            current = prev[current]
            path.append(current)
        path.reverse()
        return path

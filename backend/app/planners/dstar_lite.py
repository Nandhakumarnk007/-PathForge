"""
PathForge — D* Lite Algorithm
===============================
Dynamic A* for environments where obstacles change during navigation.

D* Lite replans from the robot's current position when edges change,
reusing previous search results — only the affected portion of the
graph is re-expanded, not the entire search from scratch.

Key differences from A*:
  - Searches BACKWARD from goal to start
  - Maintains rhs values (one-step lookahead estimates)
  - When edges change, only inconsistent nodes are re-expanded
  - Much faster than re-running A* from scratch for small changes

Robotics context
----------------
D* Lite is the algorithm used on the Mars rovers (MER) for replanning
when new obstacles are detected by onboard cameras. It's the right
choice when the world changes faster than you can replan from scratch.
"""

from __future__ import annotations

import heapq
import math
from typing import Any, Dict, List, Optional, Set, Tuple

from .base import PathResult, PlannerInterface, PlanningTimer, StepRecord


class DStarLitePlanner(PlannerInterface):
    """
    D* Lite: Incremental heuristic search for dynamic environments.

    This implementation maintains internal state across replanning calls.
    When obstacles change, call `update_edges()` then `replan()`.

    For the initial plan, call `plan()` which does a full backward search.
    """

    def __init__(self):
        # Search state
        self._g: Dict[Tuple[int, int], float] = {}
        self._rhs: Dict[Tuple[int, int], float] = {}
        self._open_list: List = []
        self._counter = 0
        self._km = 0.0  # key modifier for when start moves

        # Problem state
        self._start: Optional[Tuple[int, int]] = None
        self._goal: Optional[Tuple[int, int]] = None
        self._env: Any = None
        self._initialized = False

    @property
    def name(self) -> str:
        return "D* Lite"

    def _heuristic(self, a: Tuple[int, int], b: Tuple[int, int]) -> float:
        """Octile distance heuristic."""
        dx = abs(a[0] - b[0])
        dy = abs(a[1] - b[1])
        return max(dx, dy) + (math.sqrt(2) - 1) * min(dx, dy)

    def _g_val(self, node: Tuple[int, int]) -> float:
        return self._g.get(node, float("inf"))

    def _rhs_val(self, node: Tuple[int, int]) -> float:
        return self._rhs.get(node, float("inf"))

    def _calculate_key(self, node: Tuple[int, int]) -> Tuple[float, float]:
        """
        Priority key for the open list.
        key(s) = [min(g(s), rhs(s)) + h(s, start) + km,
                  min(g(s), rhs(s))]
        """
        g_val = self._g_val(node)
        rhs_val = self._rhs_val(node)
        min_val = min(g_val, rhs_val)
        return (
            min_val + self._heuristic(node, self._start) + self._km,
            min_val,
        )

    def _update_vertex(self, node: Tuple[int, int]):
        """Update a node's rhs value and its position in the open list."""
        if node != self._goal:
            # rhs(s) = min over successors of (c(s, s') + g(s'))
            min_rhs = float("inf")
            for neighbor, edge_cost in self._env.neighbors(*node):
                candidate = edge_cost + self._g_val(neighbor)
                if candidate < min_rhs:
                    min_rhs = candidate
            self._rhs[node] = min_rhs

        # Remove from open list (lazy — we just add new entry)
        # Re-add if inconsistent
        g_val = self._g_val(node)
        rhs_val = self._rhs_val(node)
        if g_val != rhs_val:
            key = self._calculate_key(node)
            heapq.heappush(self._open_list, (key, self._counter, node))
            self._counter += 1

    def _compute_shortest_path(self, expansion_log: List[StepRecord], step_offset: int = 0):
        """
        Main loop: expand inconsistent nodes until start is consistent
        and has the smallest key.
        """
        visited_set: Set[Tuple[int, int]] = set()
        step_num = step_offset

        while self._open_list:
            # Peek at the top
            top_key = self._open_list[0][0]
            start_key = self._calculate_key(self._start)

            # Stop if start is consistent and has smallest key
            if top_key >= start_key and self._g_val(self._start) == self._rhs_val(self._start):
                break

            key, _, current = heapq.heappop(self._open_list)

            visited_set.add(current)

            g_val = self._g_val(current)
            rhs_val = self._rhs_val(current)

            new_key = self._calculate_key(current)
            if key < new_key:
                # Outdated key — reinsert with correct key
                heapq.heappush(self._open_list, (new_key, self._counter, current))
                self._counter += 1
            elif g_val > rhs_val:
                # Overconsistent — make consistent
                self._g[current] = rhs_val
                for neighbor, _ in self._env.neighbors(*current):
                    self._update_vertex(neighbor)
            else:
                # Underconsistent — set g to infinity and update
                self._g[current] = float("inf")
                self._update_vertex(current)
                for neighbor, _ in self._env.neighbors(*current):
                    self._update_vertex(neighbor)

            # Record step
            step = StepRecord(
                step_number=step_num,
                node_dequeued=current,
                frontier_state=[(k, n) for k, _, n in self._open_list[:30]],
                visited_set=list(visited_set),
                current_distances=dict(list(self._g.items())[:100]),
                current_path=self._extract_path(),
                event_type="dequeue",
            )
            expansion_log.append(step)
            step_num += 1

        return step_num

    def _extract_path(self) -> List[Tuple[int, int]]:
        """Extract path from start to goal using g-values."""
        if self._g_val(self._start) == float("inf"):
            return []

        path = [self._start]
        current = self._start
        max_steps = self._env.rows * self._env.cols

        for _ in range(max_steps):
            if current == self._goal:
                break

            best_next = None
            best_cost = float("inf")

            for neighbor, edge_cost in self._env.neighbors(*current):
                cost = edge_cost + self._g_val(neighbor)
                if cost < best_cost:
                    best_cost = cost
                    best_next = neighbor

            if best_next is None or best_next in path:
                break
            path.append(best_next)
            current = best_next

        return path

    def plan(
        self,
        start: Tuple[int, int],
        goal: Tuple[int, int],
        environment: Any,
    ) -> PathResult:
        """
        Initial full planning run (backward search from goal to start).
        """
        self._start = start
        self._goal = goal
        self._env = environment
        self._km = 0.0

        timer = PlanningTimer()

        with timer:
            # Initialize
            self._g.clear()
            self._rhs.clear()
            self._open_list.clear()
            self._counter = 0

            self._rhs[goal] = 0.0
            key = self._calculate_key(goal)
            heapq.heappush(self._open_list, (key, self._counter, goal))
            self._counter += 1

            expansion_log: List[StepRecord] = []
            self._compute_shortest_path(expansion_log)

            path = self._extract_path()
            self._initialized = True

        cost = self._g_val(start) if path else float("inf")
        success = len(path) > 0 and path[-1] == goal

        # Mark goal found in log
        if success and expansion_log:
            expansion_log[-1] = StepRecord(
                step_number=expansion_log[-1].step_number,
                node_dequeued=expansion_log[-1].node_dequeued,
                frontier_state=expansion_log[-1].frontier_state,
                visited_set=expansion_log[-1].visited_set,
                current_distances=expansion_log[-1].current_distances,
                current_path=path,
                event_type="goal_found",
            )

        return PathResult(
            path=path,
            cost=cost,
            nodes_explored=len(expansion_log),
            planning_time_ms=timer.elapsed_ms,
            expansion_log=expansion_log,
            algorithm=self.name,
            success=success,
        )

    def update_and_replan(
        self,
        changed_cells: List[Tuple[int, int]],
        new_start: Optional[Tuple[int, int]] = None,
    ) -> PathResult:
        """
        Replan after obstacle changes. Only re-expands affected nodes.

        Parameters
        ----------
        changed_cells : list of (row, col) cells whose cost changed
        new_start     : new agent position (if the agent has moved)
        """
        if not self._initialized:
            raise RuntimeError("Must call plan() before update_and_replan()")

        timer = PlanningTimer()

        with timer:
            if new_start is not None:
                old_start = self._start
                self._km += self._heuristic(old_start, new_start)
                self._start = new_start

            # Update affected vertices
            for cell in changed_cells:
                # Update all neighbors of the changed cell
                for neighbor, _ in self._env.neighbors(*cell):
                    self._update_vertex(neighbor)
                self._update_vertex(cell)

            expansion_log: List[StepRecord] = []
            self._compute_shortest_path(expansion_log)

            path = self._extract_path()

        cost = self._g_val(self._start) if path else float("inf")
        success = len(path) > 0 and path[-1] == self._goal

        return PathResult(
            path=path,
            cost=cost,
            nodes_explored=len(expansion_log),
            planning_time_ms=timer.elapsed_ms,
            expansion_log=expansion_log,
            algorithm=f"{self.name} (replan)",
            success=success,
            metadata={"changed_cells": len(changed_cells), "type": "replan"},
        )

    def reset(self):
        """Clear all internal state."""
        self._g.clear()
        self._rhs.clear()
        self._open_list.clear()
        self._counter = 0
        self._km = 0.0
        self._initialized = False

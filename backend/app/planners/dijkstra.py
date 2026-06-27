"""
PathForge — Dijkstra's Algorithm
==================================
The ground-truth optimal shortest-path solver.

Implementation details
----------------------
- Min-heap priority queue via Python's heapq
- dist dictionary tracks best known distance to each node
- predecessor map for path reconstruction
- Supports: uniform weights, terrain costs, directional weights, forbidden zones
- Every iteration is recorded as a StepRecord for the visualizer

Complexity: O((V + E) log V) with binary heap

Robotics context
----------------
Dijkstra's expands nodes in strict cost order — it guarantees the cheapest
path but explores in all directions equally. Compare with A* (guided by
heuristic) to see how domain knowledge reduces exploration.
"""

from __future__ import annotations

import heapq
from typing import Any, Dict, List, Set, Tuple

from .base import PathResult, PlannerInterface, PlanningTimer, StepRecord


class DijkstraPlanner(PlannerInterface):
    """
    Dijkstra's shortest-path algorithm on a grid environment.

    This implementation is fully instrumented: every node dequeue is
    recorded as a StepRecord, enabling frame-by-frame replay in the
    visualizer and step-through debugging.
    """

    @property
    def name(self) -> str:
        return "Dijkstra"

    def plan(
        self,
        start: Tuple[int, int],
        goal: Tuple[int, int],
        environment: Any,
    ) -> PathResult:
        """
        Run Dijkstra's algorithm from start to goal.

        Algorithm:
        1. Initialize dist[start] = 0, all others = ∞
        2. Push start into min-heap with priority 0
        3. Loop:
           a. Pop node with smallest priority (= shortest known distance)
           b. If it's the goal → reconstruct path and return
           c. For each neighbor: if dist[current] + edge_cost < dist[neighbor],
              update dist[neighbor] and push to heap
        4. If heap empties without finding goal → no path exists
        """
        env = environment
        timer = PlanningTimer()

        with timer:
            # Distance dictionary: node → best known distance from start
            dist: Dict[Tuple[int, int], float] = {start: 0.0}

            # Predecessor map for path reconstruction
            prev: Dict[Tuple[int, int], Tuple[int, int]] = {}

            # Visited set: nodes whose shortest distance is finalized
            visited: Set[Tuple[int, int]] = set()

            # Min-heap: (distance, (row, col))
            # Using a counter to break ties deterministically
            counter = 0
            heap: List = []
            heapq.heappush(heap, (0.0, counter, start))
            counter += 1

            # Expansion log for the visualizer
            expansion_log: List[StepRecord] = []
            nodes_explored = 0

            while heap:
                current_dist, _, current = heapq.heappop(heap)

                # Skip if we've already finalized this node
                # (lazy deletion: we may have stale entries in the heap)
                if current in visited:
                    continue

                # Mark as visited (distance is now finalized)
                visited.add(current)
                nodes_explored += 1

                # Reconstruct current best path to this node
                current_path = self._reconstruct_path(prev, current)

                # Record this step for the visualizer
                step = StepRecord(
                    step_number=nodes_explored - 1,
                    node_dequeued=current,
                    frontier_state=[(d, n) for d, _, n in heap[:30]],
                    visited_set=list(visited),
                    current_distances=dict(list(dist.items())[:100]),
                    current_path=current_path,
                    event_type="goal_found" if current == goal else "dequeue",
                )
                expansion_log.append(step)

                # Goal reached — reconstruct and return
                if current == goal:
                    path = current_path
                    return PathResult(
                        path=path,
                        cost=current_dist,
                        nodes_explored=nodes_explored,
                        planning_time_ms=timer.elapsed_ms,
                        expansion_log=expansion_log,
                        algorithm=self.name,
                        success=True,
                    )

                # Expand neighbors
                for neighbor, edge_cost in env.neighbors(*current):
                    if neighbor in visited:
                        continue

                    new_dist = current_dist + edge_cost

                    # Relaxation: found a shorter path to neighbor
                    if new_dist < dist.get(neighbor, float("inf")):
                        dist[neighbor] = new_dist
                        prev[neighbor] = current
                        heapq.heappush(heap, (new_dist, counter, neighbor))
                        counter += 1

        # No path found
        return PathResult(
            path=[],
            cost=float("inf"),
            nodes_explored=nodes_explored,
            planning_time_ms=timer.elapsed_ms,
            expansion_log=expansion_log,
            algorithm=self.name,
            success=False,
        )

    def plan_step(
        self,
        start: Tuple[int, int],
        goal: Tuple[int, int],
        environment: Any,
    ):
        """
        Generator version for the step-through debugger.
        Yields one StepRecord per iteration.
        """
        env = environment
        dist = {start: 0.0}
        prev = {}
        visited = set()
        counter = 0
        heap = []
        heapq.heappush(heap, (0.0, counter, start))
        counter += 1
        step_num = 0

        while heap:
            current_dist, _, current = heapq.heappop(heap)

            if current in visited:
                continue

            visited.add(current)
            current_path = self._reconstruct_path(prev, current)

            step = StepRecord(
                step_number=step_num,
                node_dequeued=current,
                frontier_state=[(d, n) for d, _, n in heap[:30]],
                visited_set=list(visited),
                current_distances=dict(list(dist.items())[:100]),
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
                new_dist = current_dist + edge_cost
                if new_dist < dist.get(neighbor, float("inf")):
                    dist[neighbor] = new_dist
                    prev[neighbor] = current
                    heapq.heappush(heap, (new_dist, counter, neighbor))
                    counter += 1

    @staticmethod
    def _reconstruct_path(
        prev: Dict[Tuple[int, int], Tuple[int, int]],
        current: Tuple[int, int],
    ) -> List[Tuple[int, int]]:
        """Walk the predecessor chain to reconstruct the path."""
        path = [current]
        while current in prev:
            current = prev[current]
            path.append(current)
        path.reverse()
        return path

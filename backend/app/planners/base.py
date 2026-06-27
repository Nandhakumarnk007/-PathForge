"""
PathForge — Planner Interface & Data Structures
=================================================
Every planning algorithm in PathForge implements the PlannerInterface ABC.
This guarantees a uniform API for benchmarking, visualization, and comparison.

Key concepts
------------
- StepRecord : a snapshot of the algorithm's internal state at one iteration.
                The visualizer replays these frame-by-frame.
- PathResult : the outcome of a planning run, containing the path, cost,
                performance metrics, and the full sequence of StepRecords.
- PlannerInterface : the abstract base class that every planner subclasses.
"""

from __future__ import annotations

import time
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Dict, List, Optional, Tuple


# ---------------------------------------------------------------------------
# Core data structures
# ---------------------------------------------------------------------------

@dataclass
class StepRecord:
    """
    A single snapshot of the algorithm's state.

    The visualizer uses these to replay the algorithm step-by-step.
    Fields:
        step_number      — monotonically increasing step index (0-based)
        node_dequeued    — the (row, col) of the node just popped from the queue
        frontier_state   — current contents of the priority queue / open set
                           as a list of (priority, (row, col)) tuples
        visited_set      — set of all (row, col) nodes already finalized
        current_distances— dict mapping (row, col) → best known distance
        current_path     — the shortest path found *so far* to the dequeued node
        event_type       — one of "dequeue", "relax", "goal_found", "replan"
    """
    step_number: int
    node_dequeued: Tuple[int, int]
    frontier_state: List[Tuple[float, Tuple[int, int]]]
    visited_set: List[Tuple[int, int]]
    current_distances: Dict[Tuple[int, int], float]
    current_path: List[Tuple[int, int]]
    event_type: str = "dequeue"


@dataclass
class PathResult:
    """
    Complete output of a planning run.

    Fields:
        path             — ordered list of (row, col) from start to goal
        cost             — total path cost (sum of edge weights)
        nodes_explored   — number of nodes dequeued from the priority queue
        planning_time_ms — wall-clock time in milliseconds
        expansion_log    — full list of StepRecords for replay
        algorithm        — name of the algorithm used
        heuristic        — name of the heuristic (A* only, else "none")
        success          — True if a path was found, False otherwise
        metadata         — any additional info (heuristic weight, etc.)
    """
    path: List[Tuple[int, int]] = field(default_factory=list)
    cost: float = float("inf")
    nodes_explored: int = 0
    planning_time_ms: float = 0.0
    expansion_log: List[StepRecord] = field(default_factory=list)
    algorithm: str = ""
    heuristic: str = "none"
    success: bool = False
    metadata: Dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict:
        """Serialize for JSON API response (expansion_log is large; truncated in summary)."""
        return {
            "path": self.path,
            "cost": self.cost,
            "nodes_explored": self.nodes_explored,
            "planning_time_ms": round(self.planning_time_ms, 3),
            "algorithm": self.algorithm,
            "heuristic": self.heuristic,
            "success": self.success,
            "metadata": self.metadata,
            "expansion_log_length": len(self.expansion_log),
        }

    def expansion_log_dicts(self) -> list:
        """Full expansion log as list of dicts (for WebSocket streaming)."""
        return [
            {
                "step": s.step_number,
                "node": s.node_dequeued,
                "frontier": s.frontier_state[:20],  # cap for perf
                "visited": list(s.visited_set),
                "distances": {str(k): v for k, v in list(s.current_distances.items())[:50]},
                "path": s.current_path,
                "event": s.event_type,
            }
            for s in self.expansion_log
        ]


# ---------------------------------------------------------------------------
# Planner Interface
# ---------------------------------------------------------------------------

class PlannerInterface(ABC):
    """
    Abstract base class for every planning algorithm.

    Subclasses MUST implement:
        plan(start, goal, environment) → PathResult
        name  (property)

    Subclasses MAY implement:
        plan_step(...)  — for the step-through debugger
        reset()         — clear internal state
    """

    @property
    @abstractmethod
    def name(self) -> str:
        """Human-readable algorithm name (e.g. "Dijkstra", "A* (Euclidean)")."""
        ...

    @abstractmethod
    def plan(
        self,
        start: Tuple[int, int],
        goal: Tuple[int, int],
        environment: Any,
    ) -> PathResult:
        """
        Run the full planning algorithm.

        Parameters
        ----------
        start : (row, col) start position
        goal  : (row, col) goal position
        environment : an Environment object (grid, costs, obstacles)

        Returns
        -------
        PathResult with the found path, cost, and full expansion log.
        """
        ...

    def plan_step(
        self,
        start: Tuple[int, int],
        goal: Tuple[int, int],
        environment: Any,
    ):
        """
        Generator that yields one StepRecord per algorithm iteration.
        Used by the step-through debugger.
        Default implementation: run full plan and yield steps from the log.
        """
        result = self.plan(start, goal, environment)
        yield from result.expansion_log

    def reset(self):
        """Clear any internal state between runs."""
        pass


# ---------------------------------------------------------------------------
# Timer utility
# ---------------------------------------------------------------------------

class PlanningTimer:
    """Simple context manager to measure planning time in milliseconds."""

    def __init__(self):
        self.start_time = 0.0
        self.elapsed_ms = 0.0

    def __enter__(self):
        self.start_time = time.perf_counter()
        return self

    def __exit__(self, *args):
        self.elapsed_ms = (time.perf_counter() - self.start_time) * 1000.0

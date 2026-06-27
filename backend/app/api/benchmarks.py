"""
PathForge — Benchmark Runner API
===================================
Run multiple algorithms across multiple scenarios and collect
comparative performance metrics.
"""

from __future__ import annotations

import time
from typing import Any, Dict, List, Optional

import numpy as np
from fastapi import APIRouter
from pydantic import BaseModel, Field

from ..graph.environment import Environment, EnvironmentConfig
from ..planners import (
    AStarPlanner, DijkstraPlanner, DStarLitePlanner,
    RRTPlanner, PRMPlanner, APFPlanner,
)
from ..planners.astar import HeuristicType

router = APIRouter()


class BenchmarkRequest(BaseModel):
    algorithms: List[str] = Field(
        default=["dijkstra", "astar", "rrt"],
        description="List of algorithm IDs to benchmark",
    )
    scenarios: List[Dict[str, Any]] = Field(
        default=[],
        description="List of scenario configs. If empty, use defaults.",
    )
    runs_per_scenario: int = Field(default=3, ge=1, le=10)


DEFAULT_SCENARIOS = [
    {"name": "Open 20×20", "type": "random", "rows": 20, "cols": 20, "density": 0.15, "seed": 42},
    {"name": "Open 40×40", "type": "random", "rows": 40, "cols": 40, "density": 0.15, "seed": 42},
    {"name": "Dense 30×30", "type": "random", "rows": 30, "cols": 30, "density": 0.35, "seed": 42},
    {"name": "Dense 50×50", "type": "random", "rows": 50, "cols": 50, "density": 0.30, "seed": 42},
    {"name": "Maze 21×21", "type": "maze", "rows": 21, "cols": 21, "seed": 42},
    {"name": "Maze 41×41", "type": "maze", "rows": 41, "cols": 41, "seed": 42},
    {"name": "Terrain 30×30", "type": "terrain", "rows": 30, "cols": 30, "seed": 42},
    {"name": "Terrain 50×50", "type": "terrain", "rows": 50, "cols": 50, "seed": 42},
    {"name": "Large 80×80", "type": "random", "rows": 80, "cols": 80, "density": 0.20, "seed": 42},
    {"name": "Corridor 40×40", "type": "random", "rows": 40, "cols": 40, "density": 0.40, "seed": 123},
]


def _create_planner(algorithm: str):
    if algorithm == "astar":
        return AStarPlanner(heuristic_type=HeuristicType.OCTILE, weight=1.0)
    elif algorithm == "dstar_lite":
        return DStarLitePlanner()
    elif algorithm == "rrt":
        return RRTPlanner(step_size=2.0, max_iterations=3000, goal_bias=0.1)
    elif algorithm == "rrt_star":
        return RRTPlanner(step_size=2.0, max_iterations=3000, goal_bias=0.1, use_rrt_star=True)
    elif algorithm == "prm":
        return PRMPlanner(num_samples=300, k_neighbors=8)
    elif algorithm == "apf":
        return APFPlanner()
    else:
        return DijkstraPlanner()


def _build_env(scenario: Dict[str, Any]) -> Environment:
    config = EnvironmentConfig(connectivity=8)
    s_type = scenario.get("type", "random")
    rows = scenario.get("rows", 30)
    cols = scenario.get("cols", 30)
    seed = scenario.get("seed", 42)

    if s_type == "maze":
        return Environment.generate_maze(rows=rows, cols=cols, seed=seed, config=config)
    elif s_type == "terrain":
        return Environment.generate_terrain(rows=rows, cols=cols, seed=seed, config=config)
    else:
        density = scenario.get("density", 0.2)
        return Environment.generate_random(
            rows=rows, cols=cols, obstacle_density=density, seed=seed, config=config
        )


@router.post("/benchmark/run")
async def run_benchmark(req: BenchmarkRequest):
    """
    Run a full benchmark: all algorithms × all scenarios × N runs.
    Returns a matrix of results for the frontend to chart.
    """
    scenarios = req.scenarios if req.scenarios else DEFAULT_SCENARIOS
    all_results = []

    for scenario in scenarios:
        env = _build_env(scenario)
        start = env.start or (1, 1)
        goal = env.goal or (env.rows - 2, env.cols - 2)

        # Verify start/goal are valid
        if not env.is_free(start[0], start[1]):
            start = _find_free_cell(env, 0)
        if not env.is_free(goal[0], goal[1]):
            goal = _find_free_cell(env, env.rows - 1)

        scenario_results = {
            "scenario": scenario.get("name", f"{scenario['type']}_{scenario['rows']}x{scenario['cols']}"),
            "rows": env.rows,
            "cols": env.cols,
            "algorithms": [],
        }

        for algo_id in req.algorithms:
            algo_runs = []
            for run in range(req.runs_per_scenario):
                planner = _create_planner(algo_id)
                try:
                    result = planner.plan(start, goal, env)
                    algo_runs.append({
                        "success": result.success,
                        "cost": result.cost if result.cost != float("inf") else None,
                        "nodes_explored": result.nodes_explored,
                        "planning_time_ms": result.planning_time_ms,
                        "path_length": len(result.path),
                    })
                except Exception as e:
                    algo_runs.append({
                        "success": False,
                        "cost": None,
                        "nodes_explored": 0,
                        "planning_time_ms": 0,
                        "path_length": 0,
                        "error": str(e),
                    })

            # Average metrics
            successful_runs = [r for r in algo_runs if r["success"]]
            avg_nodes = sum(r["nodes_explored"] for r in successful_runs) / max(len(successful_runs), 1)
            avg_cost = sum(r["cost"] for r in successful_runs if r["cost"]) / max(len(successful_runs), 1)
            avg_time = sum(r["planning_time_ms"] for r in successful_runs) / max(len(successful_runs), 1)
            avg_path_len = sum(r["path_length"] for r in successful_runs) / max(len(successful_runs), 1)

            scenario_results["algorithms"].append({
                "algorithm": algo_id,
                "runs": algo_runs,
                "avg_nodes_explored": round(avg_nodes, 1),
                "avg_cost": round(avg_cost, 2),
                "avg_planning_time_ms": round(avg_time, 3),
                "avg_path_length": round(avg_path_len, 1),
                "success_rate": len(successful_runs) / max(len(algo_runs), 1),
            })

        all_results.append(scenario_results)

    return {"benchmark_results": all_results}


def _find_free_cell(env: Environment, start_row: int):
    """Find a free cell starting from given row."""
    for r in range(start_row, env.rows):
        for c in range(env.cols):
            if env.is_free(r, c):
                return (r, c)
    for r in range(env.rows):
        for c in range(env.cols):
            if env.is_free(r, c):
                return (r, c)
    return (0, 0)


@router.get("/benchmark/scenarios")
async def get_benchmark_scenarios():
    """Return the default benchmark scenarios."""
    return {"scenarios": DEFAULT_SCENARIOS}

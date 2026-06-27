"""
PathForge — Planning API Routes
==================================
REST endpoints for running planning algorithms, managing environments,
and triggering benchmarks.
"""

from __future__ import annotations

import json
from typing import Any, Dict, List, Optional

import numpy as np
from fastapi import APIRouter, File, HTTPException, UploadFile
from pydantic import BaseModel, Field

from ..graph.environment import Environment, EnvironmentConfig
from ..planners import AStarPlanner, DijkstraPlanner, DStarLitePlanner, RRTPlanner, PRMPlanner, APFPlanner
from ..planners.astar import HeuristicType

router = APIRouter()


# ---------------------------------------------------------------------------
# Request / Response models
# ---------------------------------------------------------------------------

class PlanRequest(BaseModel):
    """Request body for running a planning algorithm."""
    algorithm: str = Field(
        default="dijkstra",
        description="Algorithm name: dijkstra, astar, dstar_lite",
    )
    start: List[int] = Field(
        description="Start position as [row, col]",
    )
    goal: List[int] = Field(
        description="Goal position as [row, col]",
    )
    environment: Dict[str, Any] = Field(
        description="Environment data: {grid: [[...]], connectivity: 4|8, ...}",
    )
    heuristic: str = Field(
        default="octile",
        description="Heuristic for A*: euclidean, manhattan, chebyshev, octile, zero",
    )
    weight: float = Field(
        default=1.0,
        ge=0.0,
        le=10.0,
        description="Heuristic weight: 0=Dijkstra, 1=A*, >1=Weighted A*",
    )
    include_expansion_log: bool = Field(
        default=False,
        description="Include full expansion log in response (large!)",
    )


class EnvironmentRequest(BaseModel):
    """Request body for creating/generating an environment."""
    type: str = Field(
        default="random",
        description="Environment type: random, maze, terrain, custom",
    )
    rows: int = Field(default=30, ge=5, le=200)
    cols: int = Field(default=30, ge=5, le=200)
    connectivity: int = Field(default=8, ge=4, le=8)
    obstacle_density: float = Field(default=0.25, ge=0.0, le=0.5)
    seed: Optional[int] = None
    grid: Optional[List[List[float]]] = None
    start: Optional[List[int]] = None
    goal: Optional[List[int]] = None


class CompareRequest(BaseModel):
    """Request body for comparing multiple algorithms on the same problem."""
    algorithms: List[Dict[str, Any]] = Field(
        description="List of algorithm configs: [{algorithm: 'dijkstra'}, {algorithm: 'astar', heuristic: 'octile'}]",
    )
    start: List[int]
    goal: List[int]
    environment: Dict[str, Any]

class MultiAgentPlanRequest(BaseModel):
    """Request body for cooperative multi-agent pathfinding."""
    starts: List[List[int]] = Field(description="List of [row, col] starts")
    goals: List[List[int]] = Field(description="List of [row, col] goals")
    environment: Dict[str, Any]



# ---------------------------------------------------------------------------
# Stored environments (in-memory for Phase 1; PostgreSQL in Phase 6)
# ---------------------------------------------------------------------------

_environments: Dict[str, dict] = {}
_env_counter = 0


# ---------------------------------------------------------------------------
# Environment endpoints
# ---------------------------------------------------------------------------

@router.post("/environment/generate")
async def generate_environment(req: EnvironmentRequest):
    """Generate a new environment (random, maze, or terrain)."""
    global _env_counter

    config = EnvironmentConfig(connectivity=req.connectivity)

    if req.type == "maze":
        env = Environment.generate_maze(
            rows=req.rows, cols=req.cols, seed=req.seed, config=config,
        )
    elif req.type == "terrain":
        env = Environment.generate_terrain(
            rows=req.rows, cols=req.cols, seed=req.seed, config=config,
        )
    elif req.type == "custom" and req.grid is not None:
        grid = np.array(req.grid, dtype=float)
        env = Environment.from_grid_array(grid, config=config, name="Custom Grid")
        if req.start:
            env.start = tuple(req.start)
        if req.goal:
            env.goal = tuple(req.goal)
    else:
        env = Environment.generate_random(
            rows=req.rows,
            cols=req.cols,
            obstacle_density=req.obstacle_density,
            seed=req.seed,
            config=config,
        )

    _env_counter += 1
    env_id = f"env_{_env_counter}"
    env_data = env.to_dict()
    env_data["id"] = env_id
    _environments[env_id] = env_data

    return env_data


@router.post("/environment/upload")
async def upload_map(
    file: UploadFile = File(...),
    connectivity: int = 8,
    max_size: int = 100,
):
    """Upload a PNG/BMP map image and convert to environment."""
    global _env_counter

    if not file.filename.lower().endswith((".png", ".bmp", ".jpg", ".jpeg")):
        raise HTTPException(400, "Supported formats: PNG, BMP, JPG")

    from ..graph.grid_graph import GridGraphBuilder

    image_bytes = await file.read()
    builder = GridGraphBuilder(connectivity=connectivity)
    env = builder.from_image_bytes(
        image_bytes,
        target_size=(max_size, max_size),
        name=file.filename,
    )

    _env_counter += 1
    env_id = f"env_{_env_counter}"
    env_data = env.to_dict()
    env_data["id"] = env_id
    _environments[env_id] = env_data

    return env_data


@router.get("/environment/{env_id}")
async def get_environment(env_id: str):
    """Retrieve a stored environment by ID."""
    if env_id not in _environments:
        raise HTTPException(404, f"Environment {env_id} not found")
    return _environments[env_id]


@router.get("/environments")
async def list_environments():
    """List all stored environments."""
    return {
        "environments": [
            {"id": k, "name": v.get("name", ""), "rows": v["rows"], "cols": v["cols"]}
            for k, v in _environments.items()
        ]
    }


# ---------------------------------------------------------------------------
# Planner factory
# ---------------------------------------------------------------------------

def _create_planner(algorithm: str, heuristic: str = "octile", weight: float = 1.0):
    """Create a planner instance from algorithm name and config."""
    if algorithm == "astar":
        try:
            h_type = HeuristicType(heuristic)
        except ValueError:
            h_type = HeuristicType.OCTILE
        return AStarPlanner(heuristic_type=h_type, weight=weight)
    elif algorithm == "dstar_lite":
        return DStarLitePlanner()
    elif algorithm == "rrt":
        return RRTPlanner(step_size=2.0, max_iterations=3000, goal_bias=0.1)
    elif algorithm == "rrt_star":
        return RRTPlanner(step_size=2.0, max_iterations=3000, goal_bias=0.1, use_rrt_star=True, rewire_radius=5.0)
    elif algorithm == "prm":
        return PRMPlanner(num_samples=300, k_neighbors=8)
    elif algorithm == "apf":
        return APFPlanner()
    else:
        return DijkstraPlanner()


# ---------------------------------------------------------------------------
# Planning endpoints
# ---------------------------------------------------------------------------

@router.post("/plan")
async def run_plan(req: PlanRequest):
    """
    Run a planning algorithm and return the result.

    This is the main endpoint for non-animated planning.
    For animated step-by-step visualization, use the WebSocket /ws/plan.
    """
    # Build environment
    grid = np.array(req.environment["grid"], dtype=float)
    config = EnvironmentConfig(
        connectivity=req.environment.get("connectivity", 8),
    )
    env = Environment.from_grid_array(grid, config=config)

    start = tuple(req.start)
    goal = tuple(req.goal)

    # Validate positions
    if not env.is_valid(*start) or not env.is_free(*start):
        raise HTTPException(400, f"Start position {start} is invalid or blocked")
    if not env.is_valid(*goal) or not env.is_free(*goal):
        raise HTTPException(400, f"Goal position {goal} is invalid or blocked")

    # Select algorithm
    planner = _create_planner(req.algorithm, req.heuristic, req.weight)

    # Run
    result = planner.plan(start, goal, env)

    response = result.to_dict()
    if req.include_expansion_log:
        response["expansion_log"] = result.expansion_log_dicts()

    return response


@router.post("/plan/compare")
async def compare_algorithms(req: CompareRequest):
    """
    Run multiple algorithms on the same problem and return comparative results.
    Used by the side-by-side algorithm race visualization.
    """
    grid = np.array(req.environment["grid"], dtype=float)
    config = EnvironmentConfig(
        connectivity=req.environment.get("connectivity", 8),
    )
    env = Environment.from_grid_array(grid, config=config)

    start = tuple(req.start)
    goal = tuple(req.goal)

    results = []

    for algo_config in req.algorithms:
        algorithm = algo_config.get("algorithm", "dijkstra")
        heuristic = algo_config.get("heuristic", "octile")
        weight = algo_config.get("weight", 1.0)

        planner = _create_planner(algorithm, heuristic, weight)

        result = planner.plan(start, goal, env)
        result_dict = result.to_dict()
        result_dict["expansion_log"] = result.expansion_log_dicts()
        results.append(result_dict)

    return {"results": results}


@router.post("/plan/multiagent")
async def run_multi_agent_plan(req: MultiAgentPlanRequest):
    """
    Run Prioritized Planning for multiple agents to find collision-free paths.
    """
    from ..planners.multi_agent import run_prioritized_planning

    grid = np.array(req.environment["grid"], dtype=float)
    config = EnvironmentConfig(
        connectivity=req.environment.get("connectivity", 8),
    )
    env = Environment.from_grid_array(grid, config=config)

    starts = [tuple(s) for s in req.starts]
    goals = [tuple(g) for g in req.goals]

    if len(starts) != len(goals):
        raise HTTPException(400, "Mismatch between number of starts and goals")

    # Run Prioritized Planner
    agent_results = run_prioritized_planning(starts, goals, env)

    return {"results": agent_results}



# ---------------------------------------------------------------------------
# Pre-built scenarios
# ---------------------------------------------------------------------------

@router.get("/scenarios/prebuilt")
async def get_prebuilt_scenarios():
    """
    Return a list of pre-built scenarios for quick start.
    Students can load these instantly without uploading maps.
    """
    return {
        "scenarios": [
            {
                "id": "open_grid",
                "name": "Open Grid (30×30)",
                "description": "Simple open grid with scattered obstacles. Great for comparing Dijkstra vs A*.",
                "type": "random",
                "rows": 30,
                "cols": 30,
                "obstacle_density": 0.2,
                "seed": 42,
            },
            {
                "id": "dense_maze",
                "name": "Dense Maze (31×31)",
                "description": "Recursive backtracker maze. Watch how A* navigates corridors.",
                "type": "maze",
                "rows": 31,
                "cols": 31,
                "seed": 42,
            },
            {
                "id": "terrain_map",
                "name": "Terrain Cost Map (50×50)",
                "description": "Varying terrain costs. See how Dijkstra finds the cheapest route, not just the shortest.",
                "type": "terrain",
                "rows": 50,
                "cols": 50,
                "seed": 42,
            },
            {
                "id": "narrow_corridor",
                "name": "Narrow Corridor (40×40)",
                "description": "Long corridors with tight passages. D* Lite shines when obstacles appear.",
                "type": "random",
                "rows": 40,
                "cols": 40,
                "obstacle_density": 0.35,
                "seed": 123,
            },
            {
                "id": "large_sparse",
                "name": "Large Sparse (80×80)",
                "description": "Large grid with few obstacles. Shows A*'s heuristic advantage clearly.",
                "type": "random",
                "rows": 80,
                "cols": 80,
                "obstacle_density": 0.1,
                "seed": 7,
            },
        ]
    }

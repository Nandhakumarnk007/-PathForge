"""
PathForge — FastAPI Application
=================================
Main application entry point. Sets up CORS, WebSocket manager,
and includes all API routers.
"""

from __future__ import annotations

import json
from contextlib import asynccontextmanager
from typing import Dict, List

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from .api.planning import router as planning_router
from .api.benchmarks import router as benchmark_router


# ---------------------------------------------------------------------------
# WebSocket Connection Manager
# ---------------------------------------------------------------------------

class ConnectionManager:
    """Manages active WebSocket connections for real-time updates."""

    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def broadcast(self, message: dict):
        disconnected = []
        for connection in self.active_connections:
            try:
                await connection.send_json(message)
            except Exception:
                disconnected.append(connection)
        for conn in disconnected:
            self.disconnect(conn)


manager = ConnectionManager()


# ---------------------------------------------------------------------------
# App lifecycle
# ---------------------------------------------------------------------------

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application startup and shutdown."""
    print("🚀 PathForge backend starting...")
    print("📊 Planning engine ready — 6 algorithms loaded")
    yield
    print("👋 PathForge shutting down")


# ---------------------------------------------------------------------------
# FastAPI app
# ---------------------------------------------------------------------------

app = FastAPI(
    title="PathForge",
    description=(
        "Motion Planning Research & Deployment Platform. "
        "Combines classical graph-search algorithms with ML enhancements."
    ),
    version="2.0.0",
    lifespan=lifespan,
)

# CORS: allow frontend dev server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, restrict to frontend URL
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(planning_router, prefix="/api", tags=["Planning"])
app.include_router(benchmark_router, prefix="/api", tags=["Benchmarks"])


# ---------------------------------------------------------------------------
# Health check
# ---------------------------------------------------------------------------

@app.get("/health")
async def health():
    return {"status": "ok", "service": "PathForge"}


# ---------------------------------------------------------------------------
# WebSocket endpoint for real-time planning visualization
# ---------------------------------------------------------------------------

@app.websocket("/ws/plan")
async def websocket_plan(websocket: WebSocket):
    """
    WebSocket endpoint for streaming algorithm expansion steps in real-time.

    Protocol:
    1. Client sends: {"action": "plan", "algorithm": "dijkstra", "start": [r,c], "goal": [r,c], "environment": {...}}
    2. Server streams: {"type": "step", "data": <StepRecord>} for each expansion step
    3. Server sends: {"type": "result", "data": <PathResult>} when planning completes
    """
    from .planners import DijkstraPlanner, AStarPlanner, DStarLitePlanner
    from .planners.astar import HeuristicType
    from .graph.environment import Environment
    import numpy as np
    import asyncio

    await manager.connect(websocket)

    try:
        while True:
            data = await websocket.receive_json()
            action = data.get("action")

            if action == "plan":
                # Parse environment
                grid = np.array(data["environment"]["grid"], dtype=float)
                from .graph.environment import EnvironmentConfig
                config = EnvironmentConfig(
                    connectivity=data["environment"].get("connectivity", 8)
                )
                env = Environment.from_grid_array(grid, config=config)

                start = tuple(data["start"])
                goal = tuple(data["goal"])
                algorithm = data.get("algorithm", "dijkstra")
                speed = data.get("speed", 50)  # ms per step

                # Select planner
                if algorithm == "astar":
                    heuristic = data.get("heuristic", "octile")
                    weight = data.get("weight", 1.0)
                    planner = AStarPlanner(
                        heuristic_type=HeuristicType(heuristic),
                        weight=weight,
                    )
                elif algorithm == "dstar_lite":
                    planner = DStarLitePlanner()
                else:
                    planner = DijkstraPlanner()

                # Stream steps
                step_gen = planner.plan_step(start, goal, env)
                step_count = 0

                for step in step_gen:
                    await websocket.send_json({
                        "type": "step",
                        "data": {
                            "step": step.step_number,
                            "node": step.node_dequeued,
                            "frontier": step.frontier_state[:20],
                            "visited": step.visited_set,
                            "path": step.current_path,
                            "event": step.event_type,
                        },
                    })
                    step_count += 1

                    # Control animation speed
                    delay = max(1, speed) / 1000.0
                    await asyncio.sleep(delay)

                # Send final result
                result = planner.plan(start, goal, env)
                await websocket.send_json({
                    "type": "result",
                    "data": result.to_dict(),
                })

            elif action == "step":
                # Single step mode — handled by step-through debugger
                await websocket.send_json({
                    "type": "ack",
                    "message": "Step mode acknowledged",
                })

    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception as e:
        try:
            await websocket.send_json({"type": "error", "message": str(e)})
        except Exception:
            pass
        manager.disconnect(websocket)

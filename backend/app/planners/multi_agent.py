"""
PathForge — Multi-Agent Prioritized Planning
==============================================
Implements Time-Space A* for multi-agent cooperative pathfinding.
Higher priority agents plan first, creating dynamic obstacles (time-space reservations)
for lower priority agents.
"""

import heapq
from typing import Any, Dict, List, Set, Tuple
from ..graph.environment import Environment


def get_heuristic(pos: Tuple[int, int], goal: Tuple[int, int]) -> float:
    """Octile distance heuristic."""
    dx = abs(pos[0] - goal[0])
    dy = abs(pos[1] - goal[1])
    return max(dx, dy) + 0.414 * min(dx, dy)


class TimeSpaceAStar:
    """
    A* algorithm that searches through (row, col, time) space to avoid
    dynamic obstacles reserved by other agents.
    """

    def plan(
        self,
        start: Tuple[int, int],
        goal: Tuple[int, int],
        env: Environment,
        reservations: Set[Tuple[int, int, int]],
        max_time: int = 200,
    ) -> Tuple[List[Tuple[int, int]], int]:
        """
        Plans a path in time-space.
        Returns (path, nodes_explored).
        If no path found, returns ([], nodes_explored).
        """
        # State: (g_score + h_score, g_score, row, col, time)
        start_state = (0, start[0], start[1], 0)
        open_set = []
        heapq.heappush(open_set, (get_heuristic(start, goal), start_state))

        came_from = {}
        g_scores = { (start[0], start[1], 0): 0.0 }
        nodes_explored = 0

        while open_set:
            _, state = heapq.heappop(open_set)
            g, r, c, t = state
            nodes_explored += 1

            # Check if goal reached AND we can stay there forever without collision
            if (r, c) == goal:
                # To be safe, just assume once at goal we stay there.
                # In real CBS, we'd check if any future reservation hits the goal.
                # For our strict prioritized planning, we will reserve the goal forever.
                return self._reconstruct_path(came_from, state), nodes_explored

            if t >= max_time:
                continue

            # Generate neighbors (including wait action)
            neighbors_with_cost = []
            
            # Wait action (cost is 1.0)
            neighbors_with_cost.append((r, c, 1.0))
            
            # Move actions
            for (nr, nc), step_cost in env.neighbors(r, c):
                neighbors_with_cost.append((nr, nc, step_cost))

            for nr, nc, move_cost in neighbors_with_cost:
                nt = t + 1
                
                # Check vertex collision
                if (nr, nc, nt) in reservations:
                    continue
                
                # Check edge collision (swapping positions)
                if (nr, nc) != (r, c):
                    if (nr, nc, t) in reservations and (r, c, nt) in reservations:
                        continue
                
                tentative_g = g + move_cost
                next_state = (tentative_g, nr, nc, nt)
                state_key = (nr, nc, nt)

                if tentative_g < g_scores.get(state_key, float('inf')):
                    came_from[next_state] = state
                    g_scores[state_key] = tentative_g
                    f_score = tentative_g + get_heuristic((nr, nc), goal)
                    heapq.heappush(open_set, (f_score, next_state))

        return [], nodes_explored

    def _reconstruct_path(self, came_from: dict, current: Tuple[float, int, int, int]) -> List[Tuple[int, int]]:
        path = [(current[1], current[2])]
        while current in came_from:
            current = came_from[current]
            path.append((current[1], current[2]))
        return path[::-1]


def run_prioritized_planning(
    starts: List[Tuple[int, int]],
    goals: List[Tuple[int, int]],
    env: Environment
) -> List[Dict[str, Any]]:
    """
    Run multi-agent pathfinding sequentially.
    Higher priority agents (lower index) plan first.
    """
    reservations: Set[Tuple[int, int, int]] = set()
    results = []
    planner = TimeSpaceAStar()

    for i, (start, goal) in enumerate(zip(starts, goals)):
        path, nodes_ex = planner.plan(start, goal, env, reservations)
        
        if path:
            # Add path to reservations
            for t, (r, c) in enumerate(path):
                reservations.add((r, c, t))
            
            # Agent stays at the goal forever
            # Reserve it for a long horizon
            final_time = len(path) - 1
            final_pos = path[-1]
            for t in range(final_time + 1, final_time + 100):
                reservations.add((final_pos[0], final_pos[1], t))
                
            cost = 0.0
            for k in range(1, len(path)):
                dr = abs(path[k][0] - path[k-1][0])
                dc = abs(path[k][1] - path[k-1][1])
                if dr + dc == 0:
                    cost += 1.0 # wait cost
                else:
                    cost += 1.414 if dr == 1 and dc == 1 else 1.0

            results.append({
                "agent_id": i,
                "path": path,
                "cost": cost,
                "nodes_explored": nodes_ex,
                "success": True
            })
        else:
            results.append({
                "agent_id": i,
                "path": [],
                "cost": 0.0,
                "nodes_explored": nodes_ex,
                "success": False
            })

    return results

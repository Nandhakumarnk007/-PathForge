"""
PathForge — Environment Model
==============================
Represents the planning environment: occupancy grid, terrain costs,
obstacle mask, forbidden zones, and required waypoints.

The Environment is the input to every planner — it provides:
  - is_free(r, c)       → whether a cell is traversable
  - cost(r, c)          → terrain traversal cost for a cell
  - neighbors(r, c)     → list of (neighbor, edge_cost) pairs
  - is_forbidden(r, c)  → whether a cell is in a forbidden zone
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import IntEnum
from typing import Dict, List, Optional, Set, Tuple

import numpy as np


class TerrainType(IntEnum):
    """
    Predefined terrain types with associated traversal costs.
    Robotics students: these costs model how difficult it is for a robot
    to traverse different surfaces. Higher cost = slower / more energy.
    """
    FREE = 1        # Paved road, smooth floor
    GRASS = 2       # Grass, light vegetation
    SAND = 3        # Sand, loose gravel
    MUD = 4         # Mud, soft ground
    WETLAND = 5     # Swampy, waterlogged terrain
    ROUGH = 7       # Rocky, uneven terrain
    OBSTACLE = -1   # Impassable obstacle


# Default cost map: grayscale value ranges → terrain types
GRAYSCALE_TO_TERRAIN = {
    (240, 255): TerrainType.FREE,      # White = free space
    (180, 239): TerrainType.GRASS,     # Light gray = grass
    (120, 179): TerrainType.SAND,      # Medium gray = sand
    (60, 119):  TerrainType.MUD,       # Dark gray = mud
    (20, 59):   TerrainType.WETLAND,   # Very dark = wetland
    (0, 19):    TerrainType.OBSTACLE,  # Black = obstacle
}


@dataclass
class EnvironmentConfig:
    """Configuration for environment construction."""
    connectivity: int = 8          # 4-connected or 8-connected grid
    resolution: float = 1.0        # pixels per meter
    diagonal_cost_factor: float = 1.4142  # √2 for diagonal moves
    allow_diagonal_squeeze: bool = False   # allow diagonal between two obstacles?


@dataclass
class Environment:
    """
    The planning environment.

    Attributes
    ----------
    grid : np.ndarray
        2D array of terrain costs. -1 = obstacle, >0 = traversal cost.
    rows, cols : int
        Grid dimensions.
    config : EnvironmentConfig
        Connectivity, resolution, and movement settings.
    forbidden_zones : set
        Set of (row, col) cells that must not be traversed.
    required_waypoints : list
        Ordered list of (row, col) that the path must visit.
    start, goal : tuple
        Default start and goal positions.
    name : str
        Human-readable environment name.
    """
    grid: np.ndarray
    rows: int = 0
    cols: int = 0
    config: EnvironmentConfig = field(default_factory=EnvironmentConfig)
    forbidden_zones: Set[Tuple[int, int]] = field(default_factory=set)
    required_waypoints: List[Tuple[int, int]] = field(default_factory=list)
    start: Optional[Tuple[int, int]] = None
    goal: Optional[Tuple[int, int]] = None
    name: str = "Untitled Environment"
    terrain_labels: Dict[Tuple[int, int], str] = field(default_factory=dict)

    def __post_init__(self):
        if self.rows == 0:
            self.rows = self.grid.shape[0]
        if self.cols == 0:
            self.cols = self.grid.shape[1]

    # ----- Core queries -----

    def is_valid(self, r: int, c: int) -> bool:
        """Check if (r, c) is within grid bounds."""
        return 0 <= r < self.rows and 0 <= c < self.cols

    def is_free(self, r: int, c: int) -> bool:
        """Check if (r, c) is traversable (not an obstacle, not forbidden)."""
        if not self.is_valid(r, c):
            return False
        if self.grid[r, c] < 0:
            return False
        if (r, c) in self.forbidden_zones:
            return False
        return True

    def cost(self, r: int, c: int) -> float:
        """Get the traversal cost of cell (r, c)."""
        if not self.is_free(r, c):
            return float("inf")
        return float(self.grid[r, c])

    def edge_cost(self, r1: int, c1: int, r2: int, c2: int) -> float:
        """
        Compute the edge cost from (r1,c1) to (r2,c2).
        For diagonal moves, the cost is multiplied by √2.
        Edge cost = average of the two cell costs × distance factor.
        """
        if not self.is_free(r2, c2):
            return float("inf")

        cell_cost = (self.cost(r1, c1) + self.cost(r2, c2)) / 2.0

        # Diagonal move?
        if abs(r2 - r1) + abs(c2 - c1) == 2:
            return cell_cost * self.config.diagonal_cost_factor
        return cell_cost

    def neighbors(self, r: int, c: int) -> List[Tuple[Tuple[int, int], float]]:
        """
        Get all traversable neighbors of (r, c) with edge costs.

        Returns list of ((nr, nc), edge_cost) tuples.

        For 4-connected grids: up, down, left, right.
        For 8-connected grids: also diagonals.
        """
        result = []

        # 4-connected directions
        directions_4 = [(-1, 0), (1, 0), (0, -1), (0, 1)]

        # 8-connected adds diagonals
        directions_8 = [(-1, -1), (-1, 1), (1, -1), (1, 1)]

        for dr, dc in directions_4:
            nr, nc = r + dr, c + dc
            if self.is_free(nr, nc):
                result.append(((nr, nc), self.edge_cost(r, c, nr, nc)))

        if self.config.connectivity == 8:
            for dr, dc in directions_8:
                nr, nc = r + dr, c + dc
                if not self.is_free(nr, nc):
                    continue

                # Prevent diagonal squeeze through two adjacent obstacles
                if not self.config.allow_diagonal_squeeze:
                    if not self.is_free(r + dr, c) or not self.is_free(r, c + dc):
                        continue

                result.append(((nr, nc), self.edge_cost(r, c, nr, nc)))

        return result

    # ----- Factory methods -----

    @classmethod
    def from_grid_array(
        cls,
        grid: np.ndarray,
        config: Optional[EnvironmentConfig] = None,
        name: str = "Grid Environment",
    ) -> "Environment":
        """Create an Environment from a 2D numpy array of costs."""
        if config is None:
            config = EnvironmentConfig()
        return cls(grid=grid.astype(float), config=config, name=name)

    @classmethod
    def from_binary_grid(
        cls,
        rows: int,
        cols: int,
        obstacles: List[Tuple[int, int]],
        config: Optional[EnvironmentConfig] = None,
        name: str = "Binary Grid",
    ) -> "Environment":
        """Create a simple free/obstacle grid. Free cells have cost 1."""
        grid = np.ones((rows, cols), dtype=float)
        for r, c in obstacles:
            if 0 <= r < rows and 0 <= c < cols:
                grid[r, c] = -1  # obstacle
        if config is None:
            config = EnvironmentConfig()
        return cls(grid=grid, config=config, name=name)

    @classmethod
    def generate_random(
        cls,
        rows: int = 30,
        cols: int = 30,
        obstacle_density: float = 0.25,
        seed: Optional[int] = None,
        config: Optional[EnvironmentConfig] = None,
        name: str = "Random Grid",
    ) -> "Environment":
        """
        Generate a random environment with configurable obstacle density.
        Useful for quick testing and benchmarking.
        """
        rng = np.random.RandomState(seed)
        grid = np.ones((rows, cols), dtype=float)
        obstacle_mask = rng.random((rows, cols)) < obstacle_density
        grid[obstacle_mask] = -1
        # Ensure corners are free (for default start/goal)
        grid[0, 0] = 1
        grid[rows - 1, cols - 1] = 1
        if config is None:
            config = EnvironmentConfig()
        env = cls(grid=grid, config=config, name=name)
        env.start = (0, 0)
        env.goal = (rows - 1, cols - 1)
        return env

    @classmethod
    def generate_maze(
        cls,
        rows: int = 31,
        cols: int = 31,
        seed: Optional[int] = None,
        config: Optional[EnvironmentConfig] = None,
    ) -> "Environment":
        """
        Generate a maze using the recursive backtracker algorithm.
        Rows and cols should be odd for proper maze structure.
        """
        if rows % 2 == 0:
            rows += 1
        if cols % 2 == 0:
            cols += 1

        rng = np.random.RandomState(seed)
        grid = np.full((rows, cols), -1.0)  # all walls

        def carve(r, c):
            grid[r, c] = 1.0
            directions = [(0, 2), (0, -2), (2, 0), (-2, 0)]
            rng.shuffle(directions)
            for dr, dc in directions:
                nr, nc = r + dr, c + dc
                if 0 <= nr < rows and 0 <= nc < cols and grid[nr, nc] == -1:
                    grid[r + dr // 2, c + dc // 2] = 1.0
                    carve(nr, nc)

        carve(1, 1)

        if config is None:
            config = EnvironmentConfig(connectivity=4)
        env = cls(grid=grid, config=config, name="Generated Maze")
        env.start = (1, 1)
        env.goal = (rows - 2, cols - 2)
        return env

    @classmethod
    def generate_terrain(
        cls,
        rows: int = 50,
        cols: int = 50,
        seed: Optional[int] = None,
        config: Optional[EnvironmentConfig] = None,
    ) -> "Environment":
        """
        Generate a terrain map with varying costs using simple noise.
        No impassable obstacles — just varying traversal difficulty.
        """
        rng = np.random.RandomState(seed)
        # Simple layered noise for terrain variation
        base = np.ones((rows, cols), dtype=float)
        for scale in [4, 8, 16]:
            noise = rng.random((rows // scale + 2, cols // scale + 2))
            # Upsample with bilinear-like interpolation
            from scipy.ndimage import zoom
            upsampled = zoom(noise, (rows / (rows // scale + 2), cols / (cols // scale + 2)))
            upsampled = upsampled[:rows, :cols]
            base += upsampled * scale

        # Normalize to terrain cost range [1, 7]
        base = 1 + 6 * (base - base.min()) / (base.max() - base.min() + 1e-8)

        if config is None:
            config = EnvironmentConfig()
        env = cls(grid=base, config=config, name="Terrain Map")
        env.start = (0, 0)
        env.goal = (rows - 1, cols - 1)
        return env

    def to_dict(self) -> dict:
        """Serialize environment for API response."""
        return {
            "grid": self.grid.tolist(),
            "rows": self.rows,
            "cols": self.cols,
            "config": {
                "connectivity": self.config.connectivity,
                "resolution": self.config.resolution,
                "diagonal_cost_factor": self.config.diagonal_cost_factor,
            },
            "start": self.start,
            "goal": self.goal,
            "name": self.name,
            "forbidden_zones": list(self.forbidden_zones),
            "required_waypoints": self.required_waypoints,
        }

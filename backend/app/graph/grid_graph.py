"""
PathForge — Grid Graph Builder
===============================
Converts occupancy grid images (PNG/BMP) into Environment objects.
Handles grayscale-to-cost mapping and resolution configuration.
"""

from __future__ import annotations

from typing import Optional, Tuple

import numpy as np
from PIL import Image

from .environment import (
    Environment,
    EnvironmentConfig,
    GRAYSCALE_TO_TERRAIN,
    TerrainType,
)


class GridGraphBuilder:
    """
    Builds an Environment from image files or numpy arrays.

    Usage:
        builder = GridGraphBuilder(connectivity=8, resolution=1.0)
        env = builder.from_image("map.png")
        env = builder.from_numpy(grid_array)
    """

    def __init__(
        self,
        connectivity: int = 8,
        resolution: float = 1.0,
        diagonal_cost_factor: float = 1.4142,
    ):
        self.config = EnvironmentConfig(
            connectivity=connectivity,
            resolution=resolution,
            diagonal_cost_factor=diagonal_cost_factor,
        )

    def from_image(
        self,
        image_path: str,
        target_size: Optional[Tuple[int, int]] = None,
        name: str = "Image Map",
    ) -> Environment:
        """
        Convert a grayscale image to an Environment.

        Black pixels (0-19)   → obstacles (cost = -1)
        White pixels (240-255) → free space (cost = 1)
        Gray values in between → terrain costs (see GRAYSCALE_TO_TERRAIN)

        Parameters
        ----------
        image_path  : path to PNG/BMP/JPG image
        target_size : optional (rows, cols) to resize the image
        name        : environment name
        """
        img = Image.open(image_path).convert("L")  # grayscale

        if target_size is not None:
            img = img.resize((target_size[1], target_size[0]), Image.NEAREST)

        pixels = np.array(img, dtype=np.uint8)

        # Map grayscale to terrain costs
        grid = np.ones(pixels.shape, dtype=float)
        for (low, high), terrain in GRAYSCALE_TO_TERRAIN.items():
            mask = (pixels >= low) & (pixels <= high)
            if terrain == TerrainType.OBSTACLE:
                grid[mask] = -1
            else:
                grid[mask] = float(terrain)

        return Environment.from_grid_array(grid, config=self.config, name=name)

    def from_image_bytes(
        self,
        image_bytes: bytes,
        target_size: Optional[Tuple[int, int]] = None,
        name: str = "Uploaded Map",
    ) -> Environment:
        """Convert raw image bytes to an Environment (for API upload)."""
        import io
        img = Image.open(io.BytesIO(image_bytes)).convert("L")

        if target_size is not None:
            img = img.resize((target_size[1], target_size[0]), Image.NEAREST)

        pixels = np.array(img, dtype=np.uint8)
        grid = np.ones(pixels.shape, dtype=float)
        for (low, high), terrain in GRAYSCALE_TO_TERRAIN.items():
            mask = (pixels >= low) & (pixels <= high)
            if terrain == TerrainType.OBSTACLE:
                grid[mask] = -1
            else:
                grid[mask] = float(terrain)

        return Environment.from_grid_array(grid, config=self.config, name=name)

    def from_numpy(
        self,
        grid: np.ndarray,
        name: str = "NumPy Grid",
    ) -> Environment:
        """
        Create an Environment directly from a numpy array.
        Values: -1 = obstacle, >0 = terrain cost.
        """
        return Environment.from_grid_array(grid, config=self.config, name=name)

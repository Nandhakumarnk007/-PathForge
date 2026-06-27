/* PathForge — Grid Canvas (Konva.js)
   ====================================
   The main visualization canvas rendering the occupancy grid,
   algorithm expansion, and planned paths using a Konva scene graph.
   
   Each cell is a Konva.Rect that can be individually updated
   without redrawing the entire canvas — essential for the
   step-by-step debugger.
*/

import React, { useRef, useMemo, useCallback } from 'react';
import { Stage, Layer, Rect, Line, Circle, Group, Text } from 'react-konva';
import type { EnvironmentData, ToolMode } from '../types';

interface GridCanvasProps {
  environment: EnvironmentData | null;
  visitedNodes: Set<string>;
  frontierNodes: Set<string>;
  currentNode: [number, number] | null;
  path: [number, number][];
  start: [number, number] | null;
  goal: [number, number] | null;
  toolMode: ToolMode;
  onCellClick: (row: number, col: number) => void;
  onCellDrag: (row: number, col: number) => void;
  width: number;
  height: number;
  comparisonPaths?: { path: [number, number][]; color: string; visited: Set<string> }[];
}

// Color functions
function getCellColor(value: number): string {
  if (value < 0) return '#1e293b';
  if (value <= 1) return '#334155';
  if (value <= 2) return '#3d5a3e';
  if (value <= 3) return '#5c4a2a';
  if (value <= 4) return '#4a3520';
  if (value <= 5) return '#2a3f4a';
  return '#3d2020';
}

const GridCanvas: React.FC<GridCanvasProps> = ({
  environment,
  visitedNodes,
  frontierNodes,
  currentNode,
  path,
  start,
  goal,
  toolMode,
  onCellClick,
  onCellDrag,
  width,
  height,
  comparisonPaths,
}) => {
  const stageRef = useRef<any>(null);
  const isDragging = useRef(false);

  // Safely extract grid data (hooks must run unconditionally)
  const grid = environment?.grid ?? [];
  const rows = environment?.rows ?? 0;
  const cols = environment?.cols ?? 0;

  // Calculate cell size
  const cellSize = useMemo(() => {
    if (rows === 0 || cols === 0) return 20;
    const padding = 20;
    const availableWidth = width - padding * 2;
    const availableHeight = height - padding * 2;
    return Math.max(3, Math.min(
      Math.floor(availableWidth / cols),
      Math.floor(availableHeight / rows),
      40
    ));
  }, [rows, cols, width, height]);

  const gridWidth = cols * cellSize;
  const gridHeight = rows * cellSize;
  const offsetX = (width - gridWidth) / 2;
  const offsetY = (height - gridHeight) / 2;

  const handleCellInteraction = useCallback((row: number, col: number) => {
    if (isDragging.current && (toolMode === 'obstacle' || toolMode === 'erase')) {
      onCellDrag(row, col);
    } else {
      onCellClick(row, col);
    }
  }, [toolMode, onCellClick, onCellDrag]);

  // Build grid cells
  const cells = useMemo(() => {
    if (rows === 0 || cols === 0) return [];
    const rects: JSX.Element[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const value = grid[r]?.[c] ?? 1;
        let fill = getCellColor(value);
        const key = `${r},${c}`;

        if (visitedNodes.has(key)) {
          fill = 'rgba(99, 102, 241, 0.35)';
        }
        if (frontierNodes.has(key)) {
          fill = 'rgba(6, 214, 160, 0.45)';
        }

        rects.push(
          <Rect
            key={key}
            x={c * cellSize}
            y={r * cellSize}
            width={cellSize}
            height={cellSize}
            fill={fill}
            stroke="rgba(148, 163, 184, 0.08)"
            strokeWidth={cellSize > 8 ? 0.5 : 0}
            onMouseDown={() => {
              isDragging.current = true;
              handleCellInteraction(r, c);
            }}
            onMouseEnter={() => {
              if (isDragging.current) handleCellInteraction(r, c);
            }}
            onMouseUp={() => { isDragging.current = false; }}
          />
        );
      }
    }
    return rects;
  }, [grid, rows, cols, cellSize, visitedNodes, frontierNodes, handleCellInteraction]);

  // Path line
  const pathPoints = useMemo(() => {
    if (path.length < 2) return null;
    return path.flatMap(([r, c]) => [
      c * cellSize + cellSize / 2,
      r * cellSize + cellSize / 2,
    ]);
  }, [path, cellSize]);

  // Comparison paths
  const compPathLines = useMemo(() => {
    if (!comparisonPaths) return null;
    return comparisonPaths.map((cp, i) => {
      if (cp.path.length < 2) return null;
      const points = cp.path.flatMap(([r, c]) => [
        c * cellSize + cellSize / 2,
        r * cellSize + cellSize / 2,
      ]);
      return (
        <Line
          key={`comp-${i}`}
          points={points}
          stroke={cp.color}
          strokeWidth={Math.max(2, cellSize * 0.25)}
          lineCap="round"
          lineJoin="round"
          opacity={0.8}
        />
      );
    });
  }, [comparisonPaths, cellSize]);

  // --- Early return AFTER all hooks ---
  if (!environment) {
    return (
      <div className="empty-state">
        <div className="empty-state-icon">🗺️</div>
        <div className="empty-state-title">No Environment Loaded</div>
        <div className="empty-state-desc">
          Generate a random grid, load a maze, or upload a map image to begin.
        </div>
      </div>
    );
  }

  return (
    <Stage
      ref={stageRef}
      width={width}
      height={height}
      onMouseUp={() => { isDragging.current = false; }}
      onMouseLeave={() => { isDragging.current = false; }}
    >
      <Layer x={offsetX} y={offsetY}>
        {cells}

        {compPathLines}

        {pathPoints && (
          <Line
            points={pathPoints}
            stroke="#f59e0b"
            strokeWidth={Math.max(3, cellSize * 0.35)}
            lineCap="round"
            lineJoin="round"
            shadowColor="#f59e0b"
            shadowBlur={8}
            shadowOpacity={0.5}
          />
        )}

        {currentNode && (
          <Rect
            x={currentNode[1] * cellSize}
            y={currentNode[0] * cellSize}
            width={cellSize}
            height={cellSize}
            fill="rgba(251, 191, 36, 0.6)"
            stroke="#fbbf24"
            strokeWidth={2}
            shadowColor="#fbbf24"
            shadowBlur={12}
            shadowOpacity={0.8}
          />
        )}

        {start && (
          <Group x={start[1] * cellSize + cellSize / 2} y={start[0] * cellSize + cellSize / 2}>
            <Circle
              radius={Math.max(4, cellSize * 0.35)}
              fill="#06d6a0"
              stroke="#064e3b"
              strokeWidth={2}
              shadowColor="#06d6a0"
              shadowBlur={10}
              shadowOpacity={0.7}
            />
            {cellSize >= 16 && (
              <Text
                text="S"
                x={-4}
                y={-5}
                fontSize={Math.min(12, cellSize * 0.5)}
                fill="white"
                fontStyle="bold"
              />
            )}
          </Group>
        )}

        {goal && (
          <Group x={goal[1] * cellSize + cellSize / 2} y={goal[0] * cellSize + cellSize / 2}>
            <Circle
              radius={Math.max(4, cellSize * 0.35)}
              fill="#f72585"
              stroke="#831843"
              strokeWidth={2}
              shadowColor="#f72585"
              shadowBlur={10}
              shadowOpacity={0.7}
            />
            {cellSize >= 16 && (
              <Text
                text="G"
                x={-4}
                y={-5}
                fontSize={Math.min(12, cellSize * 0.5)}
                fill="white"
                fontStyle="bold"
              />
            )}
          </Group>
        )}
      </Layer>
    </Stage>
  );
};

export default GridCanvas;

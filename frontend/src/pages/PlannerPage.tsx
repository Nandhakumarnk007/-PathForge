/* PathForge — Planner Page
   ==========================
   Main page composing GridCanvas + AlgorithmControls + StepDebugger.
   Manages all planning state and coordinates between components.
*/

import React, { useState, useCallback, useRef, useEffect } from 'react';
import GridCanvas from '../components/GridCanvas';
import AlgorithmControls from '../components/AlgorithmControls';
import StepDebugger from '../components/StepDebugger';
import { generateEnvironment, runPlan, uploadMap } from '../services/api';
import type {
  EnvironmentData, StepData, PathResultData,
  AlgorithmId, HeuristicId, ToolMode,
} from '../types';

const PlannerPage: React.FC = () => {
  // Environment state
  const [environment, setEnvironment] = useState<EnvironmentData | null>(null);
  const [start, setStart] = useState<[number, number] | null>(null);
  const [goal, setGoal] = useState<[number, number] | null>(null);

  // Algorithm config
  const [algorithm, setAlgorithm] = useState<AlgorithmId>('dijkstra');
  const [heuristic, setHeuristic] = useState<HeuristicId>('octile');
  const [weight, setWeight] = useState(1.0);

  // Environment config
  const [envType, setEnvType] = useState('random');
  const [gridRows, setGridRows] = useState(30);
  const [gridCols, setGridCols] = useState(30);
  const [obstacleDensity, setObstacleDensity] = useState(0.25);
  const [connectivity, setConnectivity] = useState(8);

  // Tool & animation
  const [toolMode, setToolMode] = useState<ToolMode>('start');
  const [speed, setSpeed] = useState(30);
  const [isRunning, setIsRunning] = useState(false);

  // Visualization state
  const [visitedNodes, setVisitedNodes] = useState<Set<string>>(new Set());
  const [frontierNodes, setFrontierNodes] = useState<Set<string>>(new Set());
  const [currentNode, setCurrentNode] = useState<[number, number] | null>(null);
  const [path, setPath] = useState<[number, number][]>([]);
  const [currentStep, setCurrentStep] = useState<StepData | null>(null);
  const [result, setResult] = useState<PathResultData | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [totalSteps, setTotalSteps] = useState(0);

  // Container dimensions
  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 800, height: 600 });
  const animationRef = useRef<number | null>(null);
  const stepsRef = useRef<StepData[]>([]);

  // Measure canvas container
  useEffect(() => {
    const updateSize = () => {
      if (canvasContainerRef.current) {
        const rect = canvasContainerRef.current.getBoundingClientRect();
        setCanvasSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  // Generate environment
  const handleGenerate = useCallback(async () => {
    try {
      const data = await generateEnvironment({
        type: envType,
        rows: gridRows,
        cols: gridCols,
        connectivity,
        obstacle_density: obstacleDensity,
        seed: Math.floor(Math.random() * 100000),
      });
      setEnvironment(data);
      setStart(data.start || null);
      setGoal(data.goal || null);
      resetVisualization();
    } catch (err) {
      console.error('Failed to generate environment:', err);
    }
  }, [envType, gridRows, gridCols, connectivity, obstacleDensity]);

  // Upload map
  const handleUpload = useCallback(async (file: File) => {
    try {
      const data = await uploadMap(file, connectivity, Math.max(gridRows, gridCols));
      setEnvironment(data);
      setStart(null);
      setGoal(null);
      resetVisualization();
    } catch (err) {
      console.error('Failed to upload map:', err);
    }
  }, [connectivity, gridRows, gridCols]);

  // Reset visualization state
  const resetVisualization = useCallback(() => {
    setVisitedNodes(new Set());
    setFrontierNodes(new Set());
    setCurrentNode(null);
    setPath([]);
    setCurrentStep(null);
    setResult(null);
    setStepIndex(0);
    setTotalSteps(0);
    stepsRef.current = [];
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
    setIsRunning(false);
  }, []);

  // Cell click handler
  const handleCellClick = useCallback((row: number, col: number) => {
    if (!environment) return;
    const grid = [...environment.grid.map(r => [...r])];

    switch (toolMode) {
      case 'start':
        if (environment.grid[row][col] >= 0) {
          setStart([row, col]);
        }
        break;
      case 'goal':
        if (environment.grid[row][col] >= 0) {
          setGoal([row, col]);
        }
        break;
      case 'obstacle':
        grid[row][col] = -1;
        setEnvironment({ ...environment, grid });
        break;
      case 'erase':
        grid[row][col] = 1;
        setEnvironment({ ...environment, grid });
        break;
    }
  }, [environment, toolMode]);

  // Cell drag handler (for painting obstacles)
  const handleCellDrag = useCallback((row: number, col: number) => {
    if (!environment) return;
    const grid = [...environment.grid.map(r => [...r])];
    if (toolMode === 'obstacle') grid[row][col] = -1;
    else if (toolMode === 'erase') grid[row][col] = 1;
    setEnvironment({ ...environment, grid });
  }, [environment, toolMode]);

  // Animate expansion steps
  const animateSteps = useCallback((steps: StepData[], stepDelay: number) => {
    let idx = 0;
    const visited = new Set<string>();
    const frontier = new Set<string>();

    const animate = () => {
      if (idx >= steps.length) {
        setIsRunning(false);
        return;
      }

      const step = steps[idx];

      // Update visited set
      visited.add(`${step.node[0]},${step.node[1]}`);
      setVisitedNodes(new Set(visited));

      // Update frontier
      frontier.clear();
      step.frontier.forEach(([_, node]) => {
        const key = `${node[0]},${node[1]}`;
        if (!visited.has(key)) frontier.add(key);
      });
      setFrontierNodes(new Set(frontier));

      // Update current node
      setCurrentNode(step.node);
      setCurrentStep(step);
      setStepIndex(idx);

      // Update path preview
      if (step.path.length > 0) {
        setPath(step.path);
      }

      idx++;

      // Schedule next step
      setTimeout(() => {
        animationRef.current = requestAnimationFrame(animate);
      }, stepDelay);
    };

    animationRef.current = requestAnimationFrame(animate);
  }, []);

  // Run planning
  const handleRun = useCallback(async () => {
    if (!environment || !start || !goal) return;

    resetVisualization();
    setIsRunning(true);

    try {
      const data = await runPlan({
        algorithm,
        start,
        goal,
        environment: {
          grid: environment.grid,
          connectivity,
        },
        heuristic: algorithm === 'astar' ? heuristic : undefined,
        weight: algorithm === 'astar' ? weight : undefined,
        include_expansion_log: true,
      });

      setResult(data);
      setTotalSteps(data.expansion_log?.length || 0);
      stepsRef.current = data.expansion_log || [];

      // Animate the expansion
      if (data.expansion_log && data.expansion_log.length > 0) {
        animateSteps(data.expansion_log, speed);
      } else {
        setPath(data.path);
        setIsRunning(false);
      }
    } catch (err) {
      console.error('Planning failed:', err);
      setIsRunning(false);
    }
  }, [environment, start, goal, algorithm, heuristic, weight, connectivity, speed, resetVisualization, animateSteps]);

  // Step-through mode
  const handleStep = useCallback(async () => {
    if (!environment || !start || !goal) return;

    // If we don't have steps loaded yet, fetch them
    if (stepsRef.current.length === 0) {
      try {
        const data = await runPlan({
          algorithm,
          start,
          goal,
          environment: {
            grid: environment.grid,
            connectivity,
          },
          heuristic: algorithm === 'astar' ? heuristic : undefined,
          weight: algorithm === 'astar' ? weight : undefined,
          include_expansion_log: true,
        });
        stepsRef.current = data.expansion_log || [];
        setResult(data);
        setTotalSteps(stepsRef.current.length);
        setStepIndex(-1);  // Will be incremented to 0
      } catch (err) {
        console.error('Planning failed:', err);
        return;
      }
    }

    // Advance one step
    const nextIdx = stepIndex + 1;
    if (nextIdx < stepsRef.current.length) {
      const step = stepsRef.current[nextIdx];

      // Update visited
      const newVisited = new Set(visitedNodes);
      newVisited.add(`${step.node[0]},${step.node[1]}`);
      setVisitedNodes(newVisited);

      // Update frontier
      const newFrontier = new Set<string>();
      step.frontier.forEach(([_, node]) => {
        const key = `${node[0]},${node[1]}`;
        if (!newVisited.has(key)) newFrontier.add(key);
      });
      setFrontierNodes(newFrontier);

      setCurrentNode(step.node);
      setCurrentStep(step);
      setStepIndex(nextIdx);
      if (step.path.length > 0) setPath(step.path);
    }
  }, [environment, start, goal, algorithm, heuristic, weight, connectivity, stepIndex, visitedNodes]);

  // Reset
  const handleReset = useCallback(() => {
    resetVisualization();
  }, [resetVisualization]);

  return (
    <div className="main-body">
      {/* Canvas */}
      <div className="canvas-container" ref={canvasContainerRef}>
        {/* Info badges */}
        <div className="canvas-overlay-info">
          {environment && (
            <span className="badge badge-primary">{environment.rows}×{environment.cols}</span>
          )}
          {start && (
            <span className="badge badge-success">Start: ({start[0]}, {start[1]})</span>
          )}
          {goal && (
            <span className="badge badge-danger">Goal: ({goal[0]}, {goal[1]})</span>
          )}
        </div>

        <GridCanvas
          environment={environment}
          visitedNodes={visitedNodes}
          frontierNodes={frontierNodes}
          currentNode={currentNode}
          path={path}
          start={start}
          goal={goal}
          toolMode={toolMode}
          onCellClick={handleCellClick}
          onCellDrag={handleCellDrag}
          width={canvasSize.width}
          height={canvasSize.height}
        />
      </div>

      {/* Right Panel: Controls + Debugger */}
      <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'auto' }}>
          <AlgorithmControls
            algorithm={algorithm}
            setAlgorithm={setAlgorithm}
            heuristic={heuristic}
            setHeuristic={setHeuristic}
            weight={weight}
            setWeight={setWeight}
            envType={envType}
            setEnvType={setEnvType}
            gridRows={gridRows}
            setGridRows={setGridRows}
            gridCols={gridCols}
            setGridCols={setGridCols}
            obstacleDensity={obstacleDensity}
            setObstacleDensity={setObstacleDensity}
            connectivity={connectivity}
            setConnectivity={setConnectivity}
            toolMode={toolMode}
            setToolMode={setToolMode}
            speed={speed}
            setSpeed={setSpeed}
            onGenerate={handleGenerate}
            onRun={handleRun}
            onStep={handleStep}
            onReset={handleReset}
            onUpload={handleUpload}
            isRunning={isRunning}
            hasEnvironment={!!environment}
            hasStartGoal={!!start && !!goal}
          />
          <StepDebugger
            currentStep={currentStep}
            result={result}
            stepIndex={stepIndex}
            totalSteps={totalSteps}
            isRunning={isRunning}
            visitedCount={visitedNodes.size}
            frontierCount={frontierNodes.size}
          />
        </div>
      </div>
    </div>
  );
};

export default PlannerPage;

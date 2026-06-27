/* PathForge — Algorithm Controls Panel
   ======================================
   Configuration panel for selecting algorithms, heuristics,
   environment generation, and controlling the planning run.
*/

import React from 'react';
import {
  Play, Square, SkipForward, RotateCcw,
  Map, Zap, Grid3X3, Compass, Upload,
  ChevronDown, Settings2
} from 'lucide-react';
import type { AlgorithmId, HeuristicId, ToolMode } from '../types';
import { ALGORITHMS, HEURISTICS } from '../types';

interface AlgorithmControlsProps {
  // Algorithm config
  algorithm: AlgorithmId;
  setAlgorithm: (a: AlgorithmId) => void;
  heuristic: HeuristicId;
  setHeuristic: (h: HeuristicId) => void;
  weight: number;
  setWeight: (w: number) => void;

  // Environment config
  envType: string;
  setEnvType: (t: string) => void;
  gridRows: number;
  setGridRows: (n: number) => void;
  gridCols: number;
  setGridCols: (n: number) => void;
  obstacleDensity: number;
  setObstacleDensity: (d: number) => void;
  connectivity: number;
  setConnectivity: (c: number) => void;

  // Tool mode
  toolMode: ToolMode;
  setToolMode: (m: ToolMode) => void;

  // Animation
  speed: number;
  setSpeed: (s: number) => void;

  // Actions
  onGenerate: () => void;
  onRun: () => void;
  onStep: () => void;
  onReset: () => void;
  onUpload: (file: File) => void;
  isRunning: boolean;
  hasEnvironment: boolean;
  hasStartGoal: boolean;
}

const AlgorithmControls: React.FC<AlgorithmControlsProps> = (props) => {
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const selectedAlgo = ALGORITHMS.find(a => a.id === props.algorithm);

  return (
    <div className="right-panel">
      {/* Environment Section */}
      <div className="panel-section">
        <div className="panel-section-title">Environment</div>

        <div className="form-group">
          <label className="form-label">Map Type</label>
          <select
            className="form-select"
            value={props.envType}
            onChange={(e) => props.setEnvType(e.target.value)}
          >
            <option value="random">Random Obstacles</option>
            <option value="maze">Maze (Recursive Backtracker)</option>
            <option value="terrain">Terrain Cost Map</option>
          </select>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <div className="form-group" style={{ flex: 1 }}>
            <label className="form-label">Rows</label>
            <input
              className="form-input"
              type="number"
              min={5}
              max={200}
              value={props.gridRows}
              onChange={(e) => props.setGridRows(parseInt(e.target.value) || 30)}
            />
          </div>
          <div className="form-group" style={{ flex: 1 }}>
            <label className="form-label">Cols</label>
            <input
              className="form-input"
              type="number"
              min={5}
              max={200}
              value={props.gridCols}
              onChange={(e) => props.setGridCols(parseInt(e.target.value) || 30)}
            />
          </div>
        </div>

        {props.envType === 'random' && (
          <div className="form-group">
            <div className="slider-container">
              <div className="slider-header">
                <label className="form-label">Obstacle Density</label>
                <span className="slider-value">{(props.obstacleDensity * 100).toFixed(0)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={50}
                value={props.obstacleDensity * 100}
                onChange={(e) => props.setObstacleDensity(parseInt(e.target.value) / 100)}
              />
            </div>
          </div>
        )}

        <div className="form-group">
          <label className="form-label">Connectivity</label>
          <div className="btn-group" style={{ width: '100%' }}>
            <button
              className={`btn ${props.connectivity === 4 ? 'btn-primary' : ''}`}
              style={{ flex: 1 }}
              onClick={() => props.setConnectivity(4)}
            >
              4-way
            </button>
            <button
              className={`btn ${props.connectivity === 8 ? 'btn-primary' : ''}`}
              style={{ flex: 1 }}
              onClick={() => props.setConnectivity(8)}
            >
              8-way
            </button>
          </div>
        </div>

        <div className="controls-row">
          <button className="btn btn-success" style={{ flex: 1 }} onClick={props.onGenerate}>
            <Grid3X3 size={14} /> Generate
          </button>
          <button className="btn" onClick={() => fileInputRef.current?.click()}>
            <Upload size={14} />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".png,.bmp,.jpg,.jpeg"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) props.onUpload(file);
            }}
          />
        </div>
      </div>

      {/* Tools Section */}
      <div className="panel-section">
        <div className="panel-section-title">Tools</div>
        <div className="controls-row">
          {([
            { mode: 'start' as ToolMode, icon: '🟢', label: 'Start' },
            { mode: 'goal' as ToolMode, icon: '🔴', label: 'Goal' },
            { mode: 'obstacle' as ToolMode, icon: '⬛', label: 'Wall' },
            { mode: 'erase' as ToolMode, icon: '⬜', label: 'Erase' },
          ]).map(({ mode, icon, label }) => (
            <button
              key={mode}
              className={`btn btn-sm ${props.toolMode === mode ? 'btn-primary' : ''}`}
              onClick={() => props.setToolMode(mode)}
              title={label}
            >
              {icon} {label}
            </button>
          ))}
        </div>
      </div>

      {/* Algorithm Section */}
      <div className="panel-section">
        <div className="panel-section-title">Algorithm</div>

        <div className="form-group">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {ALGORITHMS.map(algo => (
              <button
                key={algo.id}
                className={`btn btn-sm ${props.algorithm === algo.id ? '' : ''}`}
                style={{
                  justifyContent: 'flex-start',
                  background: props.algorithm === algo.id
                    ? `${algo.color}18`
                    : undefined,
                  borderColor: props.algorithm === algo.id
                    ? `${algo.color}40`
                    : undefined,
                  color: props.algorithm === algo.id
                    ? algo.color
                    : undefined,
                }}
                onClick={() => props.setAlgorithm(algo.id)}
              >
                <span style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: algo.color,
                  flexShrink: 0,
                }} />
                {algo.name}
              </button>
            ))}
          </div>
        </div>

        {selectedAlgo && (
          <p style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginBottom: 12 }}>
            {selectedAlgo.description}
          </p>
        )}

        {props.algorithm === 'astar' && (
          <>
            <div className="form-group">
              <label className="form-label">Heuristic</label>
              <select
                className="form-select"
                value={props.heuristic}
                onChange={(e) => props.setHeuristic(e.target.value as HeuristicId)}
              >
                {HEURISTICS.map(h => (
                  <option key={h.id} value={h.id}>{h.name} — {h.description}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <div className="slider-container">
                <div className="slider-header">
                  <label className="form-label">Heuristic Weight</label>
                  <span className="slider-value">{props.weight.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={50}
                  value={props.weight * 10}
                  onChange={(e) => props.setWeight(parseInt(e.target.value) / 10)}
                />
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.65rem',
                  color: 'var(--text-tertiary)',
                }}>
                  <span>Dijkstra</span>
                  <span>A*</span>
                  <span>Weighted</span>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Execution Section */}
      <div className="panel-section">
        <div className="panel-section-title">Execution</div>

        <div className="form-group">
          <div className="slider-container">
            <div className="slider-header">
              <label className="form-label">Animation Speed</label>
              <span className="slider-value">{props.speed}ms</span>
            </div>
            <input
              type="range"
              min={1}
              max={200}
              value={props.speed}
              onChange={(e) => props.setSpeed(parseInt(e.target.value))}
            />
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '0.65rem',
              color: 'var(--text-tertiary)',
            }}>
              <span>Fast</span>
              <span>Slow</span>
            </div>
          </div>
        </div>

        <div className="controls-row" style={{ marginTop: 8 }}>
          <button
            className="btn btn-primary"
            style={{ flex: 1 }}
            onClick={props.onRun}
            disabled={props.isRunning || !props.hasEnvironment || !props.hasStartGoal}
          >
            {props.isRunning ? (
              <><div className="spinner" /> Running...</>
            ) : (
              <><Play size={14} /> Run</>
            )}
          </button>
          <button
            className="btn"
            onClick={props.onStep}
            disabled={!props.hasEnvironment || !props.hasStartGoal}
            title="Step forward"
          >
            <SkipForward size={14} />
          </button>
          <button
            className="btn btn-danger"
            onClick={props.onReset}
            title="Reset"
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default AlgorithmControls;

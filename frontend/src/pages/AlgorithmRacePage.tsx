/* PathForge — Algorithm Race Page
   =================================
   Run up to 4 algorithms simultaneously on the same problem.
   Compare nodes explored, path cost, and planning time side-by-side.
   This is the primary way to demonstrate ML-enhanced vs classical planning.
*/

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { Stage, Layer, Rect, Line, Circle } from 'react-konva';
import { compareAlgorithms, generateEnvironment } from '../services/api';
import { ALGORITHMS, type AlgorithmId, type EnvironmentData, type PathResultData } from '../types';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell,
} from 'recharts';

const RACE_COLORS = ['#06d6a0', '#6366f1', '#f72585', '#f59e0b'];

const AlgorithmRacePage: React.FC = () => {
  const [environment, setEnvironment] = useState<EnvironmentData | null>(null);
  const [start, setStart] = useState<[number, number] | null>(null);
  const [goal, setGoal] = useState<[number, number] | null>(null);
  const [selectedAlgos, setSelectedAlgos] = useState<AlgorithmId[]>(['dijkstra', 'astar']);
  const [results, setResults] = useState<PathResultData[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [envType, setEnvType] = useState('random');
  const [gridSize, setGridSize] = useState(40);
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerSize, setContainerSize] = useState({ w: 600, h: 500 });

  useEffect(() => {
    const update = () => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        setContainerSize({ w: rect.width, h: rect.height - 60 });
      }
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const handleGenerate = useCallback(async () => {
    try {
      const data = await generateEnvironment({
        type: envType,
        rows: gridSize,
        cols: gridSize,
        connectivity: 8,
        obstacle_density: 0.2,
        seed: Math.floor(Math.random() * 100000),
      });
      setEnvironment(data);
      setStart(data.start || [1, 1]);
      setGoal(data.goal || [data.rows - 2, data.cols - 2]);
      setResults([]);
    } catch (err) {
      console.error(err);
    }
  }, [envType, gridSize]);

  const toggleAlgo = useCallback((id: AlgorithmId) => {
    setSelectedAlgos(prev => {
      if (prev.includes(id)) return prev.filter(a => a !== id);
      if (prev.length >= 4) return prev;
      return [...prev, id];
    });
  }, []);

  const handleRace = useCallback(async () => {
    if (!environment || !start || !goal || selectedAlgos.length === 0) return;
    setIsRunning(true);
    setResults([]);
    try {
      const resp = await compareAlgorithms({
        algorithms: selectedAlgos.map(id => {
          const config: any = { algorithm: id };
          if (id === 'astar') config.heuristic = 'octile';
          return config;
        }),
        start,
        goal,
        environment: { grid: environment.grid, connectivity: 8 },
      });
      setResults(resp.results);
    } catch (err) {
      console.error(err);
    }
    setIsRunning(false);
  }, [environment, start, goal, selectedAlgos]);

  // Prepare chart data
  const chartData = results.map((r, i) => ({
    algorithm: r.algorithm.length > 20 ? r.algorithm.slice(0, 18) + '…' : r.algorithm,
    'Nodes Explored': r.nodes_explored,
    'Path Cost': parseFloat(r.cost.toFixed(2)),
    'Time (ms)': parseFloat(r.planning_time_ms.toFixed(2)),
    color: RACE_COLORS[i % RACE_COLORS.length],
    success: r.success,
  }));

  // Mini grid renderer
  const renderMiniGrid = (result: PathResultData, idx: number) => {
    if (!environment) return null;
    const { grid, rows, cols } = environment;
    const size = Math.min(300, containerSize.w / Math.min(selectedAlgos.length, 2) - 20);
    const cs = Math.max(2, Math.floor(size / cols));
    const w = cols * cs;
    const h = rows * cs;

    const visitedSet = new Set<string>();
    if (result.expansion_log) {
      result.expansion_log.forEach(step => {
        if (step.visited) {
          step.visited.forEach(v => visitedSet.add(`${v[0]},${v[1]}`));
        }
      });
    }

    const pathPoints = result.path.length > 1
      ? result.path.flatMap(([r, c]) => [c * cs + cs / 2, r * cs + cs / 2])
      : null;

    return (
      <div key={idx} style={{
        background: 'var(--bg-tertiary)',
        border: `2px solid ${RACE_COLORS[idx]}30`,
        borderRadius: 'var(--radius-lg)',
        padding: 12,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 8,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{
            width: 10, height: 10, borderRadius: '50%',
            background: RACE_COLORS[idx],
          }} />
          <span style={{
            fontWeight: 600, fontSize: '0.85rem',
            color: RACE_COLORS[idx],
          }}>
            {result.algorithm}
          </span>
          <span className={`badge ${result.success ? 'badge-success' : 'badge-danger'}`}>
            {result.success ? 'Found' : 'Failed'}
          </span>
        </div>

        <Stage width={w} height={h}>
          <Layer>
            {/* Grid */}
            {Array.from({ length: rows }, (_, r) =>
              Array.from({ length: cols }, (_, c) => {
                let fill = grid[r][c] < 0 ? '#1e293b' : '#334155';
                if (visitedSet.has(`${r},${c}`)) fill = `${RACE_COLORS[idx]}50`;
                return (
                  <Rect
                    key={`${r},${c}`}
                    x={c * cs} y={r * cs}
                    width={cs} height={cs}
                    fill={fill}
                  />
                );
              })
            )}
            {/* Path */}
            {pathPoints && (
              <Line
                points={pathPoints}
                stroke={RACE_COLORS[idx]}
                strokeWidth={Math.max(2, cs * 0.3)}
                lineCap="round"
                lineJoin="round"
              />
            )}
            {/* Start/Goal */}
            {start && (
              <Circle
                x={start[1] * cs + cs / 2} y={start[0] * cs + cs / 2}
                radius={Math.max(3, cs * 0.4)}
                fill="#06d6a0"
              />
            )}
            {goal && (
              <Circle
                x={goal[1] * cs + cs / 2} y={goal[0] * cs + cs / 2}
                radius={Math.max(3, cs * 0.4)}
                fill="#f72585"
              />
            )}
          </Layer>
        </Stage>

        {/* Stats */}
        <div className="stats-grid" style={{ width: '100%' }}>
          <div className="stat-card">
            <div className="stat-value" style={{ fontSize: '1rem', color: RACE_COLORS[idx] }}>
              {result.nodes_explored}
            </div>
            <div className="stat-label">Nodes</div>
          </div>
          <div className="stat-card">
            <div className="stat-value" style={{ fontSize: '1rem', color: RACE_COLORS[idx] }}>
              {result.cost === Infinity ? '∞' : result.cost.toFixed(1)}
            </div>
            <div className="stat-label">Cost</div>
          </div>
          <div className="stat-card">
            <div className="stat-value" style={{ fontSize: '1rem', color: RACE_COLORS[idx] }}>
              {result.planning_time_ms.toFixed(1)}
            </div>
            <div className="stat-label">Time (ms)</div>
          </div>
          <div className="stat-card">
            <div className="stat-value" style={{ fontSize: '1rem', color: RACE_COLORS[idx] }}>
              {result.path.length}
            </div>
            <div className="stat-label">Path Len</div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }} ref={containerRef}>
      {/* Controls bar */}
      <div style={{
        padding: '12px 20px',
        borderBottom: '1px solid var(--border-subtle)',
        background: 'var(--bg-secondary)',
        display: 'flex',
        gap: 12,
        alignItems: 'center',
        flexWrap: 'wrap',
      }}>
        <select className="form-select" style={{ width: 160 }} value={envType} onChange={e => setEnvType(e.target.value)}>
          <option value="random">Random</option>
          <option value="maze">Maze</option>
          <option value="terrain">Terrain</option>
        </select>
        <select className="form-select" style={{ width: 90 }} value={gridSize} onChange={e => setGridSize(parseInt(e.target.value))}>
          <option value="20">20×20</option>
          <option value="30">30×30</option>
          <option value="40">40×40</option>
          <option value="60">60×60</option>
          <option value="80">80×80</option>
        </select>
        <button className="btn btn-success btn-sm" onClick={handleGenerate}>Generate</button>

        <span style={{ width: 1, height: 24, background: 'var(--border-default)' }} />

        {/* Algorithm selection */}
        {ALGORITHMS.map(algo => (
          <button
            key={algo.id}
            className={`btn btn-sm`}
            style={{
              background: selectedAlgos.includes(algo.id) ? `${algo.color}20` : undefined,
              borderColor: selectedAlgos.includes(algo.id) ? `${algo.color}50` : undefined,
              color: selectedAlgos.includes(algo.id) ? algo.color : undefined,
            }}
            onClick={() => toggleAlgo(algo.id)}
          >
            <span style={{
              width: 8, height: 8, borderRadius: '50%',
              background: selectedAlgos.includes(algo.id) ? algo.color : 'var(--text-tertiary)',
              display: 'inline-block',
            }} />
            {algo.name}
          </button>
        ))}

        <span style={{ width: 1, height: 24, background: 'var(--border-default)' }} />

        <button
          className="btn btn-primary btn-sm"
          onClick={handleRace}
          disabled={!environment || isRunning || selectedAlgos.length === 0}
        >
          {isRunning ? <><div className="spinner" /> Racing...</> : '🏁 Race!'}
        </button>
      </div>

      {/* Results area */}
      <div style={{ flex: 1, overflow: 'auto', padding: 20 }}>
        {results.length === 0 && !environment && (
          <div className="empty-state" style={{ height: '100%' }}>
            <div className="empty-state-icon">🏁</div>
            <div className="empty-state-title">Algorithm Race</div>
            <div className="empty-state-desc">
              Generate an environment, select 2-4 algorithms, and click Race to compare them side-by-side.
            </div>
          </div>
        )}

        {results.length === 0 && environment && (
          <div className="empty-state" style={{ height: '100%' }}>
            <div className="empty-state-icon">⚡</div>
            <div className="empty-state-title">Ready to Race</div>
            <div className="empty-state-desc">
              Select algorithms and click 🏁 Race! to compare their performance.
            </div>
          </div>
        )}

        {results.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            {/* Side-by-side grids */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${Math.min(results.length, 2)}, 1fr)`,
              gap: 16,
            }}>
              {results.map((r, i) => renderMiniGrid(r, i))}
            </div>

            {/* Comparison charts */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 16,
            }}>
              {/* Nodes Explored Chart */}
              <div className="card">
                <div className="panel-section-title" style={{ marginBottom: 12 }}>Nodes Explored</div>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                    <XAxis dataKey="algorithm" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{ background: '#1a2035', border: '1px solid rgba(148,163,184,0.15)', borderRadius: 8 }}
                      labelStyle={{ color: '#f1f5f9' }}
                    />
                    <Bar dataKey="Nodes Explored" radius={[6, 6, 0, 0]}>
                      {chartData.map((entry, i) => (
                        <Cell key={i} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Path Cost Chart */}
              <div className="card">
                <div className="panel-section-title" style={{ marginBottom: 12 }}>Path Cost</div>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                    <XAxis dataKey="algorithm" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{ background: '#1a2035', border: '1px solid rgba(148,163,184,0.15)', borderRadius: 8 }}
                      labelStyle={{ color: '#f1f5f9' }}
                    />
                    <Bar dataKey="Path Cost" radius={[6, 6, 0, 0]}>
                      {chartData.map((entry, i) => (
                        <Cell key={i} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Planning Time Chart */}
              <div className="card">
                <div className="panel-section-title" style={{ marginBottom: 12 }}>Planning Time (ms)</div>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                    <XAxis dataKey="algorithm" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{ background: '#1a2035', border: '1px solid rgba(148,163,184,0.15)', borderRadius: 8 }}
                      labelStyle={{ color: '#f1f5f9' }}
                    />
                    <Bar dataKey="Time (ms)" radius={[6, 6, 0, 0]}>
                      {chartData.map((entry, i) => (
                        <Cell key={i} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Winner banner */}
            {results.length > 1 && (
              <div className="card" style={{
                textAlign: 'center',
                background: 'rgba(6, 214, 160, 0.06)',
                border: '1px solid rgba(6, 214, 160, 0.15)',
              }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', marginBottom: 4 }}>
                  🏆 WINNER BY NODES EXPLORED
                </div>
                <div style={{ fontSize: '1.3rem', fontWeight: 700, color: 'var(--accent-secondary)' }}>
                  {results.filter(r => r.success).sort((a, b) => a.nodes_explored - b.nodes_explored)[0]?.algorithm || 'N/A'}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 4 }}>
                  {(() => {
                    const successful = results.filter(r => r.success).sort((a, b) => a.nodes_explored - b.nodes_explored);
                    if (successful.length >= 2) {
                      const ratio = (successful[1].nodes_explored / successful[0].nodes_explored).toFixed(1);
                      return `${ratio}× fewer nodes than ${successful[1].algorithm}`;
                    }
                    return '';
                  })()}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default AlgorithmRacePage;

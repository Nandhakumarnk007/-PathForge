/* PathForge — Multi-Agent Planning Page
   ========================================
   Visual demo of multi-agent pathfinding concepts:
   - Multiple agents with individual start/goal pairs
   - Sequential planning with obstacle avoidance
   - Agent path visualization with distinct colors
*/

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { Stage, Layer, Rect, Line, Circle } from 'react-konva';
import { generateEnvironment, runMultiAgentPlan } from '../services/api';
import type { EnvironmentData } from '../types';

const AGENT_COLORS = ['#06d6a0', '#6366f1', '#f72585', '#f59e0b', '#3b82f6', '#ec4899'];

interface Agent {
  id: number;
  start: [number, number];
  goal: [number, number];
  color: string;
  path: [number, number][];
  cost: number;
  nodesExplored: number;
  animationPos: number;
}

const MultiAgentPage: React.FC = () => {
  const [environment, setEnvironment] = useState<EnvironmentData | null>(null);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [isPlanning, setIsPlanning] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);
  const [placingMode, setPlacingMode] = useState<'start' | 'goal'>('start');
  const [currentAgentIdx, setCurrentAgentIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerSize, setContainerSize] = useState({ w: 700, h: 500 });
  const animRef = useRef<number | null>(null);

  useEffect(() => {
    const update = () => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        setContainerSize({ w: rect.width, h: rect.height });
      }
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const handleGenerate = useCallback(async () => {
    try {
      const data = await generateEnvironment({
        type: 'random',
        rows: 30,
        cols: 30,
        connectivity: 8,
        obstacle_density: 0.2,
        seed: Math.floor(Math.random() * 100000),
      });
      setEnvironment(data);
      setAgents([]);
      setCurrentAgentIdx(0);
      setPlacingMode('start');
    } catch (err) {
      console.error(err);
    }
  }, []);

  const addAgent = useCallback(() => {
    if (agents.length >= 6) return;
    const newAgent: Agent = {
      id: agents.length,
      start: [0, 0],
      goal: [0, 0],
      color: AGENT_COLORS[agents.length % AGENT_COLORS.length],
      path: [],
      cost: 0,
      nodesExplored: 0,
      animationPos: 0,
    };
    setAgents(prev => [...prev, newAgent]);
    setCurrentAgentIdx(agents.length);
    setPlacingMode('start');
  }, [agents]);

  const handleCellClick = useCallback((row: number, col: number) => {
    if (!environment || agents.length === 0) return;
    if (environment.grid[row][col] < 0) return;

    setAgents(prev => {
      const updated = [...prev];
      const agent = { ...updated[currentAgentIdx] };
      if (placingMode === 'start') {
        agent.start = [row, col];
        updated[currentAgentIdx] = agent;
      } else {
        agent.goal = [row, col];
        updated[currentAgentIdx] = agent;
      }
      return updated;
    });

    if (placingMode === 'start') {
      setPlacingMode('goal');
    } else {
      setPlacingMode('start');
    }
  }, [environment, agents, currentAgentIdx, placingMode]);

  const handlePlan = useCallback(async () => {
    if (!environment || agents.length === 0) return;
    setIsPlanning(true);

    try {
      const starts = agents.map(a => a.start) as [number, number][];
      const goals = agents.map(a => a.goal) as [number, number][];

      const res = await runMultiAgentPlan({
        starts,
        goals,
        environment: { grid: environment.grid, connectivity: 8 },
      });

      setAgents(prev => {
        const updated = [...prev];
        res.results.forEach((r: any) => {
          if (updated[r.agent_id]) {
            updated[r.agent_id] = {
              ...updated[r.agent_id],
              path: r.path || [],
              cost: r.cost || 0,
              nodesExplored: r.nodes_explored || 0,
            };
          }
        });
        return updated;
      });
    } catch (err) {
      console.error('Multi-agent planning failed:', err);
    }

    setIsPlanning(false);
  }, [environment, agents]);

  const handleAnimate = useCallback(() => {
    setIsAnimating(true);
    const maxLen = Math.max(...agents.map(a => a.path.length));
    let step = 0;

    const tick = () => {
      step++;
      setAgents(prev => prev.map(a => ({
        ...a,
        animationPos: Math.min(step, a.path.length - 1),
      })));

      if (step < maxLen) {
        animRef.current = requestAnimationFrame(() => {
          setTimeout(tick, 100);
        });
      } else {
        setIsAnimating(false);
      }
    };
    tick();
  }, [agents]);

  // Grid rendering
  const grid = environment?.grid ?? [];
  const rows = environment?.rows ?? 0;
  const cols = environment?.cols ?? 0;
  const cs = rows > 0 ? Math.max(3, Math.min(Math.floor((containerSize.w - 360) / cols), Math.floor(containerSize.h / rows), 25)) : 20;

  return (
    <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
      {/* Canvas */}
      <div ref={containerRef} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
        {!environment ? (
          <div className="empty-state">
            <div className="empty-state-icon">👥</div>
            <div className="empty-state-title">Multi-Agent Planning</div>
            <div className="empty-state-desc">Generate an environment, add agents, and watch them plan simultaneously.</div>
          </div>
        ) : (
          <Stage width={cols * cs} height={rows * cs}>
            <Layer>
              {/* Grid */}
              {Array.from({ length: rows }, (_, r) =>
                Array.from({ length: cols }, (_, c) => (
                  <Rect
                    key={`${r},${c}`}
                    x={c * cs} y={r * cs}
                    width={cs} height={cs}
                    fill={grid[r]?.[c] < 0 ? '#1e293b' : '#334155'}
                    stroke="rgba(148,163,184,0.06)"
                    strokeWidth={cs > 8 ? 0.3 : 0}
                    onMouseDown={() => handleCellClick(r, c)}
                  />
                ))
              )}

              {/* Agent paths */}
              {agents.map(agent => {
                if (agent.path.length < 2) return null;
                const points = agent.path.flatMap(([r, c]) => [c * cs + cs / 2, r * cs + cs / 2]);
                return (
                  <Line
                    key={`path-${agent.id}`}
                    points={points}
                    stroke={agent.color}
                    strokeWidth={Math.max(2, cs * 0.25)}
                    lineCap="round"
                    lineJoin="round"
                    opacity={0.7}
                    dash={[cs * 0.3, cs * 0.15]}
                  />
                );
              })}

              {/* Agent markers */}
              {agents.map(agent => (
                <React.Fragment key={`markers-${agent.id}`}>
                  {/* Start */}
                  <Circle
                    x={agent.start[1] * cs + cs / 2}
                    y={agent.start[0] * cs + cs / 2}
                    radius={Math.max(3, cs * 0.35)}
                    fill={agent.color}
                    stroke="rgba(0,0,0,0.3)"
                    strokeWidth={1}
                  />
                  {/* Goal */}
                  <Circle
                    x={agent.goal[1] * cs + cs / 2}
                    y={agent.goal[0] * cs + cs / 2}
                    radius={Math.max(3, cs * 0.35)}
                    fill={agent.color}
                    stroke="white"
                    strokeWidth={2}
                    opacity={0.6}
                  />
                  {/* Animated position */}
                  {isAnimating && agent.path[agent.animationPos] && (
                    <Circle
                      x={agent.path[agent.animationPos][1] * cs + cs / 2}
                      y={agent.path[agent.animationPos][0] * cs + cs / 2}
                      radius={Math.max(4, cs * 0.4)}
                      fill={agent.color}
                      shadowColor={agent.color}
                      shadowBlur={10}
                      shadowOpacity={0.8}
                    />
                  )}
                </React.Fragment>
              ))}
            </Layer>
          </Stage>
        )}
      </div>

      {/* Right panel */}
      <div className="right-panel">
        <div className="panel-section">
          <div className="panel-section-title">Environment</div>
          <button className="btn btn-success" style={{ width: '100%' }} onClick={handleGenerate}>
            Generate 30×30
          </button>
        </div>

        <div className="panel-section">
          <div className="panel-section-title">Agents ({agents.length}/6)</div>
          <button className="btn" style={{ width: '100%', marginBottom: 8 }} onClick={addAgent} disabled={!environment || agents.length >= 6}>
            + Add Agent
          </button>

          {agents.map((agent, i) => (
            <div
              key={agent.id}
              style={{
                padding: '8px 12px',
                marginBottom: 4,
                borderRadius: 'var(--radius-md)',
                border: `1px solid ${i === currentAgentIdx ? agent.color + '50' : 'var(--border-subtle)'}`,
                background: i === currentAgentIdx ? agent.color + '10' : 'transparent',
                cursor: 'pointer',
                fontSize: '0.82rem',
              }}
              onClick={() => { setCurrentAgentIdx(i); setPlacingMode('start'); }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 10, height: 10, borderRadius: '50%', background: agent.color }} />
                <span style={{ fontWeight: 600, color: agent.color }}>Agent {i + 1}</span>
                {agent.path.length > 0 && (
                  <span className="badge badge-success" style={{ marginLeft: 'auto' }}>
                    {agent.path.length} steps
                  </span>
                )}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: 4 }}>
                ({agent.start[0]},{agent.start[1]}) → ({agent.goal[0]},{agent.goal[1]})
                {agent.cost > 0 && ` | Cost: ${agent.cost.toFixed(1)}`}
              </div>
            </div>
          ))}

          {agents.length > 0 && (
            <div style={{
              marginTop: 8, padding: '6px 10px',
              background: 'rgba(245, 158, 11, 0.08)',
              border: '1px solid rgba(245, 158, 11, 0.15)',
              borderRadius: 'var(--radius-md)',
              fontSize: '0.75rem', color: 'var(--accent-warning)',
            }}>
              {placingMode === 'start' ? '🟢 Click grid to set START' : '🔴 Click grid to set GOAL'}
              &nbsp;for Agent {currentAgentIdx + 1}
            </div>
          )}
        </div>

        <div className="panel-section">
          <div className="panel-section-title">Actions</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button
              className="btn btn-primary"
              style={{ width: '100%' }}
              onClick={handlePlan}
              disabled={isPlanning || agents.length === 0}
            >
              {isPlanning ? <><div className="spinner" /> Planning...</> : '🚀 Plan All Agents'}
            </button>
            <button
              className="btn btn-success"
              style={{ width: '100%' }}
              onClick={handleAnimate}
              disabled={isAnimating || agents.every(a => a.path.length === 0)}
            >
              ▶ Animate Movement
            </button>
          </div>
        </div>

        {/* Summary */}
        {agents.some(a => a.path.length > 0) && (
          <div className="panel-section">
            <div className="panel-section-title">Summary</div>
            <div className="stats-grid">
              <div className="stat-card">
                <div className="stat-value" style={{ color: 'var(--accent-secondary)' }}>
                  {agents.filter(a => a.path.length > 0).length}
                </div>
                <div className="stat-label">Paths Found</div>
              </div>
              <div className="stat-card">
                <div className="stat-value" style={{ color: 'var(--accent-primary-light)' }}>
                  {agents.reduce((s, a) => s + a.nodesExplored, 0)}
                </div>
                <div className="stat-label">Total Nodes</div>
              </div>
              <div className="stat-card">
                <div className="stat-value" style={{ color: 'var(--accent-warning)' }}>
                  {agents.reduce((s, a) => s + a.cost, 0).toFixed(1)}
                </div>
                <div className="stat-label">Total Cost</div>
              </div>
              <div className="stat-card">
                <div className="stat-value" style={{ color: 'var(--accent-tertiary)' }}>
                  {Math.max(...agents.map(a => a.path.length))}
                </div>
                <div className="stat-label">Longest Path</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default MultiAgentPage;

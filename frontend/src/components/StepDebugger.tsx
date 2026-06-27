/* PathForge — Step Debugger
   ===========================
   Shows real-time algorithm state: priority queue, visited count,
   current path cost, and the currently dequeued node.
   
   This is the most powerful learning tool — watching Dijkstra expand
   nodes in cost order makes the algorithm viscerally clear.
*/

import React from 'react';
import type { StepData, PathResultData } from '../types';

interface StepDebuggerProps {
  currentStep: StepData | null;
  result: PathResultData | null;
  stepIndex: number;
  totalSteps: number;
  isRunning: boolean;
  visitedCount: number;
  frontierCount: number;
}

const StepDebugger: React.FC<StepDebuggerProps> = ({
  currentStep,
  result,
  stepIndex,
  totalSteps,
  isRunning,
  visitedCount,
  frontierCount,
}) => {
  return (
    <div style={{ borderTop: '1px solid var(--border-subtle)' }}>
      {/* Stats */}
      <div className="panel-section">
        <div className="panel-section-title">
          {isRunning ? '⚡ Running...' : result ? '✅ Complete' : '📊 Statistics'}
        </div>

        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-value" style={{
              color: 'var(--accent-primary-light)'
            }}>
              {visitedCount}
            </div>
            <div className="stat-label">Visited</div>
          </div>

          <div className="stat-card">
            <div className="stat-value" style={{
              color: 'var(--accent-secondary)'
            }}>
              {frontierCount}
            </div>
            <div className="stat-label">Frontier</div>
          </div>

          <div className="stat-card">
            <div className="stat-value" style={{
              color: 'var(--color-path)'
            }}>
              {result ? result.cost.toFixed(1) : '—'}
            </div>
            <div className="stat-label">Path Cost</div>
          </div>

          <div className="stat-card">
            <div className="stat-value" style={{
              color: result?.success ? 'var(--accent-secondary)' : 'var(--text-secondary)'
            }}>
              {result ? `${result.planning_time_ms.toFixed(1)}` : '—'}
            </div>
            <div className="stat-label">Time (ms)</div>
          </div>
        </div>

        {/* Progress bar */}
        {totalSteps > 0 && (
          <div style={{ marginTop: 12 }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '0.72rem',
              color: 'var(--text-tertiary)',
              marginBottom: 4,
            }}>
              <span>Step {stepIndex + 1}</span>
              <span>{totalSteps} total</span>
            </div>
            <div style={{
              width: '100%',
              height: 4,
              background: 'var(--bg-tertiary)',
              borderRadius: 'var(--radius-full)',
              overflow: 'hidden',
            }}>
              <div style={{
                width: `${totalSteps > 0 ? ((stepIndex + 1) / totalSteps) * 100 : 0}%`,
                height: '100%',
                background: 'linear-gradient(90deg, var(--accent-primary), var(--accent-secondary))',
                borderRadius: 'var(--radius-full)',
                transition: 'width 100ms ease',
              }} />
            </div>
          </div>
        )}
      </div>

      {/* Current Node */}
      {currentStep && (
        <div className="panel-section">
          <div className="panel-section-title">Current Node</div>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 12px',
            background: 'rgba(251, 191, 36, 0.08)',
            border: '1px solid rgba(251, 191, 36, 0.15)',
            borderRadius: 'var(--radius-md)',
          }}>
            <div style={{
              width: 10,
              height: 10,
              borderRadius: '50%',
              background: '#fbbf24',
              boxShadow: '0 0 8px rgba(251, 191, 36, 0.5)',
            }} />
            <span style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '0.85rem',
              color: '#fbbf24',
            }}>
              ({currentStep.node[0]}, {currentStep.node[1]})
            </span>
            <span className={`badge ${currentStep.event === 'goal_found' ? 'badge-success' : 'badge-primary'}`}>
              {currentStep.event}
            </span>
          </div>
        </div>
      )}

      {/* Priority Queue */}
      {currentStep && currentStep.frontier.length > 0 && (
        <div className="panel-section">
          <div className="panel-section-title">
            Priority Queue ({currentStep.frontier.length})
          </div>
          <div style={{ maxHeight: 200, overflowY: 'auto' }}>
            <table className="pq-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Node</th>
                  <th>Priority</th>
                </tr>
              </thead>
              <tbody>
                {currentStep.frontier.slice(0, 15).map((item, i) => (
                  <tr key={i} className={i === 0 ? 'current' : ''}>
                    <td>{i + 1}</td>
                    <td>({item[1][0]}, {item[1][1]})</td>
                    <td>{typeof item[0] === 'number' ? item[0].toFixed(2) : String(item[0])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Result Summary */}
      {result && (
        <div className="panel-section animate-fade-in">
          <div className="panel-section-title">Result</div>
          <div style={{
            padding: '12px',
            background: result.success
              ? 'rgba(6, 214, 160, 0.08)'
              : 'rgba(247, 37, 133, 0.08)',
            border: `1px solid ${result.success
              ? 'rgba(6, 214, 160, 0.15)'
              : 'rgba(247, 37, 133, 0.15)'}`,
            borderRadius: 'var(--radius-md)',
          }}>
            <div style={{
              fontWeight: 600,
              color: result.success ? 'var(--accent-secondary)' : 'var(--accent-tertiary)',
              marginBottom: 8,
            }}>
              {result.success ? '✅ Path Found!' : '❌ No Path Found'}
            </div>
            <div style={{
              fontSize: '0.8rem',
              color: 'var(--text-secondary)',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}>
              <span>Algorithm: <strong>{result.algorithm}</strong></span>
              {result.heuristic !== 'none' && (
                <span>Heuristic: <strong>{result.heuristic}</strong></span>
              )}
              <span>Path length: <strong>{result.path.length} nodes</strong></span>
              <span>Cost: <strong>{result.cost === Infinity ? '∞' : result.cost.toFixed(2)}</strong></span>
              <span>Explored: <strong>{result.nodes_explored} nodes</strong></span>
              <span>Time: <strong>{result.planning_time_ms.toFixed(2)} ms</strong></span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StepDebugger;

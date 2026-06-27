/* PathForge — Benchmarks Page
   ==============================
   Run all algorithms across 10 pre-built scenarios.
   Shows a heatmap table + bar charts for comprehensive comparison.
*/

import React, { useState, useCallback } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell, RadarChart, Radar,
  PolarGrid, PolarAngleAxis, PolarRadiusAxis,
} from 'recharts';
import { ALGORITHMS } from '../types';

const API_BASE = 'http://localhost:8000/api';

interface AlgoResult {
  algorithm: string;
  avg_nodes_explored: number;
  avg_cost: number;
  avg_planning_time_ms: number;
  avg_path_length: number;
  success_rate: number;
}

interface ScenarioResult {
  scenario: string;
  rows: number;
  cols: number;
  algorithms: AlgoResult[];
}

const ALGO_COLORS: Record<string, string> = {
  dijkstra: '#06d6a0',
  astar: '#6366f1',
  dstar_lite: '#f72585',
  rrt: '#f59e0b',
  rrt_star: '#eab308',
  prm: '#3b82f6',
  apf: '#ec4899',
};

const BenchmarksPage: React.FC = () => {
  const [results, setResults] = useState<ScenarioResult[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [selectedAlgos, setSelectedAlgos] = useState<string[]>(['dijkstra', 'astar', 'rrt']);
  const [progress, setProgress] = useState('');

  const toggleAlgo = (id: string) => {
    setSelectedAlgos(prev =>
      prev.includes(id) ? prev.filter(a => a !== id) : [...prev, id]
    );
  };

  const runBenchmark = useCallback(async () => {
    setIsRunning(true);
    setProgress('Running benchmarks across 10 scenarios...');
    setResults([]);

    try {
      const res = await fetch(`${API_BASE}/benchmark/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          algorithms: selectedAlgos,
          scenarios: [],
          runs_per_scenario: 3,
        }),
      });
      const data = await res.json();
      setResults(data.benchmark_results);
      setProgress('Complete!');
    } catch (err) {
      console.error(err);
      setProgress('Error running benchmarks');
    }
    setIsRunning(false);
  }, [selectedAlgos]);

  const handleExportCSV = useCallback(() => {
    if (results.length === 0) return;
    
    let csv = 'Scenario,Map Size,Algorithm,Avg Nodes,Avg Cost,Avg Time (ms),Success Rate (%)\n';
    
    results.forEach(scenario => {
      scenario.algorithms.forEach(algo => {
        csv += `"${scenario.scenario}","${scenario.rows}x${scenario.cols}","${algo.algorithm}",${algo.avg_nodes_explored},${algo.avg_cost || 0},${algo.avg_planning_time_ms},${(algo.success_rate * 100).toFixed(0)}\n`;
      });
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'pathforge_benchmark_report.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [results]);

  // Aggregate stats across all scenarios
  const aggregated = selectedAlgos.map(algoId => {
    const algoName = ALGORITHMS.find(a => a.id === algoId)?.name || algoId;
    let totalNodes = 0, totalCost = 0, totalTime = 0, count = 0, successes = 0, total = 0;

    results.forEach(scenario => {
      const entry = scenario.algorithms.find(a => a.algorithm === algoId);
      if (entry) {
        totalNodes += entry.avg_nodes_explored;
        totalCost += entry.avg_cost;
        totalTime += entry.avg_planning_time_ms;
        successes += entry.success_rate;
        count++;
        total++;
      }
    });

    return {
      algorithm: algoName,
      id: algoId,
      avgNodes: count ? Math.round(totalNodes / count) : 0,
      avgCost: count ? parseFloat((totalCost / count).toFixed(2)) : 0,
      avgTime: count ? parseFloat((totalTime / count).toFixed(3)) : 0,
      successRate: total ? parseFloat(((successes / total) * 100).toFixed(0)) : 0,
      color: ALGO_COLORS[algoId] || '#94a3b8',
    };
  });

  // Radar chart data
  const radarData = results.length > 0 ? (() => {
    const maxNodes = Math.max(...aggregated.map(a => a.avgNodes), 1);
    const maxCost = Math.max(...aggregated.map(a => a.avgCost), 1);
    const maxTime = Math.max(...aggregated.map(a => a.avgTime), 1);

    // For radar chart, lower is better for nodes/cost/time, higher is better for success
    // Normalize and invert so "better" = higher on the chart
    return [
      { metric: 'Efficiency', ...Object.fromEntries(aggregated.map(a => [a.algorithm, Math.round((1 - a.avgNodes / maxNodes) * 100)])) },
      { metric: 'Cost Optimal', ...Object.fromEntries(aggregated.map(a => [a.algorithm, Math.round((1 - a.avgCost / maxCost) * 100)])) },
      { metric: 'Speed', ...Object.fromEntries(aggregated.map(a => [a.algorithm, Math.round(Math.max(0, (1 - a.avgTime / maxTime)) * 100)])) },
      { metric: 'Reliability', ...Object.fromEntries(aggregated.map(a => [a.algorithm, a.successRate])) },
    ];
  })() : [];

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: 24 }}>
      <div style={{ maxWidth: 1200, margin: '0 auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
          <div>
            <h2 style={{
              fontSize: '1.3rem', fontWeight: 700,
              background: 'linear-gradient(135deg, var(--accent-primary-light), var(--accent-secondary))',
              WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
            }}>
              Algorithm Benchmarks
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginTop: 4 }}>
              Run all selected algorithms across 10 scenarios and compare metrics.
            </p>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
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
            <button
              className="btn btn-primary"
              onClick={runBenchmark}
              disabled={isRunning || selectedAlgos.length === 0}
            >
              {isRunning ? <><div className="spinner" /> Running...</> : '📊 Run Benchmark'}
            </button>
            <button
              className="btn btn-success"
              onClick={handleExportCSV}
              disabled={results.length === 0 || isRunning}
            >
              📥 Export CSV
            </button>
          </div>
        </div>

        {/* Empty state */}
        {results.length === 0 && !isRunning && (
          <div className="empty-state" style={{ height: 400 }}>
            <div className="empty-state-icon">📊</div>
            <div className="empty-state-title">No Benchmark Results</div>
            <div className="empty-state-desc">
              Select algorithms and click "Run Benchmark" to compare performance across 10 pre-built scenarios.
            </div>
          </div>
        )}

        {isRunning && (
          <div className="empty-state" style={{ height: 400 }}>
            <div className="spinner" style={{ width: 40, height: 40 }} />
            <div className="empty-state-title">{progress}</div>
            <div className="empty-state-desc">This may take a moment for large scenarios...</div>
          </div>
        )}

        {results.length > 0 && (
          <>
            {/* Summary cards */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${Math.min(aggregated.length, 4)}, 1fr)`,
              gap: 16, marginBottom: 24,
            }}>
              {aggregated.map(a => (
                <div key={a.id} className="card" style={{
                  borderTop: `3px solid ${a.color}`,
                }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: 600, color: a.color, marginBottom: 12 }}>
                    {a.algorithm}
                  </div>
                  <div className="stats-grid">
                    <div className="stat-card">
                      <div className="stat-value" style={{ fontSize: '1rem', color: a.color }}>{a.avgNodes}</div>
                      <div className="stat-label">Avg Nodes</div>
                    </div>
                    <div className="stat-card">
                      <div className="stat-value" style={{ fontSize: '1rem', color: a.color }}>{a.avgCost}</div>
                      <div className="stat-label">Avg Cost</div>
                    </div>
                    <div className="stat-card">
                      <div className="stat-value" style={{ fontSize: '1rem', color: a.color }}>{a.avgTime}</div>
                      <div className="stat-label">Avg Time</div>
                    </div>
                    <div className="stat-card">
                      <div className="stat-value" style={{ fontSize: '1rem', color: a.color }}>{a.successRate}%</div>
                      <div className="stat-label">Success</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Charts row */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 24 }}>
              {/* Radar chart */}
              <div className="card">
                <div className="panel-section-title" style={{ marginBottom: 12 }}>Algorithm Profile</div>
                <ResponsiveContainer width="100%" height={300}>
                  <RadarChart data={radarData}>
                    <PolarGrid stroke="rgba(148,163,184,0.15)" />
                    <PolarAngleAxis dataKey="metric" tick={{ fill: '#94a3b8', fontSize: 12 }} />
                    <PolarRadiusAxis tick={{ fill: '#64748b', fontSize: 10 }} domain={[0, 100]} />
                    {aggregated.map(a => (
                      <Radar
                        key={a.id}
                        name={a.algorithm}
                        dataKey={a.algorithm}
                        stroke={a.color}
                        fill={a.color}
                        fillOpacity={0.15}
                        strokeWidth={2}
                      />
                    ))}
                    <Tooltip
                      contentStyle={{ background: '#1a2035', border: '1px solid rgba(148,163,184,0.15)', borderRadius: 8 }}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>

              {/* Nodes explored bar chart */}
              <div className="card">
                <div className="panel-section-title" style={{ marginBottom: 12 }}>Avg Nodes Explored</div>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={aggregated}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                    <XAxis dataKey="algorithm" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{ background: '#1a2035', border: '1px solid rgba(148,163,184,0.15)', borderRadius: 8 }}
                    />
                    <Bar dataKey="avgNodes" name="Avg Nodes" radius={[6, 6, 0, 0]}>
                      {aggregated.map((entry, i) => (
                        <Cell key={i} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Per-scenario table */}
            <div className="card" style={{ marginBottom: 24 }}>
              <div className="panel-section-title" style={{ marginBottom: 16 }}>Per-Scenario Results</div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--border-default)' }}>
                      <th style={{ textAlign: 'left', padding: '10px 12px', color: 'var(--text-tertiary)', fontWeight: 600 }}>
                        Scenario
                      </th>
                      {selectedAlgos.map(id => {
                        const algo = ALGORITHMS.find(a => a.id === id);
                        return (
                          <th key={id} colSpan={3} style={{
                            textAlign: 'center', padding: '10px 8px',
                            color: ALGO_COLORS[id], fontWeight: 600,
                            borderLeft: '1px solid var(--border-subtle)',
                          }}>
                            {algo?.name || id}
                          </th>
                        );
                      })}
                    </tr>
                    <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <th style={{ padding: '4px 12px' }} />
                      {selectedAlgos.map(id => (
                        <React.Fragment key={id}>
                          <th style={{
                            textAlign: 'center', padding: '4px 6px',
                            fontSize: '0.7rem', color: 'var(--text-tertiary)',
                            borderLeft: '1px solid var(--border-subtle)',
                          }}>Nodes</th>
                          <th style={{
                            textAlign: 'center', padding: '4px 6px',
                            fontSize: '0.7rem', color: 'var(--text-tertiary)'
                          }}>Cost</th>
                          <th style={{
                            textAlign: 'center', padding: '4px 6px',
                            fontSize: '0.7rem', color: 'var(--text-tertiary)'
                          }}>OK?</th>
                        </React.Fragment>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {results.map((scenario, si) => {
                      // Find best (minimum) nodes for this scenario
                      const successAlgos = scenario.algorithms.filter(a => a.success_rate > 0);
                      const minNodes = Math.min(...successAlgos.map(a => a.avg_nodes_explored));

                      return (
                        <tr key={si} style={{
                          borderBottom: '1px solid var(--border-subtle)',
                          background: si % 2 === 0 ? 'transparent' : 'rgba(148,163,184,0.03)',
                        }}>
                          <td style={{
                            padding: '8px 12px', fontWeight: 500,
                            color: 'var(--text-primary)',
                          }}>
                            {scenario.scenario}
                          </td>
                          {selectedAlgos.map(id => {
                            const entry = scenario.algorithms.find(a => a.algorithm === id);
                            if (!entry) return (
                              <React.Fragment key={id}>
                                <td colSpan={3} style={{ textAlign: 'center', color: 'var(--text-tertiary)', borderLeft: '1px solid var(--border-subtle)' }}>—</td>
                              </React.Fragment>
                            );
                            const isBest = entry.avg_nodes_explored === minNodes && entry.success_rate > 0;
                            return (
                              <React.Fragment key={id}>
                                <td style={{
                                  textAlign: 'center', padding: '8px 6px',
                                  fontFamily: 'var(--font-mono)', fontSize: '0.8rem',
                                  color: isBest ? ALGO_COLORS[id] : 'var(--text-secondary)',
                                  fontWeight: isBest ? 700 : 400,
                                  borderLeft: '1px solid var(--border-subtle)',
                                }}>
                                  {entry.avg_nodes_explored}
                                </td>
                                <td style={{
                                  textAlign: 'center', padding: '8px 6px',
                                  fontFamily: 'var(--font-mono)', fontSize: '0.8rem',
                                  color: 'var(--text-secondary)',
                                }}>
                                  {entry.avg_cost || '—'}
                                </td>
                                <td style={{
                                  textAlign: 'center', padding: '8px 6px',
                                  fontSize: '0.9rem',
                                }}>
                                  {entry.success_rate >= 1 ? '✅' : entry.success_rate > 0 ? '⚠️' : '❌'}
                                </td>
                              </React.Fragment>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default BenchmarksPage;

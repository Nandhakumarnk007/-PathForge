/* PathForge — Scenario Library Page
   ====================================
   Browse pre-built and saved scenarios.
   Click any scenario to load it into the planner.
*/

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { getPrebuiltScenarios, generateEnvironment } from '../services/api';
import type { ScenarioPreset } from '../types';

const SCENARIO_ICONS: Record<string, string> = {
  open_grid: '🟩',
  dense_maze: '🧩',
  terrain_map: '🏔️',
  narrow_corridor: '🏗️',
  large_sparse: '🌌',
};

const ScenarioLibraryPage: React.FC = () => {
  const [scenarios, setScenarios] = useState<ScenarioPreset[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const load = async () => {
      try {
        const resp = await getPrebuiltScenarios();
        setScenarios(resp.scenarios);
      } catch (err) {
        console.error(err);
      }
      setLoading(false);
    };
    load();
  }, []);

  const handleSelectScenario = useCallback(async (scenario: ScenarioPreset) => {
    try {
      await generateEnvironment({
        type: scenario.type,
        rows: scenario.rows,
        cols: scenario.cols,
        connectivity: scenario.type === 'maze' ? 4 : 8,
        obstacle_density: scenario.obstacle_density,
        seed: scenario.seed,
      });
      // Navigate to planner
      navigate('/planner');
    } catch (err) {
      console.error(err);
    }
  }, [navigate]);

  if (loading) {
    return (
      <div className="empty-state" style={{ flex: 1 }}>
        <div className="spinner" />
        <div className="empty-state-title">Loading Scenarios...</div>
      </div>
    );
  }

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: 24 }}>
      <div style={{ maxWidth: 1000, margin: '0 auto' }}>
        <h2 style={{
          fontSize: '1.3rem',
          fontWeight: 700,
          marginBottom: 8,
          background: 'linear-gradient(135deg, var(--accent-primary-light), var(--accent-secondary))',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
        }}>
          Pre-built Scenarios
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: 24 }}>
          Each scenario is designed to highlight different algorithmic behavior.
          Click any card to load it into the Path Planner.
        </p>

        <div className="scenario-grid">
          {scenarios.map(scenario => (
            <div
              key={scenario.id}
              className="scenario-card"
              onClick={() => handleSelectScenario(scenario)}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <span style={{ fontSize: '1.5rem' }}>{SCENARIO_ICONS[scenario.id] || '📋'}</span>
                <h3 style={{ color: 'var(--text-primary)' }}>{scenario.name}</h3>
              </div>
              <p>{scenario.description}</p>
              <div style={{ display: 'flex', gap: 6, marginTop: 12 }}>
                <span className="badge badge-primary">{scenario.rows}×{scenario.cols}</span>
                <span className="badge badge-warning">{scenario.type}</span>
                {scenario.obstacle_density && (
                  <span className="badge badge-danger">{(scenario.obstacle_density * 100).toFixed(0)}% dense</span>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Custom environment section */}
        <h2 style={{
          fontSize: '1.3rem',
          fontWeight: 700,
          marginTop: 40,
          marginBottom: 8,
          color: 'var(--text-primary)',
        }}>
          🎨 Custom Environments
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: 24 }}>
          Create your own environments using the tools in the Path Planner.
        </p>

        <div className="scenario-grid">
          <div
            className="scenario-card"
            onClick={() => navigate('/planner')}
            style={{ borderStyle: 'dashed' }}
          >
            <div style={{ textAlign: 'center' }}>
              <span style={{ fontSize: '2rem' }}>➕</span>
              <h3 style={{ color: 'var(--text-primary)', marginTop: 8 }}>New Environment</h3>
              <p style={{ marginTop: 4 }}>
                Draw obstacles, set terrain, and configure the planning problem from scratch.
              </p>
            </div>
          </div>

          <div
            className="scenario-card"
            onClick={() => navigate('/planner')}
            style={{ borderStyle: 'dashed' }}
          >
            <div style={{ textAlign: 'center' }}>
              <span style={{ fontSize: '2rem' }}>📤</span>
              <h3 style={{ color: 'var(--text-primary)', marginTop: 8 }}>Upload Map Image</h3>
              <p style={{ marginTop: 4 }}>
                Import a PNG/BMP image as an occupancy grid. Black = obstacles, white = free space.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ScenarioLibraryPage;

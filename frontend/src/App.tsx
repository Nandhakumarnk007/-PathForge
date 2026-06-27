/* PathForge — App Shell
   =======================
   Root application with sidebar navigation and routing.
   Premium dark theme with glassmorphism design.
*/

import React from 'react';
import { BrowserRouter, Routes, Route, NavLink, Navigate } from 'react-router-dom';
import {
  Route as RouteIcon, GitBranch, BarChart3,
  Map, Users, Cpu, BookOpen, Sparkles,
} from 'lucide-react';
import PlannerPage from './pages/PlannerPage';
import AlgorithmRacePage from './pages/AlgorithmRacePage';
import ScenarioLibraryPage from './pages/ScenarioLibraryPage';
import MLEnhancementPage from './pages/MLEnhancementPage';
import MultiAgentPage from './pages/MultiAgentPage';
import BenchmarksPage from './pages/BenchmarksPage';
import './index.css';

const App: React.FC = () => {
  return (
    <BrowserRouter>
      <div className="app-layout">
        {/* Sidebar */}
        <aside className="sidebar">
          {/* Logo */}
          <div className="sidebar-header">
            <div className="sidebar-logo">
              <div className="sidebar-logo-icon">⚡</div>
              <div className="sidebar-logo-text">
                <h1>PathForge</h1>
                <span>Motion Planning Platform</span>
              </div>
            </div>
          </div>

          {/* Navigation */}
          <nav className="sidebar-nav">
            <div className="sidebar-section-label">Planning</div>
            <NavLink to="/planner" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
              <RouteIcon size={18} /> Path Planner
            </NavLink>
            <NavLink to="/scenarios" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
              <Map size={18} /> Scenarios
            </NavLink>
            <NavLink to="/compare" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
              <GitBranch size={18} /> Algorithm Race
            </NavLink>

            <div className="sidebar-section-label">Intelligence</div>
            <NavLink to="/ml" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
              <Sparkles size={18} /> ML Enhancement
            </NavLink>
            <NavLink to="/multiagent" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
              <Users size={18} /> Multi-Agent
            </NavLink>

            <div className="sidebar-section-label">Analysis</div>
            <NavLink to="/benchmarks" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
              <BarChart3 size={18} /> Benchmarks
            </NavLink>

            <div className="sidebar-section-label">Learn</div>
            <NavLink to="/tutorial" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
              <BookOpen size={18} /> Tutorial
            </NavLink>
          </nav>

          {/* Footer */}
          <div className="sidebar-footer">
            <div className="sidebar-footer-badge">
              <span className="dot" />
              Engine Ready
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="main-content">
          {/* Header */}
          <header className="main-header">
            <Routes>
              <Route path="/planner" element={<span className="main-header-title">🧭 Path Planner</span>} />
              <Route path="/scenarios" element={<span className="main-header-title">🗺️ Scenarios</span>} />
              <Route path="/compare" element={<span className="main-header-title">🏁 Algorithm Race</span>} />
              <Route path="/ml" element={<span className="main-header-title">🧠 ML Enhancement</span>} />
              <Route path="/multiagent" element={<span className="main-header-title">👥 Multi-Agent Planning</span>} />
              <Route path="/benchmarks" element={<span className="main-header-title">📊 Benchmarks</span>} />
              <Route path="/tutorial" element={<span className="main-header-title">📖 Tutorial</span>} />
              <Route path="*" element={<span className="main-header-title">PathForge</span>} />
            </Routes>
            <div className="main-header-actions">
              <span className="badge badge-success">
                <Cpu size={12} /> v2.0
              </span>
            </div>
          </header>

          {/* Routes */}
          <Routes>
            <Route path="/" element={<Navigate to="/planner" replace />} />
            <Route path="/planner" element={<PlannerPage />} />

            <Route path="/scenarios" element={<ScenarioLibraryPage />} />
            <Route path="/compare" element={<AlgorithmRacePage />} />
            <Route path="/ml" element={<MLEnhancementPage />} />
            <Route path="/multiagent" element={<MultiAgentPage />} />
            <Route path="/benchmarks" element={<BenchmarksPage />} />
            <Route path="/tutorial" element={<TutorialPage />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
};


// Tutorial page with quick-start guide
const TutorialPage: React.FC = () => (
  <div style={{ flex: 1, overflow: 'auto', padding: 32 }}>
    <div style={{ maxWidth: 700, margin: '0 auto' }}>
      <h2 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: 24, color: 'var(--text-primary)' }}>
        🎓 Getting Started with PathForge
      </h2>

      <div className="card" style={{ marginBottom: 16 }}>
        <h3 style={{ color: 'var(--accent-secondary)', marginBottom: 8 }}>Step 1: Generate an Environment</h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.7 }}>
          Go to the <strong>Path Planner</strong> page. In the right panel, choose a map type
          (Random, Maze, or Terrain), set the grid size, and click <strong>Generate</strong>.
          You'll see the grid appear on the canvas.
        </p>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <h3 style={{ color: 'var(--accent-secondary)', marginBottom: 8 }}>Step 2: Place Start & Goal</h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.7 }}>
          Click the <strong>🟢 Start</strong> tool, then click a free cell on the grid.
          Then click <strong>🔴 Goal</strong> and click another free cell. You can also
          draw obstacles with the <strong>⬛ Wall</strong> tool.
        </p>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <h3 style={{ color: 'var(--accent-primary-light)', marginBottom: 8 }}>Step 3: Choose an Algorithm</h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.7 }}>
          Select <strong>Dijkstra</strong>, <strong>A*</strong>, or <strong>D* Lite</strong>.
          For A*, you can also choose a heuristic (try Octile!) and adjust the weight slider.
          Weight = 0 acts like Dijkstra, weight {'>'} 1 is Weighted A* (faster but suboptimal).
        </p>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <h3 style={{ color: 'var(--color-path)', marginBottom: 8 }}>Step 4: Run or Step Through</h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.7 }}>
          Click <strong>▶ Run</strong> to watch the algorithm animate — visited nodes light up
          purple, the frontier glows green, and the final path appears in gold.
          Use <strong>⏭ Step</strong> to advance one node at a time and watch the priority queue update.
        </p>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <h3 style={{ color: 'var(--accent-tertiary)', marginBottom: 8 }}>💡 What to Observe</h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.7 }}>
          • <strong>Dijkstra</strong> expands outward like a flood — it explores equally in all directions.<br/>
          • <strong>A*</strong> is pulled toward the goal by the heuristic — notice fewer visited nodes!<br/>
          • Try the same map with different heuristics and weights to see the tradeoff.<br/>
          • The <strong>Terrain Cost Map</strong> shows how Dijkstra finds the cheapest route, not just the shortest.
        </p>
      </div>
    </div>
  </div>
);

export default App;

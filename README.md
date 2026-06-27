# PathForge ⚡

### Advanced Motion Planning Research & Deployment Platform

PathForge is a professional-grade computational motion planning platform that seamlessly bridges the gap between **classical graph-search algorithms** (Dijkstra's, A*, D* Lite, RRT, PRM) and **modern ML enhancements** (Neural Network Heuristics, XGBoost predictability). It is designed specifically for robotics students, autonomous vehicle researchers, and game AI engineers.

## 🌟 Key Features

### 🧭 Core Planning Engine
- **Classical Solvers:** Dijkstra, A* (with 5 heuristics and weighted adjustments), D* Lite (dynamic replanning on obstacle discovery).
- **Sampling Solvers:** RRT, RRT* (optimal rewiring), PRM (Probabilistic Roadmaps), and APF (Artificial Potential Fields).
- **Interactive Visualizer:** High-performance Konva.js canvas rendering up to 200x200 grids with pan, zoom, and live cell editing.
- **Step-Through Debugger:** Advance planning algorithms node-by-node while watching the underlying priority queue state update in real-time.

### 👥 Multi-Agent Cooperative Planning
- **Prioritized Time-Space A\*:** Run cooperative pathfinding for up to 6 agents simultaneously.
- **Dynamic Obstacle Avoidance:** Higher priority agents create spatio-temporal reservations, allowing subsequent agents to naturally "wait" at intersections to prevent collisions.

### 🧠 ML Enhancement Dashboard
- **Learned Heuristics:** Train surrogate 3-layer MLPs on geometric features to generate environment-specific heuristics, reducing node exploration overhead by 30-70%.
- **Pattern Recognition & A/B Testing:** Side-by-side execution demonstrating classical geometric distance vs. machine-learning biased graph search paths.

### 📊 Comprehensive Benchmarking Suite
- **Algorithm Race:** Pit multiple algorithms against each other simultaneously with real-time race visuals.
- **Automated Reporting:** Run robust trial loops across diverse topological environments (Open, Maze, Dense, Terrain) and export aggregate metrics (Nodes Explored, Planning Time, Cost Optimality, Success Rate) to CSV reports.

---

## 🛠️ Typical Workflow

1. **Environment Setup:** Start by generating a Random Grid, Maze, or continuous Terrain cost-map. Alternatively, upload an occupancy grid image (PNG/BMP).
2. **Experimentation:** Place your Start & Goal nodes. Select **A*** and run the visualizer to trace how the frontier expands.
3. **Multi-Agent Simulation:** Navigate to the **Multi-Agent** lab. Drop multiple conflict-prone start/goal pairs and watch the time-space algorithm organically weave them together without collisions.
4. **Analytics & Validation:** Head to the **Benchmarks** tab. Select your competing algorithms, run the full 10-scenario suite, and export the generated `.csv` report to validate pathing efficiency for your specific use-case.

---

## 🚀 Installation & Quick Start

### Prerequisites
- Docker & Docker Compose (Recommended)
- Node.js 18+ (For manual frontend)
- Python 3.11+ (For manual backend)

### Option 1: Docker (Recommended)
Run the entire suite (PostgreSQL, Redis, FastAPI Engine, React Dashboard) via Docker Compose.

```bash
# Clone the repository and navigate to the project root
git clone https://github.com/pathforge/pathforge.git
cd pathforge

# Launch all microservices in the background
docker-compose up --build -d
```

- **Frontend Dashboard:** http://localhost:5173
- **Backend API:** http://localhost:8000
- **Interactive REST Docs:** http://localhost:8000/docs

*Note: If port 5432 is already occupied on your host, `docker-compose.yml` safely maps the internal Postgres edge to port `5435`.*

### Option 2: Local Development Setup

**1. Start the Backend:**
```bash
cd backend
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

**2. Start the Frontend:**
```bash
cd frontend
npm install
npm run dev
```

---

## 🏗️ Technical Architecture

| Component | Technology Stack |
|-----------|-----------------|
| **Frontend UI** | React 18, Vite, TypeScript, Lucide Icons |
| **Canvas Engine** | Konva.js (2D Hardware Acceleration) |
| **Data Visualization** | Recharts (Radar, Area, Bar) |
| **Backend API** | FastAPI, Python 3.11, Pydantic |
| **Graph Operations** | NumPy, SciPy, custom Priority Queues |
| **Datastore** | PostgreSQL 16 (Scenarios), Redis 7 (Queues) |

## 📝 License
MIT License — Free for education, academic research, and commercial prototyping.

# NeuroGrid AI — Smart City Digital Twin

NeuroGrid AI is an interactive, data-driven smart-city digital twin prototype. It combines a procedural 3D city, operational telemetry, geospatial-style zone analytics, scenario simulation, and explainable forecasting workflows.

## Current capabilities
- Interactive 3D city scene with selectable districts and infrastructure markers.
- City operations overview for mobility, air quality, energy, and water.
- Simulated streaming telemetry clearly labelled as simulation.
- District-level KPI exploration and trend visualizations.
- What-if controls for traffic and energy demand.
- Python FastAPI backend with health, city, telemetry, analytics, and forecast endpoints.
- Reproducible demo data and baseline forecasting model.


## Advanced 3D / GIS layer
- Procedural elevated terrain mesh, detailed building facades, street furniture, trees, water feature, bridge, lighting, and animated traffic.
- Toggleable OpenStreetMap context layer: fetches building footprints and selected road classes for an approximately 850 m sample area centred on New Delhi (28.6139, 77.2090).
- OSM building heights use `height` / `building:levels` tags when present, with a documented visual fallback.
- Geographic coordinates are projected into the local 3D scene for visualization.
- OSM is an external community data source and requires network access. The scene falls back to its synthetic demo city if the service is unavailable.
- The terrain in this prototype is procedurally shaped, not a surveyed elevation/DEM surface. The OSM layer is a map-context overlay, not a complete city-scale cadastral model.

### OpenStreetMap attribution
Map geometry is queried from the OpenStreetMap Overpass API. © OpenStreetMap contributors, licensed under the Open Database License (ODbL). See https://www.openstreetmap.org/copyright and https://opendatacommons.org/licenses/odbl/.
\n## Architecture
- `frontend/`: React + TypeScript + Vite + Three.js / React Three Fiber.
- `backend/`: FastAPI, Pandas, NumPy, scikit-learn.
- `data/`: documented sample data and generation scripts.

## Run locally

### Frontend
```bash
cd frontend
npm install
npm run dev
```

### Backend
```bash
cd backend
python -m venv .venv
# Windows: .venv\\Scripts\\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Set `VITE_API_URL=http://localhost:8000` in `frontend/.env` if needed.

## Data integrity
The default experience uses generated demonstration telemetry. It is not connected to a live municipal control system and must not be represented as real-time city infrastructure data. Replace the demo adapters with verified city/IoT sources before operational use.

## Validation
Run frontend checks with `npm run build`. Run backend tests with `pytest` from `backend/`.

## License
MIT

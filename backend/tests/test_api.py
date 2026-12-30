from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "healthy"

def test_city_has_districts():
    response = client.get("/api/city")
    assert response.status_code == 200
    assert len(response.json()["districts"]) >= 4

def test_telemetry_is_bounded():
    response = client.get("/api/telemetry?points=500")
    assert response.status_code == 200
    assert response.json()["count"] == 168

def test_forecast():
    response = client.get("/api/forecast/traffic?horizon=6")
    assert response.status_code == 200
    assert len(response.json()["predictions"]) == 6

def test_simulation():
    response = client.post("/api/simulate", json={
        "district_id": "central",
        "traffic_delta": 10,
        "energy_delta": 5,
        "horizon_hours": 24
    })
    assert response.status_code == 200
    assert response.json()["projected_pressure_score"] > 0

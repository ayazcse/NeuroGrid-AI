from app.city_brain import CityBrain, SCENARIOS


def test_registers_all_twenty_specialist_agents():
    brain = CityBrain()
    snapshot = brain.snapshot()
    assert snapshot["agent_count"] == 20
    assert len(snapshot["agents"]) == 20
    assert len({agent["id"] for agent in snapshot["agents"]}) == 20


def test_peak_traffic_command_executes_coordinated_actions():
    brain = CityBrain()
    result = brain.run("Optimise peak-hour traffic", scenario="peak_traffic", request_id="traffic-test-0001")
    assert result["status"] == "completed"
    assert result["agents_invoked"] == len(SCENARIOS["peak_traffic"]["agents"])
    assert result["scene_effects"]["signal_plan"] == "adaptive_demand_balanced"
    assert result["scene_effects"]["vehicle_reroutes"] >= 8
    assert result["snapshot"]["revision"] == 1
    assert result["snapshot"]["messages"]
    assert any(message["from"] == "traffic" and message["to"] == "vehicle" for message in result["snapshot"]["messages"])


def test_duplicate_command_is_idempotent():
    brain = CityBrain()
    first = brain.run("Reduce electricity consumption", scenario="power_shortage", request_id="power-test-0001")
    second = brain.run("Reduce electricity consumption", scenario="power_shortage", request_id="power-test-0001")
    assert first["status"] == "completed"
    assert second["duplicate"] is True
    assert brain.snapshot()["revision"] == 1


def test_rain_scenario_changes_shared_flood_state():
    brain = CityBrain()
    result = brain.run("Prepare city for heavy rainfall", scenario="heavy_rain", request_id="rain-test-0001")
    assert result["scene_effects"]["rainfall_mm"] >= 42
    assert result["scene_effects"]["flood_risk"] > 12
    assert result["scene_effects"]["signal_plan"] == "rain_safe_extended_clearance"


def test_full_optimisation_invokes_every_agent():
    brain = CityBrain()
    result = brain.run("Run complete autonomous city optimisation", scenario="full_optimisation", request_id="full-test-0001")
    assert result["agents_invoked"] == 20
    assert result["results"][-1]["agent_id"] == "chief"
    assert all(agent["tasks_completed"] == 1 for agent in brain.snapshot()["agents"])


def test_empty_command_is_rejected():
    brain = CityBrain()
    try:
        brain.run("   ")
    except ValueError as exc:
        assert "empty" in str(exc).lower()
    else:
        raise AssertionError("Expected empty command to be rejected")


def test_operator_command_routes_to_expected_scenario():
    brain = CityBrain()
    traffic = brain.run("Optimise city traffic", request_id="traffic-infer-0001")
    assert traffic["scenario"]["id"] == "peak_traffic"
    infrastructure = brain.run("Analyse infrastructure health", request_id="infra-infer-0001")
    assert infrastructure["scenario"]["id"] == "infrastructure_health"


def test_agent_failure_does_not_abort_other_agents():
    brain = CityBrain()
    original = brain._execute_agent

    def fail_traffic(agent_id, command_id, context):
        if agent_id == "traffic":
            raise RuntimeError("synthetic test failure")
        return original(agent_id, command_id, context)

    brain._execute_agent = fail_traffic
    result = brain.run("Optimise city traffic", scenario="peak_traffic", request_id="recovery-test-0001")
    assert result["status"] == "completed_with_errors"
    assert any(item["status"] == "failed" for item in result["results"])
    assert result["snapshot"]["revision"] == 1


def test_snapshot_tracks_command_ids_for_restart_idempotency():
    brain = CityBrain()
    brain.run("Optimise city traffic", request_id="restart-safe-command-001")
    snapshot = brain.snapshot()
    assert "restart-safe-command-001" in snapshot["executed_commands"]


def test_expansion_engine_measures_cross_system_scenario_and_replays():
    from app.twin_expansion import TwinExpansionEngine
    brain = CityBrain()
    engine = TwinExpansionEngine(brain)
    result = engine.simulate("monsoon_flood", intensity=1.2, horizon_years=0)
    assert result["data_mode"] == "synthetic_simulation"
    assert "underground" in result["affected_systems"]
    assert "disaster" in result["affected_systems"]
    assert result["deltas"]["flood_exposure_pct"] > 0
    assert result["agents_coordinated"] >= 5
    frame = engine.replay(1)
    assert frame["scenario"] == "monsoon_flood"
    assert brain.snapshot()["state"]["expansion_state"]["revision"] == 1


def test_expansion_engine_rejects_invalid_scenario_and_bounds():
    from app.twin_expansion import TwinExpansionEngine
    engine = TwinExpansionEngine(CityBrain())
    import pytest
    with pytest.raises(ValueError):
        engine.simulate("not-a-scenario")
    with pytest.raises(ValueError):
        engine.simulate("baseline", intensity=2.5)
    with pytest.raises(ValueError):
        engine.simulate("future_2035", horizon_years=31)


def test_expansion_power_failure_updates_grid_and_storage_metrics():
    from app.twin_expansion import TwinExpansionEngine
    engine = TwinExpansionEngine(CityBrain())
    result = engine.simulate("power_failure", intensity=1.0)
    snapshot = engine.snapshot()
    assert snapshot["energy_model"]["outage_feeders"] == 3
    assert snapshot["energy_model"]["battery_soc_pct"] < 72
    assert result["deltas"]["utility_reliability_pct"] < 0
    assert len(snapshot["maintenance_forecast"]) == 8

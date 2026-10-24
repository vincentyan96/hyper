from compute.scenario import scenario_inputs

BANDS = [10, 12, 15, 18, 22]


def test_scenarios_from_reported_eps_and_own_history():
    eps = [1, 1, 1, 1, 2, 2, 2, 3]  # TTMs: 4, 5, 6, 7, 9
    s = scenario_inputs(eps, BANDS)
    assert s["eps"] == {"low": 4, "base": 9, "high": 12}
    assert s["pe"] == {"low": 12, "base": 15, "high": 18}


def test_high_is_never_below_base():
    s = scenario_inputs([3, 3, 3, 1], BANDS)
    assert s["eps"]["high"] == s["eps"]["base"] == 10


def test_no_scenarios_for_losses_or_short_history():
    assert scenario_inputs([-1, -1, 1, 0], BANDS) is None
    assert scenario_inputs([1, 1, 1], BANDS) is None
    assert scenario_inputs([1, 1, 1, 1], None) is None

import pandas as pd
import pytest

from compute.capex import capex_by_year


def test_full_years_and_latest_partial():
    idx = pd.date_range("2024-06-30", periods=10, freq="QE")  # 2024Q2 .. 2026Q3
    cash = pd.DataFrame({"PropertyAndPlantAndEquipment": -10.0, "Depreciation": 8.0}, index=idx)
    income = pd.DataFrame({"Revenue": 100.0}, index=idx)
    rows = capex_by_year(cash, income)
    assert [r["year"] for r in rows] == [2025, 2026]  # 2024 starts mid-year
    assert rows[0] == {"year": 2025, "quarters": 4, "capex": 40.0, "depreciation": 32.0, "capex_to_revenue": pytest.approx(0.1)}
    assert rows[1]["quarters"] == 3 and rows[1]["capex"] == 30.0


def test_missing_parts():
    idx = pd.date_range("2025-03-31", periods=4, freq="QE")
    cash = pd.DataFrame({"PropertyAndPlantAndEquipment": -5.0}, index=idx)
    rows = capex_by_year(cash, pd.DataFrame())
    assert rows[0]["depreciation"] is None and rows[0]["capex_to_revenue"] is None
    assert capex_by_year(pd.DataFrame(), pd.DataFrame()) == []

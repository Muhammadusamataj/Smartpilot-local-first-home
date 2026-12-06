import datetime as dt
import json

import pytest

import energy_ledger as ledger


def ts(*args):
    return dt.datetime(*args).timestamp()


@pytest.fixture(autouse=True)
def fresh(tmp_path):
    ledger.configure(tmp_path)
    yield tmp_path


def test_breaker_units_come_from_the_counter_difference(fresh):
    ledger.record("ff", "First Floor Breaker", now=ts(2026, 12, 7, 13, 0), meter=2768.40)
    ledger.record("ff", "First Floor Breaker", now=ts(2026, 12, 7, 13, 30), meter=2768.90)
    ledger.record("ff", "First Floor Breaker", now=ts(2026, 12, 7, 14, 5), meter=2769.15)
    s = ledger.summary(ts(2026, 12, 7, 14, 10))
    row = s["devices"][0]
    assert row["method"] == "meter"
    # 13:30-14:05 used 0.25 kWh: 30 of those 35 minutes were in the 13:00 hour.
    assert row["hour_kwh"] == pytest.approx(0.25 * 5 / 35, abs=1e-4)
    assert row["today_kwh"] == pytest.approx(0.75)
    assert row["week_kwh"] == pytest.approx(0.75) and row["month_kwh"] == pytest.approx(0.75)
    by_hour = {h["hour"]: h["kwh"] for h in s["hours"]}
    assert by_hour["2026-12-07T13"] == pytest.approx(0.5 + 0.25 * 30 / 35, abs=1e-4)
    assert by_hour["2026-12-07T14"] == pytest.approx(0.25 * 5 / 35, abs=1e-4)
    # persisted
    saved = json.loads((fresh / ledger.LEDGER_NAME).read_text(encoding="utf-8"))
    assert saved["days"]["2026-12-07"]["ff"] == pytest.approx(0.75)


def test_counter_reset_or_implausible_jump_is_not_counted():
    ledger.record("gf", "GF", now=ts(2026, 12, 7, 10), meter=100.0)
    ledger.record("gf", "GF", now=ts(2026, 12, 7, 10, 5), meter=0.5)    # reset
    ledger.record("gf", "GF", now=ts(2026, 12, 7, 10, 10), meter=900.0)  # jump
    ledger.record("gf", "GF", now=ts(2026, 12, 7, 10, 15), meter=900.2)
    row = ledger.summary(ts(2026, 12, 7, 10, 20))["devices"][0]
    assert row["today_kwh"] == pytest.approx(0.2)


def test_power_samples_integrate_only_across_short_gaps():
    ledger.record("geyser", "Geyser", now=ts(2026, 12, 7, 8, 0), watts=2000)
    ledger.record("geyser", "Geyser", now=ts(2026, 12, 7, 8, 1), watts=2000)   # 60 s
    ledger.record("geyser", "Geyser", now=ts(2026, 12, 7, 8, 30), watts=2000)  # 29 min gap: skipped
    ledger.record("geyser", "Geyser", now=ts(2026, 12, 7, 8, 31), watts=0)     # 60 s ramp down
    row = ledger.summary(ts(2026, 12, 7, 8, 40))["devices"][0]
    assert row["method"] == "power"
    # 2 kW for 60 s + average 1 kW for 60 s = (2000*60 + 1000*60) / 3.6e6
    assert row["today_kwh"] == pytest.approx((2000 * 60 + 1000 * 60) / 3_600_000)


def test_week_starts_monday_and_month_rolls_over():
    ledger.record("ff", "FF", now=ts(2026, 11, 30, 23, 50), meter=10.0)  # Monday Nov 30
    ledger.record("ff", "FF", now=ts(2026, 12, 1, 0, 10), meter=10.4)    # Tuesday Dec 1
    ledger.record("ff", "FF", now=ts(2026, 12, 6, 12, 0), meter=11.4)    # Sunday Dec 6
    s = ledger.summary(ts(2026, 12, 6, 12, 5))
    row = s["devices"][0]
    assert s["week_start"] == "2026-11-30"
    # 23:50-00:10 (0.4 kWh) splits evenly across the month boundary.
    long_hours = (ts(2026, 12, 6, 12) - ts(2026, 12, 1, 0, 10)) / 3600
    assert row["week_kwh"] == pytest.approx(1.4)               # all of it is this week
    assert row["month_kwh"] == pytest.approx(1.4 - 0.2)        # 0.2 belongs to November
    assert row["today_kwh"] == pytest.approx(1.0 * 12 / long_hours, abs=1e-4)


def test_readers_and_helpers_only_accept_documented_profiles():
    assert ledger.meter_kwh({"1": 276860, "13": 1, "16": True}) == pytest.approx(2768.60)
    assert ledger.meter_kwh({"1": True, "19": 4}) is None          # plug switch on DP 1
    assert ledger.meter_kwh({"1": 5}) is None                      # no breaker DPs
    assert ledger.power_w({"18": 8393, "19": 18887, "20": 2242}) == pytest.approx(1888.7)
    assert ledger.power_w({"19": 5}) is None
    ledger.record("x", "X", now=ts(2026, 12, 7, 9), watts=99_999)  # implausible: ignored
    assert ledger.summary(ts(2026, 12, 7, 9, 1))["devices"][0]["today_kwh"] == 0


def test_a_long_gap_is_shared_over_the_hours_and_days_it_covers():
    # Phone slept from 22:30 to 01:30: 3.0 kWh used across midnight.
    ledger.record("ff", "First Floor Breaker", now=ts(2026, 12, 6, 22, 30), meter=100.0)
    ledger.record("ff", "First Floor Breaker", now=ts(2026, 12, 7, 1, 30), meter=103.0)
    s = ledger.summary(ts(2026, 12, 7, 1, 31))
    by_hour = {h["hour"]: h["kwh"] for h in s["hours"]}
    assert by_hour["2026-12-06T22"] == pytest.approx(0.5)
    assert by_hour["2026-12-06T23"] == pytest.approx(1.0)
    assert by_hour["2026-12-07T00"] == pytest.approx(1.0)
    assert by_hour["2026-12-07T01"] == pytest.approx(0.5)
    by_day = {d["day"]: d["kwh"] for d in s["days"]}
    assert by_day["2026-12-06"] == pytest.approx(1.5)
    assert by_day["2026-12-07"] == pytest.approx(1.5)
    # Nothing is lost or invented: the parts add up to the counter difference.
    assert sum(by_day.values()) == pytest.approx(3.0)


def test_total_is_the_device_meter_or_a_never_pruned_local_count():
    ledger.record("ff", "FF", now=ts(2026, 12, 7, 10), meter=2768.40)
    ledger.record("ff", "FF", now=ts(2026, 12, 7, 10, 1), meter=2768.42)
    ledger.record("g", "Geyser", now=ts(2026, 12, 7, 10), watts=1800)
    ledger.record("g", "Geyser", now=ts(2026, 12, 7, 10, 1), watts=1800)
    rows = {r["id"]: r for r in ledger.summary(ts(2026, 12, 7, 10, 2))["devices"]}
    assert rows["ff"]["total_kwh"] == pytest.approx(2768.42)   # exact device counter
    assert rows["g"]["total_kwh"] == pytest.approx(0.03)       # 1.8 kW for one minute
    # Pruning old hours/days never shrinks the lifetime total.
    ledger.record("g", "Geyser", now=ts(2028, 1, 1, 0), watts=0)
    rows = {r["id"]: r for r in ledger.summary(ts(2028, 1, 1, 0, 1))["devices"]}
    assert rows["g"]["total_kwh"] == pytest.approx(0.03)


def test_house_total_counts_only_the_main_breakers_not_the_loads_behind_them():
    t0, t1 = ts(2026, 12, 7, 10), ts(2026, 12, 7, 10, 1)
    ledger.record("ff", "First Floor Breaker", now=t0, meter=100.0)
    ledger.record("ff", "First Floor Breaker", now=t1, meter=100.5)
    ledger.record("gf", "Ground Floor", now=t0, meter=50.0)
    ledger.record("gf", "Ground Floor", now=t1, meter=50.2)
    ledger.record("wt", "Water Tank", now=t0, meter=10.0)
    ledger.record("wt", "Water Tank", now=t1, meter=10.1)
    ledger.record("g", "Geyser", now=t0, watts=1800)
    ledger.record("g", "Geyser", now=t1, watts=1800)
    s = ledger.summary(ts(2026, 12, 7, 10, 2))
    assert sorted(s["mains"]) == ["First Floor Breaker", "Ground Floor"]
    assert s["totals"]["today_kwh"] == pytest.approx(0.7)     # 0.5 + 0.2, no double count
    rows = {r["id"]: r for r in s["devices"]}
    assert rows["g"]["main"] is False and rows["g"]["today_kwh"] == pytest.approx(0.03)
    assert rows["wt"]["main"] is False
    assert s["since"] == "2026-12-07"
    assert sum(d["kwh"] for d in s["days"]) == pytest.approx(0.7)

"""Pure helpers for the HA mylocal_devices integration (no HA required)."""
from __future__ import annotations

import base64
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "custom_components" / "mylocal_devices"))

import pure  # noqa: E402


def _packed(voltage_word: int, current_word: int, power_word: int) -> str:
    raw = bytes([
        (voltage_word >> 8) & 0xFF, voltage_word & 0xFF,  # bytes 0-1
        0,                                               # byte 2 (unused)
        (current_word >> 8) & 0xFF, current_word & 0xFF,  # bytes 3-4
        0,                                               # byte 5 (unused)
        (power_word >> 8) & 0xFF, power_word & 0xFF,      # bytes 6-7
    ])
    return base64.b64encode(raw).decode("ascii")


def test_decode_phase_dp_uses_localtuya_formula():
    value = _packed(2396, 1500, 2500)
    assert pure.is_base64_dp(value)
    decoded = pure.decode_base64_dp(value)
    assert decoded["voltage"] == pytest.approx(239.6)
    assert decoded["current"] == pytest.approx(1.5)
    assert decoded["power"] == pytest.approx(2.5)


def test_decode_ignores_non_phase_values():
    assert pure.decode_base64_dp("on") == {}
    assert pure.decode_base64_dp("") == {}
    assert pure.is_phase_code({"code": "phase_a"})
    assert not pure.is_phase_code({"code": "switch_1"})


def test_documented_dp_profiles_label_real_devices():
    meter = pure.merge_live_points(
        [{"dp": "18", "code": "18", "type": "integer"}],
        [
            {"dp": "18", "code": "18", "value": 8393},
            {"dp": "19", "code": "19", "value": 18887},
            {"dp": "20", "code": "20", "value": 2242},
        ],
    )
    by_dp = {point["dp"]: point for point in meter}
    assert by_dp["18"]["code"] == "cur_current"
    assert (by_dp["18"]["unit"], by_dp["18"]["scale"]) == ("A", 3)
    assert by_dp["19"]["code"] == "cur_power"
    assert (by_dp["19"]["unit"], by_dp["19"]["scale"]) == ("W", 1)
    assert by_dp["20"]["code"] == "cur_voltage"

    phase = pure.merge_live_points(
        [{"dp": "6", "code": "6", "type": "string"}],
        [{"dp": "6", "code": "6", "value": "CToAPQYADpQ="}],
    )
    assert phase[0]["code"] == "phase_a"
    # A real backend code must never be overwritten by the documentation map.
    named = pure.merge_live_points(
        [{"dp": "18", "code": "my_custom_code", "type": "integer"}],
        [{"dp": "19", "code": "19", "value": 1}],
    )
    assert named[0]["code"] == "my_custom_code"

    # Water Tank: no phase DP and no dp18, but numeric dp1 + dp13 - still an
    # energy profile, not a switch profile.
    tank = pure.merge_live_points(
        [
            {"dp": "1", "code": "1", "type": "integer"},
            {"dp": "13", "code": "13", "type": "integer"},
            {"dp": "16", "code": "switch_16", "type": "boolean"},
        ],
        [{"dp": "1", "code": "1", "value": 12476}],
    )
    tank_codes = {point["dp"]: point["code"] for point in tank}
    assert tank_codes["1"] == "forward_energy_total"
    assert tank_codes["13"] == "balance_energy"


def test_webview_decoder_uses_the_same_formula():
    """Source parity guard: the app must not invent a different scaling."""
    source = (
        Path(__file__).resolve().parents[1]
        / "tools/lovable_full_live/local-backend-adapter.ts"
    ).read_text(encoding="utf-8")
    assert "export function decodePhaseDp" in source
    assert "byte(0) << 8) | byte(1)) / 10" in source
    assert "byte(3) << 8) | byte(4)) / 1000" in source
    assert "byte(6) << 8) | byte(7)) / 1000" in source
    assert 'failure("read_only_measurement")' in source
    assert 'code: "cur_current", unit: "A", scale: 3' in source
    assert 'code: "cur_power", unit: "W", scale: 1' in source
    assert 'code: "cur_voltage", unit: "V", scale: 1' in source
    assert '"6": { code: "phase_a" }' in source


def test_device_history_presentation():
    root = Path(__file__).resolve().parents[1]
    store = (root / "tools/lovable_full_live/store.tsx").read_text(encoding="utf-8")
    sheet = (root / "tools/lovable_full_live/DeviceSheet.tsx").read_text(encoding="utf-8")
    assert "function sampleHistory(" in store
    assert "HISTORY_KEY" in store
    assert "deviceHistory" in store
    assert "Show raw data points" in sheet
    assert "Hide raw data points" in sheet
    assert "Device history" in sheet
    assert "Last ON" in sheet and "Last OFF" in sheet
    assert "Not a billing meter" in sheet
    api = (root / "tools/lovable_full_live/backend-api.ts").read_text(encoding="utf-8")
    assert "/key rotated/i.test(error)" in store
    assert "autoRenewHaierKeys(true)" in store
    assert "autoRenewHaierKeys(force = false)" in api


def test_auto_download_never_installs_by_itself():
    root = Path(__file__).resolve().parents[1]
    store = (root / "tools/lovable_full_live/store.tsx").read_text(encoding="utf-8")
    settings = (root / "tools/lovable_full_live/settings.tsx").read_text(encoding="utf-8")
    bridge = (
        root / "android_offline/app/src/main/java/com/example/tuyalocalkey/offline/OfflineActivity.java"
    ).read_text(encoding="utf-8")
    manager = (
        root / "android_offline/app/src/main/java/com/example/tuyalocalkey/offline/UpdateManager.java"
    ).read_text(encoding="utf-8")
    prepare = manager.split("public static void prepare(", 1)[1].split(
        "public static void install(", 1)[0]
    assert 'nativeCall("PilotNative", "prepareUpdate")' in store
    assert "is ready" in store
    assert "Downloaded update" in settings
    assert "UpdateManager.prepare" in bridge
    assert "launchInstall" not in prepare
    assert "launchInstall" in manager.split("public static void install(", 1)[1]


def test_carry_phase_keeps_a_measured_report_for_ten_minutes_only():
    cache = {}
    live = {"6": "CToAPQYADpQ=", "1": 276860}
    pure.carry_phase(live, cache, "ff", now=100.0)
    assert cache["ff"] == ("CToAPQYADpQ=", 100.0)
    later = {"1": 276861}
    assert pure.carry_phase(later, cache, "ff", now=699.0) == 599.0
    assert later["6"] == "CToAPQYADpQ="          # within 600 s: carried
    stale = {"1": 276862}
    assert pure.carry_phase(stale, cache, "ff", now=701.0) is None
    assert "6" not in stale                       # older: nothing shown
    other = {"1": 5}
    pure.carry_phase(other, cache, "gf", now=701.0)
    assert "6" not in other                       # never borrowed across devices


def test_phase_sensor_reads_only_live_values_never_cloud():
    source = (Path(__file__).resolve().parents[1] / "custom_components/mylocal_devices/sensor.py").read_text(encoding="utf-8")
    phase = source.split("class MyLocalPhaseSensor", 1)[1].split("class MyLocalDiagnosticsSensor", 1)[0]
    assert "live_values(device).get(self._dp)" in phase
    assert "point_value(" not in phase


def test_energy_sensors_feed_ha_energy_from_the_addon_ledger():
    root = Path(__file__).resolve().parents[1] / "custom_components/mylocal_devices"
    sensor = (root / "sensor.py").read_text(encoding="utf-8")
    energy = sensor.split("class MyLocalEnergySensor", 1)[1]
    # One lifetime "total increasing" sensor for the HA Energy dashboard...
    assert '"total": ("Energy", "total_kwh")' in sensor
    assert "SensorStateClass.TOTAL_INCREASING" in energy and 'if period == "total"' in energy
    assert "UnitOfEnergy.KILO_WATT_HOUR" in energy and "SensorDeviceClass.ENERGY" in energy
    # ...plus the add-on's own hour/day/week/month rollups.
    for field in ("hour_kwh", "today_kwh", "week_kwh", "month_kwh"):
        assert f'"{field}"' in sensor
    assert '("pro", "19HFAB T3 Pro"), ("ff", "FF Haier 19HFAB T3")' in sensor
    init = (root / "__init__.py").read_text(encoding="utf-8")
    assert '"/api/local/energy"' in init
    assert 'return {"devices": devices, "energy":' in init


@pytest.mark.parametrize("url, internal", [
    ("http://172.30.33.1:8000", True), ("http://172.30.33.0:8000", True),
    ("http://172.30.32.5:8000", True), ("http://192.168.100.242:8000", False),
    ("http://100.101.102.103:8000", False), ("http://addon.local:8000", False), ("", False),
])
def test_only_supervisor_internal_addresses_are_re_resolved(url, internal):
    assert pure.is_supervisor_internal_url(url) is internal


def test_setup_re_resolves_an_auto_detected_addon_address():
    init = (Path(__file__).resolve().parents[1] / "custom_components/mylocal_devices/__init__.py").read_text(encoding="utf-8")
    setup = init.split("async def async_setup_entry", 1)[1]
    assert "is_supervisor_internal_url(base_url)" in setup
    assert "await resolve_base_url(hass)" in setup
    assert "async_update_entry" in setup


def test_average_power_from_the_breaker_counter():
    samples = []
    assert pure.avg_power(samples, 2784.00, now=0.0) is None            # need >= 150 s
    assert pure.avg_power(samples, 2784.04, now=60.0) is None
    watts, window = pure.avg_power(samples, 2784.12, now=180.0)          # 0.12 kWh in 180 s
    assert window == 180.0 and watts == pytest.approx(2400.0)
    assert pure.avg_power(samples, 10.0, now=240.0) is None             # counter reset: restart
    assert pure.meter_kwh({"1": 278400, "13": 1}) == pytest.approx(2784.0)
    assert pure.meter_kwh({"1": True}) is None

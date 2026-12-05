"""Source guards for the v1.36 live-UI reliability/UX changes (no hardware).

These pin behaviour that is easy to lose in a later rebuild or AI edit:
  - command controls are never disabled just because a background refresh is
    running (that silently dropped taps, and locked every button while a
    refresh hung); commands wait for the sweep instead;
  - readings show their age and mark stale ones with text + icon, not colour;
  - an all-devices outage is explained instead of a bare "0 of N";
  - the two-tap window shows a live countdown and keeps its audited 4.5 s;
  - the Devices subtitle counts real devices instead of a hard-coded "7".
"""

from __future__ import annotations

import re
from pathlib import Path

OVERLAY = Path(__file__).resolve().parents[1] / "tools" / "lovable_full_live"


def read(name: str) -> str:
    return (OVERLAY / name).read_text(encoding="utf-8")


def test_command_controls_are_not_gated_on_background_refresh():
    for name in ("devices.tsx", "DeviceSheet.tsx", "AcControl.tsx"):
        source = read(name)
        for match in re.finditer(r"disabled=\{([^}]*)\}", source):
            condition = match.group(1)
            if 'connection.state === "refreshing"' in condition:
                # Only the refresh buttons themselves may be disabled while refreshing.
                window = source[match.end(): match.end() + 400]
                assert "refresh" in window.lower() or "reloadAll" in window, (name, condition)
    card = read("devices.tsx").split("function CardPowerToggle", 1)[1].split("\nfunction ", 1)[0]
    assert 'connection.state === "refreshing"' not in card


def test_commands_wait_for_an_inflight_sweep_and_read_back_after():
    store = read("store.tsx")
    assert "const afterSweep = useCallback(" in store
    assert "await refreshInFlight.current;" in store
    for call in ("liveAdapter.sendCommand(", "liveAdapter.sendDp(",
                 "liveAdapter.setAcControlMode(", "liveAdapter.resumeAuto("):
        before = store.split(call, 1)[0][-200:]
        assert "await afterSweep();" in before, call
    assert store.count("if (result.delivered) await readBack();") == 4
    assert "if (result.delivered) await refreshDevices();" not in store


def test_reading_age_marks_stale_readings_without_colour_only():
    prim = read("primitives.tsx")
    assert "export function ReadingAge(" in prim
    assert "export const STALE_AFTER_MS = 3 * 60_000;" in prim
    assert 't("ago_stale")' in prim and "AlertTriangle" in prim
    for name in ("devices.tsx", "index.tsx", "DeviceSheet.tsx"):
        assert "<ReadingAge value=" in read(name), name
    i18n = read("i18n.ts")
    assert i18n.count("ago_stale:") == 2 and i18n.count("ago_min:") == 2


def test_outage_banner_explains_all_devices_down():
    prim = read("primitives.tsx")
    assert "export function OutageBanner(" in prim
    assert 'role="status"' in prim
    assert 'connection.state !== "degraded"' in prim
    assert "<OutageBanner />" in read("index.tsx")
    assert "<OutageBanner />" in read("devices.tsx")
    i18n = read("i18n.ts")
    assert i18n.count("outage_title:") == 2
    home = read("index.tsx")
    # The backend answering while devices do not is not "backend unavailable".
    assert "Local backend running · no device answered" in home


def test_two_tap_window_counts_down_and_keeps_4_5_seconds():
    prim = read("primitives.tsx")
    assert "export function useCountdown(" in prim
    devices = read("devices.tsx")
    assert "const ARM_WINDOW_MS = 4500;" in devices
    assert "Confirm · ${secondsLeft}s" in devices
    sheet = read("DeviceSheet.tsx")
    assert "useCountdown(armed, 4500)" in sheet
    assert "Tap again within {secondsLeft}s to send." in sheet
    assert 'data-critical={device.requiresApproval ? "true" : undefined}' in devices


def test_devices_subtitle_counts_real_devices():
    i18n = read("i18n.ts")
    assert '"7 devices across' not in i18n and "ke 7 devices" not in i18n
    assert "{n} devices across" in i18n
    assert 't("devices_sub", { n: devices.length })' in read("devices.tsx")


def test_compact_list_keeps_guarded_toggle_and_full_sheet():
    devices = read("devices.tsx")
    row = devices.split("function CompactDeviceRow", 1)[1].split("\nfunction ", 1)[0]
    assert "<CardPowerToggle device={device} />" in row
    assert "onOpen" in row and "min-h-11" in row
    assert 'aria-pressed={layout === mode}' in devices


def test_status_widget_is_read_only_and_bounded():
    java = (Path(__file__).resolve().parents[1] / "android_offline/app/src/main/java/com/example/"
            "tuyalocalkey/offline/StatusWidgetProvider.java").read_text(encoding="utf-8")
    code = "\n".join(line for line in java.splitlines() if not line.strip().startswith(("*", "/*", "//")))
    assert '"POST"' not in code and "setDoOutput" not in code
    assert "/command" not in code and "/scenes" not in code and "local_key" not in code
    assert 'connection.setRequestMethod("GET")' in code
    assert 'BASE + "/devices"' in code and 'BASE + "/status?id="' in code
    assert "PendingIntent.FLAG_IMMUTABLE" in code
    assert "goAsync()" in code and "pending.finish()" in code
    assert "DEADLINE_MS = 30_000" in code and "setReadTimeout(TIMEOUT_MS)" in code
    # ON/OFF only from a fresh "ok" status read.
    assert '"ok".equals(status.optString("status"))' in code

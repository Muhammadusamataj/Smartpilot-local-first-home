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
    for name in ("devices.tsx", "DeviceControls.tsx", "DeviceSheet.tsx", "AcControl.tsx"):
        source = read(name)
        for match in re.finditer(r"disabled=\{([^}]*)\}", source):
            condition = match.group(1)
            if 'connection.state === "refreshing"' in condition:
                # Only the refresh buttons themselves may be disabled while refreshing.
                window = source[match.end(): match.end() + 400]
                assert "refresh" in window.lower() or "reloadAll" in window, (name, condition)
    card = read("DeviceControls.tsx").split("function CardPowerToggle", 1)[1].split("\nexport function ", 1)[0]
    assert 'connection.state === "refreshing"' not in card


def test_commands_go_out_at_once_and_read_back_only_that_device():
    store = read("store.tsx")
    # No command is held behind a background sweep (that made taps feel slow).
    assert not re.search(r"await afterSweep\(\);\s+const result", store)
    assert store.count("if (result.delivered) void readBack(deviceId);") == 4
    assert "if (result.delivered) await readBack" not in store
    assert "liveAdapter.readOne(deviceId)" in store
    adapter = read("local-backend-adapter.ts")
    assert "async readOne(deviceId: string)" in adapter
    # Every command POST stamps the device so a racing sweep read is dropped.
    assert adapter.count("this._commandAt.set(") == 4
    assert adapter.count("postJson(`") == 4
    assert "job.superseded = true;" in adapter


def test_reading_age_marks_stale_readings_without_colour_only():
    prim = read("primitives.tsx")
    assert "export function ReadingAge(" in prim
    assert "export const STALE_AFTER_MS = 3 * 60_000;" in prim
    assert 't("ago_stale")' in prim and "AlertTriangle" in prim
    for name in ("DeviceControls.tsx", "devices.tsx", "index.tsx", "DeviceSheet.tsx"):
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
    devices = read("DeviceControls.tsx")
    assert "const ARM_WINDOW_MS = 4500;" in devices
    assert "Confirm · ${secondsLeft}s" in devices
    sheet = read("DeviceSheet.tsx")
    assert "useCountdown(armed, 4500)" in sheet
    assert "Tap again within {secondsLeft}s to send." in sheet
    # data-critical marks exactly the switches that need the second tap.
    assert 'data-critical={twoTap ? "true" : undefined}' in devices
    assert "if (twoTap && !armed) {" in devices


def test_devices_subtitle_counts_real_devices():
    i18n = read("i18n.ts")
    assert '"7 devices across' not in i18n and "ke 7 devices" not in i18n
    assert "{n} devices across" in i18n
    assert 't("devices_sub", { n: devices.length })' in read("devices.tsx")


def test_compact_list_keeps_guarded_toggle_and_full_sheet():
    row = read("DeviceControls.tsx").split("function CompactDeviceRow", 1)[1]
    assert "<CardPowerToggle device={device} />" in row
    assert "onOpen" in row and "min-h-11" in row
    devices = read("devices.tsx")
    assert 'import { CardPowerToggle, CompactDeviceRow } from "@/components/sp/DeviceControls";' in devices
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


def test_overview_has_direct_switches_first():
    home = read("index.tsx")
    assert '{ id: "device-groups", label: "Device switches", visible: true' in home
    assert home.index('id: "device-groups"') < home.index('id: "ac-cards"')
    assert "<CompactDeviceRow key={d.id} device={d} onOpen={() => setSelectedId(d.id)} />" in home
    assert "<DeviceSheet device={selected}" in home
    # The switch reports the verified state, never an assumed one.
    controls = read("DeviceControls.tsx")
    assert 'role="switch"' in controls
    assert 'device.power.known ? (isOn ? "ON" : "OFF") : "—"' in controls
    assert 'disabled={busy || device.connection !== "online"}' in controls


def test_rarely_used_settings_are_folded_not_removed():
    settings = read("settings.tsx")
    assert "Advanced settings" in settings
    assert "(advancedOpen || !!sectionFilter) && (" in settings
    for section in ("Backup &amp; restore", "Security &amp; sign-in", "Remote access",
                    "Support report", "Device capabilities", "Safety permissions", "About"):
        assert section in settings, section
    assert "<Plus /> Add device" in read("devices.tsx")  # moved into Manage, still reachable


def test_real_devices_replace_placeholders_as_soon_as_catalogue_loads():
    adapter = read("local-backend-adapter.ts")
    assert "onCatalogue?.(" in adapter
    assert "power: { known: false }" in adapter.split("onCatalogue?.(", 1)[1][:200]


def test_two_tap_is_a_per_device_owner_choice_with_safe_defaults():
    prim = read("primitives.tsx")
    assert "export function useTwoTap(" in prim
    assert 'const TWO_TAP_KEY = "smartpilot.twoTap.v1";' in prim
    # Heaters and motors/pumps default to two taps; the rest to one.
    assert 'if (device.kind === "water_heater") return true;' in prim
    assert "return /motor|pump|bore/i.test(device.name);" in prim
    # Only devices that need approval can ever be two-tap.
    assert "device.requiresApproval &&" in prim.split("export function useTwoTap(", 1)[1]
    sheet = read("DeviceSheet.tsx")
    assert "const [twoTap, setTwoTap] = useTwoTap(device);" in sheet
    assert "Two-tap confirm" in sheet and "onCheckedChange={(value) => setTwoTap(value === true)}" in sheet
    controls = read("DeviceControls.tsx")
    assert '"local-user-one-tap"' in controls and '"local-user-two-tap"' in controls


def test_device_rows_show_only_measured_electrical_readings():
    controls = read("DeviceControls.tsx")
    assert "export function liveReadings(" in controls
    assert '["cur_voltage", "cur_current", "cur_power"]' in controls
    assert "decodePhaseDp(" in controls and "formatPointValue(" in controls
    # Readings only from a verified-online device.
    assert 'if (device.connection !== "online") return null;' in controls
    assert "<DeviceReadings device={device} />" in controls
    assert '{ id: "usage", label: "Live readings", visible: true' in read("index.tsx")


def test_climate_uses_live_ac_state_and_folds_rarely_used_options():
    ac = read("AcControl.tsx")
    assert "export function AcControlPanel({ device: fixed }" in ac
    assert 'devices.find((d) => d.id === fixed.id && d.kind === "air_conditioner")' in ac
    assert "const [moreOpen, setMoreOpen] = useState(false);" in ac
    assert "aria-expanded={moreOpen}" in ac and "{moreOpen && (" in ac


def test_overview_ac_quick_power_keeps_climate_safety_rules():
    ac = read("AcControl.tsx")
    quick = ac.split("function AcQuickPower", 1)[1]
    assert "<AcQuickPower device={device} />" in ac
    assert 'device.connection !== "online"' in quick          # verified only
    assert "compressorWaitMs(s, now)" in quick               # compressor protection
    assert "overridePausedUntil" in quick                    # Auto paused after manual change
    assert "state.prefs.confirmAcPower && !armed" in quick   # confirm preference honoured
    assert "if (!result.delivered) return;" in quick         # state only after confirmed send


def test_phase_readings_carry_only_a_recent_measurement():
    adapter = read("local-backend-adapter.ts")
    assert "export const PHASE_CARRY_MS = 10 * 60_000;" in adapter
    block = adapter.split("const measured = values.find(", 1)[1][:700]
    assert "Date.now() - last.at <= PHASE_CARRY_MS" in block
    assert "this._lastPhase.set(id, { value: measured" in block


def test_remote_panel_never_shows_or_copies_the_password():
    java = (Path(__file__).resolve().parents[1] / "android_offline/app/src/main/java/com/example/"
            "tuyalocalkey/offline/OfflineActivity.java").read_text(encoding="utf-8")
    assert '" / " + password' not in java
    assert java.count('" / (your password)"') == 2
    # Copy details copies the visible hint text, which no longer holds the password.
    assert "String details = remoteUrl.getText().toString();" in java


def test_connect_to_hub_opens_the_form_before_saving_the_mode():
    settings = read("settings.tsx")
    assert "const [clientDraft, setClientDraft] = useState(false);" in settings
    block = settings.split('label="Family Hub mode"', 1)[1][:500]
    assert 'if (value === "client") {' in block and "return;" in block
    assert '(familyMode === "client" || clientDraft) && (' in settings


def test_ac_button_shows_the_state_the_ac_confirmed_right_after_a_command():
    adapter = read("local-backend-adapter.ts")
    send = adapter.split("private async _sendHaier", 1)[1].split("\n  }\n", 1)[0]
    assert "if (result.delivered) this._applyHaierEcho(device.id, reply);" in send
    echo = adapter.split("private _applyHaierEcho", 1)[1][:900]
    assert 'typeof status["power_on"] !== "boolean"' in echo  # only the AC's own verified echo
    store = read("store.tsx")
    rb = store.split("const readBack = useCallback(", 1)[1][:1600]
    assert "liveAdapter.peek(deviceId)" in rb and 'echoed.kind === "air_conditioner"' in rb


def test_ac_power_is_one_tap_by_owner_choice_and_still_configurable():
    store = read("store.tsx")
    assert "confirmAcPower: false," in store
    assert 'const AC_ONE_TAP_KEY = "smartpilot:ac-one-tap.v1";' in store
    assert "savedPrefs.confirmAcPower = false;" in store
    # The Settings switch and the AC checks still honour the preference.
    assert "setPrefs({ confirmAcPower: v })" in read("settings.tsx")
    assert "state.prefs.confirmAcPower && !armed" in read("AcControl.tsx")

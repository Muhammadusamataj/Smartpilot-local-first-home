"""Behavioural reliability tests for the live WebView adapter (no hardware).

The adapter in tools/lovable_full_live/local-backend-adapter.ts is TypeScript
that is copied into the pinned Lovable build. Bun runs it directly; the two
Lovable modules it imports (`./devices`, `./types`) are replaced by small stubs
in a temp folder. `fetch` is mocked, so no request leaves the process.

Proves:
  - a hung status read is abandoned (read_timeout) instead of freezing refresh;
  - reads run in parallel, never more than READ_CONCURRENCY at once;
  - each fresh card is reported through onDevice before the sweep ends;
  - card order stays the backend order whatever order reads finish in;
  - a failed read gets exactly one read-only retry, and a recovered device
    counts as verified;
  - commands are never retried and never get the read timeout.
"""

from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
ADAPTER = ROOT / "tools" / "lovable_full_live" / "local-backend-adapter.ts"
STORE = ROOT / "tools" / "lovable_full_live" / "store.tsx"
BUN = shutil.which("bun")

DEVICES_STUB = """
export const DEVICES = [
  { id: "pro", name: "19HFAB T3 Pro", kind: "air_conditioner", category: "climate",
    capabilities: { modes: {}, fanSpeeds: {} } },
  { id: "ff", name: "FF Haier 19HFAB T3", kind: "air_conditioner", category: "climate",
    capabilities: { modes: {}, fanSpeeds: {} } },
];
"""

HARNESS = r"""
import { LocalBackendAdapter, READ_TIMEOUT_MS, READ_CONCURRENCY } from "./local-backend-adapter";

const ok = (body) => ({ ok: true, status: 200, json: async () => body });
const fail = (status, body) => ({ ok: false, status, json: async () => body });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (cond, msg) => { if (!cond) { console.log("FAIL " + msg); process.exit(1); } };

// Catalogue claims: every device "verified" except g, so the tests can tell a
// fresh-read Online apart from the cached backend flag.
const rows = ["a", "b", "c", "d", "e", "f", "g"].map((id) => ({
  id, name: "Dev " + id, verified: id !== "g", lan_known: true,
  points: [{ dp: 1, code: "switch", type: "bool" }],
}));

// Scenario state.
let inFlight = 0, maxInFlight = 0;
const attempts = {};
const calls = [];
const behaviour = {
  a: async () => { await sleep(40); return ok({ status: "ok", read_at: 1, values: [{ dp: 1, value: true }] }); },
  b: async () => { await sleep(5); return ok({ status: "ok", read_at: 1, values: [{ dp: 1, value: false }] }); },
  // c hangs until aborted: must time out, not freeze the sweep.
  c: (signal) => new Promise((_, reject) => {
    signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
  }),
  // d fails once, then recovers on the single retry.
  d: async () => (attempts.d === 1
    ? fail(502, { error: "unreachable", code: "unreachable", status: "unreachable" })
    : ok({ status: "ok", read_at: 2, values: [{ dp: 1, value: true }] })),
  e: async () => ok({ status: "ok", read_at: 1, values: [{ dp: 1, value: false }] }),
  // f is held by a command both times: busy says nothing about reachability.
  f: async () => fail(409, { error: "busy", code: "busy" }),
  // g is not verified in the catalogue but answers a fresh read.
  g: async () => ok({ status: "ok", read_at: 1, values: [{ dp: 1, value: true }] }),
};

globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  calls.push({ url: u, method: (init.method || "GET").toUpperCase(), signal: !!init.signal });
  if (u.endsWith("api/local/devices")) return ok({ devices: rows });
  if (u.endsWith("api/haier/devices")) return ok({ devices: [] });
  if (u.includes("api/local/command")) return ok({ ok: true, delivered: true, verified: true });
  const m = u.match(/status\?id=(\w)/);
  if (m) {
    const id = m[1];
    attempts[id] = (attempts[id] || 0) + 1;
    inFlight += 1; maxInFlight = Math.max(maxInFlight, inFlight);
    try { return await behaviour[id](init.signal); } finally { inFlight -= 1; }
  }
  return ok({});
};

check(READ_TIMEOUT_MS > 0 && READ_TIMEOUT_MS <= 10000, "read timeout bounded");
check(READ_CONCURRENCY === 2, "concurrency is the Android-verified 2");

// Shorten timeouts for the test only: patch setTimeout delays proportionally.
const realSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...rest) => realSetTimeout(fn, ms >= 1000 ? 60 : ms, ...rest);

const adapter = new LocalBackendAdapter();
adapter.retryDelayMs = 20;
const progress = [];
const started = Date.now();
const result = await adapter.refresh((device) => progress.push(device.id));
const elapsed = Date.now() - started;

check(elapsed < 3000, "refresh finished despite a hung read (" + elapsed + " ms)");
check(maxInFlight <= READ_CONCURRENCY, "never more than 2 reads at once, saw " + maxInFlight);
check(maxInFlight === 2, "reads actually ran in parallel");
check(progress.indexOf("b") < progress.indexOf("a"), "fast card reported before slow card");
check(!progress.includes("c"), "hung device never reported as fresh");
check(progress.includes("d"), "recovered device reported after retry");
check(attempts.c === 2, "hung device retried exactly once, got " + attempts.c);
check(attempts.d === 2, "failed device retried exactly once, got " + attempts.d);
check(attempts.a === 1 && attempts.b === 1 && attempts.e === 1, "healthy devices read once");
check(result.verifiedDevices === 5, "5 verified (a,b,d,e,g), got " + result.verifiedDevices);
check(result.errors.length === 2 && /Dev c: read_timeout/.test(result.errors[0])
  && /Dev f: busy/.test(result.errors[1]),
  "only the hung and busy devices are errors: " + JSON.stringify(result.errors));
check(adapter.liveDevices.map((d) => d.id).join() === "a,b,c,d,e,f,g", "backend order kept");
const byId = Object.fromEntries(adapter.liveDevices.map((d) => [d.id, d]));
check(byId.a.power.known && byId.a.power.value === "on", "a reads ON");
check(byId.d.power.known && byId.d.power.value === "on", "d reads ON after retry");
check(!byId.c.power.known, "hung device power stays unknown");
// "Online" follows this sweep's fresh read, not the cached catalogue flag.
check(byId.g.connection === "online", "fresh read makes an unverified-catalogue device Online");
check(byId.c.connection === "disconnected", "failed read clears a cached Online, got " + byId.c.connection);
check(byId.d.connection === "online", "recovered device is Online");
check(byId.f.connection === "online", "busy keeps the catalogue state (verified)");
check(calls.filter((c) => c.url.includes("/status?id=")).every((c) => c.signal),
  "every status read is bounded");

// Second sweep: b stops answering. It keeps its last *verified* time (not a
// new one), loses Online, and its power goes back to unknown.
const bSeen = byId.b.lastSeen;
check(bSeen.known, "b has a verified read time after sweep 1");
behaviour.b = async () => fail(502, { error: "unreachable", code: "unreachable", status: "unreachable" });
await adapter.refresh();
const b2 = adapter.liveDevices.find((d) => d.id === "b");
check(b2.connection === "disconnected", "b not Online after failed reads, got " + b2.connection);
check(b2.lastSeen.known && b2.lastSeen.value === bSeen.value, "b keeps its last verified time");
check(!b2.power.known, "b power unknown after failed reads");

// A command is sent once, without a read timeout, and never retried.
const before = calls.length;
await adapter.sendCommand("b", { type: "power", value: "on" },
  { approvedBy: "test", approvedAt: new Date().toISOString() });
const commands = calls.slice(before).filter((c) => c.url.includes("/local/command"));
check(commands.length === 1, "command sent exactly once, got " + commands.length);
check(commands[0].method === "POST" && !commands[0].signal, "command has no abort timeout");

// A command sent *during* a sweep goes out at once. The sweep's read of b
// started before it (old OFF state) and must not overwrite the ON that the
// single post-command read found.
let bState = false;
behaviour.b = async () => {
  const value = bState;
  await sleep(30);
  return ok({ status: "ok", read_at: 3, values: [{ dp: 1, value }] });
};
const reported = [];
const sweep = adapter.refresh((device) => reported.push(device.id));
await sleep(10);
bState = true;
const sentAt = Date.now();
const cmd = await adapter.sendCommand("b", { type: "power", value: "on" },
  { approvedBy: "test", approvedAt: new Date().toISOString() });
check(cmd.delivered, "command during a sweep delivered");
check(Date.now() - sentAt < 50, "command did not wait for the sweep");
const one = await adapter.readOne("b");
check(one && one.device.power.known && one.device.power.value === "on", "readOne reads ON");
await sweep;
const b3 = adapter.liveDevices.find((d) => d.id === "b");
check(b3.power.known && b3.power.value === "on", "stale sweep read did not overwrite ON");
check(!reported.includes("b"), "stale sweep read of b was not pushed to the UI");
check(await adapter.readOne("pro-not-tuya") === null, "readOne ignores unknown ids");

console.log("PASS");
"""


@pytest.mark.skipif(not BUN, reason="Bun is needed to run the TypeScript adapter")
def test_live_adapter_reads_are_bounded_parallel_and_retried_once(tmp_path):
    shutil.copy(ADAPTER, tmp_path / "local-backend-adapter.ts")
    (tmp_path / "devices.ts").write_text(DEVICES_STUB, encoding="utf-8")
    (tmp_path / "types.ts").write_text("export {};\n", encoding="utf-8")
    (tmp_path / "harness.ts").write_text(HARNESS, encoding="utf-8")
    run = subprocess.run(
        [BUN, "run", str(tmp_path / "harness.ts")],
        cwd=tmp_path, capture_output=True, text=True, timeout=120,
    )
    output = (run.stdout + run.stderr).strip()
    assert run.returncode == 0 and output.endswith("PASS"), output


def test_store_refreshes_on_resume_and_updates_cards_progressively():
    store = STORE.read_text(encoding="utf-8")
    assert 'document.addEventListener("visibilitychange", onVisible)' in store
    assert 'document.removeEventListener("visibilitychange", onVisible)' in store
    assert 'document.visibilityState === "visible"' in store
    assert "liveAdapter.refresh((device, devicePoints) =>" in store
    # The in-flight guard must stay, so resume never starts a second sweep.
    assert "if (refreshInFlight.current) return refreshInFlight.current;" in store


SWITCH_HARNESS = r"""
import { pickSwitch, switchDp } from "./local-backend-adapter";
const check = (cond, msg) => { if (!cond) { console.log("FAIL " + msg); process.exit(1); } };
const row = (points) => ({ points });
const b = (dp, code) => ({ dp, code, type: "Boolean" });
// HA add-on catalogue of an energy breaker: prepayment switch comes first.
check(switchDp(row([b("11", "prepayment_switch"), b("12", "clear_energy"), b("16", "switch")])) === "16",
  "breaker uses its real switch, not prepayment_switch");
check(switchDp(row([b("9", "child_lock"), b("1", "switch_1")])) === "1", "plug switch_1");
check(switchDp(row([b("16", "switch_16")])) === "16", "phone catalogue switch_16");
check(switchDp(row([b("11", "prepayment_switch"), b("12", "clear_energy")])) === null,
  "no real switch: no ON/OFF control at all");
check(switchDp(row([b("1", "1")])) === "1", "unnamed DP 1 stays the main switch");
check(switchDp(row([b("1", "prepayment_switch")])) === null, "never a deprioritised DP 1");
// Bore Motor in the HA add-on: catalogue lists only child_lock; the live read has switch_1.
check(pickSwitch([b("41", "child_lock"), { dp: "1", code: "switch_1", type: "boolean", value: false },
  { dp: "41", code: "child_lock", type: "boolean", value: false }]) === "1",
  "live read supplies the main switch the catalogue omitted");
console.log("PASS");
"""


@pytest.mark.skipif(not BUN, reason="Bun is needed to run the TypeScript adapter")
def test_main_switch_is_never_a_prepayment_or_reset_dp(tmp_path):
    shutil.copy(ADAPTER, tmp_path / "local-backend-adapter.ts")
    (tmp_path / "devices.ts").write_text(DEVICES_STUB, encoding="utf-8")
    (tmp_path / "types.ts").write_text("export {};\n", encoding="utf-8")
    (tmp_path / "harness.ts").write_text(SWITCH_HARNESS, encoding="utf-8")
    run = subprocess.run([BUN, "run", str(tmp_path / "harness.ts")],
                         cwd=tmp_path, capture_output=True, text=True, timeout=120)
    output = (run.stdout + run.stderr).strip()
    assert run.returncode == 0 and output.endswith("PASS"), output


def test_adapter_average_power_comes_from_the_counter_only():
    adapter = ADAPTER.read_text(encoding="utf-8")
    assert "avgPower(deviceId: string)" in adapter and "this._recordCounter(id, values);" in adapter
    assert "span >= 150_000 && span <= 600_000" in adapter
    assert "kwh < list[list.length - 1].kwh) list.length = 0" in adapter  # reset restarts

// Build-time patch for the pinned Lovable Titanium UI.
//
// This adapter is copied into the offline WebView source by
// tools/build_lovable_webview.py. It is presentation-layer glue only:
//   - every read comes from the existing /api/local/* and /api/haier/* routes;
//   - every write goes through the existing Flask endpoints and their
//     server-side safety gates (no protocol, key or backend changes);
//   - no value is reported as "known" unless a real read returned it;
//   - unverified devices stay unknown/disconnected and cannot be commanded.

import { DEVICES } from "./devices";
import type {
  AcDevice,
  CommandResult,
  Device,
  DeviceAdapter,
  DeviceCommand,
  Reported,
  SwitchDevice,
} from "./types";

// Relative on purpose: inside Home Assistant the page is served under an
// ingress prefix (…/hassio_ingress/<token>/local). An absolute "/api/…"
// would hit Home Assistant's own API and show zero devices.
const LOCAL = "api/local";
const HAIER = "api/haier";

/** Fixed Haier slots from the existing backend. Names are part of the contract. */
const HAIER_SLOT: Record<string, string> = {
  "19HFAB T3 Pro": "pro",
  "FF Haier 19HFAB T3": "ff",
};

const AC_MODES = new Set(["auto", "cool", "dry", "fan", "heat"]);
const FAN_SPEEDS = new Set(["auto", "low", "medium", "high", "turbo"]);

interface JsonRecord {
  [key: string]: unknown;
}

export interface LiveRefreshResult {
  verifiedDevices: number;
  errors: string[];
  at: string;
}

export interface LiveDpPoint {
  dp: string;
  code: string;
  type: string;
  value?: unknown;
  /** Optional metadata the backend already reports for this DP. */
  unit?: string;
  scale?: number;
}

export interface DecodedPhase {
  voltage: number;
  current: number;
  power: number;
}

/** Same packed-DP code localtuya documents for Tuya `phase_a/b/c` reports. */
const PHASE_CODE = /^phase_[abc]$/i;
/** Measurement DPs Tuya reports but never accepts as a write target. */
const METER_CODE =
  /^(cur_power|cur_current|cur_voltage|add_ele\w*|total_energy|energy\w*|kwh\w*|power_consumption|phase_[abc]|forward_energy_total|balance_energy|energy_charge|leakage_current|voltage_coe|power_coe)$/i;

export function isPhasePoint(point: { code?: string }): boolean {
  return PHASE_CODE.test(String(point.code ?? "").trim());
}

export function isMeterPoint(point: { code?: string; type?: string }): boolean {
  const code = String(point.code ?? "").trim();
  return METER_CODE.test(code);
}

/**
 * Decode the packed base64 payload Tuya sends for a phase DP.
 * Bytes 0-1 volts /10, 3-4 amps /1000, 6-7 kW /1000. No scaling is guessed:
 * an unrecognised payload returns null and the UI shows it as undecodable.
 */
export function decodePhaseDp(value: unknown): DecodedPhase | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw || raw.length % 4 !== 0) return null;
  let binary: string;
  try {
    binary = atob(raw);
  } catch {
    return null;
  }
  if (binary.length < 8) return null;
  const byte = (index: number) => binary.charCodeAt(index) & 0xff;
  const round = (value: number, digits: number) => {
    const factor = 10 ** digits;
    return Math.round(value * factor) / factor;
  };
  return {
    voltage: round((((byte(0) << 8) | byte(1)) / 10), 1),
    current: round((((byte(3) << 8) | byte(4)) / 1000), 3),
    power: round((((byte(6) << 8) | byte(7)) / 1000), 3),
  };
}

/** How long a measured phase_a stays shown when a read omits it. */
// Energy breakers send their V/A/W report only every ~6-7 minutes.
export const PHASE_CARRY_MS = 10 * 60_000;

export const PHASE_READINGS = [
  { key: "voltage", label: "Voltage", unit: "V", digits: 1 },
  { key: "current", label: "Current", unit: "A", digits: 3 },
  { key: "power", label: "Power", unit: "kW", digits: 3 },
] as const;

/**
 * DP documentation read from the HA entities of these Tuya devices. It only
 * labels DPs that the backend actually reports; it never creates a value.
 * `cur_*` scaling is the documented Tuya wire scale (Vx10, mA, Wx10).
 */
interface DpDoc {
  code: string;
  unit?: string;
  scale?: number;
}
const METER_DP: Record<string, DpDoc> = {
  "18": { code: "cur_current", unit: "A", scale: 3 },
  "19": { code: "cur_power", unit: "W", scale: 1 },
  "20": { code: "cur_voltage", unit: "V", scale: 1 },
  "22": { code: "voltage_coe" },
  "24": { code: "power_coe" },
};
const PHASE_DP: Record<string, DpDoc> = {
  "6": { code: "phase_a" },
  // 0.01 kWh steps: 276860 = 2768.60 kWh, as the Smart Life app shows (owner-checked).
  "1": { code: "forward_energy_total", unit: "kWh", scale: 2 },
  "13": { code: "balance_energy" },
  "14": { code: "energy_charge" },
  "15": { code: "leakage_current" },
  "12": { code: "clear_energy" }, // documented HA reset switch, stays writable
};

/** A plain DP value formatted with the backend's own unit/scale, if any. */
export function formatPointValue(point: LiveDpPoint): string {
  const value = point.value;
  if (value === undefined || value === null || value === "") return "—";
  const scale = typeof point.scale === "number" ? point.scale : 0;
  if (typeof value === "number" && Number.isFinite(value)) {
    const scaled = scale > 0 ? value / 10 ** scale : value;
    const digits = scale > 0 ? Math.min(3, scale) : 1;
    return `${Number.isInteger(scaled) ? scaled : scaled.toFixed(digits)}${
      point.unit ? ` ${point.unit}` : ""
    }`;
  }
  return point.unit ? `${String(value)} ${point.unit}` : String(value);
}

export interface HaierLiveStatus {
  power?: Reported<"on" | "off">;
  targetTemp?: number;
  mode?: string;
  fan?: string;
  roomTemperature?: Reported<number>;
  eco?: boolean;
  sleep?: boolean;
  /** Last measured electrical report from the AC itself, with its own time. */
  electric?: { powerW: number; currentA?: number; at: string };
  /** Outdoor temperature from the AC's own outdoor sensor. */
  outdoorC?: number;
}

function record(value: unknown): JsonRecord | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonRecord)
    : null;
}

function text(value: unknown): string {
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : "";
}

function iso(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return new Date(value * 1000).toISOString();
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }
  return null;
}

function reportedString(value: unknown): Reported<string> {
  const at = iso(value);
  return at ? { known: true, value: at, at } : { known: false };
}

function reportedOnOff(value: unknown, at: unknown): Reported<"on" | "off"> {
  if (typeof value !== "boolean") return { known: false };
  const stamp = iso(at) ?? new Date().toISOString();
  return { known: true, value: value ? "on" : "off", at: stamp };
}

function isOnish(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (value === 1 || value === "1") return true;
  if (value === 0 || value === "0") return false;
  return null;
}

function pointsOf(row: JsonRecord | null): JsonRecord[] {
  if (!row || !Array.isArray(row["points"])) return [];
  return row["points"].map(record).filter((point): point is JsonRecord => point !== null);
}

function pointMeta(point: JsonRecord): Omit<LiveDpPoint, "value"> {
  const unit = text(point["unit"]);
  const rawScale = point["scale"];
  const scale = typeof rawScale === "number" && Number.isFinite(rawScale) ? rawScale : undefined;
  return {
    dp: text(point["dp"]),
    code: text(point["code"]),
    type: text(point["type"]),
    ...(unit ? { unit } : {}),
    ...(scale === undefined ? {} : { scale }),
  };
}

/**
 * Merge the cached DP specification with a fresh status read. The spec carries
 * unit/scale/type, the read carries values. A DP that only appears in the live
 * read is still listed instead of being dropped silently.
 */
function mergePoints(spec: JsonRecord[], values: JsonRecord[]): LiveDpPoint[] {
  const byDp = new Map<string, LiveDpPoint>();
  for (const point of spec) {
    const meta = pointMeta(point);
    if (meta.dp) byDp.set(meta.dp, meta);
  }
  for (const item of values) {
    const meta = pointMeta(item);
    if (!meta.dp) continue;
    const existing = byDp.get(meta.dp);
    byDp.set(meta.dp, {
      ...existing,
      ...meta,
      code: meta.code || existing?.code || "",
      type: meta.type || existing?.type || "",
      value: item["value"],
    });
  }
  // Two documented Tuya profiles on these devices. Apply only when the data
  // itself shows the profile, and only to numeric-code DPs the backend left
  // unnamed — never overwrite a real code/unit the backend reported.
  const switchOnDp1 = byDp.get("1")?.type.toLowerCase().includes("bool") === true;
  const phaseProfile = byDp.has("6")
    && (byDp.get("6")?.type.toLowerCase().includes("string") === true
      || byDp.get("6")?.code.toLowerCase().includes("phase") === true)
    || (!switchOnDp1 && byDp.has("1")
      && (byDp.has("13") || byDp.has("14") || byDp.has("15")));
  const meterProfile = (byDp.has("18") && byDp.has("19")) || (byDp.has("19") && byDp.has("20"));
  const docs = phaseProfile ? PHASE_DP : meterProfile ? METER_DP : undefined;
  if (docs) {
    for (const [dp, doc] of Object.entries(docs)) {
      const point = byDp.get(dp);
      if (!point || (point.code && !/^\d+$/.test(point.code))) continue;
      byDp.set(dp, {
        ...point,
        code: doc.code,
        ...(!point.unit && doc.unit ? { unit: doc.unit } : {}),
        ...(point.scale === undefined && doc.scale !== undefined ? { scale: doc.scale } : {}),
      });
    }
  }
  return [...byDp.values()];
}

/**
 * Only an explicitly boolean switch point may be written. Numeric meter DPs
 * such as `cur_power` are never treated as relays.
 */
// Same ranking as the HA integration (pure.main_score): the real main
// switch wins; prepayment, energy-reset, child-lock and similar boolean DPs
// are never treated as the device's ON/OFF (a breaker reports
// prepayment_switch on DP 11 before its real switch on DP 16).
const EXACT_SWITCH = /^(switch|switch_\d+|power|power_switch|relay|relay_\d+|onoff|on_off|main_switch)$/;
const DEPRIORITISED = /prepay|prepayment|credit|balance|energy|child_lock|leak|test|alarm|fault|online/;

function switchScore(point: JsonRecord): number {
  const code = text(point["code"]).toLowerCase();
  if (EXACT_SWITCH.test(code)) return 0;
  if (DEPRIORITISED.test(code)) return 80;
  if (/switch|power|relay|onoff|on_off/.test(code)) return 20;
  return 40;
}

export function switchDp(row: JsonRecord | null): string | null {
  return pickSwitch(pointsOf(row));
}

/**
 * The main ON/OFF DP among `points`: catalogue points and, when the catalogue
 * lacks it (some cloud specs omit switch_1), the live read's own typed points.
 */
export function pickSwitch(points: JsonRecord[]): string | null {
  const bools = points.filter(
    (point) => text(point["type"]).toLowerCase().includes("bool") && text(point["dp"]),
  );
  let best: JsonRecord | null = null;
  let bestScore = Infinity;
  for (const point of bools) {
    const score = switchScore(point);
    if (score < bestScore) {
      best = point;
      bestScore = score;
    }
  }
  if (best && bestScore < 40) return text(best["dp"]);
  // An unnamed boolean DP 1 is the conventional main switch; never a deprioritised one.
  const first = bools.find((point) => text(point["dp"]) === "1" && switchScore(point) !== 80);
  return first ? "1" : null;
}

/** Location comes only from backend metadata; an absent room stays null. */
function locationOf(row: JsonRecord): string | null {
  const direct = text(row["room_name"]);
  if (direct) return direct;
  const nested = record(row["room"]);
  return nested ? text(nested["name"]) || null : null;
}

/** Preserve the pinned display shape for known names; classify others conservatively. */
function switchShape(row: JsonRecord, name: string): Pick<SwitchDevice, "kind" | "category"> {
  const known = DEVICES.find(
    (device): device is SwitchDevice =>
      device.kind !== "air_conditioner" && device.name.toLowerCase() === name.toLowerCase(),
  );
  if (known) return { kind: known.kind, category: known.category };
  const haystack = `${text(row["category"])} ${text(row["product_name"])} ${name}`.toLowerCase();
  if (/breaker|circuit|cz\b/.test(haystack)) return { kind: "breaker", category: "power" };
  if (/heater|geyser|heating/.test(haystack)) return { kind: "water_heater", category: "heating" };
  return { kind: "water_pump", category: "water" };
}

/**
 * Capabilities are only claimed when the cached DP specification supports
 * them. A boolean switch DP is the only writable power control; measurement
 * DPs are the only basis for an energy-metering claim.
 */
function switchCapabilities(row: JsonRecord): SwitchDevice["capabilities"] {
  const hasSwitch = switchDp(row) !== null;
  const hasMeter = pointsOf(row).some((point) => {
    const type = text(point["type"]).toLowerCase();
    const code = text(point["code"]).toLowerCase();
    return (
      /int|number|float|double|energy/.test(type) &&
      /energy|kwh|power|watt|consumption|current|voltage/.test(code)
    );
  });
  return {
    power: hasSwitch ? "supported" : "unverified",
    timer: "unverified",
    energyMetering: hasMeter ? "supported" : "unverified",
  };
}

/** Fresh AC object from the fixed contract; live status is filled in by refresh(). */
function acTemplate(name: string): AcDevice | null {
  const found = DEVICES.find(
    (device): device is AcDevice =>
      device.kind === "air_conditioner" && device.name === name,
  );
  if (!found) return null;
  return {
    ...found,
    capabilities: {
      ...found.capabilities,
      modes: { ...found.capabilities.modes },
      fanSpeeds: { ...found.capabilities.fanSpeeds },
    },
    connection: "offline",
    lastSeen: { known: false },
    power: { known: false },
    roomTemperature: { known: false },
  };
}

function messageOf(body: unknown, fallback: string): string {
  const data = record(body);
  if (!data) return fallback;
  return text(data["code"]) || text(data["message"]) || text(data["error"]) || fallback;
}

/**
 * Upper bound for one read-only request. A single hung status read used to
 * stall the whole refresh (and, through the in-flight guard, every later
 * refresh), so the UI kept showing an old snapshot. Reads give up instead.
 * Commands never get this timeout: aborting a write cannot un-send it, so its
 * outcome must stay "unconfirmed", never guessed.
 */
export const READ_TIMEOUT_MS = 8000;
/** Parallel status reads; Android was verified stable at two. */
export const READ_CONCURRENCY = 2;
/** One quick read-only retry for a device whose read just failed. */
export const READ_RETRY_DELAY_MS = 3000;

async function requestJson(
  url: string,
  init: RequestInit = {},
  timeoutMs = 0,
): Promise<JsonRecord> {
  const controller = timeoutMs > 0 && typeof AbortController !== "undefined"
    ? new AbortController()
    : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await fetch(url, {
      cache: "no-store",
      credentials: "same-origin",
      ...init,
      ...(controller ? { signal: controller.signal } : {}),
    });
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      // A non-JSON reply is still an error, never a device status claim.
    }
    if (controller?.signal.aborted) throw new Error("read_timeout");
    if (!response.ok) throw new Error(messageOf(body, `http_${response.status}`));
    return record(body) ?? {};
  } catch (error) {
    if (controller?.signal.aborted) throw new Error("read_timeout");
    throw error;
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

/** A read-only GET bounded by READ_TIMEOUT_MS. */
function readJson(url: string): Promise<JsonRecord> {
  return requestJson(url, {}, READ_TIMEOUT_MS);
}

function postJson(url: string, body: JsonRecord): Promise<JsonRecord> {
  return requestJson(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function cloneDevice(device: Device): Device {
  return { ...device } as Device;
}

function failure(message: string): CommandResult {
  return { delivered: false, mode: "live", message };
}

function delivered(reply: JsonRecord): CommandResult {
  const ok = reply["ok"] === true && reply["confirmed"] !== false;
  return {
    delivered: ok,
    mode: "live",
    message: ok ? "confirmed" : messageOf(reply, "not_confirmed"),
  };
}

/** Live DeviceAdapter for the offline Smart Pilot WebView. */
interface LocalReadJob {
  id: string;
  name: string;
  row: JsonRecord;
  device: SwitchDevice;
  error: string | null;
  /** A command for this device was sent while this read was running. */
  superseded?: boolean;
}

/** Run `task` over `items` with at most `limit` in flight. */
async function runLimited<T>(
  items: T[],
  limit: number,
  task: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const item = items[next];
      next += 1;
      await task(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

export class LocalBackendAdapter implements DeviceAdapter {
  readonly id = "local";
  readonly label = "Local LAN backend (live)";
  private _isLive = false;
  private _localRows = new Map<string, JsonRecord>();
  private _haierStatus: Record<string, HaierLiveStatus> = {};
  private _haierModes: Record<string, "manual" | "auto"> = {};
  private _haierPauseUntil: Record<string, number> = {};
  private _localPoints: Record<string, LiveDpPoint[]> = {};
  private _liveDevices: Device[] = [];

  /** Wait before the single read-only retry; tests shorten it. */
  retryDelayMs = READ_RETRY_DELAY_MS;
  /**
   * Time of the last verified read per device in this app session. A failed
   * read keeps showing *when the device last really answered* (marked stale
   * by the UI) instead of dropping to "unknown"; it never claims a new read.
   */
  private _lastVerified = new Map<string, Reported<string>>();
  /**
   * When a command was last sent per device. A sweep read that *started*
   * before it describes the old state, so it must not overwrite the card.
   * This lets a command go out at once instead of waiting for the sweep
   * (the backend already serialises access per device).
   */
  private _commandAt = new Map<string, number>();
  /**
   * Energy breakers answer the phase_a refresh on most reads but not all.
   * Keep the last *measured* phase_a for a short window so V/A/W do not
   * blink out between reads; older than this, nothing is shown.
   */
  private _lastPhase = new Map<string, { value: unknown; at: number }>();
  /** Energy-counter history per breaker, for a near-live average load. */
  private _counter = new Map<string, Array<{ t: number; kwh: number }>>();
  /** Main switch DP found by the last verified read of each device. */
  private _switchDp = new Map<string, string>();

  /** One bounded, read-only status read. Returns fresh points or null. */
  private async _readLocal(job: LocalReadJob): Promise<LiveDpPoint[] | null> {
    const { id, row, device } = job;
    try {
      const status = await readJson(`${LOCAL}/status?id=${encodeURIComponent(id)}`);
      if (status["status"] !== "ok") {
        job.error = messageOf(status, "read_failed");
        return null;
      }
      job.error = null;
      // This read *is* the verified fresh LAN read that "Online" means, so the
      // card no longer waits a whole sweep for the backend catalogue flag.
      device.connection = "online";
      device.lastSeen = reportedString(status["read_at"] ?? row["last_ok"]);
      if (device.lastSeen.known) this._lastVerified.set(id, device.lastSeen);
      const values = Array.isArray(status["values"])
        ? status["values"].map(record).filter((item): item is JsonRecord => item !== null)
        : [];
      const dp = pickSwitch([...pointsOf(row), ...values]);
      if (dp) this._switchDp.set(id, dp);
      if (dp) {
        const point = values.find((item) => text(item["dp"]) === dp);
        const onOff = point ? isOnish(point["value"]) : null;
        if (onOff !== null) {
          device.power = reportedOnOff(onOff, status["read_at"] ?? row["last_ok"]);
        }
      }
      this._recordCounter(id, values);
      const measured = values.find((item) => text(item["dp"]) === "6");
      if (measured && typeof measured["value"] === "string" && measured["value"]) {
        this._lastPhase.set(id, { value: measured["value"], at: Date.now() });
      } else {
        const last = this._lastPhase.get(id);
        if (last && Date.now() - last.at <= PHASE_CARRY_MS) {
          values.push({ dp: "6", code: "6", type: "string", value: last.value });
        }
      }
      return mergePoints(pointsOf(row), values);
    } catch (error) {
      job.error = (error as Error).message;
      return null;
    }
  }

  get isLive(): boolean {
    return this._isLive;
  }

  /** The backend-derived catalogue. Empty until the first refresh succeeds. */
  get liveDevices(): Device[] {
    return this._liveDevices;
  }

  get haierStatus(): Record<string, HaierLiveStatus> {
    return this._haierStatus;
  }

  get haierModes(): Record<string, "manual" | "auto"> {
    return this._haierModes;
  }

  get haierPauseUntil(): Record<string, number> {
    return this._haierPauseUntil;
  }

  get localPoints(): Record<string, LiveDpPoint[]> {
    return this._localPoints;
  }

  /** Last verified data points for one Tuya device. Never inferred. */
  pointsFor(deviceId: string): LiveDpPoint[] {
    return this._localPoints[deviceId] ?? [];
  }

  /**
   * Write one verified data point through the existing command gate.
   * The backend still performs the critical-write refusal and DP coercion.
   */
  async sendDp(
    deviceId: string,
    dp: string,
    value: unknown,
    approval?: { approvedBy: string; approvedAt: string },
  ): Promise<CommandResult> {
    const device = this._liveDevices.find((item) => item.id === deviceId);
    if (!device || device.kind === "air_conditioner") return failure("unknown_device");
    if (device.requiresApproval && (!approval?.approvedBy || !approval?.approvedAt)) {
      return failure("needs_approval");
    }
    if (!this._isLive) {
      return {
        delivered: false,
        mode: "preview",
        message: "Waiting for a verified local read — command not sent.",
      };
    }
    const row = this._localRows.get(deviceId);
    if (!row) return failure("unknown_device");
    const point = this.pointsFor(deviceId).find((item) => item.dp === String(dp));
    if (!point) return failure("unknown_dp");
    // Measurement DPs (packed phase reports, meter counters) are read-only in
    // Tuya. Refuse them here so no UI path can ever send a meaningless write.
    if (isPhasePoint(point) || isMeterPoint(point)) {
      return failure("read_only_measurement");
    }
    let coerced: unknown = value;
    if (/bool/i.test(point.type)) coerced = value === true || value === "true" || value === "1";
    else if (/int|number/i.test(point.type)) coerced = Number(value);
    if (typeof coerced !== "boolean" && !Number.isFinite(Number(coerced))) {
      return failure("invalid_value");
    }
    try {
      this._commandAt.set(deviceId, Date.now());
      const reply = await postJson(`${LOCAL}/command`, {
        device_id: text(row["id"]),
        dp: String(dp),
        value: coerced,
      });
      return delivered(reply);
    } catch (error) {
      return failure((error as Error).message);
    }
  }

  /**
   * One fresh read-only status read of a single Tuya device, used right after
   * a command instead of a whole sweep. Returns null for an AC or a failed
   * read (the caller then falls back to a normal refresh).
   */
  async readOne(deviceId: string): Promise<{ device: Device; points: LiveDpPoint[] } | null> {
    const current = this._liveDevices.find((item) => item.id === deviceId);
    const row = this._localRows.get(deviceId);
    if (!current || !row || current.kind === "air_conditioner") return null;
    const device = cloneDevice(current) as SwitchDevice;
    const job: LocalReadJob = { id: deviceId, name: device.name, row, device, error: null };
    const points = await this._readLocal(job);
    if (points === null) return null;
    this._liveDevices = this._liveDevices.map((item) => (item.id === deviceId ? device : item));
    this._localPoints = { ...this._localPoints, [deviceId]: points };
    return { device: cloneDevice(device), points };
  }

  /**
   * A confirmed Haier command returns the AC's own status read back after the
   * write. Show that verified state at once, so the button never keeps the old
   * ON/OFF (a second tap would otherwise send the same command again).
   */
  private _applyHaierEcho(deviceId: string, reply: JsonRecord): void {
    const status = record(reply["status"]);
    if (!status || typeof status["power_on"] !== "boolean") return;
    const now = new Date().toISOString();
    const power = reportedOnOff(status["power_on"], now);
    this._liveDevices = this._liveDevices.map((item) =>
      item.id === deviceId ? ({ ...item, power, lastSeen: { known: true, value: now, at: now } } as Device) : item,
    );
    const live: HaierLiveStatus = { ...(this._haierStatus[deviceId] ?? {}), power };
    if (typeof status["target_c"] === "number") live.targetTemp = status["target_c"];
    this._haierStatus = { ...this._haierStatus, [deviceId]: live };
  }

  private _recordCounter(id: string, values: JsonRecord[]): void {
    const dp = (n: string) => values.find((item) => text(item["dp"]) === n);
    const raw = dp("1")?.["value"];
    if (typeof raw !== "number" || !(dp("13") || dp("14") || dp("15"))) return;
    const kwh = raw / 100;
    const now = Date.now();
    const list = this._counter.get(id) ?? [];
    if (list.length && kwh < list[list.length - 1].kwh) list.length = 0; // counter reset
    if (!list.length || list[list.length - 1].kwh !== kwh || now - list[list.length - 1].t >= 60_000) {
      list.push({ t: now, kwh });
    }
    while (list.length && now - list[0].t > 600_000) list.shift();
    this._counter.set(id, list);
  }

  /**
   * Average load (W) from the breaker's own energy counter over 2.5-10 min:
   * it changes every minute or so, unlike the V/A/W report (every ~6-7 min).
   */
  avgPower(deviceId: string): { watts: number; windowMin: number } | null {
    const list = this._counter.get(deviceId);
    if (!list || list.length < 2) return null;
    const last = list[list.length - 1];
    for (const sample of list) {
      const span = last.t - sample.t;
      if (span >= 150_000 && span <= 600_000) {
        return { watts: ((last.kwh - sample.kwh) * 3_600_000_000) / span, windowMin: Math.round(span / 60_000) };
      }
    }
    return null;
  }

  /** Age (ms) of the V/A/W report shown for a breaker, or null if none. */
  phaseAgeMs(deviceId: string): number | null {
    const last = this._lastPhase.get(deviceId);
    return last ? Date.now() - last.at : null;
  }

  /** Current verified state of one device as the adapter holds it. */
  peek(deviceId: string): Device | null {
    const device = this._liveDevices.find((item) => item.id === deviceId);
    return device ? cloneDevice(device) : null;
  }

  async listDevices(): Promise<Device[]> {
    return this._liveDevices.map(cloneDevice);
  }

  async getStatus(deviceId: string) {
    const device = this._liveDevices.find((item) => item.id === deviceId);
    return {
      connection: device?.connection ?? ("unknown" as const),
      lastSeen: device?.lastSeen ?? ({ known: false } as const),
      power: device?.power ?? ({ known: false } as const),
    };
  }

  /**
   * Refresh from the existing LAN backends. `/status` and `/haier/poll` are
   * read-only; no actuator is touched here. A device is online only when the
   * backend reports a verified fresh read.
   *
   * Tuya reads run READ_CONCURRENCY at a time, each bounded by
   * READ_TIMEOUT_MS, so one slow or silent device no longer holds the others.
   * `onDevice` is called as soon as each device has a fresh read, letting the
   * UI update that card without waiting for the whole sweep. A device whose
   * read failed gets one more read-only attempt after `retryDelayMs`.
   */
  async refresh(
    onDevice?: (device: Device, points: LiveDpPoint[]) => void,
    onCatalogue?: (devices: Device[], points: Record<string, LiveDpPoint[]>) => void,
  ): Promise<LiveRefreshResult> {
    const errors: string[] = [];
    let verifiedDevices = 0;
    const at = new Date().toISOString();

    let localRows: JsonRecord[] = [];
    try {
      const catalogue = await readJson(`${LOCAL}/devices`);
      if (Array.isArray(catalogue["devices"])) {
        localRows = catalogue["devices"].map(record).filter(
          (row): row is JsonRecord => row !== null,
        );
      }
    } catch (error) {
      errors.push(`local_catalogue: ${(error as Error).message}`);
    }

    this._localRows = new Map();
    const nextPoints: Record<string, LiveDpPoint[]> = {};
    const nextDevices: Device[] = [];
    const seenIds = new Set<string>();
    const jobs: LocalReadJob[] = [];
    for (const row of localRows) {
      const name = text(row["name"]);
      const id = text(row["id"]);
      // One honest card per backend row; rows without a name/id or with a
      // duplicate id are skipped instead of guessing a Lovable identity.
      if (!name || !id || seenIds.has(id)) continue;
      seenIds.add(id);
      const shape = switchShape(row, name);
      const device: SwitchDevice = {
        id,
        name,
        location: locationOf(row),
        kind: shape.kind,
        category: shape.category,
        ecosystem: "tuya_smart_life",
        // Every local load is high-risk and the backend refuses unverified
        // writes; keep the explicit-approval gate on all of them.
        requiresApproval: true,
        connection:
          row["verified"] === true ? "online" : row["lan_known"] === true ? "disconnected" : "offline",
        // "Last seen" means the last *successful* read. The backend's
        // checked_at is updated on failed attempts too, so using it made an
        // unreachable device look like it had just answered.
        lastSeen: reportedString(row["last_ok"] ?? row["last_read"]),
        power: { known: false },
        capabilities: switchCapabilities(row),
      };
      // Card order stays the backend order, whatever order the reads finish in.
      nextDevices.push(device);
      // Commands are keyed by the backend id, exactly as the row reports it.
      this._localRows.set(id, row);
      nextPoints[id] = mergePoints(pointsOf(row), []);
      jobs.push({ id, name, row, device, error: null });
    }

    // Publish the real device list now (catalogue state, power unknown), so
    // the screen shows the right cards at once and each fresh read can patch
    // its card the moment it lands, instead of after the whole sweep.
    onCatalogue?.(
      nextDevices.map((device) => ({ ...cloneDevice(device), power: { known: false } }) as Device),
      { ...nextPoints },
    );

    // Count only an actual fresh status read; the catalogue flag alone is a
    // cached claim and must not inflate the verified-device count.
    const readJob = async (job: LocalReadJob): Promise<void> => {
      const started = Date.now();
      const points = await this._readLocal(job);
      if ((this._commandAt.get(job.id) ?? 0) >= started) {
        // Read raced a command: keep the post-command state, don't retry.
        job.superseded = true;
        job.error = null;
        if (points !== null) verifiedDevices += 1;
        return;
      }
      if (points === null) return;
      nextPoints[job.id] = points;
      verifiedDevices += 1;
      this._isLive = true;
      onDevice?.(cloneDevice(job.device), points);
    };
    await runLimited(jobs, READ_CONCURRENCY, readJob);
    const failed = jobs.filter((job) => job.error !== null);
    if (failed.length > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.retryDelayMs));
      await runLimited(failed, READ_CONCURRENCY, readJob);
    }
    for (const job of jobs) {
      if (job.superseded) {
        const latest = this._liveDevices.find((item) => item.id === job.id);
        if (latest) nextDevices[nextDevices.indexOf(job.device)] = latest;
        if (this._localPoints[job.id]) nextPoints[job.id] = this._localPoints[job.id];
        continue;
      }
      if (job.error === null) continue;
      errors.push(`${job.name}: ${job.error}`);
      const remembered = this._lastVerified.get(job.id);
      if (remembered && !job.device.lastSeen.known) job.device.lastSeen = remembered;
      // A read that failed twice in this sweep must not keep showing a cached
      // "Online". "busy" only means a command holds the device right now, so
      // it says nothing about reachability and keeps the catalogue state.
      if (job.error !== "busy") {
        job.device.connection = job.row["lan_known"] === true ? "disconnected" : "offline";
      }
    }
    this._localPoints = nextPoints;

    let haierRows: JsonRecord[] = [];
    try {
      const catalogue = await readJson(`${HAIER}/devices`);
      if (Array.isArray(catalogue["devices"])) {
        haierRows = catalogue["devices"].map(record).filter(
          (row): row is JsonRecord => row !== null,
        );
      }
    } catch (error) {
      errors.push(`haier_catalogue: ${(error as Error).message}`);
    }
    const haierByName = new Map<string, JsonRecord>();
    for (const row of haierRows) {
      const name = text(row["name"]);
      if (name && !haierByName.has(name)) haierByName.set(name, row);
    }

    const nextAcStatus: Record<string, HaierLiveStatus> = {};
    const nextModes: Record<string, "manual" | "auto"> = {};
    const nextPause: Record<string, number> = {};
    // Only the two fixed Haier slots exist. An AC is shown only when the
    // backend actually reports that slot — never a demo card for a missing AC.
    for (const [name, slot] of Object.entries(HAIER_SLOT)) {
      const template = acTemplate(name);
      const backendRow = haierByName.get(name) ?? null;
      if (!template || !backendRow) continue;
      const device: AcDevice = template;
      nextDevices.push(device);
      let summary: JsonRecord | null = backendRow;
      let status: JsonRecord | null = null;
      const pollStarted = Date.now();
      try {
        // Read-only poll, so it is bounded like any other read.
        const polled = await requestJson(`${HAIER}/poll`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slot }),
        }, READ_TIMEOUT_MS);
        if (polled["ok"] !== false) {
          status = record(polled["status"]);
          summary = record(polled["device"]) ?? summary;
        }
      } catch (error) {
        errors.push(`${name}: ${(error as Error).message}`);
      }
      // A successful poll is itself a fresh read. If polling was blocked, a
      // still-fresh backend summary is the second honest source.
      const statusData = status ?? record(summary?.["status"]);
      const fresh = status !== null || summary?.["verified"] === true;
      device.connection = fresh
        ? "online"
        : summary?.["configured"] === true
          ? "disconnected"
          : "offline";
      device.lastSeen = reportedString(summary?.["last_read"] ?? (statusData ? at : null));
      device.power = { known: false };
      if (summary?.["mode"] === "manual" || summary?.["mode"] === "auto") {
        nextModes[device.id] = summary["mode"];
      }
      if (typeof summary?.["pause_until"] === "number") {
        nextPause[device.id] = summary["pause_until"];
      }
      if (fresh) {
        verifiedDevices += 1;
        this._isLive = true;
      }

      const live: HaierLiveStatus = {};
      if (statusData) {
        if (typeof statusData["power_on"] === "boolean") {
          live.power = reportedOnOff(statusData["power_on"], summary?.["last_read"] ?? at);
          device.power = live.power;
        }
        if (typeof statusData["target_c"] === "number") live.targetTemp = statusData["target_c"];
        if (typeof statusData["hvac_mode"] === "string" && AC_MODES.has(statusData["hvac_mode"])) {
          live.mode = statusData["hvac_mode"];
        }
        if (typeof statusData["fan"] === "string" && FAN_SPEEDS.has(statusData["fan"])) {
          live.fan = statusData["fan"];
        }
        if (typeof statusData["room_c"] === "number") {
          live.roomTemperature = {
            known: true,
            value: statusData["room_c"],
            at: iso(summary?.["last_read"]) ?? at,
          };
          device.roomTemperature = live.roomTemperature;
        }
        if (typeof statusData["sleep"] === "boolean") live.sleep = statusData["sleep"];
        if (typeof statusData["eco_level"] === "number") live.eco = statusData["eco_level"] === 5;
        if (typeof statusData["outdoor_c"] === "number") live.outdoorC = statusData["outdoor_c"];
        const watts = statusData["power_w"];
        const powerAt = iso(statusData["power_at"]);
        if (typeof watts === "number" && Number.isFinite(watts) && powerAt) {
          live.electric = {
            powerW: watts,
            ...(typeof statusData["current_a"] === "number" ? { currentA: statusData["current_a"] } : {}),
            at: powerAt,
          };
        }
      }
      nextAcStatus[device.id] = live;
      if ((this._commandAt.get(device.id) ?? 0) >= pollStarted) {
        // The poll raced a command; keep the newer post-command state.
        const latest = this._liveDevices.find((item) => item.id === device.id);
        if (latest) nextDevices[nextDevices.indexOf(device)] = latest;
        if (this._haierStatus[device.id]) nextAcStatus[device.id] = this._haierStatus[device.id];
      }
    }
    this._haierStatus = nextAcStatus;
    this._haierModes = nextModes;
    this._haierPauseUntil = nextPause;
    this._liveDevices = nextDevices;

    // Never latch a successful read forever: once no device is freshly
    // verified, commands must be held again.
    this._isLive = verifiedDevices > 0;
    return { verifiedDevices, errors, at };
  }

  async sendCommand(
    deviceId: string,
    command: DeviceCommand,
    approval?: { approvedBy: string; approvedAt: string },
  ): Promise<CommandResult> {
    const device = this._liveDevices.find((item) => item.id === deviceId);
    if (!device) return failure("unknown_device");
    if (device.requiresApproval && (!approval?.approvedBy || !approval?.approvedAt)) {
      return failure("needs_approval");
    }
    if (!this._isLive) {
      return {
        delivered: false,
        mode: "preview",
        message: "Waiting for a verified local read — command not sent.",
      };
    }
    if (device.kind === "air_conditioner") {
      return this._sendHaier(device, command);
    }
    return this._sendSwitch(device, command);
  }

  async setAcControlMode(deviceId: string, mode: "manual" | "auto"): Promise<CommandResult> {
    const device = this._liveDevices.find((item) => item.id === deviceId);
    const slot = device ? HAIER_SLOT[device.name] : null;
    if (!device || device.kind !== "air_conditioner" || !slot) return failure("unknown_device");
    try {
      this._commandAt.set(device.id, Date.now());
      const reply = await postJson(`${HAIER}/mode`, { slot, mode });
      return delivered(reply);
    } catch (error) {
      return failure((error as Error).message);
    }
  }

  async resumeAuto(deviceId: string): Promise<CommandResult> {
    return this.setAcControlMode(deviceId, "auto");
  }

  private async _sendSwitch(device: SwitchDevice, command: DeviceCommand): Promise<CommandResult> {
    if (command.type !== "power") return failure("unsupported_switch_command");
    const row = this._localRows.get(device.id);
    // Same DP the last verified read showed as ON/OFF; catalogue as fallback.
    const dp = this._switchDp.get(device.id) ?? switchDp(row ?? null);
    if (!row || !dp) return failure("unknown_control_dp");
    try {
      this._commandAt.set(device.id, Date.now());
      const reply = await postJson(`${LOCAL}/command`, {
        device_id: text(row["id"]),
        dp,
        value: command.value === "on",
      });
      return delivered(reply);
    } catch (error) {
      return failure((error as Error).message);
    }
  }

  private async _sendHaier(device: AcDevice, command: DeviceCommand): Promise<CommandResult> {
    const slot = HAIER_SLOT[device.name];
    if (!slot) return failure("unknown_device");
    let name = "";
    let value: string | number | boolean;
    switch (command.type) {
      case "power":
        name = "power";
        value = command.value === "on";
        break;
      case "setTemperature":
        if (!Number.isInteger(command.value) || command.value < 16 || command.value > 30) {
          return failure("unsupported_temperature");
        }
        name = "temperature";
        value = command.value;
        break;
      case "setMode":
        if (command.value === "heat") return failure("unsupported_mode");
        name = "mode";
        value = command.value;
        break;
      case "setFan":
        if (command.value === "turbo") return failure("unsupported_fan");
        name = "fan";
        value = command.value;
        break;
      case "setFeature":
        // The backend supports eco, sleep (nightSleep) and quiet booleans.
        name = command.feature === "nightSleep" ? "sleep" : command.feature;
        value = command.value;
        break;
      default:
        return failure("unknown_command");
    }
    try {
      this._commandAt.set(device.id, Date.now());
      const reply = await postJson(`${HAIER}/command`, { slot, command: name, value });
      const result = delivered(reply);
      if (result.delivered) this._applyHaierEcho(device.id, reply);
      return result;
    } catch (error) {
      return failure((error as Error).message);
    }
  }
}

export const adapter = new LocalBackendAdapter();

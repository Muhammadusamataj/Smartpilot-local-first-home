/**
 * Everyday device controls shared by Overview and Devices.
 *
 * The switch shows the device's *verified* state (ON / OFF, "—" when no fresh
 * read). A tap asks for the opposite state; critical loads keep the audited
 * two-tap arm gate with a visible countdown. Disabled unless the device is
 * Online from a fresh local read.
 */
import { useEffect, useRef, useState } from "react";
import { Loader2, Power } from "lucide-react";

import {
  ConnectionPill,
  DeviceGlyph,
  ReadingAge,
  useCountdown,
  useTwoTap,
} from "@/components/sp/primitives";
import {
  adapter as liveAdapter,
  decodePhaseDp,
  formatPointValue,
  type LiveDpPoint,
} from "@/lib/smartpilot/local-backend-adapter";
import { useSmartPilot } from "@/lib/smartpilot/store";
import type { Device } from "@/lib/smartpilot/types";
import { cn } from "@/lib/utils";

/** Quick power on the device card. Critical loads keep a two-tap arm gate. */
/** Two-tap window for critical devices; unchanged from the audited 4.5 s. */
const ARM_WINDOW_MS = 4500;

export function CardPowerToggle({ device }: { device: Device }) {
  const { connection, sendDeviceCommand, log } = useSmartPilot();
  const [busy, setBusy] = useState(false);
  const [armed, setArmed] = useState(false);
  const timer = useRef<number | null>(null);
  const secondsLeft = useCountdown(armed, ARM_WINDOW_MS);
  // Owner's per-device choice (Device sheet): two taps, or one.
  const [twoTap] = useTwoTap(device);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  const target: "on" | "off" =
    device.power.known && device.power.value === "on" ? "off" : "on";

  const fire = async () => {
    setBusy(true);
    try {
      await sendDeviceCommand(
        device.id,
        { type: "power", value: target },
        device.requiresApproval
          ? {
              approvedBy: twoTap ? "local-user-two-tap" : "local-user-one-tap",
              approvedAt: new Date().toISOString(),
            }
          : undefined,
      );
    } finally {
      setBusy(false);
      setArmed(false);
    }
  };

  const onClick = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (busy || device.connection !== "online") return;
    if (twoTap && !armed) {
      setArmed(true);
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setArmed(false), ARM_WINDOW_MS);
      log({
        kind: "safety",
        status: "warning",
        title: `${device.name}: power ${target} armed — tap again to confirm`,
        deviceId: device.id,
      });
      return;
    }
    void fire();
  };

  const label = armed
    ? `Tap again within ${secondsLeft} s to turn ${target}`
    : device.power.known
      ? `Turn ${device.power.value === "on" ? "off" : "on"}`
      : "Set power";

  const isOn = device.power.known && device.power.value === "on";
  const stateText = device.power.known ? (isOn ? "ON" : "OFF") : "—";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={device.power.known ? isOn : undefined}
      data-critical={twoTap ? "true" : undefined}
      disabled={busy || device.connection !== "online"}
      aria-label={`${label} ${device.name}`}
      aria-busy={busy}
      onClick={onClick}
      onKeyDown={(event) => event.stopPropagation()}
      className={cn(
        "inline-flex min-h-11 min-w-[4.75rem] shrink-0 items-center justify-center gap-1.5 rounded-full border px-3 text-xs font-semibold tabular transition-all active:scale-[0.97] disabled:opacity-50",
        armed
          ? "border-warning/50 bg-warning/15 text-warning"
          : isOn
            ? "border-primary/60 bg-primary text-primary-foreground"
            : "border-glass-border bg-accent/40 hover:bg-accent",
      )}
    >
      {busy ? (
        <Loader2 className="size-3.5 animate-spin" aria-hidden />
      ) : (
        <Power className="size-3.5" aria-hidden />
      )}
      <span>{armed ? `Confirm · ${secondsLeft}s` : stateText}</span>
    </button>
  );
}

/**
 * One dense row: name, verified status, reading age and the same guarded
 * power toggle as the card (two-tap for critical devices). Tapping the row
 * opens the full device sheet; edit/delete/diagnostics stay on the cards view.
 */
export function CompactDeviceRow({ device, onOpen }: { device: Device; onOpen: () => void }) {
  return (
    <li className="flex min-h-14 items-center gap-3 bg-background/30 px-3 py-2">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={`Open ${device.name} details`}
      >
        <DeviceGlyph device={device} />
        <span className="min-w-0 flex-1">
          <span className="block break-words text-sm font-medium leading-snug">{device.name}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
            <ConnectionPill status={device.connection} />
            <ReadingAge value={device.lastSeen} />
          </span>
          <DeviceReadings device={device} />
        </span>
      </button>
      {device.kind === "air_conditioner" ? null : <CardPowerToggle device={device} />}
    </li>
  );
}


/**
 * Live electrical readings for one device, straight from its last fresh read:
 * voltage / current / power from the documented `cur_*` DPs, or the decoded
 * `phase_a` report. Nothing is estimated; a device that reports none of these
 * shows nothing.
 */
export function liveReadings(points: LiveDpPoint[] | undefined): string[] {
  if (!points?.length) return [];
  const byCode = new Map(points.map((p) => [p.code.toLowerCase(), p]));
  const out: string[] = [];
  for (const code of ["cur_voltage", "cur_current", "cur_power"]) {
    const point = byCode.get(code);
    if (point && point.value !== undefined && point.value !== null && point.value !== "") {
      // Some catalogues report current in mA (scale 0): show amps like the rest.
      if (point.unit === "mA" && typeof point.value === "number" && !point.scale) {
        out.push(`${(point.value / 1000).toFixed(2)} A`);
      } else {
        out.push(formatPointValue(point));
      }
    }
  }
  if (out.length === 0) {
    const phase = decodePhaseDp(byCode.get("phase_a")?.value);
    if (phase) {
      out.push(`${phase.voltage.toFixed(1)} V`, `${phase.current.toFixed(2)} A`,
        `${Math.round(phase.power * 1000)} W`);
    }
  }
  return out;
}

function DeviceReadings({ device }: { device: Device }) {
  const { points } = useSmartPilot();
  // Only a verified-online device shows readings; anything else is stale.
  if (device.connection !== "online") return null;
  const items = liveReadings(points[device.id]);
  if (items.length === 0) return null;
  // Breakers report V/A/W only every few minutes: say how old it is.
  const ageMs = liveAdapter.phaseAgeMs(device.id);
  const ageMin = ageMs === null ? 0 : Math.floor(ageMs / 60_000);
  // Between those reports, the counter gives a near-live average load.
  const avg = liveAdapter.avgPower(device.id);
  return (
    <span className="mt-1 flex flex-wrap gap-1 text-[11px] tabular text-muted-foreground" aria-label="Live readings">
      {items.map((item) => (
        <span key={item} className="rounded-md border border-glass-border bg-muted/40 px-1.5 py-0.5">
          {item}
        </span>
      ))}
      {ageMin >= 1 && <span className="px-0.5 py-0.5">· {ageMin} min ago</span>}
      {avg && ageMin >= 1 && (
        <span className="rounded-md border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-foreground">
          ~{avg.watts >= 1000 ? `${(avg.watts / 1000).toFixed(2)} kW` : `${Math.round(avg.watts)} W`} · avg {avg.windowMin} min
        </span>
      )}
    </span>
  );
}

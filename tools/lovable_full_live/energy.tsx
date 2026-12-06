import { useCallback, useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BarChart3, Gauge, PlugZap, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  EmptyState,
  LiveBadge,
  PageHeader,
  Panel,
  PanelTitle,
  Stat,
} from "@/components/sp/primitives";
import { getEnergy, messageOf } from "@/lib/smartpilot/backend-api";

export const Route = createFileRoute("/energy")({
  head: () => ({
    meta: [
      { title: "Energy — Smart Pilot Titanium Control" },
      {
        name: "description",
        content:
          "Measured energy use from verified local readings, recorded on this device.",
      },
      { property: "og:title", content: "Energy — Smart Pilot Titanium Control" },
      {
        property: "og:description",
        content: "Real per-device energy readings from the local backend.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: EnergyPage,
});

interface EnergyRow {
  id: string;
  name: string;
  method: "meter" | "power";
  main: boolean;
  hour: number;
  today: number;
  week: number;
  month: number;
}

interface EnergyData {
  totals: { hour: number; today: number; week: number; month: number };
  rows: EnergyRow[];
  hours: { label: string; kwh: number }[];
  days: { label: string; kwh: number }[];
  weekStart: string;
  month: string;
  since: string;
  mains: string[];
}

function num(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function str(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function parseEnergy(raw: unknown): EnergyData {
  const data = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const totals = (data["totals"] ?? {}) as Record<string, unknown>;
  const rows: EnergyRow[] = [];
  for (const item of Array.isArray(data["devices"]) ? data["devices"] : []) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const id = str(r["id"]);
    if (!id) continue;
    rows.push({
      id,
      name: str(r["name"]) || id,
      method: r["method"] === "meter" ? "meter" : "power",
      main: r["main"] === true,
      hour: num(r["hour_kwh"]),
      today: num(r["today_kwh"]),
      week: num(r["week_kwh"]),
      month: num(r["month_kwh"]),
    });
  }
  const series = (list: unknown, key: string) =>
    (Array.isArray(list) ? list : []).map((entry) => {
      const e = (entry ?? {}) as Record<string, unknown>;
      return { label: str(e[key]), kwh: num(e["kwh"]) };
    });
  return {
    totals: {
      hour: num(totals["hour_kwh"]),
      today: num(totals["today_kwh"]),
      week: num(totals["week_kwh"]),
      month: num(totals["month_kwh"]),
    },
    rows,
    hours: series(data["hours"], "hour"),
    days: series(data["days"], "day"),
    weekStart: str(data["week_start"]),
    month: str(data["month"]),
    since: str(data["since"]),
    mains: Array.isArray(data["mains"]) ? data["mains"].map(str) : [],
  };
}

/** Units (kWh) with sensible precision: 2 decimals, 3 below one unit. */
function units(value: number): string {
  return value < 1 ? value.toFixed(3) : value.toFixed(2);
}

function Bars({ items, caption, every }: { items: { label: string; kwh: number }[]; caption: string; every: number }) {
  const max = items.reduce((acc, item) => Math.max(acc, item.kwh), 0);
  return (
    <figure className="space-y-2">
      <div className="flex h-28 items-end gap-[2px]" role="img" aria-label={caption}>
        {items.map((item) => (
          <span
            key={item.label}
            title={`${item.label}: ${units(item.kwh)} kWh`}
            className="block flex-1 rounded-t-sm bg-primary/80"
            style={{ height: `${max > 0 ? Math.max(2, Math.round((item.kwh / max) * 100)) : 2}%` }}
          />
        ))}
      </div>
      <div className="flex justify-between text-[11px] tabular text-muted-foreground">
        {items.filter((_, i) => i % every === 0 || i === items.length - 1).map((item) => (
          <span key={item.label}>{item.label.slice(-5).replace("T", " ")}</span>
        ))}
      </div>
      <figcaption className="text-xs text-muted-foreground">{caption}</figcaption>
    </figure>
  );
}

function EnergyPage() {
  const [energy, setEnergy] = useState<EnergyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setEnergy(parseEnergy(await getEnergy()));
      setError(null);
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const rows = energy?.rows ?? [];
  const hasPowerRows = rows.some((row) => row.method === "power");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Energy"
        sub={
          energy?.mains.length
            ? `Whole house = ${energy.mains.join(" + ")}. Other devices are inside these and shown on their own.`
            : "Units (kWh) used, from measured local readings only."
        }
        eyebrow={<LiveBadge />}
        actions={
          <Button variant="glass" size="touch" onClick={() => void load()}>
            <RefreshCw /> Refresh
          </Button>
        }
      />

      {error && (
        <Panel pad="sm">
          <p role="alert" className="break-words text-sm text-status-offline">
            Could not load energy: {error}
          </p>
        </Panel>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {energy?.since && (
          <p className="col-span-full text-xs text-muted-foreground">
            Counting since {energy.since}: week and month include only days since then.
          </p>
        )}
        <Panel pad="sm"><Stat label="This hour" value={`${units(energy?.totals.hour ?? 0)} kWh`} hint="Units" /></Panel>
        <Panel pad="sm"><Stat label="Today" value={`${units(energy?.totals.today ?? 0)} kWh`} hint="Units" /></Panel>
        <Panel pad="sm"><Stat label="This week" value={`${units(energy?.totals.week ?? 0)} kWh`} hint={energy?.weekStart ? `Since ${energy.weekStart}` : "Mon–Sun"} /></Panel>
        <Panel pad="sm"><Stat label="This month" value={`${units(energy?.totals.month ?? 0)} kWh`} hint={energy?.month || "Month"} /></Panel>
      </div>

      <Panel>
        <PanelTitle icon={Gauge}>Units per device</PanelTitle>
        {loading ? (
          <div className="space-y-3" role="status" aria-label="Loading energy">
            {[0, 1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded-2xl bg-muted/50" />)}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={PlugZap}
            title="No units recorded yet"
            body="Units start counting after two measured readings from a device (about two minutes)."
          />
        ) : (
          <div className="-mx-1 overflow-x-auto px-1">
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">Units used per device</caption>
              <thead>
                <tr className="border-b border-glass-border text-right text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th scope="col" className="py-2 pr-2 text-left font-medium">Device</th>
                  <th scope="col" className="py-2 pr-2 font-medium">Hour</th>
                  <th scope="col" className="py-2 pr-2 font-medium">Today</th>
                  <th scope="col" className="py-2 pr-2 font-medium">Week</th>
                  <th scope="col" className="py-2 font-medium">Month</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-glass-border">
                {rows.map((row) => (
                  <tr key={row.id} className="align-top tabular">
                    <th scope="row" className="py-2.5 pr-2 text-left font-medium">
                      <span className="block break-words">{row.name}</span>
                      <span className="text-[11px] font-normal text-muted-foreground">
                        {row.main
                          ? "Main breaker · device meter"
                          : `${row.method === "meter" ? "Device meter" : "Measured power"} · inside a floor breaker`}
                      </span>
                    </th>
                    <td className="py-2.5 pr-2 text-right">{units(row.hour)}</td>
                    <td className="py-2.5 pr-2 text-right font-semibold">{units(row.today)}</td>
                    <td className="py-2.5 pr-2 text-right">{units(row.week)}</td>
                    <td className="py-2.5 text-right">{units(row.month)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {hasPowerRows && (
          <p className="mt-3 text-xs text-muted-foreground">
            "Measured power" devices (Geyser, motor, ACs) count only while readings arrive. A
            Home Assistant add-on that runs all day gives the most complete count; "Device meter"
            values come from the device's own counter and stay exact across gaps.
          </p>
        )}
      </Panel>

      {energy && energy.hours.length > 0 && (
        <Panel>
          <PanelTitle icon={BarChart3}>Last 24 hours</PanelTitle>
          <Bars items={energy.hours} caption="Units per hour, whole house" every={6} />
        </Panel>
      )}
      {energy && energy.days.length > 0 && (
        <Panel>
          <PanelTitle icon={BarChart3}>Last 30 days</PanelTitle>
          <Bars items={energy.days} caption="Units per day, whole house" every={7} />
        </Panel>
      )}
    </div>
  );
}


import { useEffect, useState, type ComponentProps, type ReactNode } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import {
  AirVent,
  AlertTriangle,
  Ban,
  CircleDashed,
  Clock,
  FlaskConical,
  Flame,
  Lock,
  PlugZap,
  ShieldAlert,
  ShieldCheck,
  Unplug,
  Waves,
  Zap,
  type LucideIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useSmartPilot } from "@/lib/smartpilot/store";
import type { CapabilityStatus, ConnectionStatus, Device } from "@/lib/smartpilot/types";

const panelVariants = cva("rounded-3xl text-card-foreground transition-colors", {
  variants: {
    variant: {
      glass: "glass",
      strong: "glass-strong",
      hero: "glass bg-gradient-hero",
      inset: "rounded-2xl border border-glass-border bg-muted/40",
    },
    pad: { none: "", sm: "p-4", md: "p-5 sm:p-6" },
  },
  defaultVariants: { variant: "glass", pad: "md" },
});

export function Panel({
  className,
  variant,
  pad,
  ...props
}: ComponentProps<"section"> & VariantProps<typeof panelVariants>) {
  return <section className={cn(panelVariants({ variant, pad }), className)} {...props} />;
}

export function PanelTitle({
  icon: Icon,
  children,
  action,
  className,
}: {
  icon?: LucideIcon;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-4 flex items-center justify-between gap-3", className)}>
      <h2 className="flex min-w-0 items-center gap-2.5 text-base font-semibold tracking-tight">
        {Icon && (
          <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary">
            <Icon className="size-4" aria-hidden />
          </span>
        )}
        <span className="truncate">{children}</span>
      </h2>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function PageHeader({
  title,
  sub,
  actions,
  eyebrow,
  className,
}: {
  title: string;
  sub?: string;
  actions?: ReactNode;
  eyebrow?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between animate-rise",
        className,
      )}
    >
      <div className="min-w-0">
        {eyebrow && <div className="mb-2 flex flex-wrap gap-2">{eyebrow}</div>}
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        {sub && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function DemoBadge({ className }: { className?: string }) {
  const { t } = useSmartPilot();
  return (
    <Badge variant="demo" className={className}>
      <FlaskConical className="size-3" aria-hidden /> {t("demoData")}
    </Badge>
  );
}

export function PreviewBadge({ className }: { className?: string }) {
  return (
    <Badge variant="preview" className={className}>
      <ShieldCheck className="size-3" aria-hidden /> Preview only
    </Badge>
  );
}

/** Live-control badge for screens that now use the real local backend. */
export function LiveBadge({ className }: { className?: string }) {
  return (
    <Badge variant="info" className={className}>
      <ShieldCheck className="size-3" aria-hidden /> Live local
    </Badge>
  );
}

export function PreviewNotice({ className }: { className?: string }) {
  const { t } = useSmartPilot();
  return (
    <p className={cn("flex items-start gap-2 text-xs text-status-preview", className)} role="note">
      <ShieldCheck className="mt-px size-3.5 shrink-0" aria-hidden />
      <span>{t("previewOnly")}</span>
    </p>
  );
}

/** Honest live-control notice: a short context hint after the global banner. */
export function LiveNotice({ className }: { className?: string }) {
  const { connection } = useSmartPilot();
  // Only worth a line when it changes what you can do: commands are held.
  if (connection.state === "live") return null;
  return (
    <p className={cn("flex items-start gap-2 text-xs text-muted-foreground", className)} role="note">
      <ShieldCheck className="mt-px size-3.5 shrink-0 text-primary" aria-hidden />
      <span>
        {connection.state === "live"
          ? "Critical devices still require your approval."
          : "Local backend not verified yet — commands are held."}
      </span>
    </p>
  );
}

export function ConnectionPill({ status }: { status: ConnectionStatus }) {
  const { t } = useSmartPilot();
  const map = {
    online: { v: "ok", icon: PlugZap, label: t("status_online") },
    offline: { v: "offline", icon: Unplug, label: t("status_offline") },
    disconnected: { v: "unknown", icon: Unplug, label: t("status_disconnected") },
    unknown: { v: "unknown", icon: CircleDashed, label: t("status_unknown") },
  } as const;
  const m = map[status];
  return (
    <Badge variant={m.v}>
      <m.icon className="size-3" aria-hidden /> {m.label}
    </Badge>
  );
}

export function ApprovalPill() {
  const { t } = useSmartPilot();
  return (
    <Badge variant="preview">
      <ShieldAlert className="size-3" aria-hidden /> {t("requiresApproval")}
    </Badge>
  );
}

export function CapabilityPill({ status }: { status: CapabilityStatus }) {
  const { t } = useSmartPilot();
  if (status === "supported") return <Badge variant="info">{t("supported")}</Badge>;
  if (status === "unverified")
    return (
      <Badge variant="unknown">
        <Lock className="size-3" aria-hidden /> {t("unverified")}
      </Badge>
    );
  return (
    <Badge variant="unknown">
      <Ban className="size-3" aria-hidden /> {t("unsupported")}
    </Badge>
  );
}

const ICONS: Record<Device["kind"], LucideIcon> = {
  air_conditioner: AirVent,
  water_pump: Waves,
  breaker: Zap,
  water_heater: Flame,
};

const TONE: Record<Device["category"], string> = {
  climate: "bg-primary/14 text-primary",
  water: "bg-cobalt/16 text-cobalt",
  power: "bg-warning/16 text-warning",
  heating: "bg-status-offline/14 text-status-offline",
};

export function DeviceGlyph({
  device,
  size = "md",
}: {
  device: Device;
  size?: "sm" | "md" | "lg";
}) {
  const Icon = ICONS[device.kind];
  const s =
    size === "lg"
      ? "size-14 rounded-2xl"
      : size === "sm"
        ? "size-9 rounded-xl"
        : "size-11 rounded-2xl";
  return (
    <span className={cn("grid shrink-0 place-items-center", s, TONE[device.category])}>
      <Icon className={size === "lg" ? "size-7" : "size-5"} aria-hidden />
    </span>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  body?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-glass-border bg-muted/20 px-6 py-10 text-center",
        className,
      )}
    >
      <span className="grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
        <Icon className="size-6" aria-hidden />
      </span>
      <div>
        <p className="font-medium tracking-tight">{title}</p>
        {body && <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{body}</p>}
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 truncate font-display text-lg font-semibold tracking-tight tabular">
        {value}
      </p>
      {hint && <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}


/** A reading older than this is shown as stale (text + icon + colour). */
export const STALE_AFTER_MS = 3 * 60_000;

/** Re-render every `everyMs` so relative times stay true between refreshes. */
export function useNow(everyMs = 15_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), everyMs);
    return () => window.clearInterval(id);
  }, [everyMs]);
  return now;
}

/** "just now" / "3 min ago" / "2 h ago" for an ISO time; null if unparseable. */
export function relativeAge(
  value: string,
  now: number,
  t: (key: "ago_now" | "ago_min" | "ago_hr", vars?: Record<string, number>) => string,
): { label: string; ageMs: number } | null {
  const at = Date.parse(value);
  if (!Number.isFinite(at)) return null;
  const ageMs = Math.max(0, now - at);
  const min = Math.floor(ageMs / 60_000);
  const label = min < 1 ? t("ago_now") : min < 60 ? t("ago_min", { n: min }) : t("ago_hr", { n: Math.floor(min / 60) });
  return { label, ageMs };
}

/**
 * Relative age of a verified reading. Stale readings are marked with text and
 * an icon, not colour alone; the exact time stays in the tooltip/label.
 */
export function ReadingAge({
  value,
  className,
}: {
  value: { known: true; value: string } | { known: false };
  className?: string;
}) {
  const { t } = useSmartPilot();
  const now = useNow();
  if (!value.known) {
    return <span className={cn("text-muted-foreground", className)}>{t("status_unknown")}</span>;
  }
  const age = relativeAge(value.value, now, t);
  const exact = new Date(value.value).toLocaleString();
  if (!age) return <span className={cn("text-muted-foreground", className)}>{exact}</span>;
  const stale = age.ageMs > STALE_AFTER_MS;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 tabular",
        stale ? "text-status-preview" : "text-muted-foreground",
        className,
      )}
      title={stale ? `${exact} — ${t("ago_stale_hint")}` : exact}
      aria-label={stale ? `${age.label}, ${t("ago_stale")}. ${exact}` : `${age.label}. ${exact}`}
    >
      {stale ? <AlertTriangle className="size-3 shrink-0" aria-hidden /> : <Clock className="size-3 shrink-0" aria-hidden />}
      <span>{age.label}</span>
      {stale ? <span className="font-medium">· {t("ago_stale")}</span> : null}
    </span>
  );
}

/**
 * Shown only after a finished refresh in which no device answered. When every
 * device fails together the cause is almost always power or the router, so
 * say that plainly instead of leaving "Checking…" or "0 of N".
 */
export function OutageBanner({ className }: { className?: string }) {
  const { t, devices, connection } = useSmartPilot();
  const now = useNow();
  if (connection.state !== "degraded" || devices.length === 0) return null;
  const backendDown = connection.message.startsWith("Local backend unavailable");
  if (!backendDown && devices.some((d) => d.connection === "online")) return null;
  let last: string | null = null;
  for (const d of devices) {
    if (d.lastSeen.known && (last === null || Date.parse(d.lastSeen.value) > Date.parse(last))) {
      last = d.lastSeen.value;
    }
  }
  const lastAge = last ? relativeAge(last, now, t) : null;
  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-3 rounded-xl border border-status-preview/50 bg-status-preview/10 p-3 text-sm",
        className,
      )}
    >
      <AlertTriangle className="mt-0.5 size-5 shrink-0 text-status-preview" aria-hidden />
      <div className="min-w-0 space-y-1">
        <p className="font-semibold text-foreground">
          {backendDown ? t("backend_down_title") : t("outage_title")}
        </p>
        <p className="text-muted-foreground">{backendDown ? t("backend_down_body") : t("outage_body")}</p>
        {!backendDown && lastAge ? (
          <p className="text-muted-foreground tabular">
            {t("outage_last", { when: `${lastAge.label} (${new Date(last as string).toLocaleTimeString()})` })}
          </p>
        ) : null}
        {!backendDown ? <p className="text-xs text-muted-foreground">{t("outage_retry")}</p> : null}
      </div>
    </div>
  );
}

/**
 * Whole seconds left in a two-tap confirmation window, counting from the
 * moment `active` became true. Plain text, so it also works with reduced motion.
 */
export function useCountdown(armedToken: string | boolean | null, windowMs: number): number {
  // A new token (e.g. a different data point armed) restarts the window.
  const active = armedToken !== null && armedToken !== false;
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!active) {
      setLeft(0);
      return;
    }
    const started = Date.now();
    const tick = () => setLeft(Math.max(0, Math.ceil((windowMs - (Date.now() - started)) / 1000)));
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [armedToken, active, windowMs]);
  return left;
}

// --- Per-device two-tap confirmation preference ---------------------------
// The owner chooses, per device, whether the quick ON/OFF switch needs a
// second tap. Default: on for heaters and motors/pumps (costly or unsafe if
// switched by accident), off for the rest. Stored only on this phone. The
// backend's own refusal of stale/unverified writes is unaffected.
const TWO_TAP_KEY = "smartpilot.twoTap.v1";
const TWO_TAP_EVENT = "smartpilot:twotap";

export function defaultTwoTap(device: Device): boolean {
  if (device.kind === "water_heater") return true;
  return /motor|pump|bore/i.test(device.name);
}

function readTwoTap(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(TWO_TAP_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

export function useTwoTap(device: Device | null): [boolean, (on: boolean) => void] {
  const [saved, setSaved] = useState<Record<string, boolean>>(() => readTwoTap());
  useEffect(() => {
    const sync = () => setSaved(readTwoTap());
    window.addEventListener(TWO_TAP_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(TWO_TAP_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const enabled =
    !!device &&
    device.requiresApproval &&
    (typeof saved[device.id] === "boolean" ? saved[device.id] : defaultTwoTap(device));
  const set = (on: boolean) => {
    if (!device) return;
    const next = { ...readTwoTap(), [device.id]: on };
    try {
      window.localStorage.setItem(TWO_TAP_KEY, JSON.stringify(next));
    } catch {
      // Private mode: the choice lasts for this session only.
    }
    setSaved(next);
    window.dispatchEvent(new Event(TWO_TAP_EVENT));
  };
  return [enabled, set];
}

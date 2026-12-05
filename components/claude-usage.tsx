import { ArrowsClockwise } from "@phosphor-icons/react/dist/ssr";
import { refreshUsage } from "@/app/pipeline-actions";
import { getPageClient } from "@/lib/auth";

type Window = { utilization: number | null; resetsAt: number | null } | null;
type Usage = { five_hour?: Window; seven_day?: Window; at?: string };

const pct = (w?: Window) => (w?.utilization == null ? null : Math.round(w.utilization * 100));
const tone = (p: number | null) => (p == null ? "bg-zinc-300" : p >= 90 ? "bg-rose-500" : p >= 70 ? "bg-amber-500" : "bg-emerald-500");

function resetText(w: Window | undefined, weekly: boolean) {
  if (!w?.resetsAt) return "";
  const ms = w.resetsAt * 1000 - Date.now();
  if (ms <= 0) return "zurückgesetzt";
  if (!weekly || ms < 24 * 3600_000) {
    const h = Math.floor(ms / 3600_000);
    const m = Math.round((ms % 3600_000) / 60_000);
    return `zurück in ${h ? `${h} Std. ` : ""}${m} Min.`;
  }
  return `zurück ${new Intl.DateTimeFormat("de-CH", { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Zurich" }).format(new Date(w.resetsAt * 1000))}`;
}

function Meter({ label, value }: { label: string; value: number | null }) {
  return (
    <span className="flex items-center gap-1 whitespace-nowrap">
      <span className={`size-1.5 rounded-full ${tone(value)}`} aria-hidden />
      <span className="font-medium tabular-nums">{value == null ? "–" : `${value}%`}</span>
      <span className="text-muted">{label}</span>
    </span>
  );
}

/** Auslastung des Claude-Abos (5-Stunden-Fenster und Wochenlimit), aus den Meldungen von Claude Code. */
export async function ClaudeUsage() {
  const { supabase } = await getPageClient();
  const [{ data }, { count: pending }] = await Promise.all([
    supabase.from("crm_settings").select("value").eq("key", "claude_usage").maybeSingle(),
    supabase.from("jobs").select("id", { count: "exact", head: true }).eq("type", "usage_refresh").in("status", ["queued", "running"]),
  ]);
  const u = (data?.value ?? {}) as Usage;
  const five = pct(u.five_hour);
  const week = pct(u.seven_day);
  const stand = u.at
    ? new Intl.DateTimeFormat("de-CH", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Zurich" }).format(new Date(u.at))
    : null;

  return (
    <div className="flex items-center gap-1">
      <span className="group/usage relative flex cursor-default items-center gap-2.5 rounded-full px-3 py-1.5 text-xs whitespace-nowrap ring-1 ring-line">
        <span className="font-medium">Claude</span>
        <Meter label="5h" value={five} />
        <Meter label="Woche" value={week} />
        <span
          role="tooltip"
          className="pointer-events-none absolute top-full left-0 z-50 mt-2 hidden w-72 max-w-[calc(100vw-2rem)] rounded-xl bg-ink px-3.5 py-2.5 text-xs leading-relaxed whitespace-normal text-white/90 shadow-xl group-hover/usage:block xl:right-0 xl:left-auto"
        >
          Auslastung Ihres Claude-Abos (gesamte Nutzung dieses Kontos, inkl. Agents).
          <span className="mt-1 block">
            <strong>5 Std.:</strong> {five ?? "–"}% {resetText(u.five_hour, false)}
          </span>
          <span className="block">
            <strong>Woche:</strong> {week ?? "–"}% {resetText(u.seven_day, true)}
          </span>
          <span className="mt-1 block text-white/60">{stand ? `Stand ${stand}, wird bei jedem KI-Auftrag aktualisiert.` : "Noch kein Wert: wird beim nächsten KI-Auftrag erfasst."}</span>
        </span>
      </span>
      <form action={refreshUsage}>
        <button
          type="submit"
          disabled={Boolean(pending)}
          title="Jetzt aktualisieren"
          aria-label="Auslastung aktualisieren"
          className="grid size-8 place-items-center rounded-full text-muted transition hover:bg-bg hover:text-ink disabled:animate-spin"
        >
          <ArrowsClockwise size={14} aria-hidden />
        </button>
      </form>
    </div>
  );
}

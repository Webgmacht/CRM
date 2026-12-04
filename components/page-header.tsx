import type { ReactNode } from "react";
import { Lightbulb } from "@phosphor-icons/react/dist/ssr";

/**
 * Einheitlicher Seitenkopf: Titel, ein Satz wozu die Seite dient, Aktionen rechts
 * und eine aufklappbare Kurzanleitung ("So funktioniert's").
 */
export function PageHeader({
  title,
  intro,
  actions,
  steps,
  stepsOpen = false,
}: {
  title: ReactNode;
  intro: ReactNode;
  actions?: ReactNode;
  steps?: ReactNode[];
  stepsOpen?: boolean;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted">{intro}</p>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {steps && steps.length > 0 && (
        <details open={stepsOpen} className="group rounded-xl border border-line bg-surface/60 px-4 py-3 text-sm">
          <summary className="flex cursor-pointer list-none items-center gap-2 font-medium text-ink select-none">
            <Lightbulb size={16} className="text-amber-500" aria-hidden />
            So funktioniert&apos;s
            <span className="ml-auto text-xs font-normal text-muted group-open:hidden">anzeigen</span>
            <span className="ml-auto hidden text-xs font-normal text-muted group-open:inline">ausblenden</span>
          </summary>
          <ol className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((s, i) => (
              <li key={i} className="flex gap-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-semibold text-brand-strong tabular-nums">
                  {i + 1}
                </span>
                <span className="text-muted">{s}</span>
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}

/** Leerer Zustand mit klarem nächsten Schritt. */
export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-surface px-6 py-12 text-center">
      {icon && <div className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand-strong">{icon}</div>}
      <p className="font-medium">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted">{text}</p>
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

/** Kleiner Erklärtext unter einem Feld oder Abschnitt. */
export function Hint({ children }: { children: ReactNode }) {
  return <p className="text-xs leading-relaxed text-muted">{children}</p>;
}

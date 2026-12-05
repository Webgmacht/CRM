import type { ReactNode } from "react";
import { Info } from "@phosphor-icons/react/dist/ssr";

/**
 * i-Symbol mit Info beim Darüberfahren (oder Antippen/Fokus auf dem Handy).
 * Reines CSS, funktioniert auch in Server-Komponenten.
 */
export function InfoTip({ children, align = "center", wide = false }: { children: ReactNode; align?: "left" | "center" | "right"; wide?: boolean }) {
  const pos = align === "left" ? "left-0" : align === "right" ? "right-0" : "left-1/2 -translate-x-1/2";
  return (
    <span className="group/tip relative inline-flex align-middle">
      <span
        tabIndex={0}
        role="button"
        aria-label="Info"
        className="grid size-4 cursor-help place-items-center rounded-full text-muted outline-none transition-colors hover:text-ink focus-visible:text-brand"
      >
        <Info size={15} weight="bold" aria-hidden />
      </span>
      <span
        role="tooltip"
        className={`pointer-events-none invisible absolute top-full z-50 mt-2 ${pos} ${wide ? "w-80" : "w-64"} rounded-xl bg-ink px-3.5 py-2.5 text-left text-xs leading-relaxed font-normal tracking-normal normal-case text-white/90 opacity-0 shadow-xl transition-opacity duration-150 group-focus-within/tip:visible group-focus-within/tip:opacity-100 group-hover/tip:visible group-hover/tip:opacity-100`}
      >
        {children}
      </span>
    </span>
  );
}

/** Seitenkopf: Titel (optional mit Info) und Aktionen rechts. */
export function PageHeader({ title, info, actions }: { title: ReactNode; info?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
        {title}
        {info && <InfoTip align="left" wide>{info}</InfoTip>}
      </h1>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Leerer Zustand: kurz, mit direkter Aktion. */
export function EmptyState({ icon, title, action }: { icon?: ReactNode; title: string; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-surface px-6 py-14 text-center">
      {icon && <div className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand-strong">{icon}</div>}
      <p className="font-medium">{title}</p>
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

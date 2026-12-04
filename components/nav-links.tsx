"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Übersicht" },
  { href: "/anfragen", label: "Anfragen" },
  { href: "/leads", label: "Leads" },
  { href: "/kampagnen", label: "Kampagnen" },
  { href: "/antworten", label: "Antworten" },
  { href: "/agents", label: "Agents" },
];

export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav aria-label="Hauptnavigation" className="flex items-center gap-1 overflow-x-auto">
      {links.map((l) => {
        const active = l.href === "/" ? pathname === "/" : pathname.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              active ? "bg-brand-soft text-brand-strong" : "text-muted hover:bg-bg hover:text-ink"
            }`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}

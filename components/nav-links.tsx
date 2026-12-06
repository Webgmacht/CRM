"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChatsCircle, Handshake, House, MagnifyingGlass, PaperPlaneTilt, Tray, UsersThree } from "@phosphor-icons/react";

// Reihenfolge = Arbeitsablauf: Leads finden → Leads bearbeiten → Kampagne senden → Antworten
const links = [
  { href: "/", label: "Übersicht", icon: House, hint: "Ihr Ablauf auf einen Blick und der nächste Schritt" },
  { href: "/agents", label: "Leads finden", icon: MagnifyingGlass, hint: "Firmen im Web suchen lassen, laufende Aufträge" },
  { href: "/leads", label: "Leads", icon: UsersThree, hint: "Alle Firmen: analysieren, Entwürfe erstellen, zu Kampagnen hinzufügen" },
  { href: "/kampagnen", label: "Kampagnen", icon: PaperPlaneTilt, hint: "E-Mail-Kampagnen in Instantly anlegen und starten" },
  { href: "/antworten", label: "Antworten", icon: ChatsCircle, hint: "Antworten der Firmen auf Ihre Mails, Antwort-Agent" },
  { href: "/auftraege", label: "Aufträge", icon: Handshake, hint: "Direkt im Entwurf beauftragt: Rechnung, Umsetzung, Freigabe, Aufschaltung" },
  { href: "/anfragen", label: "Anfragen", icon: Tray, hint: "Anfragen über das Kontaktformular auf webgmacht.ch" },
];

export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav aria-label="Hauptnavigation" className="flex items-center gap-1 overflow-x-auto">
      {links.map((l) => {
        const active = l.href === "/" ? pathname === "/" : pathname.startsWith(l.href);
        const Icon = l.icon;
        return (
          <Link
            key={l.href}
            href={l.href}
            title={l.hint}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors ${
              active ? "bg-brand-soft text-brand-strong" : "text-muted hover:bg-bg hover:text-ink"
            }`}
          >
            <Icon size={16} weight={active ? "fill" : "regular"} aria-hidden className="hidden 2xl:block" />
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}

"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Lädt die Seite regelmässig neu (Server-Daten), solange `active` gesetzt ist. */
export function AutoRefresh({ active, everyMs = 3000 }: { active: boolean; everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, everyMs);
    return () => clearInterval(t);
  }, [active, everyMs, router]);
  return null;
}

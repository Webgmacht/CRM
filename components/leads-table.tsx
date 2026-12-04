"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowSquareOut, ChartBar, CursorClick, MagicWand, PaperPlaneTilt, X } from "@phosphor-icons/react";
import { addToCampaign, queueForLeads, type ActionResult } from "@/app/pipeline-actions";
import { leadStatusInfo, OUTREACH_STATUS, POTENTIAL } from "@/lib/leads";
import { formatDate } from "@/lib/crm";
import { Badge } from "./badge";
import { buttonPrimary, buttonSecondary, card, input } from "./ui";

export type LeadRow = {
  id: string;
  created_at: string;
  name: string;
  branche: string | null;
  ort: string | null;
  domain: string | null;
  email: string | null;
  status: string;
  website_score: number | null;
  potential: string | null;
  analyzed_at: string | null;
  preview_url: string | null;
  outreach_status: string | null;
};

export function LeadsTable({ rows, campaigns }: { rows: LeadRow[]; campaigns: { id: string; name: string; is_test: boolean }[] }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [result, setResult] = useState<ActionResult>(undefined);
  const [pending, start] = useTransition();
  const [thenDraft, setThenDraft] = useState("hoch");
  const [campaign, setCampaign] = useState(campaigns[0]?.id ?? "");
  const [testEmail, setTestEmail] = useState("");
  const [panel, setPanel] = useState<"analyse" | "kampagne" | null>(null);

  const all = rows.length > 0 && selected.size === rows.length;
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      const r = await fn();
      setResult(r);
      if (r?.ok) {
        setSelected(new Set());
        setPanel(null);
      }
    });
  const list = [...selected];

  return (
    <div className="space-y-3">
      {selected.size === 0 && (
        <p className="flex items-center gap-2 text-sm text-muted">
          <CursorClick size={16} aria-hidden />
          Kästchen anklicken, um Leads auszuwählen: dann können Sie sie analysieren, Entwürfe erstellen oder einer Kampagne hinzufügen.
        </p>
      )}
      {selected.size > 0 && (
        <div className={`${card} sticky top-28 z-10 space-y-3 md:top-16 border-brand/40 p-3 shadow-sm`}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 text-sm font-medium">{selected.size} ausgewählt</span>
            <button
              type="button"
              title="Bestehende Website bewerten: Design, Handy, Tempo, Google. Setzt das Potenzial."
              className={buttonSecondary}
              disabled={pending}
              onClick={() => setPanel(panel === "analyse" ? null : "analyse")}
            >
              <ChartBar size={16} aria-hidden /> Analysieren
            </button>
            <button
              type="button"
              title="Für jede ausgewählte Firma eine eigene Vorschau-Website erstellen (ca. 3–4 Minuten pro Firma)"
              className={buttonSecondary}
              disabled={pending}
              onClick={() => run(() => queueForLeads("generate_draft", list))}
            >
              <MagicWand size={16} aria-hidden /> Entwürfe erstellen
            </button>
            <button
              type="button"
              title="Persönliche Mail mit Link zum Entwurf über eine Instantly-Kampagne senden"
              className={buttonSecondary}
              disabled={pending}
              onClick={() => setPanel(panel === "kampagne" ? null : "kampagne")}
            >
              <PaperPlaneTilt size={16} aria-hidden /> Zu Kampagne
            </button>
            <button type="button" className="ml-auto rounded-lg p-2 text-muted hover:bg-bg" aria-label="Auswahl aufheben" onClick={() => setSelected(new Set())}>
              <X size={16} />
            </button>
          </div>
          {panel === "analyse" && (
            <div className="flex flex-wrap items-end gap-3 border-t border-line pt-3">
              <p className="w-full text-sm text-muted">Die Analyse dauert ca. 20 Sekunden pro Firma. Bei schwachen Websites kann gleich ein Entwurf folgen.</p>
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium">Danach automatisch Entwurf erstellen</span>
                <select value={thenDraft} onChange={(e) => setThenDraft(e.target.value)} className={`${input} w-64`}>
                  <option value="hoch">bei Potenzial hoch</option>
                  <option value="mittel">bei Potenzial hoch oder mittel</option>
                  <option value="">nein, nur analysieren</option>
                </select>
              </label>
              <button type="button" className={buttonPrimary} disabled={pending} onClick={() => run(() => queueForLeads("analyze_website", list, { thenDraft }))}>
                {selected.size} Analysen starten
              </button>
            </div>
          )}
          {panel === "kampagne" && (
            <div className="flex flex-wrap items-end gap-3 border-t border-line pt-3">
              <p className="w-full text-sm text-muted">
                Für jeden Lead wird eine persönliche Einleitung geschrieben und an Instantly übertragen. Gesendet wird erst, wenn die Kampagne aktiv ist.
                Mit «Testlauf» geht die Mail stattdessen an Ihre eigene Adresse.
              </p>
              {campaigns.length === 0 ? (
                <p className="text-sm text-muted">
                  Sie haben noch keine Kampagne. <Link href="/kampagnen" className="text-brand hover:underline">Zuerst eine Kampagne anlegen</Link>, dann hier Leads hinzufügen.
                </p>
              ) : (
                <>
                  <label className="flex flex-col gap-1 text-sm">
                    <span className="font-medium">Kampagne</span>
                    <select value={campaign} onChange={(e) => setCampaign(e.target.value)} className={`${input} w-64`}>
                      {campaigns.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                          {c.is_test ? " (Test)" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-sm">
                    <span className="font-medium">
                      Testlauf an <span className="font-normal text-muted">(optional, statt an die Firma)</span>
                    </span>
                    <input type="email" value={testEmail} onChange={(e) => setTestEmail(e.target.value)} placeholder="ihre@adresse.ch" className={`${input} w-64`} />
                  </label>
                  <button type="button" className={buttonPrimary} disabled={pending || !campaign} onClick={() => run(() => addToCampaign(list, campaign, testEmail))}>
                    {testEmail ? "Testlauf starten" : `${selected.size} Leads hinzufügen`}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}
      {result && (
        <p role="status" className={`text-sm ${result.error ? "text-red-700" : "text-emerald-700"}`}>
          {result.error ?? result.message}
          {result.ok && (
            <>
              {" "}
              <Link href="/agents" className="text-brand hover:underline">Fortschritt ansehen</Link>
            </>
          )}
        </p>
      )}

      <div className={`${card} overflow-x-auto`}>
        <table className="w-full min-w-[980px] text-left text-sm">
          <thead className="border-b border-line text-xs text-muted">
            <tr>
              <th scope="col" className="w-10 px-4 py-3">
                <input
                  type="checkbox"
                  aria-label="Alle auswählen"
                  checked={all}
                  onChange={() => setSelected(all ? new Set() : new Set(rows.map((r) => r.id)))}
                  className="size-4 accent-[var(--brand)]"
                />
              </th>
              <th scope="col" className="px-3 py-3 font-medium">Firma</th>
              <th scope="col" className="px-3 py-3 font-medium" title="Bestehende Website der Firma">Website</th>
              <th scope="col" className="px-3 py-3 font-medium" title="Note der bestehenden Website (0–100) und Potenzial: Hoch = Website schwach, gute Verkaufschance">Bewertung</th>
              <th scope="col" className="px-3 py-3 font-medium" title="Von uns erstellte Vorschau-Website">Entwurf</th>
              <th scope="col" className="px-3 py-3 font-medium" title="Wo der Lead im Verkauf steht. Ändern Sie ihn beim Lead.">Status</th>
              <th scope="col" className="px-3 py-3 font-medium" title="Stand der E-Mail-Kampagne für diesen Lead">Mail</th>
              <th scope="col" className="px-3 py-3 text-right font-medium">Erfasst</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => {
              const s = leadStatusInfo(r.status);
              const p = r.potential ? POTENTIAL[r.potential] : null;
              const o = r.outreach_status ? OUTREACH_STATUS[r.outreach_status] : null;
              return (
                <tr key={r.id} className={`hover:bg-bg ${selected.has(r.id) ? "bg-brand-soft/40" : ""}`}>
                  <td className="px-4 py-3">
                    <input type="checkbox" aria-label={`${r.name} auswählen`} checked={selected.has(r.id)} onChange={() => toggle(r.id)} className="size-4 accent-[var(--brand)]" />
                  </td>
                  <td className="px-3 py-3">
                    <Link href={`/leads/${r.id}`} className="font-medium text-ink hover:text-brand">
                      {r.name}
                    </Link>
                    <p className="text-muted">{[r.branche, r.ort].filter(Boolean).join(" · ") || " "}</p>
                  </td>
                  <td className="px-3 py-3 text-muted">{r.domain ?? <span className="text-amber-700">Keine</span>}</td>
                  <td className="px-3 py-3">
                    {r.analyzed_at ? (
                      <span className="flex items-center gap-2">
                        <span className="tabular-nums">{r.website_score ?? "–"}</span>
                        {p && <Badge label={p.label} tone={p.tone} />}
                      </span>
                    ) : (
                      <span className="text-muted">nicht analysiert</span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    {r.preview_url ? (
                      <a href={r.preview_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline">
                        Ansehen <ArrowSquareOut size={14} aria-hidden />
                      </a>
                    ) : (
                      <span className="text-muted">noch keiner</span>
                    )}
                  </td>
                  <td className="px-3 py-3"><Badge label={s.label} tone={s.tone} /></td>
                  <td className="px-3 py-3">{o ? <Badge label={o.label} tone={o.tone} /> : <span className="text-muted">–</span>}</td>
                  <td className="px-3 py-3 text-right text-muted tabular-nums">{formatDate(r.created_at)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

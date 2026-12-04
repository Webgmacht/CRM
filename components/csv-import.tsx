"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle, FileCsv, UploadSimple, WarningCircle } from "@phosphor-icons/react";
import { importLeads } from "@/app/leads-actions";
import { guessMapping, parseCsv } from "@/lib/csv";
import { LEAD_FIELDS, type LeadField } from "@/lib/leads";
import { buttonPrimary, buttonSecondary, card, input } from "./ui";

type Target = LeadField | "extra" | "skip";
type Parsed = { name: string; headers: string[]; rows: string[][] };
type Progress = { done: number; inserted: number; skipped: number; invalid: number; error?: string; finished?: boolean };

const CHUNK = 500;

/** Excel speichert CSV oft als Windows-1252. Erst UTF-8 versuchen, sonst Windows-1252. */
async function readText(file: File) {
  const buf = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder("windows-1252").decode(buf);
  }
}

export function CsvImport() {
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [mapping, setMapping] = useState<Target[]>([]);
  const [readError, setReadError] = useState<string | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [dragging, setDragging] = useState(false);

  async function load(file: File | undefined) {
    if (!file) return;
    setReadError(null);
    setProgress(null);
    if (file.size > 20 * 1024 * 1024) return setReadError("Die Datei ist grösser als 20 MB.");
    const { headers, rows } = parseCsv(await readText(file));
    if (headers.length === 0 || rows.length === 0) return setReadError("In der Datei wurden keine Datenzeilen gefunden.");
    setParsed({ name: file.name, headers, rows });
    setMapping(guessMapping(headers).map((m) => m ?? "extra"));
  }

  const nameMapped = mapping.includes("name");
  const duplicateTargets = useMemo(() => {
    const seen = new Map<string, number>();
    mapping.forEach((m) => m !== "extra" && m !== "skip" && seen.set(m, (seen.get(m) ?? 0) + 1));
    return [...seen].filter(([, n]) => n > 1).map(([k]) => LEAD_FIELDS.find((f) => f.id === k)?.label ?? k);
  }, [mapping]);

  const toRecord = (row: string[]) => {
    const lead: Record<string, string> = {};
    const extra: Record<string, string> = {};
    mapping.forEach((m, i) => {
      const v = (row[i] ?? "").trim();
      if (!v || m === "skip") return;
      if (m === "extra") extra[parsed!.headers[i]] = v;
      else lead[m] = lead[m] ? `${lead[m]} ${v}` : v;
    });
    return { lead, extra };
  };

  async function runImport() {
    if (!parsed) return;
    const total = parsed.rows.length;
    let state: Progress = { done: 0, inserted: 0, skipped: 0, invalid: 0 };
    setProgress(state);
    for (let i = 0; i < total; i += CHUNK) {
      const chunk = parsed.rows.slice(i, i + CHUNK).map(toRecord);
      const res = await importLeads(chunk, parsed.name);
      if (!res.ok) {
        setProgress({ ...state, error: res.error, finished: true });
        return;
      }
      state = {
        done: Math.min(i + CHUNK, total),
        inserted: state.inserted + res.inserted,
        skipped: state.skipped + res.skipped,
        invalid: state.invalid + res.invalid,
      };
      setProgress(state);
    }
    setProgress({ ...state, finished: true });
  }

  const running = progress !== null && !progress.finished;

  if (!parsed) {
    return (
      <div className="space-y-3">
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            load(e.dataTransfer.files?.[0]);
          }}
          className={`${card} flex cursor-pointer flex-col items-center justify-center gap-3 border-2 border-dashed px-6 py-16 text-center transition ${
            dragging ? "border-brand bg-brand-soft" : "hover:border-brand/50"
          }`}
        >
          <FileCsv size={40} className="text-brand" aria-hidden />
          <span className="font-medium">CSV-Datei hierher ziehen oder auswählen</span>
          <span className="text-sm text-muted">Komma oder Semikolon getrennt, erste Zeile mit Spaltennamen. UTF-8 oder Excel-Export.</span>
          <input type="file" accept=".csv,.txt,text/csv" className="sr-only" onChange={(e) => load(e.target.files?.[0])} />
        </label>
        {readError && <p role="alert" className="text-sm text-red-700">{readError}</p>}
      </div>
    );
  }

  const preview = parsed.rows.slice(0, 5);
  const shownFields = LEAD_FIELDS.filter((f) => mapping.includes(f.id));

  return (
    <div className="space-y-6">
      <div className={`${card} flex flex-wrap items-center justify-between gap-3 p-5`}>
        <div className="flex items-center gap-3">
          <FileCsv size={28} className="text-brand" aria-hidden />
          <div>
            <p className="font-medium">{parsed.name}</p>
            <p className="text-sm text-muted">
              {parsed.rows.length.toLocaleString("de-CH")} Zeilen, {parsed.headers.length} Spalten
            </p>
          </div>
        </div>
        {!running && (
          <button type="button" className={buttonSecondary} onClick={() => setParsed(null)}>
            Andere Datei wählen
          </button>
        )}
      </div>

      <section className={`${card} p-5`} aria-labelledby="zuordnung">
        <h2 id="zuordnung" className="text-sm font-semibold">1. Spalten zuordnen</h2>
        <p className="mt-1 mb-4 text-sm text-muted">
          Erkannte Spalten sind vorausgewählt. Nicht zugeordnete Spalten werden als Zusatzfeld beim Lead gespeichert.
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {parsed.headers.map((h, i) => (
            <label key={i} className="flex flex-col gap-1.5">
              <span className="truncate text-sm font-medium" title={h}>
                {h}
                <span className="ml-2 font-normal text-muted">{(parsed.rows[0]?.[i] ?? "").slice(0, 30)}</span>
              </span>
              <select
                value={mapping[i]}
                disabled={running}
                onChange={(e) => setMapping((m) => m.map((v, j) => (j === i ? (e.target.value as Target) : v)))}
                className={input}
              >
                {LEAD_FIELDS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
                <option value="extra">Als Zusatzfeld speichern</option>
                <option value="skip">Nicht importieren</option>
              </select>
            </label>
          ))}
        </div>
        {!nameMapped && (
          <p role="alert" className="mt-4 flex items-center gap-2 text-sm text-red-700">
            <WarningCircle size={16} aria-hidden /> Bitte eine Spalte als „Firma“ zuordnen.
          </p>
        )}
        {duplicateTargets.length > 0 && (
          <p className="mt-4 text-sm text-amber-800">
            Mehrfach zugeordnet: {duplicateTargets.join(", ")}. Die Werte werden mit Leerzeichen zusammengefügt (z.B. Vorname + Nachname).
          </p>
        )}
      </section>

      <section className={`${card} overflow-hidden`} aria-labelledby="vorschau">
        <h2 id="vorschau" className="px-5 pt-5 text-sm font-semibold">2. Vorschau (erste {preview.length} Zeilen)</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-y border-line text-xs text-muted">
              <tr>
                {shownFields.map((f) => (
                  <th key={f.id} scope="col" className="px-5 py-2.5 font-medium">{f.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {preview.map((row, r) => {
                const { lead } = toRecord(row);
                return (
                  <tr key={r}>
                    {shownFields.map((f) => (
                      <td key={f.id} className="max-w-56 truncate px-5 py-2.5">
                        {lead[f.id] ?? <span className="text-muted">–</span>}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className={`${card} p-5`} aria-labelledby="import">
        <h2 id="import" className="text-sm font-semibold">3. Importieren</h2>
        <p className="mt-1 mb-4 text-sm text-muted">
          Duplikate werden übersprungen: gleiche Website-Domain, oder ohne Website gleicher Firmenname am gleichen Ort.
        </p>

        {progress && (
          <div className="mb-4 space-y-2">
            <div className="h-2 overflow-hidden rounded-full bg-bg" role="progressbar" aria-valuemin={0} aria-valuemax={parsed.rows.length} aria-valuenow={progress.done}>
              <div className="h-full bg-brand transition-all" style={{ width: `${(progress.done / parsed.rows.length) * 100}%` }} />
            </div>
            <p className="text-sm tabular-nums">
              {progress.done.toLocaleString("de-CH")} / {parsed.rows.length.toLocaleString("de-CH")} verarbeitet ·{" "}
              <span className="text-emerald-700">{progress.inserted} neu</span> · {progress.skipped} Duplikate
              {progress.invalid > 0 && <> · <span className="text-amber-800">{progress.invalid} ohne Firmenname</span></>}
            </p>
            {progress.error && <p role="alert" className="text-sm text-red-700">{progress.error}</p>}
            {progress.finished && !progress.error && (
              <p className="flex items-center gap-2 text-sm font-medium text-emerald-700">
                <CheckCircle size={18} aria-hidden /> Import abgeschlossen.
              </p>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {progress?.finished ? (
            <Link href="/leads" className={buttonPrimary}>
              Importierte Leads ansehen
            </Link>
          ) : (
            <button type="button" className={buttonPrimary} disabled={!nameMapped || running} onClick={runImport}>
              <UploadSimple size={16} aria-hidden />
              {running ? "Importiere..." : `${parsed.rows.length.toLocaleString("de-CH")} Zeilen importieren`}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

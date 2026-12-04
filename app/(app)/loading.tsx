/** Sofortige Rückmeldung beim Seitenwechsel, während die Daten geladen werden. */
export default function Loading() {
  return (
    <div className="animate-pulse space-y-6" aria-busy="true" aria-label="Wird geladen">
      <div className="h-8 w-48 rounded-lg bg-line/70" />
      <div className="h-4 w-80 rounded bg-line/60" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded-2xl border border-line bg-surface" />
        ))}
      </div>
      <div className="h-80 rounded-2xl border border-line bg-surface" />
    </div>
  );
}

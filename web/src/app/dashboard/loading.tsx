// Sofort sichtbar beim Wechsel zwischen den Dashboard-Reitern, bis die Daten da sind.
export default function DashboardLoading() {
  return (
    <div className="animate-pulse" aria-busy="true" aria-label="Wird geladen">
      <div className="mb-8 h-9 w-64 rounded-md bg-silver-soft" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.75fr)]">
        <div className="divide-y divide-line rounded-lg border border-line bg-surface-raised">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex items-center gap-4 px-5 py-4">
              <div className="h-10 w-10 rounded-lg bg-silver-soft" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-2/3 rounded bg-silver-soft" />
                <div className="h-3 w-1/3 rounded bg-silver-soft" />
              </div>
            </div>
          ))}
        </div>
        <div className="space-y-6">
          <div className="h-40 rounded-lg border border-line bg-surface-raised" />
          <div className="h-32 rounded-lg border border-line bg-surface-raised" />
        </div>
      </div>
    </div>
  );
}

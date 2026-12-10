/** Shown at once while an admin screen loads its data (taps on a slow connection). */
export default function AdminLoading() {
  return (
    <div aria-busy="true" aria-label="טוען…" className="animate-pulse">
      <div className="mb-5 h-9 w-40 rounded-lg bg-linen" />
      <div className="space-y-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-2xl border border-espresso/8 bg-white p-4">
            <div className="h-4 w-2/3 rounded bg-linen" />
            <div className="mt-2.5 h-3.5 w-1/3 rounded bg-cream" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ViewLoading() {
  return (
    <div className="space-y-4 p-1" role="status" aria-live="polite">
      <span className="sr-only">Memuat halaman…</span>
      <div className="h-8 w-48 rounded-lg bg-slate-200/70 animate-pulse" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-20 rounded-xl bg-slate-200/60 animate-pulse" />
        ))}
      </div>
      <div className="h-64 rounded-2xl bg-slate-200/50 animate-pulse" />
    </div>
  );
}

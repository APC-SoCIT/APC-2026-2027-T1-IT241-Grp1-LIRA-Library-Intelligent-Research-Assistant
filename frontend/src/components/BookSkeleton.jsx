export default function BookSkeleton({ count = 8, label = 'Loading books…', catalog = false }) {
  return (
    <div role="status" aria-live="polite" aria-label={label} className="mt-6">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className={catalog ? 'grid gap-5 lg:grid-cols-[250px_minmax(0,1fr)]' : ''}>
        {catalog && <div className="hidden rounded-2xl border border-slate-200 bg-white p-5 lg:block">
          {Array.from({ length: 10 }, (_, i) => <div key={i} className="mb-5 h-5 rounded bg-slate-100 motion-safe:animate-pulse" />)}
        </div>}
        <div className={catalog ? 'space-y-3' : 'grid grid-cols-2 gap-6 md:grid-cols-3 lg:grid-cols-5'}>
          {Array.from({ length: count }, (_, i) => <div key={i} className={`rounded-xl border border-slate-200 bg-white p-4 ${catalog ? 'flex gap-4' : ''}`}>
            <div className={`rounded bg-slate-200 motion-safe:animate-pulse ${catalog ? 'h-36 w-24 shrink-0' : 'aspect-[3/4] w-full'}`} />
            <div className="min-w-0 flex-1 space-y-3 py-3">
              <div className="h-4 w-4/5 rounded bg-slate-200 motion-safe:animate-pulse" />
              <div className="h-3 w-3/5 rounded bg-slate-100 motion-safe:animate-pulse" />
              <div className="h-3 w-2/5 rounded bg-slate-100 motion-safe:animate-pulse" />
            </div>
          </div>)}
        </div>
      </div>
    </div>
  )
}

export default function PageSkeleton({ rows = 4 }) {
  return (
    <div className="space-y-4 animate-pulse" aria-hidden="true">
      <div className="h-20 rounded-2xl bg-slate-200/80" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: Math.min(rows, 4) }).map((_, index) => (
          <div key={index} className="h-28 rounded-2xl bg-slate-100" />
        ))}
      </div>
      <div className="h-64 rounded-2xl bg-slate-100" />
    </div>
  );
}

export function SoftFallback() {
  return (
    <div className="px-1 py-2">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div className="h-full w-1/3 animate-[pulse_1s_ease-in-out_infinite] rounded-full bg-teal-400/70" />
      </div>
    </div>
  );
}

export function Skeleton({ label = "Cargando", lines = 3 }: { label?: string; lines?: number }) {
  return <div role="status" aria-label={label} aria-busy="true" className="space-y-3 py-3"><span className="sr-only">{label}</span>{Array.from({ length: lines }, (_, index) => <div key={index} className={`h-4 animate-pulse rounded bg-gray-200 motion-reduce:animate-none ${index === lines - 1 ? "w-2/3" : "w-full"}`} />)}</div>;
}

export default function GridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 xl:grid-cols-4" aria-busy="true" aria-label="Loading products">
      {Array.from({ length: count }, (_, i) => (
        <div key={i}><div className="skeleton aspect-[4/5] rounded-md" /><div className="skeleton mt-3 h-4 w-2/3 rounded" /><div className="skeleton mt-2 h-3.5 w-full rounded" /><div className="skeleton mt-2 h-4 w-1/2 rounded" /></div>
      ))}
    </div>
  );
}

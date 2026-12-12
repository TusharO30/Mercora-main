import GridSkeleton from '@/components/product/GridSkeleton';
export default function Loading() {
  return (
    <div className="container py-8">
      <div className="skeleton h-4 w-40 rounded" /><div className="skeleton mt-4 h-8 w-64 rounded" />
      <div className="mt-8 flex gap-8">
        <div className="hidden w-64 shrink-0 space-y-4 lg:block">{Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton h-5 w-full rounded" />)}</div>
        <div className="flex-1"><GridSkeleton /></div>
      </div>
    </div>
  );
}

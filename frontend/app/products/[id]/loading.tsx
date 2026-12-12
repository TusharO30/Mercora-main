export default function Loading() {
  return (
    <div className="container py-8">
      <div className="skeleton h-4 w-64 rounded" />
      <div className="mt-6 grid gap-10 lg:grid-cols-[1.1fr_1fr]">
        <div className="skeleton aspect-[4/5] rounded-lg" />
        <div className="space-y-4"><div className="skeleton h-8 w-1/2 rounded" /><div className="skeleton h-6 w-3/4 rounded" /><div className="skeleton h-10 w-1/3 rounded" /><div className="skeleton h-14 w-full rounded" /></div>
      </div>
    </div>
  );
}

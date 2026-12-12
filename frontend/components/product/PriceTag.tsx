import { discountPercent, formatMoney } from '@/lib/format';

const SIZES = { md: { price: 'text-[15px]', sub: 'text-[13px]' }, lg: { price: 'text-3xl', sub: 'text-lg' } } as const;

export default function PriceTag({ price, mrp, size = 'md', className = '' }: { price: number; mrp?: number | null; size?: keyof typeof SIZES; className?: string }) {
  const off = discountPercent(price, mrp);
  const s = SIZES[size];
  return (
    <p className={`flex flex-wrap items-baseline gap-x-2 ${className}`}>
      <span className={`tnum font-extrabold text-ink ${s.price}`}><span className="sr-only">Price: </span>{formatMoney(price)}</span>
      {off > 0 && mrp && (
        <>
          <span className={`tnum font-normal text-ink-3 line-through ${s.sub}`}><span className="sr-only">MRP: </span>{formatMoney(mrp)}</span>
          <span className={`font-bold text-flash ${s.sub}`}>({off}% OFF)</span>
        </>
      )}
    </p>
  );
}

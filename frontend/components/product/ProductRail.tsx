import type { Product, StockMap } from '@/lib/types';
import ProductCard from './ProductCard';

/** Horizontally scrolling row (snap on touch, native scroll on desktop). `relative` makes it the containing block so clipped children can't widen the page. */
export default function ProductRail({ products, stocks }: { products: Product[]; stocks: StockMap }) {
  return (
    <div className="no-scrollbar relative -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
      {products.map((p) => (
        <div key={p.id} className="w-[46%] shrink-0 snap-start sm:w-[30%] lg:w-[22.5%] xl:w-[18.5%]">
          <ProductCard product={p} stock={stocks[p.id]} sizes="(min-width:1024px) 22vw, (min-width:640px) 30vw, 46vw" />
        </div>
      ))}
    </div>
  );
}

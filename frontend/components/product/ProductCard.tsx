import Link from 'next/link';
import { eyebrow, stockState } from '@/lib/product';
import type { Product } from '@/lib/types';
import PriceTag from './PriceTag';
import ProductImage from './ProductImage';
import QuickAdd from './QuickAdd';
import WishlistButton from './WishlistButton';

export const CARD_IMAGE_SIZES = '(min-width:1280px) 22vw, (min-width:1024px) 25vw, (min-width:640px) 33vw, 50vw';

export default function ProductCard({ product, stock, priority = false, sizes = CARD_IMAGE_SIZES }: { product: Product; stock?: number; priority?: boolean; sizes?: string }) {
  const state = stockState(stock);
  const label = eyebrow(product);
  const href = `/products/${product.id}`;
  return (
    <article className="group">
      <div className="relative aspect-[4/5] overflow-hidden rounded-md bg-surface">
        <Link href={href} tabIndex={-1} aria-hidden className="absolute inset-0">
          <ProductImage sku={product.sku} alt="" sizes={sizes} priority={priority} className={`transition duration-500 group-hover:scale-105 ${state === 'out' ? 'opacity-60 grayscale' : ''}`} />
        </Link>
        {state === 'out' && <span className="pointer-events-none absolute left-2 top-2 rounded bg-ink px-2 py-1 text-[11px] font-bold uppercase tracking-wide text-white">Sold out</span>}
        {state === 'low' && (
          <span className="pointer-events-none absolute bottom-2 left-2 flex items-center gap-1.5 rounded bg-white/95 px-2 py-1 text-[11px] font-bold text-flash shadow-sm group-hover:opacity-0">
            <span className="h-1.5 w-1.5 animate-pulse-ring rounded-full bg-flash-bright" aria-hidden />Only {stock} left
          </span>
        )}
        <WishlistButton className="absolute right-2 top-2 md:opacity-0 md:transition md:group-hover:opacity-100 md:focus-visible:opacity-100"
          item={{ id: product.id, sku: product.sku, name: product.name, brand: product.brand, category: product.category, price: product.price, mrp: product.mrp }} />
        {state !== 'out' && <div className="absolute inset-x-2 bottom-2 hidden opacity-0 transition duration-200 group-hover:opacity-100 group-focus-within:opacity-100 md:block"><QuickAdd product={product} /></div>}
      </div>
      <Link href={href} className="mt-3 block rounded px-0.5">
        {label && <p className="truncate text-[15px] font-bold text-ink">{label}</p>}
        <h3 className="truncate text-sm font-normal tracking-normal text-ink-3">{product.name}</h3>
        <PriceTag price={product.price} mrp={product.mrp} className="mt-1" />
      </Link>
    </article>
  );
}

import { Clock, PackageCheck, ServerCrash, ShieldCheck } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getProduct, getProductsPage, getStocks } from '@/lib/api';
import { DEFAULT_SORT } from '@/lib/query';
import { SITE } from '@/lib/site';
import { eyebrow } from '@/lib/product';
import ImageGallery from '@/components/product/ImageGallery';
import PriceTag from '@/components/product/PriceTag';
import ProductRail from '@/components/product/ProductRail';
import PurchasePanel from '@/components/product/PurchasePanel';
import Breadcrumbs from '@/components/ui/Breadcrumbs';
import EmptyState from '@/components/ui/EmptyState';

type Props = { params: { id: string } };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { data: p } = await getProduct(params.id);
  if (!p) return { title: 'Product not found' };
  const title = [p.brand, p.name].filter(Boolean).join(' ');
  const description = (p.description || `Buy ${p.name} on ${SITE.name}.`).slice(0, 160);
  return { title, description, alternates: { canonical: `/products/${p.id}` }, openGraph: { title, description, images: [{ url: `/images/products/${p.sku}.jpg`, width: 1024, height: 1024 }] } };
}

export default async function ProductDetailPage({ params }: Props) {
  const { data: product, error } = await getProduct(params.id);
  if (error) return <EmptyState icon={ServerCrash} title="We couldn't load this product" body="Please try again in a moment." action={{ href: `/products/${params.id}`, label: 'Try again' }} />;
  if (!product) notFound();

  const [stocks, related] = await Promise.all([
    getStocks([product.id]),
    product.category ? getProductsPage({ categories: [product.category], brands: [], sort: DEFAULT_SORT, page: 1, size: 9 }) : Promise.resolve({ data: null, error: false }),
  ]);
  const initialStock = stocks[product.id];
  const relatedProducts = (related.data?.content ?? []).filter((p) => p.id !== product.id).slice(0, 8);
  const relatedStocks = relatedProducts.length ? await getStocks(relatedProducts.map((p) => p.id)) : {};
  const label = eyebrow(product);

  // Structured data for rich results. `<` is escaped so a description can never close the script tag.
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org', '@type': 'Product', name: product.name, sku: product.sku, description: product.description ?? undefined,
    image: `${SITE.url}/images/products/${product.sku}.jpg`, brand: product.brand ? { '@type': 'Brand', name: product.brand } : undefined, category: product.category ?? undefined,
    offers: { '@type': 'Offer', price: product.price, priceCurrency: SITE.currency, url: `${SITE.url}/products/${product.id}`,
      availability: initialStock === undefined ? undefined : initialStock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock' },
  }).replace(/</g, '\\u003c');

  return (
    <div className="container py-5 md:py-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Products', href: '/products' }, ...(product.category ? [{ label: product.category, href: `/products?category=${encodeURIComponent(product.category)}` }] : []), { label: product.name }]} />
      <div className="mt-5 grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-12">
        <ImageGallery sku={product.sku} alt={product.name} />
        <div>
          <h1 className="text-ink">
            {label && <span className="block text-2xl font-extrabold md:text-[28px]">{label}</span>}
            <span className="mt-1 block text-lg font-normal tracking-normal text-ink-3 md:text-xl">{product.name}</span>
          </h1>
          <hr className="my-5 border-line" />
          <PriceTag price={product.price} mrp={product.mrp} size="lg" />
          <p className="mt-1 text-[13px] text-ink-3">The price is confirmed again, server-side, when your stock is held at checkout.</p>
          <div className="mt-6"><PurchasePanel product={product} initialStock={initialStock} /></div>
          <ul className="mt-8 space-y-3 rounded-lg bg-surface-2 p-4 text-sm">
            <li className="flex gap-3"><Clock className="mt-0.5 h-[18px] w-[18px] shrink-0 text-brand" aria-hidden /><span><b className="text-ink">5-minute hold.</b> Start checkout and these items are reserved for you.</span></li>
            <li className="flex gap-3"><PackageCheck className="mt-0.5 h-[18px] w-[18px] shrink-0 text-brand" aria-hidden /><span><b className="text-ink">Live stock.</b> The count above updates in real time as others shop.</span></li>
            <li className="flex gap-3"><ShieldCheck className="mt-0.5 h-[18px] w-[18px] shrink-0 text-brand" aria-hidden /><span><b className="text-ink">Verified checkout.</b> Prices are confirmed server-side when you order.</span></li>
          </ul>
          <section aria-labelledby="details" className="mt-8">
            <h2 id="details" className="text-base">Product details</h2>
            <p className="mt-3 whitespace-pre-line text-[15px] leading-7 text-ink-2">{product.description || 'No description provided.'}</p>
            <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
              {product.brand && (<><dt className="text-ink-3">Brand</dt><dd className="font-semibold text-ink">{product.brand}</dd></>)}
              {product.category && (<><dt className="text-ink-3">Category</dt><dd className="font-semibold text-ink">{product.category}</dd></>)}
              <dt className="text-ink-3">SKU</dt><dd className="font-mono text-[13px] font-semibold text-ink">{product.sku}</dd>
            </dl>
          </section>
        </div>
      </div>
      {relatedProducts.length > 0 && (
        <section aria-labelledby="related" className="mt-16">
          <h2 id="related" className="mb-6 text-xl md:text-2xl">More in {product.category}</h2>
          <ProductRail products={relatedProducts} stocks={relatedStocks} />
        </section>
      )}
    </div>
  );
}

'use client';
import { ImageOff } from 'lucide-react';
import Image from 'next/image';
import { useState } from 'react';
import { blurFor, productImage } from '@/lib/product';

/** next/image (AVIF/WebP, responsive srcset, blur-up) with a graceful fallback if the file 404s. */
export default function ProductImage({ sku, alt, sizes, priority = false, className = '' }: { sku: string; alt: string; sizes: string; priority?: boolean; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <div className="absolute inset-0 grid place-items-center bg-surface text-ink-4" role="img" aria-label={alt}><ImageOff className="h-8 w-8" aria-hidden /></div>;
  return <Image src={productImage({ sku })} alt={alt} fill sizes={sizes} priority={priority} placeholder="blur" blurDataURL={blurFor(sku)} className={`object-cover ${className}`} onError={() => setFailed(true)} />;
}

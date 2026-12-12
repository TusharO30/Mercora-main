'use client';
import Image from 'next/image';
import { useState } from 'react';
import { blurFor, productImage } from '@/lib/product';

/** Main image with hover-zoom on pointer devices; a thumbnail rail appears automatically if a product ever has several images. */
export default function ImageGallery({ sku, alt, images }: { sku: string; alt: string; images?: string[] }) {
  const sources = images && images.length > 0 ? images : [productImage({ sku })];
  const [active, setActive] = useState(0);
  const [origin, setOrigin] = useState('50% 50%');
  const [zoom, setZoom] = useState(false);
  return (
    <div className="flex flex-col-reverse gap-3 lg:flex-row">
      {sources.length > 1 && (
        <ul className="flex gap-2 lg:w-20 lg:flex-col" aria-label="Product images">
          {sources.map((src, i) => (
            <li key={src}><button onClick={() => setActive(i)} aria-label={`Show image ${i + 1}`} aria-current={i === active} className={`relative block aspect-square w-16 overflow-hidden rounded border-2 lg:w-full ${i === active ? 'border-ink' : 'border-transparent'}`}><Image src={src} alt="" fill sizes="80px" className="object-cover" /></button></li>
          ))}
        </ul>
      )}
      <div className="relative aspect-[4/5] w-full cursor-zoom-in overflow-hidden rounded-lg bg-surface lg:max-h-[78vh]"
        onMouseEnter={() => setZoom(true)} onMouseLeave={() => setZoom(false)}
        onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setOrigin(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`); }}>
        <Image src={sources[active]} alt={alt} fill priority sizes="(min-width:1024px) 50vw, 100vw" placeholder="blur" blurDataURL={blurFor(sku)}
          style={{ transformOrigin: origin }} className={`object-cover transition-transform duration-200 ${zoom ? 'lg:scale-[1.8]' : ''}`} />
      </div>
    </div>
  );
}

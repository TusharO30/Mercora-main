'use client';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { HeroSlide } from '@/lib/content';
import { blurFor, productImage } from '@/lib/product';

const INTERVAL_MS = 6000;

export default function HeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(true); // assume reduced until known: no surprise motion
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const go = useCallback((i: number) => setIndex((i + slides.length) % slides.length), [slides.length]);
  useEffect(() => {
    if (paused || reduced || slides.length < 2) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % slides.length), INTERVAL_MS);
    return () => clearInterval(t);
  }, [paused, reduced, slides.length]);
  const arrow = 'absolute top-1/2 z-20 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-ink shadow-card transition hover:bg-white md:grid md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100';
  return (
    <section aria-roledescription="carousel" aria-label="Featured collections" className="group relative overflow-hidden"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div className="relative h-[460px] sm:h-[420px] md:h-[500px]">
        {slides.map((s, i) => {
          const active = i === index;
          return (
            <div key={s.id} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${slides.length}`} aria-hidden={!active}
              style={{ background: `linear-gradient(115deg, ${s.from}, ${s.to})` }}
              className={`absolute inset-0 transition-opacity duration-700 ${active ? 'z-10 opacity-100' : 'pointer-events-none opacity-0'}`}>
              <div className="container grid h-full grid-rows-[auto_1fr] items-center gap-2 pb-9 pt-8 md:grid-cols-2 md:grid-rows-1 md:pb-0 md:pt-0">
                <div className="max-w-lg">
                  <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-brand-dark">{s.eyebrow}</p>
                  <h2 className="mt-3 text-4xl leading-[1.05] md:text-6xl">{s.title}</h2>
                  <p className="mt-4 max-w-md text-[15px] text-ink-2 md:text-base">{s.body}</p>
                  <Link href={s.cta.href} tabIndex={active ? 0 : -1} className="btn-dark mt-6 !px-7 !py-3.5">{s.cta.label}</Link>
                </div>
                <div className="relative h-full min-h-[200px]">
                  {/* Studio backgrounds melt into the tinted gradient (multiply); the mask fades the photo's faint blue-white edge. */}
                  <Image src={productImage({ sku: s.sku })} alt="" fill priority={i === 0} sizes="(min-width:768px) 50vw, 90vw" placeholder="blur" blurDataURL={blurFor(s.sku)}
                    className="object-contain mix-blend-multiply hero-fade" />
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {slides.length > 1 && (
        <>
          <button onClick={() => go(index - 1)} aria-label="Previous slide" className={`${arrow} left-3`}><ChevronLeft className="h-5 w-5" /></button>
          <button onClick={() => go(index + 1)} aria-label="Next slide" className={`${arrow} right-3`}><ChevronRight className="h-5 w-5" /></button>
          <div className="absolute inset-x-0 bottom-4 z-20 flex justify-center gap-2">
            {slides.map((s, i) => <button key={s.id} onClick={() => go(i)} aria-label={`Go to slide ${i + 1}`} aria-current={i === index} className={`h-2 rounded-full transition-all ${i === index ? 'w-7 bg-ink' : 'w-2 bg-ink/30 hover:bg-ink/50'}`} />)}
          </div>
        </>
      )}
    </section>
  );
}

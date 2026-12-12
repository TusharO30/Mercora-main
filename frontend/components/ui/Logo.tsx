import Link from 'next/link';
import { Zap } from 'lucide-react';
import { SITE } from '@/lib/site';

export default function Logo({ className = '' }: { className?: string }) {
  return (
    <Link href="/" aria-label={`${SITE.name} home`} className={`inline-flex items-center gap-2 ${className}`}>
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand text-white shadow-sm"><Zap className="h-[18px] w-[18px]" fill="currentColor" strokeWidth={0} aria-hidden /></span>
      <span className="text-[22px] font-extrabold uppercase leading-none tracking-tight text-ink">{SITE.name}</span>
    </Link>
  );
}

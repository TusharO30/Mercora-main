'use client';
import { Search, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export default function SearchBar({ className = '' }: { className?: string }) {
  const router = useRouter();
  const [value, setValue] = useState('');
  const submit = (e: React.FormEvent) => { e.preventDefault(); const q = value.trim(); router.push(q ? `/products?q=${encodeURIComponent(q)}` : '/products'); };
  return (
    <form role="search" onSubmit={submit} className={`relative ${className}`}>
      <label htmlFor="site-search" className="sr-only">Search products, brands and categories</label>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-ink-3" aria-hidden />
      <input id="site-search" type="search" value={value} onChange={(e) => setValue(e.target.value)} maxLength={80} placeholder="Search for products" autoComplete="off" enterKeyHint="search"
        className="h-11 w-full rounded-md border border-transparent bg-surface pl-11 pr-10 text-sm text-ink placeholder:text-ink-3 transition focus:border-line focus:bg-white focus:outline-none focus:ring-0 [&::-webkit-search-cancel-button]:hidden" />
      {value && <button type="button" onClick={() => setValue('')} aria-label="Clear search" className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-ink-3 hover:text-ink"><X className="h-4 w-4" /></button>}
    </form>
  );
}

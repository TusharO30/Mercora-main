'use client';
import { ServerCrash } from 'lucide-react';
import { useEffect } from 'react';
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-20 text-center">
      <span className="grid h-20 w-20 place-items-center rounded-full bg-danger-soft text-danger"><ServerCrash className="h-9 w-9" aria-hidden /></span>
      <h1 className="mt-5 text-xl">Something went wrong</h1>
      <p className="mt-2 text-sm text-ink-3">An unexpected error occurred. Your bag and session are safe.</p>
      {error.digest && <p className="mt-2 font-mono text-xs text-ink-4">ref: {error.digest}</p>}
      <button onClick={reset} className="btn-primary mt-6">Try again</button>
    </div>
  );
}

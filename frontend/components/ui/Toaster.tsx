'use client';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useToastStore } from '@/stores/toastStore';

const ICONS = { success: CheckCircle2, error: AlertCircle, info: Info } as const;
const COLOR = { success: 'text-emerald-400', error: 'text-rose-400', info: 'text-white' } as const;

export default function Toaster() {
  const { toasts, dismiss } = useToastStore();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[70] flex flex-col items-center gap-2 px-4 md:bottom-6 md:items-end md:px-6" aria-live="polite" role="status">
      {toasts.map((t) => {
        const Icon = ICONS[t.tone];
        return (
          <div key={t.id} className="pointer-events-auto flex w-full max-w-sm animate-fade-up items-start gap-3 rounded-lg bg-ink px-4 py-3 text-white shadow-pop">
            <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${COLOR[t.tone]}`} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">{t.title}</p>
              {t.description && <p className="mt-0.5 text-[13px] text-white/80">{t.description}</p>}
            </div>
            <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="rounded p-0.5 text-white/70 hover:text-white"><X className="h-4 w-4" /></button>
          </div>
        );
      })}
    </div>
  );
}

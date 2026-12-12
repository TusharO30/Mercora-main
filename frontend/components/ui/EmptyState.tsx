import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';

export default function EmptyState({ icon: Icon, title, body, action, level = 1 }: {
  icon: LucideIcon; title: string; body?: string; action?: { href: string; label: string };
  /** 1 when the empty state IS the page, 3 when nested inside a card. */
  level?: 1 | 2 | 3;
}) {
  const Heading = `h${level}` as const;
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-16 text-center">
      <span className="grid h-20 w-20 place-items-center rounded-full bg-surface text-ink-3"><Icon className="h-9 w-9" aria-hidden /></span>
      <Heading className="mt-5 text-xl">{title}</Heading>
      {body && <p className="mt-2 text-sm text-ink-3">{body}</p>}
      {action && <Link href={action.href} className="btn-primary mt-6">{action.label}</Link>}
    </div>
  );
}

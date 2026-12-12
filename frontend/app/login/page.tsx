'use client';

import { useForm } from 'react-hook-form';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { Lock, Mail, ArrowRight, ShieldCheck } from 'lucide-react';
import http, { ApiError } from '@/lib/http';
import { useAuthStore } from '@/stores/authStore';

interface LoginForm {
  email: string;
  password: string;
}

function LoginFormInner() {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<LoginForm>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const login = useAuthStore((s) => s.login);
  const [serverError, setServerError] = useState<string | null>(null);

  const onSubmit = async (data: LoginForm) => {
    setServerError(null);
    try {
      const res = await http.post<{ accessToken: string }>('/api/v1/auth/login', data);
      login(res.accessToken);
      const target = searchParams.get('redirect') || searchParams.get('returnTo') || '/products';
      router.push(target);
    } catch (e: any) {
      setServerError(
        e instanceof ApiError
          ? e.message
          : 'Invalid email or password. Please verify credentials.'
      );
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16 sm:px-6">
      <div className="rounded-2xl border border-line bg-surface/80 p-8 shadow-sm">
        <div className="text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-brand/10 text-brand">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-ink">
            Sign In to Mercora
          </h1>
          <p className="mt-1 text-sm text-ink-3">
            Access your orders, high-concurrency stock holds, and dashboards
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-ink-2">
              Email Address
            </label>
            <div className="relative mt-1">
              <span className="pointer-events-none absolute inset-y-0 left-0 grid w-10 place-items-center text-ink-3">
                <Mail className="h-4 w-4" />
              </span>
              <input
                type="email"
                {...register('email', { required: 'Email is required' })}
                placeholder="buyer@example.com"
                className="w-full rounded-lg border border-line bg-surface pl-10 pr-3 py-2.5 text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand transition"
              />
            </div>
            {errors.email && (
              <p className="mt-1 text-xs text-danger">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-ink-2">
              Password
            </label>
            <div className="relative mt-1">
              <span className="pointer-events-none absolute inset-y-0 left-0 grid w-10 place-items-center text-ink-3">
                <Lock className="h-4 w-4" />
              </span>
              <input
                type="password"
                {...register('password', { required: 'Password is required' })}
                placeholder="••••••••"
                className="w-full rounded-lg border border-line bg-surface pl-10 pr-3 py-2.5 text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand transition"
              />
            </div>
            {errors.password && (
              <p className="mt-1 text-xs text-danger">{errors.password.message}</p>
            )}
          </div>

          {serverError && (
            <div className="rounded-lg bg-danger/10 p-3 text-xs font-semibold text-danger">
              {serverError}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-6 py-3 text-sm font-bold text-white shadow transition hover:bg-brand-hover disabled:opacity-60"
          >
            {isSubmitting ? (
              'Authenticating…'
            ) : (
              <>
                <span>Sign In</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-6 border-t border-line pt-6 text-center text-xs text-ink-3">
          Don&apos;t have an account?{' '}
          <Link
            href="/register"
            className="font-bold text-brand hover:underline transition"
          >
            Create an account
          </Link>
        </div>

        <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-ink-3">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
          <span>Secured with session cookie synchronization</span>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="px-6 py-24 text-center text-ink-3">Loading sign in…</div>}>
      <LoginFormInner />
    </Suspense>
  );
}

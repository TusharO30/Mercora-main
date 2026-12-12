'use client';

import { useForm } from 'react-hook-form';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import Link from 'next/link';
import { User, Mail, Lock, Building2, ArrowRight, ShieldCheck } from 'lucide-react';
import http, { ApiError } from '@/lib/http';
import { useAuthStore } from '@/stores/authStore';

interface RegisterForm {
  fullName: string;
  email: string;
  password: string;
  role: 'CUSTOMER' | 'RETAILER' | 'BULK_BUYER';
}

export default function RegisterPage() {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<RegisterForm>({
    defaultValues: { role: 'CUSTOMER' },
  });
  const router = useRouter();
  const login = useAuthStore((s) => s.login);
  const [serverError, setServerError] = useState<string | null>(null);

  const onSubmit = async (data: RegisterForm) => {
    setServerError(null);
    try {
      const res = await http.post<{ accessToken: string }>('/api/v1/auth/register', data);
      login(res.accessToken);
      router.push('/products');
    } catch (e: any) {
      setServerError(
        e instanceof ApiError
          ? e.message
          : 'Could not create your account. Please check inputs and try again.'
      );
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16 sm:px-6">
      <div className="rounded-2xl border border-line bg-surface/80 p-8 shadow-sm">
        <div className="text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-brand/10 text-brand">
            <Building2 className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-ink">
            Create an Account
          </h1>
          <p className="mt-1 text-sm text-ink-3">
            Join the ultra-scalable flash-sale marketplace
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-ink-2">
              Full Name
            </label>
            <div className="relative mt-1">
              <span className="pointer-events-none absolute inset-y-0 left-0 grid w-10 place-items-center text-ink-3">
                <User className="h-4 w-4" />
              </span>
              <input
                {...register('fullName', { required: 'Name is required' })}
                placeholder="Jane Doe"
                className="w-full rounded-lg border border-line bg-surface pl-10 pr-3 py-2.5 text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand transition"
              />
            </div>
            {errors.fullName && (
              <p className="mt-1 text-xs text-danger">{errors.fullName.message}</p>
            )}
          </div>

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
                placeholder="jane@example.com"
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
                {...register('password', {
                  required: 'Password is required',
                  minLength: { value: 8, message: 'Password must be at least 8 characters' },
                })}
                placeholder="At least 8 characters"
                className="w-full rounded-lg border border-line bg-surface pl-10 pr-3 py-2.5 text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand transition"
              />
            </div>
            {errors.password && (
              <p className="mt-1 text-xs text-danger">{errors.password.message}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-ink-2">
              Account Role
            </label>
            <div className="relative mt-1">
              <select
                {...register('role')}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm text-ink focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand transition"
              >
                <option value="CUSTOMER">Shopper / Customer</option>
                <option value="RETAILER">Retailer Merchant</option>
                <option value="BULK_BUYER">Bulk B2B Buyer</option>
              </select>
            </div>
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
              'Creating Account…'
            ) : (
              <>
                <span>Create Account</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-6 border-t border-line pt-6 text-center text-xs text-ink-3">
          Already have an account?{' '}
          <Link
            href="/login"
            className="font-bold text-brand hover:underline transition"
          >
            Sign in
          </Link>
        </div>

        <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-ink-3">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
          <span>Role-based access permissions enforced</span>
        </div>
      </div>
    </div>
  );
}

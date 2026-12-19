'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Sprout, Lock, Mail, ArrowRight, Loader2, ShieldCheck, Tractor, IndianRupee } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const { user, loading, login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && user) {
      if (user.role === 'owner' || user.role === 'manager') router.replace('/dashboard');
      else if (user.role === 'staff') router.replace('/farmers');
      else router.replace('/bookings');
    }
  }, [user, loading, router]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const u = await login(email.trim(), password);
      if (u.role === 'owner' || u.role === 'manager') router.replace('/dashboard');
      else if (u.role === 'staff') router.replace('/farmers');
      else router.replace('/bookings');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to sign in. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-[#0c1116] text-white">
      {/* Left branding panel */}
      <div className="hidden lg:flex flex-col justify-between p-12 bg-[#151b22] border-r border-white/[0.06] text-white relative overflow-hidden">
        <div className="absolute -right-24 -top-24 w-96 h-96 rounded-full bg-[#a3e635]/10 blur-3xl pointer-events-none" />
        <div className="absolute -left-24 -bottom-24 w-96 h-96 rounded-full bg-[#a3e635]/5 blur-3xl pointer-events-none" />

        <div className="relative flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#a3e635] flex items-center justify-center shadow-lg">
            <Sprout className="w-6 h-6 text-[#0c1116]" />
          </div>
          <div>
            <p className="text-xl font-bold tracking-tight">dharti agri</p>
            <p className="text-xs text-slate-400">Equipment Rental &amp; Khata Platform</p>
          </div>
        </div>

        <div className="relative max-w-md space-y-6">
          <h1 className="text-4xl font-semibold leading-tight tracking-tight">
            Modern fleet &amp; khata management for farm rentals.
          </h1>
          <p className="text-slate-400 text-sm leading-relaxed">
            Manage farmer bookings, conflict-free equipment &amp; operator schedules, field work
            verification, fuel logs, maintenance alerts, invoices, and credit collections in one
            unified platform.
          </p>

          <div className="grid grid-cols-1 gap-3 pt-2">
            {[
              { icon: Tractor, title: 'Zero Double-Bookings', desc: 'PostgreSQL exclusion constraints protect every machine and operator slot.' },
              { icon: ShieldCheck, title: 'Agreed Rate Locking', desc: 'Confirmed booking rates stay locked even when catalog prices change.' },
              { icon: IndianRupee, title: 'Precision Billing', desc: 'Accurate rupee invoices derived directly from verified meter & acre logs.' },
            ].map((item) => (
              <div key={item.title} className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#1d252e] border border-white/[0.06]">
                <item.icon className="w-5 h-5 text-[#a3e635] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold">{item.title}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="relative text-xs text-slate-500">
          Indore Region · Secured with JWT &amp; Neon PostgreSQL
        </p>
      </div>

      {/* Right login form */}
      <div className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          <div className="flex lg:hidden items-center gap-2.5 mb-8">
            <div className="w-10 h-10 rounded-xl bg-[#a3e635] flex items-center justify-center">
              <Sprout className="w-5 h-5 text-[#0c1116]" />
            </div>
            <div>
              <p className="font-bold text-white">dharti agri</p>
              <p className="text-xs text-slate-400">Dharti Agri Rentals</p>
            </div>
          </div>

          <div className="bg-white text-slate-900 rounded-[32px] shadow-2xl p-8">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Sign in</h2>
              <p className="text-sm text-slate-500 mt-1">
                Enter your Dharti Agri Rentals account credentials.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
              >
                {error}
              </div>
            )}

            <form onSubmit={onSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Username or Mobile
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin"
                    className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-full bg-[#a3e635] hover:bg-[#bef264] px-4 py-3 text-sm font-bold text-[#0c1116] shadow-sm disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Signing in...
                  </>
                ) : (
                  <>
                    Sign in to dashboard
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
            <div className="mt-5 pt-5 border-t border-slate-100 text-center">
              <p className="text-xs text-slate-500 mb-2">Are you a farmer / customer looking to rent equipment?</p>
              <Link
                href="/customer"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#0c1116] text-[#a3e635] hover:bg-[#1d252e] text-xs font-semibold transition-colors"
              >
                Open Customer Portal <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
          <p className="text-center text-xs text-slate-400 mt-5">
            Connected to backend1 · Roles: Admin, Manager, Accountant &amp; Operator
          </p>
        </div>
      </div>
    </div>
  );
}

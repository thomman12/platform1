'use client';

import { useState } from 'react';
import Link from 'next/link';
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';
import type { Database } from '@/types/supabase';
import AuthBrand from '@/app/components/AuthBrand';

export default function ForgotPasswordPage() {
  const supabase = createClientComponentClient<Database>();

  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;

    setBusy(true);

    try {
      await supabase.auth.resetPasswordForEmail(
        email.trim(),
        {
          redirectTo: `${window.location.origin}/reset-password`,
        }
      );
    } catch {
      // Keep the response generic.
    } finally {
      setBusy(false);
      setSent(true);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto">
      <AuthBrand />

      <div className="rounded-2xl border border-white/30 bg-white/70 backdrop-blur shadow-xl shadow-black/5 p-5 md:p-6 space-y-4">

        {sent ? (
          <>
            <h1 className="text-xl font-semibold text-center">
              Check your email
            </h1>

            <p
              className="text-sm text-gray-700 text-center"
              role="status"
            >
              If an account exists with that email address,
              you should receive a password reset link.
              Check your inbox and spam folder.
              If nothing arrives, try again later.
            </p>

            <button
              onClick={() => setSent(false)}
              className="w-full rounded-md border border-gray-300 py-2.5 font-semibold hover:bg-gray-50"
            >
              Use another email or try again
            </button>
          </>
        ) : (
          <form onSubmit={handleReset} className="space-y-4">

            <h1 className="text-xl font-semibold text-center">
              Forgot your password?
            </h1>

            <p className="text-sm text-gray-700 text-center">
              Enter your email address to request a
              password reset link.
            </p>

            <div>
              <label
                htmlFor="recovery-email"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Email
              </label>

              <input
                id="recovery-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full rounded-md border border-gray-300 bg-white/90 px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-md bg-indigo-600 py-2.5 text-white font-semibold shadow-sm hover:bg-indigo-700 transition disabled:opacity-60"
            >
              {busy ? 'Sending…' : 'Send reset link'}
            </button>
          </form>
        )}

        <div className="text-center text-sm">
          <Link
            href="/login"
            className="text-indigo-600 hover:underline"
          >
            Back to Login
          </Link>
        </div>

      </div>
    </div>
  );
}
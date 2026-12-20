'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';
import type { Database } from '@/types/supabase';
import AuthBrand from '@/app/components/AuthBrand';

type Status =
  | 'loading'
  | 'ready'
  | 'verified'
  | 'login'
  | 'error';

export default function VerifiedPage() {
  const [supabase] = useState(() =>
    createClientComponentClient<Database>()
  );

  const [tokenHash, setTokenHash] = useState('');
  const [tokenType, setTokenType] =
    useState<'signup' | 'email'>('email');

  const [status, setStatus] =
    useState<Status>('loading');

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const params =
      new URLSearchParams(window.location.search);

    const token = params.get('token_hash');
    const type = params.get('type');

    if (
      token &&
      (type === 'signup' || type === 'email')
    ) {
      setTokenHash(token);
      setTokenType(type);
      setStatus('ready');
    } else {
      setStatus('login');
    }
  }, []);

  async function confirmEmail() {
    if (!tokenHash || busy) return;

    setBusy(true);
    setMessage('');

    try {
      const { data, error } =
        await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: tokenType,
        });

      if (error) {
        setMessage(
          'This verification link is invalid or has expired. Please request a new email.'
        );
        setStatus('error');
        return;
      }

      // Remove the verification token from the URL.
      window.history.replaceState(
        {},
        '',
        '/verified'
      );

      setTokenHash('');

      if (!data.user || !data.user.email_confirmed_at) {
        setStatus('login');
        return;
      }

      const { data: profile, error: profileError } =
        await supabase
          .from('profiles')
          .select('activated_at')
          .eq('id', data.user.id)
          .maybeSingle<{
            activated_at: string | null;
          }>();

      if (
        profileError ||
        !profile?.activated_at
      ) {
        setMessage(
          'Your email has been confirmed. Please sign in to check your account status.'
        );
        setStatus('login');
        return;
      }

      setStatus('verified');

    } catch {
      setMessage(
        'Something went wrong. Please try again.'
      );
      setStatus('error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="w-full max-w-md mx-auto">
      <AuthBrand />

      <div className="rounded-2xl border border-white/30 bg-white/70 backdrop-blur shadow-xl p-8 text-center">

        {status === 'loading' && (
          <p className="text-gray-600">
            Loading...
          </p>
        )}

        {status === 'ready' && (
          <>
            <h1 className="text-2xl font-bold">
              Activate your account
            </h1>

            <p className="mt-3 text-sm text-gray-600">
              Confirm your email address to join
              the Orbi community.
            </p>

            <button
              onClick={confirmEmail}
              disabled={busy}
              className="mt-6 w-full rounded-lg bg-[#6354E8] px-4 py-3 font-semibold text-white hover:opacity-90 disabled:opacity-60"
            >
              {busy
                ? 'Confirming...'
                : 'Confirm my email'}
            </button>
          </>
        )}

        {status === 'verified' && (
          <>
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-green-100 text-3xl text-green-600">
              ✓
            </div>

            <h1 className="text-2xl font-bold">
              Welcome to Orbi!
            </h1>

            <p className="mt-3 text-sm text-gray-600">
              Your email is verified and your
              account is ready.
            </p>

            <Link
              href="/home"
              className="mt-6 block rounded-lg bg-[#6354E8] px-4 py-3 font-semibold text-white"
            >
              Enter Orbi
            </Link>
          </>
        )}

        {status === 'login' && (
          <>
            <h1 className="text-2xl font-bold">
              Continue to Orbi
            </h1>

            <p className="mt-3 text-sm text-gray-600">
              {message ||
                'Please sign in to continue.'}
            </p>

            <Link
              href="/login"
              className="mt-6 block rounded-lg bg-[#6354E8] px-4 py-3 font-semibold text-white"
            >
              Go to Login
            </Link>
          </>
        )}

        {status === 'error' && (
          <>
            <h1 className="text-2xl font-bold">
              Verification unsuccessful
            </h1>

            <p className="mt-3 text-sm text-red-600">
              {message}
            </p>

            <Link
              href="/signup/check-email"
              className="mt-6 block rounded-lg bg-[#6354E8] px-4 py-3 font-semibold text-white"
            >
              Request another email
            </Link>

            <Link
              href="/login"
              className="mt-4 block text-sm text-indigo-600"
            >
              Go to Login
            </Link>
          </>
        )}

      </div>
    </div>
  );
}
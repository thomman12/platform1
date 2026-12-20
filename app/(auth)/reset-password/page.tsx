'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';
import type { Database } from '@/types/supabase';
import AuthBrand from '@/app/components/AuthBrand';

function ResetPasswordInner() {
  const supabase = createClientComponentClient<Database>();
  const params = useSearchParams();

  const tokenHash = params.get('token_hash');
  const recoveryType = params.get('type');

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [complete, setComplete] = useState(false);
  const [consumed, setConsumed] = useState(false);
  const [signOutWarning, setSignOutWarning] = useState(false);

  const validLink = !!tokenHash && recoveryType === 'recovery';

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();

    if (busy || consumed || !tokenHash || !validLink) return;

    setError('');

    if (password.length < 12) {
      setError('Use at least 12 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);

    let verified = false;

    try {
      // Verify the recovery token only when the user submits.
      const { data, error: verifyError } =
        await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: 'recovery',
        });

      if (verifyError || !data.session || !data.user) {
        setError(
          'This reset link is invalid or expired. Please request a new one.'
        );
        return;
      }

      verified = true;
      setConsumed(true);

      // Confirm that the active session belongs to the
      // account identified by the recovery token.
      const { data: current, error: userError } =
        await supabase.auth.getUser();

      if (
        userError ||
        current.user?.id !== data.user.id
      ) {
        throw new Error('Recovery session could not be verified.');
      }

      const { error: updateError } =
        await supabase.auth.updateUser({
          password,
        });

      if (updateError) {
        throw updateError;
      }

      setPassword('');
      setConfirmPassword('');
      setComplete(true);

      // Revoke refresh sessions after the password change.
      try {
        const { error: logoutError } =
          await supabase.auth.signOut({
            scope: 'global',
          });

        if (logoutError) setSignOutWarning(true);
      } catch {
        setSignOutWarning(true);
      }

    } catch {
      if (verified) {
        try {
          await supabase.auth.signOut({
            scope: 'local',
          });
        } catch {}

        setError(
          'Password update failed. Please request a new reset link.'
        );
      } else {
        setError(
          'Unable to verify your reset link. Please try again.'
        );
      }

    } finally {
      if (verified) {
        window.history.replaceState(
          null,
          '',
          '/reset-password'
        );
      }

      setBusy(false);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto">
      <AuthBrand />

      <div className="rounded-2xl border border-white/30 bg-white/70 backdrop-blur shadow-xl shadow-black/5 p-5 md:p-6 space-y-4">

        {complete ? (
          <>
            <h1 className="text-xl font-semibold text-center">
              Password updated
            </h1>

            <p className="text-sm text-gray-700 text-center">
              Your password has been changed successfully.
              You can now sign in using your new password.
            </p>

            {signOutWarning && (
              <p className="text-sm text-amber-700 text-center">
                We could not confirm that every existing
                session was signed out.
              </p>
            )}

            <Link
              href="/login"
              className="block w-full text-center rounded-md bg-indigo-600 py-2.5 text-white font-semibold hover:bg-indigo-700"
            >
              Go to Login
            </Link>
          </>
        ) : (!validLink || consumed) && !busy ? (
          <>
            <h1 className="text-xl font-semibold text-center">
              Request a new reset link
            </h1>

            <p
              className="text-sm text-gray-700 text-center"
              role="alert"
            >
              {error || 'This recovery link is missing or no longer valid.'}
            </p>

            <Link
              href="/forgot-password"
              className="block w-full text-center rounded-md bg-indigo-600 py-2.5 text-white font-semibold hover:bg-indigo-700"
            >
              Request new link
            </Link>
          </>
        ) : (
          <form onSubmit={handleReset} className="space-y-4">

            <h1 className="text-xl font-semibold text-center">
              Create a new password
            </h1>

            {error && (
              <p className="text-sm text-red-600" role="alert">
                {error}
              </p>
            )}

            <div>
              <label
                htmlFor="new-password"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                New password
              </label>

              <input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={12}
                disabled={busy}
                className="w-full rounded-md border border-gray-300 bg-white/90 px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
              />

              <p className="mt-1 text-xs text-gray-500">
                Use at least 12 characters.
              </p>
            </div>

            <div>
              <label
                htmlFor="confirm-password"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Confirm new password
              </label>

              <input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={12}
                disabled={busy}
                className="w-full rounded-md border border-gray-300 bg-white/90 px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-md bg-indigo-600 py-2.5 text-white font-semibold shadow-sm hover:bg-indigo-700 transition disabled:opacity-60"
            >
              {busy ? 'Updating password…' : 'Reset password'}
            </button>
          </form>
        )}

      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="p-6">Loading…</div>}>
      <ResetPasswordInner />
    </Suspense>
  );
}
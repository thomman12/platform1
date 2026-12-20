'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';
import type { Database } from '@/types/supabase';
import AuthBrand from '@/app/components/AuthBrand';

export default function CheckEmailPage() {
  const supabase = createClientComponentClient<Database>();

  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState('');
  const [seconds, setSeconds] = useState(60);

  useEffect(() => {
    setEmail(sessionStorage.getItem('signupEmail') || '');

    const timer = setInterval(() => {
      setSeconds((s) => Math.max(0, s - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const resendEmail = async () => {
    if (!email || seconds > 0 || sending) return;

    setSending(true);
    setMessage('');

    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
      });

      if (error) throw error;

      setMessage('Confirmation email resent.');
      setSeconds(60);
    } catch {
      setMessage('Unable to resend the email. Please try again later.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto">
      <AuthBrand />

      <div className="rounded-2xl border border-white/30 bg-white/90 backdrop-blur shadow-xl p-6 space-y-5">

        <h1 className="text-2xl font-bold text-center text-gray-900">
          Check your email
        </h1>

        <p className="text-sm text-gray-600 text-center leading-relaxed">
          Check your inbox for a confirmation link
          {email ? ` sent to ${email}` : ''}.
        </p>

        <p className="text-sm text-gray-600 text-center">
          Open the confirmation link before signing in.
        </p>

        <button
          onClick={resendEmail}
          disabled={sending || seconds > 0 || !email}
          className="w-full rounded-xl bg-[#6354E8] py-3 font-semibold text-white disabled:opacity-50"
        >
          {sending
            ? 'Sending...'
            : seconds > 0
              ? `Resend in ${seconds}s`
              : 'Resend confirmation email'}
        </button>

        {message && (
          <p className="text-sm text-center text-gray-600" aria-live="polite">
            {message}
          </p>
        )}

        <div className="text-center">
          <Link
            href="/login"
            className="font-medium text-[#6354E8] hover:underline"
          >
            Continue to login
          </Link>
        </div>

      </div>
    </div>
  );
}
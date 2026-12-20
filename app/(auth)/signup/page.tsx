'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import AuthBrand from '@/app/components/AuthBrand';
import { useSignupDraft } from '@/app/components/SignupProvider';

export default function SignupPage() {
  const router = useRouter();
  const { draft, setDraft } = useSignupDraft();

  const [email, setEmail] =
    useState(draft?.email ?? '');

  const [password, setPassword] =
    useState(draft?.password ?? '');

  const [username, setUsername] =
    useState(draft?.username ?? '');

  const [adultDeclared, setAdultDeclared] =
    useState(draft?.adultDeclared ?? false);

  const [acceptedTerms, setAcceptedTerms] =
    useState(draft?.acceptedTerms ?? false);

  const [error, setError] =
    useState<string | null>(null);

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password || !username.trim()) {
      return setError('Please complete all fields.');
    }

    if (password.length < 12) {
      return setError(
        'Password must be at least 12 characters.'
      );
    }

    if (!adultDeclared) {
      return setError(
        'You must be 18 or older to register.'
      );
    }

    if (!acceptedTerms) {
      return setError(
        'Please accept the Terms of Service.'
      );
    }

    setDraft({
      email: email.trim(),
      password,
      username: username.trim(),
      adultDeclared,
      acceptedTerms,
    });

    sessionStorage.setItem('signupFlow', 'normal');

    router.push('/signup/avatar');
  };

  return (
    <div className="w-full max-w-md mx-auto px-4 sm:px-0">

      <AuthBrand />

      <div className="rounded-2xl border border-white/30 bg-white/70 backdrop-blur shadow-xl shadow-black/5">

        <form
          onSubmit={handleNext}
          className="p-5 md:p-6 space-y-4"
        >
          {error && (
            <p className="text-sm text-red-600" role="alert">
              {error}
            </p>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Email
            </label>

            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full rounded-md border border-gray-300 bg-white/90 px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Password
            </label>

            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={12}
              className="w-full rounded-md border border-gray-300 bg-white/90 px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
            />

            <p className="mt-1 text-xs text-gray-600">
              At least 12 characters.
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Username
            </label>

            <input
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              className="w-full rounded-md border border-gray-300 bg-white/90 px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="space-y-3 border-t border-gray-300 pt-4">

            <label className="flex items-start gap-3 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={adultDeclared}
                onChange={(e) =>
                  setAdultDeclared(e.target.checked)
                }
                required
                className="mt-1 h-4 w-4 shrink-0 accent-indigo-600"
              />

              <span>
                I confirm that I am 18 years of age or older.
              </span>
            </label>

            <label className="flex items-start gap-3 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) =>
                  setAcceptedTerms(e.target.checked)
                }
                required
                className="mt-1 h-4 w-4 shrink-0 accent-indigo-600"
              />

              <span>
                I agree to the Terms of Service and
                Community Guidelines.
              </span>
            </label>

            <div className="flex flex-wrap gap-3 text-xs text-indigo-700">
              <Link
                href="/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline"
              >
                Terms of Service
              </Link>

              <Link
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline"
              >
                Privacy Policy
              </Link>

              <Link
                href="/community-guidelines"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline"
              >
                Community Guidelines
              </Link>
            </div>

          </div>

          <button
            type="submit"
            disabled={!adultDeclared || !acceptedTerms}
            className="w-full rounded-md bg-indigo-600 py-2.5 text-white font-semibold shadow-sm hover:bg-indigo-700 transition disabled:opacity-50"
          >
            Next
          </button>

          <p className="text-center text-sm text-gray-700">
            Already have an account?{' '}
            <Link
              href="/login"
              className="text-indigo-600 hover:underline"
            >
              Login
            </Link>
          </p>

        </form>
      </div>
    </div>
  );
}
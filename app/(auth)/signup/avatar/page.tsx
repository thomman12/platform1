// app/(auth)/signup/avatar/page.tsx
'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { useRouter } from 'next/navigation';
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';
import type { Database } from '@/types/supabase';

import {
  useSignupDraft,
  type SignupDraft,
} from '@/app/components/SignupProvider';

type AnimState = 'idle' | 'prep' | 'launching' | 'done';

type AvatarItem = {
  id: string;
  thumb: string;
  full: string;
};

const AVATARS: AvatarItem[] = [
  { id: 'a1', thumb: '/avatars/thumbs/a1-thumb.png', full: '/avatars/full/a1-full.png' },
  { id: 'a2', thumb: '/avatars/thumbs/a2-thumb.png', full: '/avatars/full/a2-full.png' },
  { id: 'a3', thumb: '/avatars/thumbs/a3-thumb.png', full: '/avatars/full/a3-full.png' },
  { id: 'a4', thumb: '/avatars/thumbs/a4-thumb.png', full: '/avatars/full/a4-full.png' },
  { id: 'a5', thumb: '/avatars/thumbs/a5-thumb.png', full: '/avatars/full/a5-full.png' },
  { id: 'a6', thumb: '/avatars/thumbs/a6-thumb.png', full: '/avatars/full/a6-full.png' },
  { id: 'a7', thumb: '/avatars/thumbs/a7-thumb.png', full: '/avatars/full/a7-full.png' },
  { id: 'a8', thumb: '/avatars/thumbs/a8-thumb.png', full: '/avatars/full/a8-full.png' },
  { id: 'a9', thumb: '/avatars/thumbs/a9-thumb.png', full: '/avatars/full/a9-full.png' },
  { id: 'a10', thumb: '/avatars/thumbs/a10-thumb.png', full: '/avatars/full/a10-full.png' },
  { id: 'a11', thumb: '/avatars/thumbs/a11-thumb.png', full: '/avatars/full/a11-full.png' },
];

export default function SignupAvatarPage() {
  const router = useRouter();

  const supabase = createClientComponentClient<Database>();

  const { draft, setDraft } = useSignupDraft();

  const [form] = useState<SignupDraft | null>(draft);

  const [selected, setSelected] = useState<string | null>(
    AVATARS[0]?.id ?? null
  );

  const [hovered, setHovered] =
    useState<string | null>(null);

  const [busy, setBusy] = useState(false);

  const [error, setError] =
    useState<string | null>(null);

  const [anim, setAnim] =
    useState<AnimState>('idle');

  const signupPromiseRef =
    useRef<Promise<void> | null>(null);

  const finishingRef = useRef(false);

  const stageImgRef =
    useRef<HTMLImageElement | null>(null);

  const [overlay, setOverlay] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);

  const rocketRef =
    useRef<HTMLDivElement | null>(null);

  // Return to signup if the temporary form is missing.
  useEffect(() => {
    if (
      !form ||
      !form.adultDeclared ||
      !form.acceptedTerms
    ) {
      router.replace('/signup');
    }
  }, [form, router]);

  const stageId = useMemo(
    () => hovered ?? selected ?? AVATARS[0]?.id,
    [hovered, selected]
  );

  const stageItem = AVATARS.find(
    (a) => a.id === stageId
  );

  // Complete registration after the animation.
  // This guard prevents duplicate completion calls.
  const finishLaunch = useCallback(async () => {
    if (finishingRef.current) return;

    finishingRef.current = true;

    try {
      if (!signupPromiseRef.current) {
        throw new Error(
          'Registration could not be completed.'
        );
      }

      await signupPromiseRef.current;

      setAnim('done');

      router.replace('/signup/check-email');
    } catch (e: unknown) {
      setError(
        e instanceof Error
          ? e.message
          : 'Something went wrong. Please try again.'
      );

      setBusy(false);
      setAnim('idle');
      setOverlay(null);

      finishingRef.current = false;

      if (stageImgRef.current) {
        stageImgRef.current.style.visibility =
          'visible';
      }
    }
  }, [router]);

  // Start launch after the preparation animation.
  useEffect(() => {
    if (anim !== 'prep') return;

    const timer = setTimeout(() => {
      setAnim('launching');
    }, 900);

    return () => clearTimeout(timer);
  }, [anim]);

  // Monitor rocket position, with a fallback timeout.
  useEffect(() => {
    if (anim !== 'launching') return;

    let raf = 0;

    const start = performance.now();

    const tick = () => {
      const el = rocketRef.current;

      if (
        el &&
        el.getBoundingClientRect().bottom <= 0
      ) {
        void finishLaunch();
        return;
      }

      if (performance.now() - start > 12000) {
        void finishLaunch();
        return;
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(raf);
  }, [anim, finishLaunch]);

  // Create the Supabase account.
  async function signUp(): Promise<void> {
    if (!form || !selected) {
      throw new Error(
        'Please complete registration.'
      );
    }

    if (!form.adultDeclared) {
      throw new Error(
        'You must be 18 or older to register.'
      );
    }

    if (!form.acceptedTerms) {
      throw new Error(
        'Please accept the Terms of Service.'
      );
    }

    if (form.password.length < 12) {
      throw new Error(
        'Password must be at least 12 characters.'
      );
    }

    const { error } = await supabase.auth.signUp({
      email: form.email,
      password: form.password,

      options: {
        emailRedirectTo:
          `${window.location.origin}/verified`,

        data: {
          username: form.username,
          preset_avatar_id: selected,
          claimed_student: false,

          adult_declared: form.adultDeclared,
          terms_accepted: form.acceptedTerms,
          terms_version: 'draft-2026-12-20',
        },
      },
    });

    if (error) throw error;

    // Only retain the email for the confirmation page.
    // Do not store the password in browser storage.
    try {
      sessionStorage.setItem(
        'signupEmail',
        form.email
      );

      sessionStorage.removeItem('signupForm');
      sessionStorage.removeItem('signupUserId');

      sessionStorage.removeItem(
        'studentSelectedInstitutionId'
      );

      sessionStorage.removeItem('studentEmail');

      sessionStorage.setItem(
        'signupFlow',
        'normal'
      );
    } catch {
      // Browser storage may be unavailable.
    }

    setDraft(null);
  }

  // Start signup and the existing rocket animation.
  function onFinish() {
    if (busy || anim !== 'idle') return;

    if (!selected) {
      setError('Please choose an avatar.');
      return;
    }

    if (
      !form ||
      !form.adultDeclared ||
      !form.acceptedTerms
    ) {
      router.replace('/signup');
      return;
    }

    setError(null);
    setBusy(true);

    finishingRef.current = false;

    signupPromiseRef.current = signUp();

    // Handle rejection while the animation runs.
    // finishLaunch will display the actual error.
    void signupPromiseRef.current.catch(() => {});

    const el = stageImgRef.current;

    if (el) {
      const rect = el.getBoundingClientRect();

      setOverlay({
        top: rect.top - 10,
        left: rect.left,
        width: rect.width,
        height: rect.height,
      });

      el.style.visibility = 'hidden';
    }

    setAnim('prep');
  }

  function onLaunchEnd(
    e: React.AnimationEvent<HTMLDivElement>
  ) {
    // Ignore animation events from child smoke effects.
    if (e.target !== e.currentTarget) return;

    if (anim !== 'launching') return;

    void finishLaunch();
  }

  // Smoke effects
  const PUFF_COUNT = 32;

  const smokePuffs = Array.from({
    length: PUFF_COUNT,
  }).map((_, i) => {
    const style = {
      '--d': `${i * 0.08}s`,
      '--x': `${(i % 9 - 4) * 6}px`,
      '--s': `${22 + (i % 6) * 4}px`,
    } as React.CSSProperties;

    return (
      <span
        key={`p-${i}`}
        className="smoke-puff"
        style={style}
      />
    );
  });

  // Ground smoke effects
  const GROUND_COUNT = 60;

  const groundPuffs = Array.from({
    length: GROUND_COUNT,
  }).map((_, i) => {
    const spread = i - (GROUND_COUNT - 1) / 2;

    const style = {
      '--gx': `${spread * 18}px`,
      '--gs': `${60 + (Math.abs(spread) % 7) * 10}px`,
      '--gd': `${(i % 18) * 0.01 + Math.abs(spread) * 0.01}s`,
    } as React.CSSProperties;

    return (
      <span
        key={`g-${i}`}
        className="ground-cloud"
        style={style}
      />
    );
  });

  if (
    !form ||
    !form.adultDeclared ||
    !form.acceptedTerms
  ) {
    return null;
  }

  const helperText =
    `We'll send a confirmation email to ${form.email}. ` +
    'Open the link to confirm your account.';

  return (
    <div className="min-h-screen w-screen overflow-hidden flex flex-col">

      {/* Large avatar preview */}
      <div className="flex-1 flex items-end justify-center pb-[100px] md:pb-[120px]">

        {stageItem ? (
          <img
            ref={stageImgRef}
            src={stageItem.full}
            alt="Avatar preview"
            draggable={false}
            className="object-contain select-none pointer-events-none max-h-[36vh] md:max-h-[38vh]"
          />
        ) : (
          <div className="text-gray-400">
            Preview
          </div>
        )}

      </div>

      {/* Avatar selection panel */}
      <div className="fixed left-0 right-0 bottom-0 z-40">

        <div className="mx-auto max-w-3xl px-4">

          <div className="rounded-xl border bg-white/95 backdrop-blur p-3 md:p-4 shadow-md">

            <h2 className="text-xs md:text-sm font-medium text-gray-700 mb-2 text-center">
              Choose your avatar
            </h2>

            <div className="flex flex-wrap justify-center gap-2.5 md:gap-3">

              {AVATARS.map((a) => {
                const isSelected = a.id === selected;

                return (
                  <button
                    key={a.id}
                    type="button"
                    disabled={busy}

                    onClick={() => {
                      setSelected(a.id);
                      setHovered(null);
                    }}

                    onMouseEnter={() => {
                      if (!busy) setHovered(a.id);
                    }}

                    onMouseLeave={() =>
                      setHovered((prev) =>
                        prev === a.id ? null : prev
                      )
                    }

                    className={[
                      'h-12 w-12 rounded-full overflow-hidden border transition',
                      isSelected
                        ? 'ring-2 ring-blue-500 border-blue-500'
                        : 'hover:border-gray-400 border-gray-200',
                    ].join(' ')}

                    aria-pressed={isSelected}
                    aria-label={`Avatar ${a.id}`}
                  >
                    <img
                      src={a.thumb}
                      alt=""
                      className="h-full w-full object-cover"
                      draggable={false}
                    />
                  </button>
                );
              })}

            </div>

            {/* Finish and Back buttons */}
            <div className="mt-3 md:mt-4 flex items-center justify-center gap-2">

              <button
                type="button"
                onClick={onFinish}
                disabled={
                  !selected ||
                  anim !== 'idle' ||
                  busy
                }
                className="px-4 py-2 rounded bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-60"
              >
                {anim === 'idle'
                  ? 'Finish'
                  : 'Launching…'}
              </button>

              <button
                type="button"
                onClick={() => router.push('/signup')}
                className="px-4 py-2 rounded border text-sm"
                disabled={busy}
              >
                Back
              </button>

            </div>

            {error && (
              <p
                className="mt-2 text-xs md:text-sm text-red-600 text-center"
                role="alert"
              >
                {error}
              </p>
            )}

            <p className="mt-2 text-[11px] md:text-xs text-gray-500 text-center">
              {helperText}
            </p>

          </div>

        </div>

      </div>

      {/* Rocket animation overlay */}
      {(anim === 'prep' || anim === 'launching') &&
        overlay &&
        stageItem?.full && (

          <div className="fixed inset-0 z-30 pointer-events-none">

            <div
              className="absolute"
              style={{
                top: overlay.top,
                left: overlay.left,
                width: overlay.width,
                height: overlay.height,
              }}
            >

              <div
                ref={rocketRef}
                className={[
                  'relative w-full h-full flex items-center justify-center will-change-transform',

                  anim === 'prep'
                    ? 'anticipate'
                    : '',

                  anim === 'launching'
                    ? 'dramatic-liftoff'
                    : '',

                ].join(' ')}

                onAnimationEnd={onLaunchEnd}
              >

                {anim === 'launching' && (
                  <div className="bubble-right pop-only">
                    See you in there
                  </div>
                )}

                <img
                  src={stageItem.full}
                  alt="Launching avatar"
                  className="max-h-full object-contain select-none"
                  draggable={false}
                />

                <div
                  className={`flame ${
                    anim === 'launching'
                      ? 'flame-on'
                      : ''
                  }`}
                />

                {anim === 'launching' && (
                  <div className="smoke">
                    {smokePuffs}
                  </div>
                )}

              </div>

            </div>

            {anim === 'launching' && (

              <div className="absolute bottom-[100px] left-1/2 -translate-x-1/2 z-20">

                <div className="shockwave" />

                <div className="ground-smoke">
                  {groundPuffs}
                </div>

                <div className="pad-haze" />

              </div>

            )}

          </div>

      )}

    </div>
  );
}
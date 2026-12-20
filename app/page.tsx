// app/page.tsx
'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';
import type { Database } from '@/types/supabase';

export const dynamic = 'force-dynamic';

export default function Page() {
  return (
    <Suspense fallback={<p>Loading...</p>}>
      <RootInner />
    </Suspense>
  );
}

function RootInner() {
  const router = useRouter();
  const q = useSearchParams();
  const supabase = createClientComponentClient<Database>();

  useEffect(() => {
    // 1) If a Supabase verification hit '/', forward it to /verified (preserve query)
    const code = q.get('code');
    const token_hash = q.get('token_hash');
    const type = q.get('type');
    if (code || (token_hash && type)) {
      router.replace(`/verified?${q.toString()}`);
      return;
    }

    // 2) Otherwise do your normal session-based redirect
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      router.replace(session ? '/home' : '/login');
    })();
  }, [q, router, supabase]);

  return (
  <div className="flex min-h-screen flex-col items-center justify-center bg-[#F5F6FA]">
    <img
      src="/brand/orbio-head.svg"
      alt="Orbio"
      className="mb-5 h-20 w-20 animate-pulse"
    />

    <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#DDD7FF] border-t-[#6354E8]" />

    <p className="mt-4 text-sm text-slate-500">
      Loading your space...
    </p>
  </div>
);
}

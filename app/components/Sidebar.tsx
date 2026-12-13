
'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';
import type { Database } from '@/types/supabase';
import { useFollowedStore } from '@/lib/followedStore';

import {
   HomeIcon,
  BookmarkIcon,
  UserCircleIcon,
  PlusIcon,
  GlobeAltIcon,
  ArrowRightOnRectangleIcon,
  MapIcon,
} from '@heroicons/react/24/outline';

export default function Sidebar() {
  const router = useRouter();
  const pathname = usePathname();
  const supabase = createClientComponentClient<Database>();

  const { followed, setFollowed } = useFollowedStore();

  // Load and synchronise followed communities
  useEffect(() => {
    const supa = supabase;

    let channel: ReturnType<typeof supa.channel> | null = null;
    let uid: string | null = null;
    let cancelled = false;

    const dedupeAndSort = (
      list: {
        id: string;
        name: string;
        description: string;
      }[]
    ) => {
      const map = new Map<
        string,
        {
          id: string;
          name: string;
          description: string;
        }
      >();

      for (const community of list) {
        map.set(community.id, community);
      }

      return Array.from(map.values()).sort((a, b) =>
        a.name.localeCompare(b.name)
      );
    };

    const refresh = async () => {
      if (!uid || cancelled) return;

      const { data: memRows, error: memErr } = await supa
        .from('community_members')
        .select('community_id')
        .eq('profile_id', uid)
        .eq('status', 'approved');

      if (memErr || cancelled) return;

      const ids = (memRows ?? []).map(
        (row) => row.community_id
      );

      if (ids.length === 0) {
        setFollowed([]);
        return;
      }

      const { data: comms, error: commErr } = await supa
        .from('communities')
        .select('id, name, description')
        .in('id', ids)
        .order('name', { ascending: true });

      if (commErr || cancelled) return;

      const safe = (comms ?? []).map((community) => ({
        id: community.id,
        name: community.name,
        description: community.description ?? '',
      }));

      setFollowed(dedupeAndSort(safe));
    };

    (async () => {
      const { data } = await supa.auth.getUser();

      if (cancelled) return;

      uid = data?.user?.id ?? null;

      if (!uid) {
        setFollowed([]);
        return;
      }

      await refresh();

      if (cancelled) return;

      // Subscribe to community membership changes
      channel = supa
        .channel(`cm-sidebar-${uid}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'community_members',
            filter: `profile_id=eq.${uid}`,
          },
          refresh
        )
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'community_members',
            filter: `profile_id=eq.${uid}`,
          },
          refresh
        )
        .on(
          'postgres_changes',
          {
            event: 'DELETE',
            schema: 'public',
            table: 'community_members',
            filter: `profile_id=eq.${uid}`,
          },
          refresh
        )
        .subscribe();
    })();

    const onVis = () => {
      if (document.visibilityState === 'visible') {
        void refresh();
      }
    };

    document.addEventListener(
      'visibilitychange',
      onVis
    );

    return () => {
      cancelled = true;

      document.removeEventListener(
        'visibilitychange',
        onVis
      );

      if (channel) {
        supa.removeChannel(channel);
      }
    };
  }, [setFollowed, supabase]);

  // Logout
  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error('Logout failed:', error);
      alert('Unable to log out. Please try again.');
      return;
    }

    setFollowed([]);
    router.push('/login');
  };

  // Navigation items
  const navigation = [
  {
    label: 'Home',
    href: '/home',
    icon: HomeIcon,
  },
  {
    label: 'Explore',
    href: '/explore',
    icon: MapIcon,
  },
  {
    label: 'Saved Posts',
    href: '/saved',
    icon: BookmarkIcon,
  },
  {
    label: 'My Profile',
    href: '/profile',
    icon: UserCircleIcon,
  },
  {
    label: 'Orbit',
    href: '/orbit',
    icon: GlobeAltIcon,
  },
];

  return (
    <aside className="sticky top-[72px] hidden h-[calc(100vh-72px)] w-60 shrink-0 flex-col border-r border-slate-200 bg-white p-4 md:flex">

      {/* Main navigation */}
      <nav className="space-y-1" aria-label="Main navigation">

        <p className="mb-3 px-3 text-xs font-semibold tracking-wider text-slate-400">
          MENU
        </p>

        {navigation.map(({ label, href, icon: Icon }) => {
          const isActive = pathname === href;

          return (
            <Link
              key={href}
              href={href}
              aria-current={isActive ? 'page' : undefined}
              className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-[#EEEBFF] text-[#6354E8]'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-5 w-5 shrink-0" />

              <span>{label}</span>
            </Link>
          );
        })}

      </nav>

      {/* Divider */}
      <div className="my-6 border-t border-slate-200" />

      {/* Followed communities */}
      <section className="flex min-h-0 flex-1 flex-col">

        <p className="mb-3 px-3 text-xs font-semibold tracking-wider text-slate-400">
          MY COMMUNITIES
        </p>

        {followed.length === 0 ? (
          <div className="px-3 py-2 text-sm leading-relaxed text-slate-500">
            Discover communities that match your interests.
          </div>
        ) : (
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
  {followed.map((community) => {
              const href = `/community/${community.id}`;

              const isActive =
                pathname === href ||
                pathname.startsWith(`${href}/`);

              return (
                <Link
                  key={community.id}
                  href={href}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
                    isActive
                      ? 'bg-[#EEEBFF] text-[#6354E8]'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#EEEBFF] font-semibold text-[#6354E8]">
                    {community.name.charAt(0).toUpperCase()}
                  </div>

                  <span className="truncate">
                    {community.name}
                  </span>
                </Link>
              );
            })}

          </div>
        )}

        {/* Create community button */}
        <Link
  href="/create-community"
  className="mt-5 flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#6354E8] px-3 py-3 text-sm font-semibold text-white transition hover:bg-[#5143CE]"
>
          <PlusIcon className="h-5 w-5 shrink-0" />

          <span>Create Community</span>
        </Link>

      </section>

      {/* Logout section */}
      <div className="mt-4 border-t border-slate-200 pt-4">

        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600"
        >
          <ArrowRightOnRectangleIcon className="h-5 w-5 shrink-0" />

          <span>Log out</span>
        </button>

      </div>

    </aside>
  );
}

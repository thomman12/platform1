
'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';
import type { Database } from '@/types/supabase';

import {
  MagnifyingGlassIcon,
  UserGroupIcon,
  ArrowRightIcon,
  MapIcon,
  PlusIcon,
} from '@heroicons/react/24/outline';

type Community = {
  id: string;
  name: string;
  description: string | null;
  visibility: string;
};

type Filter = 'all' | 'joined' | 'not-joined';

const cardColours = [
  'bg-[#EEEBFF] text-[#6354E8]',
  'bg-emerald-50 text-emerald-600',
  'bg-blue-50 text-blue-600',
  'bg-amber-50 text-amber-600',
  'bg-pink-50 text-pink-600',
  'bg-cyan-50 text-cyan-600',
];

export default function ExplorePage() {
  const router = useRouter();

  const supabase =
    createClientComponentClient<Database>();

  const [communities, setCommunities] =
    useState<Community[]>([]);

  const [followedIds, setFollowedIds] =
    useState<string[]>([]);

  const [search, setSearch] = useState('');

  const [filter, setFilter] =
    useState<Filter>('all');

  const [loading, setLoading] = useState(true);

  const [error, setError] =
    useState<string | null>(null);

  /* Read search query from global navigation */

  useEffect(() => {
    const params = new URLSearchParams(
      window.location.search
    );

    setSearch(params.get('q') ?? '');
  }, []);

  /* Load public communities and memberships */

  useEffect(() => {
    let cancelled = false;

    const loadCommunities = async () => {
      setLoading(true);
      setError(null);

      try {
        const {
          data: authData,
          error: authError,
        } = await supabase.auth.getUser();

        if (authError || !authData.user) {
          router.replace('/login');
          return;
        }

        const uid = authData.user.id;

        const [
          membershipResult,
          communityResult,
        ] = await Promise.all([

          supabase
            .from('community_members')
            .select('community_id')
            .eq('profile_id', uid)
            .eq('status', 'approved'),

          supabase
            .from('communities')
            .select(
              'id, name, description, visibility'
            )
            .eq('visibility', 'public')
            .or(
              'is_hidden.is.false,is_hidden.is.null'
            )
            .or(
              'is_archived.is.false,is_archived.is.null'
            )
            .order('name', {
              ascending: true,
            })
            .limit(100),

        ]);

        if (membershipResult.error) {
          throw membershipResult.error;
        }

        if (communityResult.error) {
          throw communityResult.error;
        }

        if (cancelled) return;

        setFollowedIds(
          (membershipResult.data ?? []).map(
            (row) => row.community_id
          )
        );

        setCommunities(
          (communityResult.data ??
            []) as Community[]
        );

      } catch (err) {
        console.error(
          'Explore page error:',
          err
        );

        if (!cancelled) {
          setError(
            'Unable to load communities. Please try again.'
          );
        }

      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadCommunities();

    return () => {
      cancelled = true;
    };
  }, [supabase, router]);

  /* Search and membership filtering */

  const filteredCommunities = useMemo(() => {
    const term = search.trim().toLowerCase();

    return communities.filter((community) => {

      const matchesSearch =
        community.name
          .toLowerCase()
          .includes(term) ||
        (community.description ?? '')
          .toLowerCase()
          .includes(term);

      const isJoined =
        followedIds.includes(community.id);

      const matchesFilter =
        filter === 'all' ||
        (filter === 'joined' && isJoined) ||
        (filter === 'not-joined' && !isJoined);

      return matchesSearch && matchesFilter;
    });

  }, [
    communities,
    search,
    filter,
    followedIds,
  ]);

  return (
    <div className="mx-auto max-w-[1280px]">

      {/* Explore banner */}

      <section className="relative mb-7 overflow-hidden rounded-2xl bg-gradient-to-r from-[#6354E8] to-[#8273F4] p-8 text-white">

        <img
          src="/brand/orbio-head.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute -right-8 -top-8 h-56 w-56 rotate-12 opacity-15"
        />

        <div className="relative z-10">

          <div className="mb-3 flex items-center gap-2 text-sm text-purple-100">

            <MapIcon className="h-5 w-5" />

            Discover your community

          </div>

          <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
            Find your people.
          </h1>

          <p className="mt-3 max-w-lg text-sm leading-relaxed text-purple-100">
            Discover communities that share
            your subjects, interests and
            ambitions.
          </p>

          {/* Search bar */}

          <div className="mt-6 flex max-w-lg items-center gap-3 rounded-xl bg-white px-4 py-3 shadow-sm">

            <MagnifyingGlassIcon className="h-5 w-5 shrink-0 text-slate-400" />

            <input
              type="search"
              value={search}
              onChange={(e) =>
                setSearch(e.target.value)
              }
              aria-label="Search communities"
              placeholder="Search communities..."
              className="w-full bg-transparent text-sm text-slate-800 outline-none"
            />

          </div>

        </div>

      </section>

      {/* Page heading */}

      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">

        <div>

          <h2 className="text-xl font-bold text-slate-900">
            Browse communities
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Explore public student communities
          </p>

        </div>

        <Link
          href="/create-community"
          className="flex items-center gap-2 rounded-xl bg-[#6354E8] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#5143CE]"
        >

          <PlusIcon className="h-5 w-5" />

          Create community

        </Link>

      </div>

      {/* Filter controls */}

      <div className="mb-6 flex flex-wrap gap-2">

        {[
          ['all', 'All communities'],
          ['joined', 'Joined'],
          ['not-joined', 'Not joined'],
        ].map(([value, label]) => (

          <button
            key={value}
            type="button"
            onClick={() =>
              setFilter(value as Filter)
            }
            aria-pressed={filter === value}
            className={`rounded-xl px-5 py-2.5 text-sm font-medium transition-colors ${
              filter === value
                ? 'bg-[#6354E8] text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-[#EEEBFF]'
            }`}
          >

            {label}

          </button>

        ))}

      </div>

      {/* Error state */}

      {error && (
        <div
          role="alert"
          className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600"
        >
          {error}
        </div>
      )}

      {/* Results */}

      {loading ? (

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">

          {Array.from({ length: 6 }).map(
            (_, index) => (
              <div
                key={index}
                className="h-56 animate-pulse rounded-2xl bg-slate-200"
              />
            )
          )}

        </div>

      ) : (

        <>
          <p className="mb-4 text-sm text-slate-500">

            {filteredCommunities.length}
            {' '}
            {filteredCommunities.length === 1
              ? 'community'
              : 'communities'}

          </p>

          {filteredCommunities.length === 0 ? (

            /* Empty state */

            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">

              <UserGroupIcon className="mx-auto mb-4 h-12 w-12 text-slate-300" />

              <h3 className="text-lg font-semibold">
                No communities found
              </h3>

              <p className="mt-2 text-sm text-slate-500">
                Try a different search or
                change your filters.
              </p>

              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setFilter('all');
                }}
                className="mt-5 rounded-xl bg-[#6354E8] px-5 py-2.5 text-sm font-semibold text-white"
              >

                Clear filters

              </button>

            </div>

          ) : (

            /* Community grid */

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">

              {filteredCommunities.map(
                (community, index) => {

                  const isJoined =
                    followedIds.includes(
                      community.id
                    );

                  const colour =
                    cardColours[
                      index % cardColours.length
                    ];

                  return (

                    <article
                      key={community.id}
                      className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-purple-200 hover:shadow-md"
                    >

                      {/* Community identity */}

                      <div className="mb-5 flex items-start justify-between gap-3">

                        <div className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-xl font-bold ${colour}`}>

                          {community.name
                            .charAt(0)
                            .toUpperCase()}

                        </div>

                        {isJoined && (

                          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-600">

                            Joined

                          </span>

                        )}

                      </div>

                      {/* Name and description */}

                      <h3 className="text-lg font-semibold text-slate-900">

                        {community.name}

                      </h3>

                      <p className="mb-6 mt-2 line-clamp-3 flex-1 text-sm leading-relaxed text-slate-500">

                        {community.description ??
                          'A community for students to connect and learn together.'}

                      </p>

                      {/* Open community */}

                      <Link
                        href={`/community/${community.id}`}
                        className="flex items-center justify-between rounded-xl bg-[#EEEBFF] px-4 py-3 text-sm font-semibold text-[#6354E8] transition-colors hover:bg-[#DDD7FF]"
                      >

                        View community

                        <ArrowRightIcon className="h-4 w-4" />

                      </Link>

                    </article>

                  );
                }
              )}

            </div>

          )}

        </>

      )}

    </div>
  );
}

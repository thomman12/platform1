
'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';
import type { Database } from '@/types/supabase';
import AvatarFinalizeOnLogin from '@/app/components/AvatarFinalizeOnLogin';

import {
  ChatBubbleLeftRightIcon,
  MicrophoneIcon,
  ArrowRightIcon,
  AcademicCapIcon,
  UserGroupIcon,
  SparklesIcon,
  PlusIcon,
  ArrowUpIcon,
  ArrowDownIcon,
  BookmarkIcon,
  MapIcon,
} from '@heroicons/react/24/outline';

import {
  BookmarkIcon as BookmarkSolidIcon,
} from '@heroicons/react/24/solid';

/* =========================
   Types
========================= */

type Community = {
  id: string;
  name: string;
  description: string | null;
  visibility: string;
};

type FeedPost = {
  id: string;
  title: string;
  content: string | null;
  created_at: string | null;
  community_id: string;
  user_id: string;
  visibility: string;
  has_live_chat: boolean | null;
  live_chat_status: string | null;
  audio_room_active: boolean | null;
  profiles: {
    username: string | null;
    avatar_id: string | null;
  } | null;
};

type FeedTab = 'for-you' | 'following' | 'recent';

type VoteType = 'upvote' | 'downvote';

type VoteCounts = Record<
  string,
  {
    upvotes: number;
    downvotes: number;
  }
>;

/* =========================
   Community colours
========================= */

const communityColours = [
  'bg-[#EEEBFF] text-[#6354E8]',
  'bg-emerald-50 text-emerald-600',
  'bg-blue-50 text-blue-600',
  'bg-amber-50 text-amber-600',
  'bg-pink-50 text-pink-600',
  'bg-cyan-50 text-cyan-600',
];

/* =========================
   Original animal avatars
========================= */

function UserAvatar({
  avatarId,
  username,
}: {
  avatarId: string | null;
  username: string;
}) {
  const [failed, setFailed] = useState(false);

  const validAvatar =
    avatarId && /^a([1-9]|10|11)$/.test(avatarId);

  if (validAvatar && !failed) {
    return (
      <img
        src={`/avatars/thumbs/${avatarId}-thumb.png`}
        alt={`${username}'s avatar`}
        className="h-11 w-11 shrink-0 rounded-full border border-slate-200 bg-white object-cover"
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#EEEBFF] font-semibold text-[#6354E8]">
      {username.charAt(0).toUpperCase()}
    </div>
  );
}

/* =========================
   Home page
========================= */

export default function HomeFeed() {
  const router = useRouter();

  const supabase =
    createClientComponentClient<Database>();

  const [loading, setLoading] = useState(true);

  const [error, setError] =
    useState<string | null>(null);

  const [actionError, setActionError] =
    useState<string | null>(null);

  const [username, setUsername] = useState('');

  const [userId, setUserId] =
    useState<string | null>(null);

  const [tab, setTab] =
    useState<FeedTab>('for-you');

  const [communities, setCommunities] =
    useState<Community[]>([]);

  const [posts, setPosts] =
    useState<FeedPost[]>([]);

  const [followedIds, setFollowedIds] =
    useState<string[]>([]);

  const [voteCounts, setVoteCounts] =
    useState<VoteCounts>({});

  const [myVotes, setMyVotes] =
    useState<Record<string, VoteType>>({});

  const [savedPosts, setSavedPosts] =
    useState<Set<string>>(new Set());

  const [busyPosts, setBusyPosts] =
    useState<Set<string>>(new Set());

  /* =========================
     Load feed data
  ========================= */

  useEffect(() => {
    let cancelled = false;

    const loadFeed = async () => {
      setLoading(true);
      setError(null);
      setActionError(null);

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

        if (cancelled) return;

        setUserId(uid);

        const [
          profileResult,
          membershipResult,
          communityResult,
        ] = await Promise.all([

          supabase
            .from('profiles')
            .select('username')
            .eq('id', uid)
            .maybeSingle(),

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

        const publicCommunities =
          (communityResult.data ??
            []) as Community[];

        const memberIds = (
          membershipResult.data ?? []
        ).map((item) => item.community_id);

        setUsername(
          profileResult.data?.username ?? ''
        );

        setCommunities(publicCommunities);
        setFollowedIds(memberIds);

        const communityIds =
          publicCommunities.map(
            (community) => community.id
          );

        if (communityIds.length === 0) {
          setPosts([]);
          setVoteCounts({});
          setMyVotes({});
          setSavedPosts(new Set());
          return;
        }

        /* Retrieve published public posts */

        const {
          data: postData,
          error: postError,
        } = await supabase
          .from('posts')
          .select(`
            id,
            title,
            content,
            created_at,
            community_id,
            user_id,
            visibility,
            has_live_chat,
            live_chat_status,
            audio_room_active,
            profiles:profiles!user_id (
              username,
              avatar_id
            )
          `)
          .in('community_id', communityIds)
          .eq('status', 'published')
          .eq('visibility', 'public')
          .order('created_at', {
            ascending: false,
          })
          .limit(50);

        if (postError) throw postError;

        if (cancelled) return;

        const normalised = (
          postData ?? []
        ).map((row) => ({
          ...row,
          profiles: Array.isArray(row.profiles)
            ? row.profiles[0] ?? null
            : row.profiles ?? null,
        }));

        const feedPosts =
          normalised as unknown as FeedPost[];

        setPosts(feedPosts);

        const postIds = feedPosts.map(
          (post) => post.id
        );

        if (postIds.length === 0) {
          setVoteCounts({});
          setMyVotes({});
          setSavedPosts(new Set());
          return;
        }

        /* Retrieve voting and bookmarking data */

        const [
          votesResult,
          myVotesResult,
          savedResult,
        ] = await Promise.all([

          supabase
            .from('post_votes')
            .select('post_id, vote_type')
            .in('post_id', postIds),

          supabase
            .from('post_votes')
            .select('post_id, vote_type')
            .eq('profile_id', uid)
            .in('post_id', postIds),

          supabase
            .from('saved_posts')
            .select('sp_post_id')
            .eq('sp_profile_id', uid),

        ]);

        if (cancelled) return;

        const counts: VoteCounts = {};

        for (const vote of votesResult.data ??
          []) {

          counts[vote.post_id] ??= {
            upvotes: 0,
            downvotes: 0,
          };

          if (vote.vote_type === 'upvote') {
            counts[vote.post_id].upvotes++;
          } else if (
            vote.vote_type === 'downvote'
          ) {
            counts[vote.post_id].downvotes++;
          }
        }

        setVoteCounts(counts);

        const personalVotes: Record<
          string,
          VoteType
        > = {};

        for (const vote of myVotesResult.data ??
          []) {

          if (
            vote.vote_type === 'upvote' ||
            vote.vote_type === 'downvote'
          ) {
            personalVotes[vote.post_id] =
              vote.vote_type;
          }

        }

        setMyVotes(personalVotes);

        setSavedPosts(
          new Set(
            (savedResult.data ?? []).map(
              (row) => row.sp_post_id
            )
          )
        );

        if (
          votesResult.error ||
          myVotesResult.error ||
          savedResult.error
        ) {
          setActionError(
            'Some interaction data could not be loaded.'
          );
        }

      } catch (err) {
        console.error('Feed error:', err);

        if (!cancelled) {
          setError(
            'Unable to load your feed. Please refresh and try again.'
          );
        }

      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadFeed();

    return () => {
      cancelled = true;
    };

  }, [router, supabase]);

  /* =========================
     Voting
  ========================= */

  const handleVote = async (
    postId: string,
    type: VoteType
  ) => {
    if (!userId || busyPosts.has(postId)) {
      return;
    }

    setActionError(null);

    setBusyPosts((previous) =>
      new Set(previous).add(postId)
    );

    try {
      const {
        data: existing,
        error: existingError,
      } = await supabase
        .from('post_votes')
        .select('id, vote_type')
        .eq('profile_id', userId)
        .eq('post_id', postId)
        .maybeSingle();

      if (existingError) {
        throw existingError;
      }

      if (existing?.vote_type === type) {

        /* Remove existing vote */

        const { error } = await supabase
          .from('post_votes')
          .delete()
          .eq('id', existing.id)
          .eq('profile_id', userId);

        if (error) throw error;

        setMyVotes((previous) => {
          const next = { ...previous };
          delete next[postId];
          return next;
        });

      } else if (existing) {

        /* Change existing vote */

        const { error } = await supabase
          .from('post_votes')
          .update({ vote_type: type })
          .eq('id', existing.id)
          .eq('profile_id', userId);

        if (error) throw error;

        setMyVotes((previous) => ({
          ...previous,
          [postId]: type,
        }));

      } else {

        /* Create a vote */

        const { error } = await supabase
          .from('post_votes')
          .upsert(
            [
              {
                profile_id: userId,
                post_id: postId,
                vote_type: type,
              },
            ],
            {
              onConflict:
                'profile_id, post_id',
            }
          );

        if (error) throw error;

        setMyVotes((previous) => ({
          ...previous,
          [postId]: type,
        }));

      }

      /* Refresh vote counts */

      const { data, error } =
        await supabase
          .from('post_votes')
          .select('vote_type')
          .eq('post_id', postId);

      if (error) throw error;

      setVoteCounts((previous) => ({
        ...previous,
        [postId]: {
          upvotes: (data ?? []).filter(
            (vote) =>
              vote.vote_type === 'upvote'
          ).length,
          downvotes: (data ?? []).filter(
            (vote) =>
              vote.vote_type === 'downvote'
          ).length,
        },
      }));

    } catch (err) {
      console.error('Voting error:', err);

      setActionError(
        'Unable to update voting information. Refresh and try again.'
      );

    } finally {
      setBusyPosts((previous) => {
        const next = new Set(previous);
        next.delete(postId);
        return next;
      });
    }
  };

  /* =========================
     Bookmarking
  ========================= */

  const handleSave = async (
    postId: string
  ) => {
    if (!userId || busyPosts.has(postId)) {
      return;
    }

    setActionError(null);

    setBusyPosts((previous) =>
      new Set(previous).add(postId)
    );

    try {
      if (savedPosts.has(postId)) {

        const { error } = await supabase
          .from('saved_posts')
          .delete()
          .eq('sp_profile_id', userId)
          .eq('sp_post_id', postId);

        if (error) throw error;

        setSavedPosts((previous) => {
          const next = new Set(previous);
          next.delete(postId);
          return next;
        });

      } else {

        const { error } = await supabase
          .from('saved_posts')
          .insert([
            {
              sp_profile_id: userId,
              sp_post_id: postId,
            },
          ]);

        if (error) throw error;

        setSavedPosts((previous) =>
          new Set(previous).add(postId)
        );

      }

    } catch (err) {
      console.error('Save error:', err);

      setActionError(
        'Unable to update your saved posts.'
      );

    } finally {
      setBusyPosts((previous) => {
        const next = new Set(previous);
        next.delete(postId);
        return next;
      });
    }
  };

  /* =========================
     Feed filtering
  ========================= */

  const communityMap = useMemo(
    () =>
      new Map(
        communities.map((community) => [
          community.id,
          community,
        ])
      ),
    [communities]
  );

  const visiblePosts = useMemo(() => {
    if (tab === 'following') {
      return posts.filter((post) =>
        followedIds.includes(
          post.community_id
        )
      );
    }

    if (tab === 'for-you') {
      return [...posts].sort(
        (a, b) =>
          Number(
            followedIds.includes(
              b.community_id
            )
          ) -
          Number(
            followedIds.includes(
              a.community_id
            )
          )
      );
    }

    return posts;

  }, [posts, followedIds, tab]);

  const recommendedCommunities =
    communities
      .filter(
        (community) =>
          !followedIds.includes(community.id)
      )
      .slice(0, 5);

  const activeRooms = posts
    .filter(
      (post) => post.audio_room_active
    )
    .slice(0, 4);

  const createPostCommunity =
    communities.find((community) =>
      followedIds.includes(community.id)
    );

  /* =========================
     Loading state
  ========================= */

  if (loading) {
    return (
      <div className="mx-auto max-w-[1280px] animate-pulse space-y-5">

        <div className="h-40 rounded-2xl bg-slate-200" />

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">

          <div className="space-y-5">
            <div className="h-20 rounded-2xl bg-white" />
            <div className="h-48 rounded-2xl bg-white" />
            <div className="h-48 rounded-2xl bg-white" />
          </div>

          <div className="space-y-5">
            <div className="h-72 rounded-2xl bg-white" />
            <div className="h-40 rounded-2xl bg-white" />
          </div>

        </div>

      </div>
    );
  }

  /* =========================
     Interface
  ========================= */

  return (
    <div className="mx-auto max-w-[1280px]">

      <AvatarFinalizeOnLogin />

      {/* Welcome banner */}

      <section className="relative mb-6 overflow-hidden rounded-2xl bg-gradient-to-r from-[#6354E8] to-[#8273F4] p-7 text-white">

        <img
          src="/brand/orbio-head.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute -right-4 -top-8 h-48 w-48 rotate-12 opacity-15"
        />

        <div className="relative z-10">

          <div className="mb-3 flex items-center gap-2 text-sm text-purple-100">

            <SparklesIcon className="h-5 w-5" />

            Your student space

          </div>

          <h1 className="text-3xl font-bold tracking-tight">

            Welcome
            {username ? `, ${username}` : ''}!

          </h1>

          <p className="mt-2 max-w-lg text-sm leading-relaxed text-purple-100">

            Connect with other students,
            explore communities and start
            learning together.

          </p>

        </div>

      </section>

      {/* Errors */}

      {(error || actionError) && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error || actionError}
        </div>
      )}

      {/* Dashboard layout */}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">

        {/* Main discussion feed */}

        <section className="min-w-0 space-y-5">

          {/* Feed heading */}

          <div className="flex flex-wrap items-center justify-between gap-3">

            <div>

              <h2 className="text-xl font-bold text-slate-900">
                Your feed
              </h2>

              <p className="mt-1 text-sm text-slate-500">

                Conversations from your
                student community

              </p>

            </div>

            <Link
              href="/explore"
              className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-[#6354E8] transition hover:bg-[#EEEBFF]"
            >

              <MapIcon className="h-5 w-5" />

              Explore

            </Link>

          </div>

          {/* Start discussion */}

          <Link
            href={
              createPostCommunity
                ? `/community/${createPostCommunity.id}/create-post`
                : '/explore'
            }
            className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-[#6354E8]"
          >

            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#EEEBFF] text-[#6354E8]">

              <PlusIcon className="h-5 w-5" />

            </div>

            <span className="flex-1 text-sm text-slate-500">

              {createPostCommunity
                ? 'Start a discussion...'
                : 'Join a community to start discussing'}

            </span>

            <ArrowRightIcon className="h-4 w-4 text-slate-400" />

          </Link>

          {/* Feed tabs */}

          <div className="flex flex-wrap gap-2">

            {[
              ['for-you', 'For you'],
              ['following', 'Following'],
              ['recent', 'Recent'],
            ].map(([value, label]) => (

              <button
                key={value}
                type="button"
                onClick={() =>
                  setTab(value as FeedTab)
                }
                aria-pressed={tab === value}
                className={`rounded-xl px-4 py-2.5 text-sm font-medium transition-colors ${
                  tab === value
                    ? 'bg-[#6354E8] text-white'
                    : 'bg-white text-slate-600 hover:bg-[#EEEBFF]'
                }`}
              >

                {label}

              </button>

            ))}

          </div>

          {/* Empty feed state */}

          {visiblePosts.length === 0 ? (

            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">

              <ChatBubbleLeftRightIcon className="mx-auto mb-4 h-10 w-10 text-slate-300" />

              <h3 className="font-semibold">
                No discussions yet
              </h3>

              <p className="mt-2 text-sm text-slate-500">

                Explore communities to
                discover conversations.

              </p>

              <Link
                href="/explore"
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#6354E8] px-4 py-2.5 text-sm font-medium text-white"
              >

                Explore communities

                <ArrowRightIcon className="h-4 w-4" />

              </Link>

            </div>

          ) : (

            /* Discussion cards */

            visiblePosts.map((post) => {

              const author =
                post.profiles?.username ??
                'Student';

              const community =
                communityMap.get(
                  post.community_id
                );

              const isSaved =
                savedPosts.has(post.id);

              const isBusy =
                busyPosts.has(post.id);

              return (

                <article
                  key={post.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-purple-200"
                >

                  {/* Post author and community */}

                  <div className="mb-4 flex items-center gap-3">

                    <UserAvatar
                      key={
                        post.profiles?.avatar_id ??
                        post.user_id
                      }
                      avatarId={
                        post.profiles?.avatar_id ??
                        null
                      }
                      username={author}
                    />

                    <div className="min-w-0">

                      <Link
                        href={`/community/${post.community_id}`}
                        className="text-sm font-semibold text-[#6354E8] hover:underline"
                      >

                        {community?.name ??
                          'Community'}

                      </Link>

                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">

                        <Link
                          href={`/user/${post.user_id}`}
                          className="hover:text-[#6354E8]"
                        >

                          {author}

                        </Link>

                        <span>·</span>

                        <span>

                          {post.created_at
                            ? new Date(
                                post.created_at
                              ).toLocaleDateString(
                                'en-GB'
                              )
                            : ''}

                        </span>

                      </div>

                    </div>

                  </div>

                  {/* Post content */}

                  <Link
                    href={`/post/${post.id}`}
                  >

                    <h3 className="text-lg font-semibold text-slate-900 hover:text-[#6354E8]">

                      {post.title}

                    </h3>

                  </Link>

                  <p className="mt-2 line-clamp-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-600">

                    {post.content}

                  </p>

                  {/* Post interaction controls */}

                  <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">

                    {/* Voting */}

                    <div className="flex items-center gap-1 rounded-full bg-slate-50 px-2 py-1">

                      <button
                        type="button"
                        disabled={isBusy}
                        aria-label="Upvote"
                        aria-pressed={
                          myVotes[post.id] ===
                          'upvote'
                        }
                        onClick={() =>
                          handleVote(
                            post.id,
                            'upvote'
                          )
                        }
                        className={`flex items-center gap-1 rounded-full px-2 py-1.5 text-xs disabled:opacity-50 ${
                          myVotes[post.id] ===
                          'upvote'
                            ? 'bg-[#EEEBFF] text-[#6354E8]'
                            : 'text-slate-500 hover:text-[#6354E8]'
                        }`}
                      >

                        <ArrowUpIcon className="h-4 w-4" />

                        <span>
                          {voteCounts[post.id]
                            ?.upvotes ?? 0}
                        </span>

                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        aria-label="Downvote"
                        aria-pressed={
                          myVotes[post.id] ===
                          'downvote'
                        }
                        onClick={() =>
                          handleVote(
                            post.id,
                            'downvote'
                          )
                        }
                        className={`flex items-center gap-1 rounded-full px-2 py-1.5 text-xs disabled:opacity-50 ${
                          myVotes[post.id] ===
                          'downvote'
                            ? 'bg-[#EEEBFF] text-[#6354E8]'
                            : 'text-slate-500 hover:text-[#6354E8]'
                        }`}
                      >

                        <ArrowDownIcon className="h-4 w-4" />

                        <span>
                          {voteCounts[post.id]
                            ?.downvotes ?? 0}
                        </span>

                      </button>

                    </div>

                    {/* Discussion link */}

                    <Link
                      href={`/post/${post.id}`}
                      className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium text-slate-500 hover:bg-slate-50 hover:text-[#6354E8]"
                    >

                      <ChatBubbleLeftRightIcon className="h-5 w-5" />

                      Discuss

                    </Link>

                    {/* Bookmark */}

                    <button
                      type="button"
                      disabled={isBusy}
                      aria-pressed={isSaved}
                      onClick={() =>
                        handleSave(post.id)
                      }
                      className={`flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium transition-colors disabled:opacity-50 ${
                        isSaved
                          ? 'bg-[#EEEBFF] text-[#6354E8]'
                          : 'text-slate-500 hover:bg-slate-50 hover:text-[#6354E8]'
                      }`}
                    >

                      {isSaved ? (

                        <BookmarkSolidIcon className="h-5 w-5" />

                      ) : (

                        <BookmarkIcon className="h-5 w-5" />

                      )}

                      {isSaved ? 'Saved' : 'Save'}

                    </button>

                    {/* Live chat */}

                    {post.has_live_chat &&
                      post.live_chat_status ===
                        'active' && (

                        <Link
                          href={`/chat/${post.id}`}
                          className="ml-auto rounded-lg bg-[#EEEBFF] px-3 py-2 text-sm font-medium text-[#6354E8]"
                        >

                          Enter live chat

                        </Link>

                      )}

                  </div>

                </article>

              );
            })

          )}

        </section>

        {/* Right sidebar */}

        <aside className="space-y-5">

          {/* Explore communities panel */}

          <section className="rounded-2xl border border-slate-200 bg-white p-5">

            <div className="mb-5 flex items-center gap-2">

              <UserGroupIcon className="h-5 w-5 text-[#6354E8]" />

              <h2 className="font-semibold text-slate-900">

                Explore communities

              </h2>

            </div>

            <div className="space-y-4">

              {recommendedCommunities.length ===
                0 && (

                <p className="text-sm text-slate-500">

                  No additional public
                  communities to explore.

                </p>

              )}

              {recommendedCommunities.map(
                (community, index) => (

                  <Link
                    key={community.id}
                    href={`/community/${community.id}`}
                    className="group flex items-start gap-3"
                  >

                    <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl font-semibold ${
                      communityColours[
                        index %
                          communityColours.length
                      ]
                    }`}>

                      {community.name
                        .charAt(0)
                        .toUpperCase()}

                    </div>

                    <div className="min-w-0 flex-1">

                      <h3 className="break-words text-sm font-semibold text-slate-800 group-hover:text-[#6354E8]">

                        {community.name}

                      </h3>

                      <p className="mt-1 line-clamp-2 text-xs text-slate-500">

                        {community.description ??
                          'Student community'}

                      </p>

                    </div>

                    <ArrowRightIcon className="mt-2 h-4 w-4 shrink-0 text-slate-400" />

                  </Link>

                )
              )}

            </div>

            {/* Dedicated Explore page link */}

            <Link
              href="/explore"
              className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-sm font-semibold text-[#6354E8] hover:underline"
            >

              Explore all communities

              <ArrowRightIcon className="h-4 w-4" />

            </Link>

          </section>

          {/* Active study rooms */}

          <section className="rounded-2xl border border-slate-200 bg-white p-5">

            <div className="mb-4 flex items-center gap-2">

              <MicrophoneIcon className="h-5 w-5 text-[#6354E8]" />

              <h2 className="font-semibold text-slate-900">

                Active study rooms

              </h2>

            </div>

            {activeRooms.length === 0 ? (

              <div className="rounded-xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-500">

                No active study rooms in the
                current feed.

              </div>

            ) : (

              <div className="space-y-3">

                {activeRooms.map((room) => (

                  <Link
                    key={room.id}
                    href={`/audio/${room.id}`}
                    className="block rounded-xl bg-slate-50 p-3 transition-colors hover:bg-[#EEEBFF]"
                  >

                    <div className="flex items-center gap-2">

                      <span className="h-2 w-2 rounded-full bg-emerald-500" />

                      <span className="text-xs font-medium text-emerald-600">

                        LIVE

                      </span>

                    </div>

                    <h3 className="mt-2 text-sm font-semibold">

                      {room.title}

                    </h3>

                    <p className="mt-1 text-xs text-[#6354E8]">

                      Enter study room

                    </p>

                  </Link>

                ))}

              </div>

            )}

          </section>

          {/* Create community panel */}

          <section className="rounded-2xl bg-[#EEEBFF] p-5">

            <AcademicCapIcon className="mb-3 h-7 w-7 text-[#6354E8]" />

            <h3 className="font-semibold text-slate-900">

              Bring students together

            </h3>

            <p className="mt-2 text-sm leading-relaxed text-slate-600">

              Create a space for your subject,
              interests or study group.

            </p>

            <Link
              href="/create-community"
              className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#6354E8]"
            >

              Create community

              <ArrowRightIcon className="h-4 w-4" />

            </Link>

          </section>

        </aside>

      </div>

    </div>
  );
}

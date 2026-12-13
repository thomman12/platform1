'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowUpIcon, ArrowDownIcon, BookmarkIcon, ChatBubbleLeftRightIcon, PlusIcon, MicrophoneIcon, UserGroupIcon, Cog6ToothIcon, ShieldCheckIcon, ArrowLeftIcon } from '@heroicons/react/24/outline';
import { BookmarkIcon as BookmarkSolidIcon } from '@heroicons/react/24/solid';
import Image from 'next/image';
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';
import type { Database } from '@/types/supabase';
import { useFollowedStore } from '@/lib/followedStore';

/* =========================
   Local types
========================= */
type Visibility = 'public' | 'restricted' | 'private';

type Community = {
  id: string;
  name: string;
  description: string | null;
  visibility: Visibility;
  creator_id: string;
  banner_path?: string | null;
  banner_alt?: string | null;
  banner_updated_at?: string | null;
  /** Hidden from Explore/search */
  is_hidden?: boolean | null;
  /** Archived (owner/mods only can view) */
  is_archived?: boolean | null;
};

type PostWithAuthor = Database['public']['Tables']['posts']['Row'] & {
  profiles: { username: string | null; avatar_id: string | null } | null;
  has_live_chat: boolean | null;
  live_chat_status: 'active' | 'ended' | null;
  audio_room_active?: boolean | null;
};

type VoteCount = Record<string, { upvotes: number; downvotes: number }>;

/* =========================
   Avatar helper
========================= */
const AVATAR_THUMBS: Record<string, string> = {
  a1: '/avatars/thumbs/a1-thumb.png',
  a2: '/avatars/thumbs/a2-thumb.png',
  a3: '/avatars/thumbs/a3-thumb.png',
  a4: '/avatars/thumbs/a4-thumb.png',
  a5: '/avatars/thumbs/a5-thumb.png',
  a6: '/avatars/thumbs/a6-thumb.png',
  a7: '/avatars/thumbs/a7-thumb.png',
  a8: '/avatars/thumbs/a8-thumb.png',
  a9: '/avatars/thumbs/a9-thumb.png',
  a10: '/avatars/thumbs/a10-thumb.png',
  a11: '/avatars/thumbs/a11-thumb.png',
};
const resolveAvatarThumb = (id?: string | null) => (id ? AVATAR_THUMBS[id] ?? null : null);

function Avatar({
  username,
  avatarId,
  size = 28,
}: {
  username?: string | null;
  avatarId?: string | null;
  size?: number;
}) {
  const src = resolveAvatarThumb(avatarId);
  if (src) {
    return (
      <Image
        src={src}
        alt={username ?? 'avatar'}
        width={size}
        height={size}
        className="rounded-full object-cover"
      />
    );
  }
  const initial = (username ?? '?').trim().charAt(0).toUpperCase() || '?';
  return (
    <div
      style={{ width: size, height: size }}
      className="rounded-full bg-purple-600 text-white grid place-items-center text-xs font-semibold"
      aria-label="avatar"
    >
      {initial}
    </div>
  );
}

/* =========================
   Page
========================= */
export default function CommunityPage() {
  const supabase = createClientComponentClient<Database>();
  const router = useRouter();
  const params = useParams();
  const communityId = (params.id as string) ?? '';

  const [community, setCommunity] = useState<Community | null>(null);
  const [posts, setPosts] = useState<PostWithAuthor[]>([]);
  const [loading, setLoading] = useState(true);

  const [userId, setUserId] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [membership, setMembership] = useState<'approved' | 'pending' | 'banned' | 'none'>('none');
  const [role, setRole] = useState<'owner' | 'moderator' | 'member' | null>(null);

  // Moderation queue count (pending posts)
  const [pendingCount, setPendingCount] = useState<number | null>(null);

  // votes/saves
  const [voteCounts, setVoteCounts] = useState<VoteCount>({});
  const [savedPosts, setSavedPosts] = useState<Set<string>>(new Set());
  const [errorText, setErrorText] = useState<string | null>(null);

  // Join button guard
  const [joinBusy, setJoinBusy] = useState(false);

  // sidebar store (for instant updates)
  const { addFollowed, followed } = useFollowedStore();

  const BUCKET = 'community-banners';

  /* ---- Auth bootstrap (resolve once) ---- */
  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getUser();
      const uid = data?.user?.id ?? null;
      setUserId(uid);

      if (uid) {
        const { data: prof } = await supabase
          .from('profiles')
          .select('id')
          .eq('id', uid)
          .maybeSingle();
        setProfileId(prof?.id ?? null);
      }
      setAuthReady(true);
    })();
  }, [supabase]);

  /* ---- Load community and my membership/role (after auth resolved) ---- */
  useEffect(() => {
    if (!communityId || !authReady) return;

    (async () => {
      setLoading(true);
      setErrorText(null);

      // Community metadata (includes is_hidden + is_archived)
      const { data: comm, error: ce } = await supabase
        .from('communities')
        .select(
          'id, name, description, visibility, creator_id, banner_path, banner_alt, banner_updated_at, is_hidden, is_archived'
        )
        .eq('id', communityId)
        .single();

      if (ce || !comm) {
        setErrorText('Failed to load community.');
        setCommunity(null);
        setLoading(false);
        return;
      }
      const c = comm as unknown as Community;
      setCommunity(c);

      // My membership + role (only if logged in)
      if (userId) {
        const { data: mem } = await supabase
          .from('community_members')
          .select('status, role')
          .eq('community_id', communityId)
          .eq('profile_id', userId)
          .maybeSingle();

        if (mem?.status === 'approved') setMembership('approved');
        else if (mem?.status === 'pending') setMembership('pending');
        else if (mem?.status === 'banned') setMembership('banned');
        else setMembership('none');

        setRole((mem?.role as 'owner' | 'moderator' | 'member') ?? null);
      } else {
        setMembership('none');
        setRole(null);
      }

      setLoading(false);
    })();
  }, [communityId, supabase, userId, authReady]);

  /* ---- Derived perms (owner computed, not stored) ---- */
  const isOwner = useMemo(
    () => !!userId && !!community && community.creator_id === userId,
    [userId, community]
  );
  const isAdmin = isOwner || role === 'moderator';

  /* ---- Banner URL with cache-bust ---- */
  const bannerUrl = useMemo(() => {
    if (!community?.banner_path) return null;
    const { data } = supabase.storage.from(BUCKET).getPublicUrl(community.banner_path);
    const bust = community.banner_updated_at ? `?v=${encodeURIComponent(community.banner_updated_at)}` : '';
    return data.publicUrl ? data.publicUrl + bust : null;
  }, [community?.banner_path, community?.banner_updated_at, supabase]);

  /* ---- Permissions ---- */
  // Who can view this community at all?
  const canViewCommunity = useMemo(() => {
    if (!community) return false;
    if (community.is_archived) {
      // Archived: ONLY owner/moderators can view
      return isAdmin;
    }
    // Not archived: usual visibility flow
    if (community.visibility === 'public') return true;
    return isOwner || membership === 'approved';
  }, [community, isAdmin, isOwner, membership]);

  // Posts visibility equals community visibility in this page
  const canSeePosts = canViewCommunity;

  // Who can create a post from this page?
  const canCreatePost = useMemo(() => {
  if (!community) return false;

  // Archived: only owner/mods may create
  if (community.is_archived) return isAdmin;

  // Restricted (join-by-request) but not archived: only owner/mods may create
  if (community.visibility === 'restricted') return isAdmin;

  // Public/Private (not archived): owner or approved members may create
  return isOwner || membership === 'approved';
}, [community, isAdmin, isOwner, membership]);

  /* ---- Load posts (respect moderation for non-admins) ---- */
  useEffect(() => {
    if (!community || !canSeePosts) {
      setPosts([]);
      return;
    }
    (async () => {
      try {
        let q = supabase
          .from('posts')
          .select(`
            id, title, content, visibility, created_at, user_id, community_id,
            status, approved_by, approved_at, mod_notes,
            has_live_chat, live_chat_status, audio_room_active,
            profiles:profiles!user_id (username, avatar_id)
          `)
          .eq('community_id', community.id)
          .order('created_at', { ascending: false });

        if (!isAdmin) {
          q = q.eq('status', 'published');
        }

        const { data } = await q.throwOnError();

        const normalized: PostWithAuthor[] = (data ?? []).map((row: any) => ({
          ...row,
          profiles: Array.isArray(row.profiles) ? row.profiles[0] ?? null : row.profiles ?? null,
        }));

        setPosts(normalized);
      } catch (e: any) {
        console.error('Posts fetch error:', e);
        setErrorText(e?.message || 'Failed to load posts.');
      }
    })();
  }, [community, canSeePosts, supabase, isAdmin]);

  /* ---- Realtime reflect status/chat changes ---- */
  useEffect(() => {
    if (!community || !canSeePosts) return;

    const ch = supabase
      .channel(`posts-status-${community.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'posts', filter: `community_id=eq.${community.id}` },
        (payload) => {
          const updated = payload.new as Partial<PostWithAuthor> & { id: string };
          setPosts((prev) =>
            prev.filter((p) => isAdmin || p.id !== updated.id || updated.status === undefined || updated.status === 'published').map((p) =>
              p.id === updated.id
                ? {
                    ...p,
                    live_chat_status:
                      (updated.live_chat_status as 'active' | 'ended' | null) ?? p.live_chat_status,
                    has_live_chat: (updated.has_live_chat as boolean | null) ?? p.has_live_chat,
                    audio_room_active:
                      (updated.audio_room_active as boolean | null) ?? p.audio_room_active,
                    status: (updated as any).status ?? (p as any).status,
                  }
                : p
            )
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(ch);
    };
  }, [community, canSeePosts, supabase, isAdmin]);

  /* ---- Saved posts (if logged in) ---- */
  useEffect(() => {
    if (!profileId || posts.length === 0) return;
    (async () => {
      const { data, error } = await supabase
        .from('saved_posts')
        .select('sp_post_id')
        .eq('sp_profile_id', profileId);

      if (error) {
        console.error('Saved posts fetch error:', error);
        return;
      }
      setSavedPosts(new Set((data ?? []).map((r) => r.sp_post_id)));
    })();
  }, [profileId, posts.length, supabase]);

  /* ---- Votes ---- */
  useEffect(() => {
    (async () => {
      if (posts.length === 0) {
        setVoteCounts({});
        return;
      }
      const ids = posts.map((p) => p.id);
      const { data, error } = await supabase
        .from('post_votes')
        .select('post_id, vote_type')
        .in('post_id', ids);

      if (error) {
        console.error('Votes fetch error:', error);
        return;
      }

      const counts: VoteCount = {};
      (data ?? []).forEach((v) => {
        counts[v.post_id] ??= { upvotes: 0, downvotes: 0 };
        if (v.vote_type === 'upvote') counts[v.post_id].upvotes++;
        else counts[v.post_id].downvotes++;
      });
      setVoteCounts(counts);
    })();
  }, [posts, supabase]);

  /* ---- Moderation: pending count + realtime ---- */
  const loadPendingCount = async () => {
    if (!community || !isAdmin) {
      setPendingCount(null);
      return;
    }
    const { count, error } = await supabase
      .from('posts')
      .select('id', { count: 'exact', head: true })
      .eq('community_id', community.id)
      .eq('status', 'pending' as any);

    if (!error) setPendingCount(count ?? 0);
  };

  useEffect(() => {
    loadPendingCount();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [community?.id, isAdmin]);

  useEffect(() => {
    if (!community || !isAdmin) return;

    const ch = supabase
      .channel(`mod-count-${community.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'posts', filter: `community_id=eq.${community.id}` },
        () => loadPendingCount()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(ch);
    };
  }, [community?.id, isAdmin, supabase]);

  /* ---- Actions: join/request (via RPC), vote, save ---- */
  const handleJoin = async () => {
    if (!community || joinBusy) return;
    if (!userId) { router.push('/login'); return; }
    if (isOwner) return; // owners don't join
    if (community.is_archived) {
      alert('This community is archived. Joining is disabled.');
      return;
    }

    setJoinBusy(true);
    try {
      const { data, error } = await supabase.rpc('join_community', {
        p_community: community.id,
      });

      if (error) {
        console.error('Join failed:', error.message);
        alert(`Join failed: ${error.message}`);
        return;
      }

      const status = (data as any)?.status as
        | 'approved'
        | 'pending'
        | 'banned'
        | undefined;

      if (status) setMembership(status);

      if (status === 'approved') {
        if (!followed.find((c) => c.id === community.id)) {
          addFollowed({
            id: community.id,
            name: community.name,
            description: community.description ?? '',
          });
        }
      } else if (status === 'pending') {
        alert('Join request sent ✅');
      } else if (status === 'banned') {
        alert('You are banned from this community.');
      }
    } finally {
      setJoinBusy(false);
    }
  };

  const handleVote = async (postId: string, type: 'upvote' | 'downvote') => {
    if (!profileId) return alert('Please login to vote.');

    const { data: existing } = await supabase
      .from('post_votes')
      .select('*')
      .eq('profile_id', profileId)
      .eq('post_id', postId)
      .maybeSingle();

    if (existing) {
      if (existing.vote_type === type) {
        const { error } = await supabase.from('post_votes').delete().eq('id', existing.id);
        if (error) return alert(error.message);
      } else {
        const { error } = await supabase.from('post_votes').update({ vote_type: type }).eq('id', existing.id);
        if (error) return alert(error.message);
      }
    } else {
      const { error } = await supabase.from('post_votes').upsert(
        [{ profile_id: profileId, post_id: postId, vote_type: type }],
        { onConflict: 'profile_id, post_id' }
      );
      if (error) return alert(error.message);
    }

    const { data } = await supabase
      .from('post_votes')
      .select('vote_type')
      .eq('post_id', postId);
    const up = (data ?? []).filter((v) => v.vote_type === 'upvote').length;
    const down = (data ?? []).filter((v) => v.vote_type === 'downvote').length;
    setVoteCounts((prev) => ({ ...prev, [postId]: { upvotes: up, downvotes: down } }));
  };

  const handleSave = async (postId: string) => {
    if (!profileId) return alert('Please login to save posts.');
    if (savedPosts.has(postId)) {
      const { error } = await supabase
        .from('saved_posts')
        .delete()
        .eq('sp_profile_id', profileId)
        .eq('sp_post_id', postId);
      if (error) return alert(error.message);
      const s = new Set(savedPosts);
      s.delete(postId);
      setSavedPosts(s);
    } else {
      const { error } = await supabase
        .from('saved_posts')
        .insert([{ sp_profile_id: profileId, sp_post_id: postId }]);
      if (error) return alert(error.message);
      const s = new Set(savedPosts);
      s.add(postId);
      setSavedPosts(s);
    }
  };

  /* ---- Helpers ---- */
  const joinLabel = useMemo(() => {
    if (community?.is_archived) return 'Join (archived)';
    if (membership === 'approved') return 'Joined';
    if (membership === 'pending') return 'Pending';
    return community?.visibility === 'public' ? 'Join' : 'Request';
  }, [membership, community]);

  const canClickJoin = !community?.is_archived && !isOwner && membership === 'none';
  const preview = (t?: string | null, n = 180) =>
    (t ?? '').length > n ? (t ?? '').slice(0, n) + '…' : (t ?? '');

  /* ---- UI states ---- */
  if (loading || !authReady) return <div className="mx-auto max-w-[1280px] animate-pulse space-y-6"><div className="h-56 rounded-2xl bg-slate-200"/><div className="h-40 rounded-2xl bg-white"/></div>;
  if (errorText || !community) return <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-8"><h1 className="text-xl font-bold">Community unavailable</h1><p className="mt-2 text-slate-500">{errorText || 'Community not found'}</p><Link href="/explore" className="mt-4 inline-block text-[#6354E8]">Back to Explore</Link></div>;
  if (community.is_archived && !isAdmin) return <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-8"><h1 className="text-xl font-bold">Community archived</h1><p className="mt-2 text-slate-500">Only the owner and moderators can view this community.</p><Link href="/home" className="mt-4 inline-block text-[#6354E8]">Back to Home</Link></div>;

  const rooms = canSeePosts ? posts.filter(p => p.status === 'published' && p.audio_room_active) : [];
  const memberLabel = isOwner ? 'Owner' : membership === 'approved' ? 'Joined' : membership === 'pending' ? 'Request pending' : membership === 'banned' ? 'Banned' : 'Not joined';

  return (
    <div className="mx-auto max-w-[1280px]">
      <Link href="/explore" className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-[#6354E8]"><ArrowLeftIcon className="h-4 w-4"/> Explore communities</Link>

      <section className="relative isolate mb-6 overflow-hidden rounded-2xl bg-gradient-to-r from-[#6354E8] to-[#8273F4] text-white">
        {bannerUrl && <img src={bannerUrl} alt={community.banner_alt || community.name + ' banner'} className="absolute inset-0 -z-20 h-full w-full object-cover"/>}
        {bannerUrl && <div className="absolute inset-0 -z-10 bg-black/60"/>}
        {!bannerUrl && <img src="/brand/orbio-head.svg" alt="" aria-hidden="true" className="pointer-events-none absolute -right-5 -top-8 h-52 w-52 rotate-12 opacity-15"/>}
        <div className="relative p-6 md:p-8">
          <div className="flex flex-wrap items-start gap-4">
            <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-white/90 text-3xl font-bold text-[#6354E8]">{community.name.charAt(0).toUpperCase()}</div>
            <div className="min-w-0 flex-1">
              <p className="mb-1 text-xs font-semibold uppercase tracking-widest text-white/80">Student community</p>
              <h1 className="break-words text-2xl font-bold tracking-tight md:text-3xl">{community.name}</h1>
              {community.description && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/90">{community.description}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-medium capitalize">{community.visibility}</span>
                {community.is_hidden && <span className="rounded-full bg-black/30 px-3 py-1 text-xs">Hidden</span>}
                {community.is_archived && <span className="rounded-full bg-red-700 px-3 py-1 text-xs">Archived</span>}
              </div>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            {isOwner && <span className="rounded-xl bg-white/20 px-4 py-2 text-sm font-semibold">Owner</span>}
            {!isOwner && !community.is_archived && <button type="button" onClick={handleJoin} disabled={!canClickJoin || joinBusy} className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-[#6354E8] hover:bg-purple-50 disabled:cursor-default disabled:opacity-70">{joinBusy ? 'Please wait…' : membership === 'banned' ? 'Banned' : joinLabel}</button>}
            {isAdmin && <Link href={`/community/${community.id}/admin/moderation`} className="rounded-xl bg-white/20 px-4 py-2 text-sm font-medium hover:bg-white/30">Moderate{pendingCount !== null ? ` (${pendingCount})` : ''}</Link>}
            {isAdmin && <Link href={`/community/${community.id}/admin`} className="flex items-center gap-2 rounded-xl bg-white/20 px-4 py-2 text-sm font-medium hover:bg-white/30"><ShieldCheckIcon className="h-4 w-4"/> Admin</Link>}
            {isOwner && <Link href={`/community/${community.id}/admin/settings`} className="flex items-center gap-2 rounded-xl bg-white/20 px-4 py-2 text-sm font-medium hover:bg-white/30"><Cog6ToothIcon className="h-4 w-4"/> Settings</Link>}
          </div>
        </div>
      </section>

      {community.is_hidden && <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">This community is hidden from Explore and search. Direct links still work.</div>}
      {community.is_archived && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">This community is archived and visible only to its owner and moderators.</div>}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section className="min-w-0 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-xl font-bold text-slate-900">Discussions</h2><p className="mt-1 text-sm text-slate-500">Share ideas and learn with your community.</p></div>
            {canCreatePost && <Link href={`/community/${community.id}/create-post`} className="inline-flex items-center gap-2 rounded-xl bg-[#6354E8] px-4 py-3 text-sm font-semibold text-white hover:bg-[#5143CE]"><PlusIcon className="h-5 w-5"/> Create post</Link>}
          </div>
          {!canSeePosts ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center"><UserGroupIcon className="mx-auto mb-3 h-10 w-10 text-slate-300"/><h3 className="font-semibold">Members only</h3><p className="mt-2 text-sm text-slate-500">Become an approved member to view discussions.</p></div>
          ) : posts.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center"><ChatBubbleLeftRightIcon className="mx-auto mb-3 h-10 w-10 text-slate-300"/><h3 className="font-semibold">No discussions yet</h3><p className="mt-2 text-sm text-slate-500">Be the first to start a conversation.</p></div>
          ) : posts.map(post => {
            const saved = savedPosts.has(post.id);
            const chatLabel = post.live_chat_status === 'active' ? 'Enter live chat' : post.live_chat_status === 'ended' ? 'View live chat' : 'Start live chat';
            return (
              <article key={post.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-4 flex items-center gap-3">
                  <Avatar username={post.profiles?.username} avatarId={post.profiles?.avatar_id} size={44}/>
                  <div className="min-w-0">
                    <Link href={`/user/${post.user_id}`} className="text-sm font-semibold text-[#6354E8] hover:underline">{post.profiles?.username ?? 'Student'}</Link>
                    <p className="mt-1 text-xs text-slate-500">{post.created_at ? new Date(post.created_at).toLocaleDateString('en-GB') : ''}</p>
                  </div>
                  {isAdmin && post.status && post.status !== 'published' && <span className={`ml-auto rounded-full px-3 py-1 text-xs font-medium ${post.status === 'pending' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-700'}`}>{post.status}</span>}
                </div>
                <Link href={`/post/${post.id}`}><h3 className="break-words text-lg font-semibold text-slate-900 hover:text-[#6354E8]">{post.title}</h3></Link>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-600">{preview(post.content, 400)}</p>
                <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
                  <div className="flex items-center gap-1 rounded-full bg-slate-50 px-2 py-1">
                    <button type="button" onClick={() => handleVote(post.id, 'upvote')} aria-label="Upvote" className="flex items-center gap-1 rounded-full px-2 py-1.5 text-xs text-slate-500 hover:text-[#6354E8]"><ArrowUpIcon className="h-4 w-4"/>{voteCounts[post.id]?.upvotes ?? 0}</button>
                    <button type="button" onClick={() => handleVote(post.id, 'downvote')} aria-label="Downvote" className="flex items-center gap-1 rounded-full px-2 py-1.5 text-xs text-slate-500 hover:text-[#6354E8]"><ArrowDownIcon className="h-4 w-4"/>{voteCounts[post.id]?.downvotes ?? 0}</button>
                  </div>
                  <Link href={`/post/${post.id}`} className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-500 hover:text-[#6354E8]"><ChatBubbleLeftRightIcon className="h-5 w-5"/> Discuss</Link>
                  <button type="button" onClick={() => handleSave(post.id)} aria-pressed={saved} className={`flex items-center gap-2 rounded-lg px-2 py-2 text-sm ${saved ? 'bg-[#EEEBFF] text-[#6354E8]' : 'text-slate-500 hover:text-[#6354E8]'}`}>{saved ? <BookmarkSolidIcon className="h-5 w-5"/> : <BookmarkIcon className="h-5 w-5"/>}{saved ? 'Saved' : 'Save'}</button>
                  {post.has_live_chat && <Link href={`/chat/${post.id}`} className="ml-auto rounded-lg bg-[#EEEBFF] px-3 py-2 text-sm font-medium text-[#6354E8]">{chatLabel}</Link>}
                </div>
              </article>
            );
          })}
        </section>
        <aside className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="mb-3 flex items-center gap-2 font-semibold text-slate-900"><UserGroupIcon className="h-5 w-5 text-[#6354E8]"/> About community</h2>
            <p className="mb-5 break-words text-sm leading-relaxed text-slate-600">{community.description || 'A space for students to connect and learn together.'}</p>
            <dl className="space-y-3 border-t border-slate-100 pt-4 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Visibility</dt><dd className="font-medium capitalize text-slate-800">{community.visibility}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Membership</dt><dd className="font-medium text-[#6354E8]">{memberLabel}</dd></div>
            </dl>
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="mb-4 flex items-center gap-2 font-semibold text-slate-900"><MicrophoneIcon className="h-5 w-5 text-[#6354E8]"/> Study rooms</h2>
            {rooms.length === 0 ? <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No active study rooms to display.</p> : <div className="space-y-3">{rooms.map(room => <Link key={room.id} href={`/audio/${room.id}`} className="block rounded-xl bg-slate-50 p-3 hover:bg-[#EEEBFF]"><span className="text-xs font-medium text-emerald-600">LIVE</span><p className="mt-1 text-sm font-semibold">{room.title}</p><p className="mt-1 text-xs text-[#6354E8]">Enter study room</p></Link>)}</div>}
          </section>
        </aside>
      </div>
    </div>
  );
}

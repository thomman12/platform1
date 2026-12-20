'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeftIcon, ArrowUpIcon, ArrowDownIcon, BookmarkIcon, ChatBubbleLeftRightIcon, MicrophoneIcon } from '@heroicons/react/24/outline';
import { BookmarkIcon as BookmarkSolidIcon } from '@heroicons/react/24/solid';
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';
import { Database } from '@/types/supabase';
import ReportButton from '@/app/components/ReportButton';
/* ---------- map preset avatar ids -> thumb paths ---------- */
const AVATAR_THUMBS: Record<string, string> = {
  a1:  '/avatars/thumbs/a1-thumb.png',
  a2:  '/avatars/thumbs/a2-thumb.png',
  a3:  '/avatars/thumbs/a3-thumb.png',
  a4:  '/avatars/thumbs/a4-thumb.png',
  a5:  '/avatars/thumbs/a5-thumb.png',
  a6:  '/avatars/thumbs/a6-thumb.png',
  a7:  '/avatars/thumbs/a7-thumb.png',
  a8:  '/avatars/thumbs/a8-thumb.png',
  a9:  '/avatars/thumbs/a9-thumb.png',
  a10: '/avatars/thumbs/a10-thumb.png',
  a11: '/avatars/thumbs/a11-thumb.png',
};
function resolveAvatarThumb(id?: string | null) {
  if (!id) return null;
  return AVATAR_THUMBS[id] ?? null;
}

/* ---------- types ---------- */
type PostRow = Database['public']['Tables']['posts']['Row'] & {
  profiles: { username: string | null; avatar_id: string | null } | null;
  has_live_chat: boolean | null;
  live_chat_status: 'active' | 'ended' | null;
};

export default function PostDetailPage() {
  const supabase = createClientComponentClient<Database>();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const postId = params.id as string;

  const [post, setPost] = useState<PostRow | null>(null);
  const [liveStatus, setLiveStatus] = useState<'active' | 'ended' | null>(null);

  const [me, setMe] = useState<string | null>(null);
  const [voteCounts, setVoteCounts] = useState({ upvotes: 0, downvotes: 0 });
  const [userVote, setUserVote] = useState<'upvote' | 'downvote' | null>(null);
  const [saved, setSaved] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // who am I (only needed to color vote/save buttons)
  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) setMe(user.id);
    })();
  }, [supabase]);

  // Fetch post (include avatar_id) and subscribe to updates
  useEffect(() => {
    if (!postId) return;

    const fetchPost = async () => {
      const { data, error } = await supabase
        .from('posts')
        .select(`
          id, title, content, created_at, community_id, user_id,
          has_live_chat, live_chat_status,
          profiles:profiles!user_id ( username, avatar_id )
        `)
        .eq('id', postId)
        .single();

    if (error) {
        console.error('post fetch error:', error);
        setLoadError('This discussion could not be loaded.');
        return;
      }

      if (data) {
        const normalized: PostRow = {
          ...(data as any),
          profiles: Array.isArray((data as any).profiles)
            ? (data as any).profiles[0] ?? null
            : (data as any).profiles ?? null,
        };
        setPost(normalized);
        setLiveStatus((data as any).live_chat_status ?? null);
      }
    };

    fetchPost();

    // live updates for has_live_chat & live_chat_status
    const ch = supabase
      .channel(`post-status-${postId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'posts', filter: `id=eq.${postId}` },
        (payload) => {
          const nextLS = (payload.new as any).live_chat_status ?? null;
          const nextHas = (payload.new as any).has_live_chat ?? null;
          setLiveStatus(nextLS);
          setPost(prev =>
            prev ? { ...prev, has_live_chat: nextHas } as PostRow : prev
          );
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(ch); };
  }, [postId, supabase]);

  // Votes + saved
  useEffect(() => {
    const fetchExtras = async () => {
      // votes
      const { data: votes } = await supabase
        .from('post_votes')
        .select('vote_type, profile_id')
        .eq('post_id', postId);

      if (votes) {
        const up = votes.filter(v => v.vote_type === 'upvote').length;
        const down = votes.filter(v => v.vote_type === 'downvote').length;
        setVoteCounts({ upvotes: up, downvotes: down });
        if (me) {
          const mine = votes.find(v => v.profile_id === me);
          setUserVote(mine ? (mine.vote_type as 'upvote' | 'downvote') : null);
        }
      }

      // saved state
      if (me) {
        const { data: savedRow } = await supabase
          .from('saved_posts')
          .select('id')
          .eq('sp_post_id', postId)
          .eq('sp_profile_id', me)
          .maybeSingle();
        setSaved(!!savedRow);
      }
    };

    if (postId) fetchExtras();
  }, [postId, me, supabase]);

  const handleVote = async (type: 'upvote' | 'downvote') => {
    if (!me) return alert('Please login to vote.');
    if (busy) return;
    setBusy(true);
    setActionError(null);
    try {
      const result = userVote === type
        ? await supabase.from('post_votes').delete().match({ post_id: postId, profile_id: me })
        : await supabase.from('post_votes').upsert(
            [{ post_id: postId, profile_id: me, vote_type: type }],
            { onConflict: 'post_id, profile_id' }
          );
      if (result.error) throw result.error;
      setUserVote(userVote === type ? null : type);
      const { data, error } = await supabase.from('post_votes').select('vote_type').eq('post_id', postId);
      if (error) throw error;
      setVoteCounts({
        upvotes: (data ?? []).filter(v => v.vote_type === 'upvote').length,
        downvotes: (data ?? []).filter(v => v.vote_type === 'downvote').length,
      });
    } catch (err) {
      console.error(err);
      setActionError('Unable to update voting information. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveToggle = async () => {
    if (!me) return alert('Please login to save posts.');
    if (busy) return;
    setBusy(true);
    setActionError(null);
    try {
      const result = saved
        ? await supabase.from('saved_posts').delete().match({ sp_post_id: postId, sp_profile_id: me })
        : await supabase.from('saved_posts').insert([{ sp_post_id: postId, sp_profile_id: me }]);
      if (result.error) throw result.error;
      setSaved(!saved);
    } catch (err) {
      console.error(err);
      setActionError('Unable to update your saved posts.');
    } finally {
      setBusy(false);
    }
  };

  if (!post || loadError) {
    return (
      <div className="mx-auto max-w-[1080px]">
        <Link href="/home" className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-[#6354E8]"><ArrowLeftIcon className="h-4 w-4"/> Back to feed</Link>
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-slate-600">
          {loadError || 'Loading discussion…'}
        </div>
      </div>
    );
  }

  const authorName = post.profiles?.username ?? 'Unknown';
  const authorThumb = resolveAvatarThumb(post.profiles?.avatar_id);
  const authorInitial = authorName.trim().charAt(0).toUpperCase() || '?';
  const showChat = !!post.has_live_chat;
  const chatEnded = liveStatus === 'ended';
  const chatLabel = chatEnded ? 'View live chat' : liveStatus === 'active' ? 'Enter live chat' : 'Live chat';

  return (
    <div className="mx-auto max-w-[1080px]">
      <Link href={`/community/${post.community_id}`} className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-[#6354E8]">
        <ArrowLeftIcon className="h-4 w-4"/> Back to community
      </Link>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <article className="min-w-0 self-start rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
          <div className="mb-5 flex items-center gap-3">
            <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full border border-slate-200 bg-[#EEEBFF] font-semibold text-[#6354E8]">
              {authorThumb ? <img src={authorThumb} alt={`${authorName}'s avatar`} className="h-full w-full object-cover"/> : authorInitial}
            </div>
            <div>
              <Link href={`/user/${post.user_id}`} className="text-sm font-semibold text-[#6354E8] hover:underline">{authorName}</Link>
              <p className="mt-1 text-xs text-slate-500">{post.created_at ? new Date(post.created_at).toLocaleString('en-GB') : ''}</p>
            </div>
          </div>

          <h1 className="break-words text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">{post.title}</h1>
          <p className="mt-5 whitespace-pre-wrap break-words text-base leading-relaxed text-slate-700">{post.content}</p>

          <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
            <div className="flex items-center gap-1 rounded-full bg-slate-50 px-2 py-1">
              <button type="button" disabled={busy} aria-label="Upvote" aria-pressed={userVote === 'upvote'} onClick={() => handleVote('upvote')} className={`flex items-center gap-1 rounded-full px-2 py-2 text-sm disabled:opacity-50 ${userVote === 'upvote' ? 'bg-[#EEEBFF] text-[#6354E8]' : 'text-slate-500 hover:text-[#6354E8]'}`}><ArrowUpIcon className="h-5 w-5"/>{voteCounts.upvotes}</button>
              <button type="button" disabled={busy} aria-label="Downvote" aria-pressed={userVote === 'downvote'} onClick={() => handleVote('downvote')} className={`flex items-center gap-1 rounded-full px-2 py-2 text-sm disabled:opacity-50 ${userVote === 'downvote' ? 'bg-[#EEEBFF] text-[#6354E8]' : 'text-slate-500 hover:text-[#6354E8]'}`}><ArrowDownIcon className="h-5 w-5"/>{voteCounts.downvotes}</button>
            </div>
            <button type="button" disabled={busy} aria-pressed={saved} onClick={handleSaveToggle} className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium disabled:opacity-50 ${saved ? 'bg-[#EEEBFF] text-[#6354E8]' : 'text-slate-500 hover:bg-slate-50'}`}>{saved ? <BookmarkSolidIcon className="h-5 w-5"/> : <BookmarkIcon className="h-5 w-5"/>}{saved ? 'Saved' : 'Save post'}</button>
            <ReportButton
  targetType="post"
  targetId={post.id}
/>
          </div>
          {actionError && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{actionError}</p>}

          {showChat && (
            <div className="mt-6 rounded-2xl bg-[#F4F2FF] p-5">
              <div className="flex items-center gap-2"><ChatBubbleLeftRightIcon className="h-6 w-6 text-[#6354E8]"/><h2 className="font-semibold text-slate-900">Continue the conversation</h2></div>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{chatEnded ? 'The live chat has ended. You can still view its messages.' : 'Join the live discussion or connect through an audio room.'}</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Link href={`/chat/${postId}`} className="inline-flex items-center gap-2 rounded-xl bg-[#6354E8] px-4 py-3 text-sm font-semibold text-white hover:bg-[#5143CE]"><ChatBubbleLeftRightIcon className="h-5 w-5"/>{chatLabel}</Link>
                {!chatEnded && <Link href={`/audio/${postId}`} className="inline-flex items-center gap-2 rounded-xl border border-purple-200 bg-white px-4 py-3 text-sm font-semibold text-[#6354E8]"><MicrophoneIcon className="h-5 w-5"/> Start audio room</Link>}
              </div>
            </div>
          )}
        </article>

        <aside className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="font-semibold text-slate-900">About this discussion</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-500">Find more conversations and study resources in the community.</p>
            <Link href={`/community/${post.community_id}`} className="mt-4 block rounded-xl bg-[#EEEBFF] px-4 py-3 text-center text-sm font-semibold text-[#6354E8]">View community</Link>
          </section>
          <section className="rounded-2xl bg-[#EEEBFF] p-5">
            <BookmarkIcon className="mb-3 h-6 w-6 text-[#6354E8]"/>
            <h2 className="font-semibold text-slate-900">Keep useful discussions</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">Bookmark posts to revisit them when you study.</p>
            <Link href="/saved" className="mt-4 inline-block text-sm font-semibold text-[#6354E8]">View saved posts</Link>
          </section>
        </aside>
      </div>
    </div>
  );
}

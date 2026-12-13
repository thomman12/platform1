'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { PencilSquareIcon, LinkIcon, ArrowRightOnRectangleIcon, ChatBubbleLeftRightIcon, BookmarkIcon, UserGroupIcon, TrashIcon, ArrowRightIcon } from '@heroicons/react/24/outline';
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';
import type { Database } from '@/types/supabase';

/* ---------- Avatar preset thumbs (id -> public path) ---------- */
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
function resolveAvatarThumb(id?: string | null) {
  if (!id) return null;
  return AVATAR_THUMBS[id] ?? null;
}

/* ---------- Types ---------- */
type ProfileRow = Database['public']['Tables']['profiles']['Row'] & {
  bio?: string | null;
  avatar_url?: string | null;
  avatar_id?: string | null;
};
type PostRow = Database['public']['Tables']['posts']['Row'];
type CommunityRow = Database['public']['Tables']['communities']['Row'];
type TabKey = 'posts' | 'saved' | 'communities';

const PAGE_SIZE = 10;

export default function ProfilePage() {
  const supabase = createClientComponentClient<Database>();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState('');

  const [userId, setUserId] = useState<string | null>(null);

  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [editUsername, setEditUsername] = useState('');
  const [usernameCheck, setUsernameCheck] =
    useState<'idle' | 'checking' | 'ok' | 'taken'>('idle');

  const [editBio, setEditBio] = useState('');

  // stats
  const [postCount, setPostCount] = useState(0);
  const [savedCount, setSavedCount] = useState(0);
  const [communityCount, setCommunityCount] = useState(0);

  // lists
  const [posts, setPosts] = useState<PostRow[]>([]);
  const [postsHasMore, setPostsHasMore] = useState(false);
  const postsFrom = useRef(0);

  const [savedPosts, setSavedPosts] = useState<
    (PostRow & { communities?: Pick<CommunityRow, 'id' | 'name'> | null })[]
  >([]);
  const [communities, setCommunities] = useState<CommunityRow[]>([]);

  const [tab, setTab] = useState<TabKey>('posts');

  // track delete in-flight
  const [deletingId, setDeletingId] = useState<string | null>(null);

  /* ------------- auth & base profile ------------- */
  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }
      setUserId(user.id);

      const { data: prof } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (prof) {
        const p = prof as ProfileRow;
        setProfile(p);
        setEditUsername(p.username ?? '');
        setEditBio((p as any).bio ?? '');
      }
      setLoading(false);
    })();
  }, [supabase]);

  /* ------------- counts + lists ------------- */
  useEffect(() => {
    if (!userId) return;
    (async () => {
      // posts count + first page
      const list1 = await supabase
        .from('posts')
        .select('*', { count: 'exact' })
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .range(0, PAGE_SIZE - 1);

      setPostCount(list1.count ?? 0);
      setPosts(list1.data ?? []);
      postsFrom.current = list1.data?.length ?? 0;
      setPostsHasMore((list1.count ?? 0) > (list1.data?.length ?? 0));

      // saved
      const savedRes = await supabase
        .from('saved_posts')
        .select(
          `
          sp_post_id,
          posts:sp_post_id (
            id, title, created_at, community_id,
            communities!posts_community_id_fkey ( id, name )
          )
        `,
          { count: 'exact' }
        )
        .eq('sp_profile_id', userId)
        .order('saved_at', { ascending: false })
        .limit(12);

      setSavedCount(savedRes.count ?? 0);
      const flattened = (savedRes.data ?? [])
        .map((r: any) => ({
          ...(r.posts || {}),
          communities: r.posts?.communities ? { ...r.posts.communities } : null,
        }))
        .filter((p: any) => p?.id);
      setSavedPosts(flattened);

      // communities (✅ use approved memberships instead of followers)
      const commRes = await supabase
        .from('community_members')
        .select(
          `
          community_id,
          communities:communities!community_id ( id, name, description )
        `,
          { count: 'exact' }
        )
        .eq('profile_id', userId)
        .eq('status', 'approved')
        .order('created_at', { ascending: false })
        .limit(50);

      setCommunityCount(commRes.count ?? 0);
      setCommunities(
        (commRes.data ?? [])
          .map((r: any) => r.communities)
          .filter(Boolean)
      );
    })();
  }, [userId, supabase]);

  /* ------------- username availability check ------------- */
  useEffect(() => {
    if (!editUsername || editUsername === profile?.username) {
      setUsernameCheck('idle');
      return;
    }
    const handle = setTimeout(async () => {
      setUsernameCheck('checking');
      const { data, error } = await supabase
        .from('profiles')
        .select('id')
        .ilike('username', editUsername)
        .neq('id', userId!)
        .limit(1);
      if (error) {
        setUsernameCheck('idle');
        return;
      }
      setUsernameCheck(data && data.length > 0 ? 'taken' : 'ok');
    }, 300);
    return () => clearTimeout(handle);
  }, [editUsername, profile?.username, supabase, userId]);

  const joinedOn = useMemo(() => {
    if (!profile?.created_at) return '';
    try {
      return new Date(profile.created_at).toLocaleDateString();
    } catch {
      return '';
    }
  }, [profile?.created_at]);

  const saveProfile = async () => {
    if (!userId) return;
    if (!editUsername.trim()) return alert('Username cannot be empty.');
    if (usernameCheck === 'taken') return alert('That username is already taken.');

    setSaving(true);
    const { error } = await supabase
      .from('profiles')
      .update({ username: editUsername.trim(), bio: editBio.trim() || null } as any)
      .eq('id', userId);
    setSaving(false);

    if (error) return alert('Failed to save profile: ' + error.message);
    setProfile((p) =>
      p ? { ...p, username: editUsername.trim(), bio: editBio.trim() || null } : p
    );
    setEditing(false);
    setNotice('Profile updated.');
  };

  const copyProfileLink = async () => {
    const url = `${window.location.origin}/user/${userId}`;
    await navigator.clipboard.writeText(url);
    setNotice('Profile link copied.');
  };

  const logout = async () => {
    await supabase.auth.signOut();
    window.location.href = '/login';
  };

  /* ---------------- UI ---------------- */
  if (loading) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <div className="animate-pulse">
          <div className="h-24 w-24 rounded-full bg-gray-200" />
          <div className="mt-6 h-6 w-64 bg-gray-200 rounded" />
          <div className="mt-2 h-4 w-40 bg-gray-200 rounded" />
        </div>
      </div>
    );
  }

  if (!userId) {
    return (
      <div className="p-6 max-w-xl mx-auto text-center">
        <h1 className="text-2xl font-bold mb-2">You’re not signed in</h1>
        <p className="text-gray-600 mb-4">Please log in to view your profile.</p>
        <Link
          href="/login"
          className="inline-block bg-[#6354E8] text-white px-4 py-2 rounded hover:bg-[#5143cc]"
        >
          Go to Login
        </Link>
      </div>
    );
  }

  const nameToShow = profile?.username || 'Student';
  /* ---------- working functions ---------- */
  const loadMore = async () => {
    if (!userId) return;
    const from = postsFrom.current;
    const to = from + PAGE_SIZE - 1;

    const { data } = await supabase
      .from('posts')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .range(from, to);

    const next = data ?? [];
    setPosts((prev) => [...prev, ...next]);
    postsFrom.current += next.length;
    setPostsHasMore(next.length > 0 && postsFrom.current < postCount);
  };

  const deleteOne = async (postId: string) => {
    if (!userId) return;
    const ok = confirm('Delete this post? This cannot be undone.');
    if (!ok) return;

    setDeletingId(postId);
    try {
      const { error } = await supabase
        .from('posts')
        .delete()
        .eq('id', postId)
        .eq('user_id', userId);

      if (error) {
        alert('Failed to delete post: ' + error.message);
      } else {
        setPosts((prev) => prev.filter((p) => p.id !== postId));
        setPostCount((prev) => Math.max(0, prev - 1));
        postsFrom.current = Math.max(0, postsFrom.current - 1);
        setPostsHasMore(postsFrom.current < postCount - 1);
      }
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 text-slate-900">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">My profile</h1>
        <p className="mt-1 text-sm text-slate-500">Manage your identity and activity on Orbio.</p>
      </div>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="relative h-36 overflow-hidden bg-gradient-to-r from-[#6354E8] to-[#8979F5] sm:h-44">
          <div className="absolute left-6 top-6 text-sm font-medium text-white/90">Your student space</div>
          <img src="/brand/orbio-head.svg" alt="" className="absolute -right-4 -top-8 h-64 w-64 opacity-15" />
        </div>
        <div className="relative px-6 pb-6 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <Link href="/profile/customize" title="Customise your avatar" className="-mt-12 relative rounded-full border-4 border-white bg-white shadow-md focus-visible:ring-2 focus-visible:ring-[#6354E8]">
              <AvatarBubble avatarUrl={profile?.avatar_url} avatarId={profile?.avatar_id} size={104} />
            </Link>
            <div className="flex flex-wrap gap-2 pt-4">
              <button onClick={copyProfileLink} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium hover:bg-slate-50"><LinkIcon className="h-4 w-4" /> Copy link</button>
              <button onClick={() => { setEditing(!editing); setNotice(''); }} className="inline-flex items-center gap-2 rounded-xl bg-[#6354E8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#5143cc]"><PencilSquareIcon className="h-4 w-4" /> {editing ? 'Close editor' : 'Edit profile'}</button>
            </div>
          </div>
          <h2 className="mt-4 text-2xl font-bold">{nameToShow}</h2>
          <p className="mt-1 text-sm text-slate-500">Orbio member · Joined {joinedOn || '—'}</p>
          <p className="mt-4 max-w-2xl whitespace-pre-wrap text-sm leading-6 text-slate-600">{profile?.bio || 'Add a short bio to introduce yourself to your communities.'}</p>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <Link href="/profile/customize" className="text-sm font-semibold text-[#6354E8] hover:underline">Customise avatar</Link>
            <button onClick={logout} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-red-600"><ArrowRightOnRectangleIcon className="h-4 w-4" /> Log out</button>
          </div>
          {notice && <p role="status" className="mt-4 rounded-lg bg-violet-50 p-3 text-sm text-[#6354E8]">{notice}</p>}
          {editing && (
            <div className="mt-6 space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-5">
              <h3 className="font-semibold">Edit your profile</h3>
              <div>
                <label htmlFor="profile-username" className="mb-2 block text-sm font-medium">Username</label>
                <input id="profile-username" value={editUsername} onChange={e => setEditUsername(e.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 outline-none focus:ring-2 focus:ring-[#6354E8]" />
                <p className="mt-1 text-xs text-slate-500" role="status">{usernameCheck === 'checking' ? 'Checking availability…' : usernameCheck === 'ok' ? 'Username available' : usernameCheck === 'taken' ? 'Username already taken' : ''}</p>
              </div>
              <div>
                <label htmlFor="profile-bio" className="mb-2 block text-sm font-medium">Bio</label>
                <textarea id="profile-bio" value={editBio} onChange={e => setEditBio(e.target.value)} maxLength={200} rows={3} placeholder="Tell us a little about yourself…" className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 outline-none focus:ring-2 focus:ring-[#6354E8]" />
                <p className="text-right text-xs text-slate-500">{editBio.length}/200</p>
              </div>
              <div className="flex gap-2">
                <button onClick={saveProfile} disabled={saving || usernameCheck === 'taken' || usernameCheck === 'checking' || !editUsername.trim()} className="rounded-xl bg-[#6354E8] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save changes'}</button>
                <button onClick={() => { setEditUsername(profile?.username ?? ''); setEditBio(profile?.bio ?? ''); setEditing(false); }} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm">Cancel</button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-8">
        <StatCard label="Posts" value={postCount} />
        <StatCard label="Saved" value={savedCount} />
        <StatCard label="Communities" value={communityCount} />
      </div>

      {/* Tabs */}
      <div className="mt-8 flex gap-4 border-b border-slate-200">
        <TabButton active={tab === 'posts'} onClick={() => setTab('posts')}>
          Posts
        </TabButton>
        <TabButton active={tab === 'saved'} onClick={() => setTab('saved')}>
          Saved
        </TabButton>
        <TabButton
          active={tab === 'communities'}
          onClick={() => setTab('communities')}
        >
          Communities
        </TabButton>
      </div>

      {/* Panels */}
      <div className="mt-6">
        {tab === 'posts' && (
          <div className="space-y-3">
            {posts.length === 0 ? (
              <Empty text="You haven’t posted anything yet." />
            ) : (
              <>
                {posts.map((p) => (
                  <div key={p.id} className="group relative">
                    <RowCard>
                      {/* Small avatar next to each post */}
                      <AvatarBubble
                        avatarUrl={profile?.avatar_url}
                        avatarId={profile?.avatar_id}
                      />

                      <div className="flex-1">
                        <Link
                          href={`/post/${p.id}`}
                          className="font-semibold text-[#6354E8] hover:underline"
                        >
                          {p.title || '(untitled)'}
                        </Link>
                        <div className="text-xs text-gray-500">
                          {new Date(p.created_at!).toLocaleString()}
                        </div>
                      </div>

                      <Link
                        href={`/post/${p.id}`}
                        className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-[#6354E8]"
                      >
                        Open <ArrowRightIcon className="h-4 w-4" />
                      </Link>

                      {/* Delete button */}
                      <button
                        onClick={() => deleteOne(p.id)}
                        disabled={deletingId === p.id}
                        className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                        title="Delete post"
                      >
                        <TrashIcon className="h-4 w-4" /> {deletingId === p.id ? 'Deleting…' : 'Delete'}
                      </button>
                    </RowCard>
                  </div>
                ))}
                {postsHasMore && (
                  <button
                    onClick={loadMore}
                    className="mt-2 text-sm bg-gray-100 px-3 py-2 rounded hover:bg-gray-200"
                  >
                    Load more
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {tab === 'saved' && (
          <div className="space-y-3">
            {savedPosts.length === 0 ? (
              <Empty text="No saved posts yet." />
            ) : (
              savedPosts.map((p) => (
                <RowCard key={p.id}>
                  <div className="flex-1">
                    <Link
                      href={`/post/${p.id}`}
                      className="font-semibold text-[#6354E8] hover:underline"
                    >
                      {p.title || '(untitled)'}
                    </Link>
                    <div className="text-xs text-gray-500">
                      {p.communities?.name ? (
                        <>
                          in{' '}
                          <Link
                            className="hover:underline"
                            href={`/community/${p.communities.id}`}
                          >
                            {p.communities.name}
                          </Link>
                        </>
                      ) : (
                        '—'
                      )}
                    </div>
                  </div>
                  <Link
                    href={`/post/${p.id}`}
                    className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-[#6354E8]"
                  >
                    Open <ArrowRightIcon className="h-4 w-4" />
                  </Link>
                </RowCard>
              ))
            )}
            <Link
              href="/saved"
              className="inline-block text-sm text-[#6354E8] hover:underline mt-2"
            >
              Open saved posts page
            </Link>
          </div>
        )}

        {tab === 'communities' && (
          <div className="space-y-3">
            {communities.length === 0 ? (
              <Empty text="You haven’t joined any communities yet." />
            ) : (
              communities.map((c) => (
                <RowCard key={c.id}>
                  <div className="flex-1">
                    <Link
                      href={`/community/${c.id}`}
                      className="font-semibold text-[#6354E8] hover:underline"
                    >
                      {c.name}
                    </Link>
                    <div className="text-xs text-gray-500 line-clamp-1">
                      {c.description || '—'}
                    </div>
                  </div>
                  <Link
                    href={`/community/${c.id}`}
                    className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-[#6354E8]"
                  >
                    Visit <ArrowRightIcon className="h-4 w-4" />
                  </Link>
                </RowCard>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- small presentational helpers ---------- */

function AvatarBubble({
  avatarUrl,
  avatarId,
  size = 36,
}: {
  avatarUrl?: string | null;
  avatarId?: string | null;
  size?: number;
}) {
  const src = avatarUrl || resolveAvatarThumb(avatarId || undefined);
  return (
    <div
      className="rounded-full overflow-hidden bg-gray-200 flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      {src ? (
        <img src={src} alt="Avatar" className="w-full h-full object-cover" />
      ) : (
        <span className="text-xs text-gray-600">🙂</span>
      )}
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEEBFF] text-[#6354E8]">
        {label === 'Posts' ? <ChatBubbleLeftRightIcon className="h-5 w-5" /> : label === 'Saved' ? <BookmarkIcon className="h-5 w-5" /> : <UserGroupIcon className="h-5 w-5" />}
      </div>
      <div className="text-sm font-medium text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
    </div>
  );
}

function TabButton({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`-mb-px border-b-2 px-2 pb-2 text-sm font-medium ${
        active
          ? 'border-[#6354E8] text-[#6354E8]'
          : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
      }`}
    >
      {children}
    </button>
  );
}

function RowCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      {children}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center"><ChatBubbleLeftRightIcon className="mx-auto mb-3 h-9 w-9 text-slate-300" /><p className="text-sm text-slate-500">{text}</p></div>;
}
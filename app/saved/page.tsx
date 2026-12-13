"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClientComponentClient } from "@supabase/auth-helpers-nextjs";
import type { Database } from "@/types/supabase";

import {
  BookmarkIcon,
  MagnifyingGlassIcon,
  ArrowRightIcon,
  ArrowLeftIcon,
  ChatBubbleLeftRightIcon,
  UserGroupIcon,
} from "@heroicons/react/24/outline";

import {
  BookmarkIcon as BookmarkSolidIcon,
} from "@heroicons/react/24/solid";

type Post = Database["public"]["Tables"]["posts"]["Row"];

type SavedItem = {
  sp_post_id: string;
  saved_at: string | null;
  posts: (Post & {
    profiles: { username: string | null } | null;
    communities: {
      id: string;
      name: string;
    } | null;
  }) | null;
};

function formatDate(value: string | null | undefined) {
  if (!value) return "—";

  return new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function SavedPostsPage() {
  const supabase = createClientComponentClient<Database>();

  const [items, setItems] = useState<SavedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const run = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from("saved_posts")
        .select(`
          sp_post_id,
          saved_at,
          posts:sp_post_id (
            id,
            title,
            content,
            created_at,
            user_id,
            community_id,
            profiles:profiles!user_id (
              username
            ),
            communities!posts_community_id_fkey (
              id,
              name
            )
          )
        `)
        .eq("sp_profile_id", user.id)
        .order("saved_at", { ascending: false });

      if (error) {
        console.error("Failed to load saved posts:", error);
        setError("Unable to load your saved discussions.");
      } else {
        setItems(
          ((data || []) as unknown as SavedItem[])
            .filter((item) => item.posts !== null)
        );
      }

      setLoading(false);
    };

    run();
  }, [supabase]);

  const handleUnsave = async (postId: string) => {
    setRemovingId(postId);
    setError(null);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setError("Please sign in again.");
        return;
      }

      const { error } = await supabase
        .from("saved_posts")
        .delete()
        .match({
          sp_profile_id: user.id,
          sp_post_id: postId,
        });

      if (error) {
        console.error("Unsave failed:", error);
        setError("Unable to remove this saved post.");
        return;
      }

      setItems((prev) =>
        prev.filter((item) => item.sp_post_id !== postId)
      );
    } finally {
      setRemovingId(null);
    }
  };

  const filteredItems = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return items;

    return items.filter(({ posts }) => {
      if (!posts) return false;

      return [
        posts.title,
        posts.content,
        posts.profiles?.username,
        posts.communities?.name,
      ].some((value) =>
        value?.toLowerCase().includes(term)
      );
    });
  }, [items, search]);

  return (
    <div className="mx-auto max-w-6xl space-y-6 text-slate-900">

      {/* Page heading */}

      <div>
        <Link
          href="/home"
          className="mb-5 inline-flex items-center gap-2 text-sm text-slate-500 hover:text-[#6354E8]"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          Back to home
        </Link>

        <h1 className="text-2xl font-bold tracking-tight">
          Saved posts
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          Revisit discussions and resources whenever you need them.
        </p>
      </div>

      {/* Welcome banner */}

      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#6354E8] to-[#8979F5] p-7 text-white">

        <img
          src="/brand/orbio-head.svg"
          alt=""
          className="pointer-events-none absolute -right-5 -top-8 h-56 w-56 opacity-15"
        />

        <div className="relative">

          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-white/20">
            <BookmarkIcon className="h-6 w-6" />
          </div>

          <h2 className="text-xl font-bold">
            Your personal collection
          </h2>

          <p className="mt-2 max-w-xl text-sm leading-6 text-white/90">
            Keep useful conversations, revision tips and study
            resources together in one place.
          </p>

          <div className="mt-4 inline-flex rounded-full bg-white/20 px-3 py-1.5 text-sm font-medium">
            {loading
              ? "Loading collection..."
              : `${items.length} saved ${
                  items.length === 1 ? "post" : "posts"
                }`}
          </div>

        </div>
      </section>

      {/* Search and content */}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_280px]">

        <section className="min-w-0 space-y-5">

          <div className="flex flex-wrap items-center justify-between gap-3">

            <h2 className="text-lg font-bold">
              Your collection
            </h2>

            <span className="text-sm text-slate-500">
              Recently saved
            </span>

          </div>

          {/* Search bar */}

          <div className="relative">

            <MagnifyingGlassIcon className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />

            <input
              type="search"
              aria-label="Search saved posts"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search your saved posts..."
              className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-12 pr-4 text-sm outline-none focus:border-[#6354E8] focus:ring-2 focus:ring-[#6354E8]/20"
            />

          </div>

          {/* Error message */}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          {/* Loading state */}

          {loading ? (

            <div className="space-y-4">

              {[1, 2, 3].map((number) => (
                <div
                  key={number}
                  className="animate-pulse rounded-2xl border border-slate-200 bg-white p-6"
                >
                  <div className="mb-4 h-4 w-32 rounded bg-slate-200" />
                  <div className="mb-3 h-6 w-3/4 rounded bg-slate-200" />
                  <div className="h-4 w-full rounded bg-slate-100" />
                </div>
              ))}

            </div>

          ) : filteredItems.length === 0 ? (

            /* Empty state */

            <div className="rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center">

              <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#EEEBFF]">
                <BookmarkIcon className="h-8 w-8 text-[#6354E8]" />
              </div>

              <h3 className="text-lg font-bold">

                {error && items.length === 0
                  ? "Unable to load your collection"
                  : search.trim()
                    ? "No matching posts"
                    : "No saved posts yet"}

              </h3>

              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">

                {error && items.length === 0
                  ? "Refresh the page to try again."
                  : search.trim()
                    ? "Try searching for a different keyword."
                    : "Bookmark useful discussions from your feed and find them here whenever you need them."}

              </p>

              {!search.trim() && !error && (
                <Link
                  href="/home"
                  className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#6354E8] px-5 py-3 text-sm font-semibold text-white hover:bg-[#5143CC]"
                >
                  Explore your feed
                  <ArrowRightIcon className="h-4 w-4" />
                </Link>
              )}

            </div>

          ) : (

            /* Saved post cards */

            <div className="space-y-4">

              {filteredItems.map((item) => {
                const post = item.posts;

                if (!post) return null;

                const username =
                  post.profiles?.username || "Orbio member";

                return (

                  <article
                    key={item.sp_post_id}
                    className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
                  >

                    {/* Author and community */}

                    <div className="flex items-start justify-between gap-4">

                      <div className="flex min-w-0 items-center gap-3">

                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EEEBFF] text-[#6354E8]">
                          <ChatBubbleLeftRightIcon className="h-5 w-5" />
                        </div>

                        <div className="min-w-0">

                          <Link
                            href={`/community/${post.community_id}`}
                            className="text-sm font-semibold text-[#6354E8] hover:underline"
                          >
                            {post.communities?.name || "Community"}
                          </Link>

                          <p className="mt-1 text-xs text-slate-500">
                            {username} · {formatDate(post.created_at)}
                          </p>

                        </div>

                      </div>

                      <div className="flex shrink-0 items-center gap-1.5 rounded-lg bg-[#EEEBFF] px-3 py-2 text-xs font-medium text-[#6354E8]">
                        <BookmarkSolidIcon className="h-4 w-4" />
                        Saved
                      </div>

                    </div>

                    {/* Post content */}

                    <Link
                      href={`/post/${post.id}`}
                      className="mt-5 block text-lg font-bold hover:text-[#6354E8]"
                    >
                      {post.title || "Untitled discussion"}
                    </Link>

                    <p className="mt-3 line-clamp-3 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                      {post.content}
                    </p>

                    {/* Card actions */}

                    <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-4">

                      <Link
                        href={`/post/${post.id}`}
                        className="inline-flex items-center gap-2 text-sm font-semibold text-[#6354E8] hover:underline"
                      >
                        Open discussion
                        <ArrowRightIcon className="h-4 w-4" />
                      </Link>

                      <button
                        onClick={() => handleUnsave(post.id)}
                        disabled={removingId !== null}
                        className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                      >
                        <BookmarkIcon className="h-4 w-4" />

                        {removingId === post.id
                          ? "Removing..."
                          : "Remove"}

                      </button>

                      <span className="ml-auto text-xs text-slate-400">
                        Saved {formatDate(item.saved_at)}
                      </span>

                    </div>

                  </article>

                );
              })}

            </div>

          )}

        </section>

        {/* Right sidebar */}

        <aside className="space-y-5">

          <div className="rounded-2xl border border-slate-200 bg-white p-5">

            <div className="flex items-center gap-2">

              <BookmarkIcon className="h-5 w-5 text-[#6354E8]" />

              <h3 className="font-bold">
                Your collection
              </h3>

            </div>

            <p className="mt-3 text-sm leading-6 text-slate-500">
              Saved posts help you organise useful discussions
              without having to search for them again.
            </p>

            <div className="mt-5 border-t border-slate-100 pt-4">

              <p className="text-3xl font-bold text-[#6354E8]">
                {loading ? "—" : items.length}
              </p>

              <p className="mt-1 text-sm text-slate-500">
                Saved discussions
              </p>

            </div>

          </div>

          <div className="rounded-2xl bg-[#EEEBFF] p-5">

            <UserGroupIcon className="h-6 w-6 text-[#6354E8]" />

            <h3 className="mt-3 font-bold">
              Discover something new
            </h3>

            <p className="mt-2 text-sm leading-6 text-slate-600">
              Explore student communities and find more
              conversations worth keeping.
            </p>

            <Link
              href="/explore"
              className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#6354E8] hover:underline"
            >
              Explore communities
              <ArrowRightIcon className="h-4 w-4" />
            </Link>

          </div>

        </aside>

      </div>

    </div>
  );
}
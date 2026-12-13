'use client';

import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { useParams } from 'next/navigation';
import Link from 'next/link';

import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';
import type { Database } from '@/types/supabase';

import {
  ArrowLeftIcon,
  ChatBubbleLeftRightIcon,
  MicrophoneIcon,
  PaperAirplaneIcon,
  StopCircleIcon,
  InformationCircleIcon,
  ShieldCheckIcon,
  SignalIcon,
} from '@heroicons/react/24/outline';

type Message = Database['public']['Tables']['post_chats']['Row'] & {
  profiles: {
    username: string | null;
  } | null;
};

export default function ChatPage() {
  const supabase = createClientComponentClient<Database>();
  const params = useParams<{ postId: string }>();
  const postId = params.postId as string;

  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [profileId, setProfileId] = useState<string | null>(null);

  const [postTitle, setPostTitle] = useState('Live discussion');
  const [postOwnerId, setPostOwnerId] = useState<string | null>(null);

  const [liveStatus, setLiveStatus] = useState<
    'active' | 'ended' | null
  >(null);

  const [audioActive, setAudioActive] = useState(false);

  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [ending, setEnding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const messagesEnd = useRef<HTMLDivElement>(null);

  const isOwner = useMemo(
    () => !!profileId && profileId === postOwnerId,
    [profileId, postOwnerId]
  );

  const chatEnded = liveStatus !== 'active';

  const mergeMessages = (
    previous: Message[],
    incoming: Message[]
  ) => {
    const unique = new Map<string, Message>();

    [...previous, ...incoming].forEach((message) => {
      unique.set(message.id, message);
    });

    return Array.from(unique.values()).sort(
      (a, b) =>
        new Date(a.sent_at || 0).getTime() -
        new Date(b.sent_at || 0).getTime()
    );
  };

  /* Current user */

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) return;

      const { data } = await supabase
        .from('profiles')
        .select('id')
        .eq('id', user.id)
        .single();

      if (data) setProfileId(data.id);
    })();
  }, [supabase]);

  /* Post information and live status */

  useEffect(() => {
    if (!postId) return;

    (async () => {
      const { data, error } = await supabase
        .from('posts')
        .select(
          'title, user_id, live_chat_status, audio_room_active'
        )
        .eq('id', postId)
        .single();

      if (error) {
        setError('Unable to load discussion information.');
        return;
      }

      if (data) {
        setPostTitle(data.title || 'Live discussion');
        setPostOwnerId(data.user_id ?? null);
        setLiveStatus((data as any).live_chat_status ?? null);
        setAudioActive(!!(data as any).audio_room_active);
      }
    })();

    const channel = supabase
      .channel(`post-status-${postId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'posts',
          filter: `id=eq.${postId}`,
        },
        (payload) => {
          const updated = payload.new as any;

          if ('live_chat_status' in updated) {
            setLiveStatus(updated.live_chat_status ?? null);
          }

          if ('audio_room_active' in updated) {
            setAudioActive(!!updated.audio_room_active);
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [postId, supabase]);

  /* Chat history */

  useEffect(() => {
    if (!postId) return;

    (async () => {
      const { data, error } = await supabase
        .from('post_chats')
        .select('*, profiles ( username )')
        .eq('pc_post_id', postId)
        .order('sent_at', { ascending: true });

      if (error) {
        setError('Unable to load messages.');
      } else {
        setMessages((previous) =>
          mergeMessages(
            previous,
            (data ?? []) as unknown as Message[]
          )
        );
      }

      setLoading(false);
    })();
  }, [postId, supabase]);

  /* Realtime messages */

  useEffect(() => {
    if (!postId) return;

    const channel = supabase
      .channel(`chat-${postId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'post_chats',
          filter: `pc_post_id=eq.${postId}`,
        },
        async (payload) => {
          const { data } = await supabase
            .from('post_chats')
            .select('*, profiles ( username )')
            .eq('id', (payload.new as { id: string }).id)
            .single();

          if (data) {
            setMessages((previous) =>
              mergeMessages(previous, [
                data as unknown as Message,
              ])
            );
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [postId, supabase]);

  /* Scroll to latest message */

  useEffect(() => {
    messagesEnd.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'end',
    });
  }, [messages]);

  /* Send a message */

  const sendMessage = async () => {
    const content = newMessage.trim();

    if (
      !content ||
      !profileId ||
      chatEnded ||
      sending
    ) {
      return;
    }

    setSending(true);
    setError(null);

    try {
      const { data, error } = await supabase
        .from('post_chats')
        .insert({
          pc_post_id: postId,
          sender_id: profileId,
          message: content,
        })
        .select('*, profiles ( username )')
        .single();

      if (error) {
        setError('Message could not be sent. Please try again.');
        return;
      }

      if (data) {
        setMessages((previous) =>
          mergeMessages(previous, [
            data as unknown as Message,
          ])
        );
      }

      setNewMessage('');
    } finally {
      setSending(false);
    }
  };

  /* End discussion */

  const endLiveChat = async () => {
    if (!isOwner || !profileId || chatEnded) return;

    const confirmed = window.confirm(
      'End this live chat? Participants will no longer be able to send messages.'
    );

    if (!confirmed) return;

    setEnding(true);
    setError(null);

    try {
      const { error } = await supabase
        .from('posts')
        .update({ live_chat_status: 'ended' })
        .eq('id', postId)
        .eq('user_id', profileId);

      if (error) {
        setError('Unable to end the session.');
        return;
      }

      setLiveStatus('ended');
    } finally {
      setEnding(false);
    }
  };

  const formatTime = (value: string | null) => {
    if (!value) return '';

    return new Date(value).toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="mx-auto max-w-7xl text-slate-900">

      {/* Back navigation */}

      <Link
        href={`/post/${postId}`}
        className="mb-6 inline-flex items-center gap-2 text-sm text-slate-500 hover:text-[#6354E8]"
      >
        <ArrowLeftIcon className="h-4 w-4" />
        Back to discussion
      </Link>

      {/* Heading */}

      <div className="mb-6">

        <h1 className="text-2xl font-bold tracking-tight">
          Live chat
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          Connect, share ideas and learn together in real time.
        </p>

      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">

        {/* Main chat panel */}

        <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

          {/* Chat header */}

          <div className="flex flex-wrap items-center gap-4 border-b border-slate-100 p-5">

            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#EEEBFF]">
              <ChatBubbleLeftRightIcon className="h-6 w-6 text-[#6354E8]" />
            </div>

            <div className="min-w-0 flex-1">

              <h2 className="truncate font-bold">
                {postTitle}
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                Student discussion room
              </p>

            </div>

            <div
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium ${
                liveStatus === 'active'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >

              <span
                className={`h-2 w-2 rounded-full ${
                  liveStatus === 'active'
                    ? 'bg-emerald-500'
                    : 'bg-slate-400'
                }`}
              />

              {liveStatus === 'active'
                ? 'Live session'
                : liveStatus === 'ended'
                  ? 'Session ended'
                  : 'Chat unavailable'}

            </div>

          </div>

          {/* Chat history */}

          <div className="h-[460px] space-y-6 overflow-y-auto bg-[#FAFAFC] p-6">

            {loading ? (

              <div className="py-12 text-center text-sm text-slate-500">
                Loading conversation...
              </div>

            ) : messages.length === 0 ? (

              <div className="flex h-full flex-col items-center justify-center text-center">

                <img
                  src="/brand/orbio-head.svg"
                  alt="Orbio mascot"
                  className="mb-5 h-20 w-20"
                />

                <h3 className="text-lg font-bold">
                  {chatEnded
                    ? 'No messages to display'
                    : 'Start the conversation'}
                </h3>

                <p className="mt-2 max-w-xs text-sm leading-6 text-slate-500">
                  {chatEnded
                    ? 'There are no messages in this session.'
                    : 'Say hello, ask a question or share something useful with your study community.'}
                </p>

              </div>

            ) : (

              messages.map((message) => {
                const mine = message.sender_id === profileId;

                const username =
                  message.profiles?.username || 'Orbio member';

                return (
                  <div
                    key={message.id}
                    className={`flex items-start gap-3 ${
                      mine ? 'flex-row-reverse' : ''
                    }`}
                  >

                    {!mine && (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EEEBFF] text-sm font-semibold text-[#6354E8]">
                        {username.charAt(0).toUpperCase()}
                      </div>
                    )}

                    <div
                      className={`max-w-[80%] ${
                        mine ? 'text-right' : 'text-left'
                      }`}
                    >

                      <div
                        className={`mb-2 flex items-center gap-2 text-xs ${
                          mine ? 'justify-end' : ''
                        }`}
                      >

                        <span className="font-semibold text-slate-700">
                          {mine ? 'You' : username}
                        </span>

                        <span className="text-slate-400">
                          {formatTime(message.sent_at)}
                        </span>

                      </div>

                      <div
                        className={`break-words whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-6 ${
                          mine
                            ? 'rounded-tr-sm bg-[#6354E8] text-white'
                            : 'rounded-tl-sm border border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        {message.message}
                      </div>

                    </div>

                  </div>
                );
              })

            )}

            <div ref={messagesEnd} />

          </div>

          {/* Ended status */}

          {liveStatus === 'ended' && (

            <div className="flex items-center gap-2 border-t border-amber-100 bg-amber-50 px-5 py-3 text-sm text-amber-800">

              <InformationCircleIcon className="h-5 w-5 shrink-0" />

              This session has ended. You can still read past messages.

            </div>

          )}

          {error && (
            <div
              role="alert"
              className="bg-red-50 px-5 py-3 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          {/* Message composer */}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="border-t border-slate-200 bg-white p-4"
          >

            <div className="flex items-center gap-3">

              <input
                type="text"
                aria-label="Message"
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                disabled={chatEnded || !profileId || sending}
                placeholder={
                  chatEnded
                    ? 'This session is not accepting messages'
                    : 'Write a message...'
                }
                className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-[#6354E8] focus:ring-2 focus:ring-[#6354E8]/20 disabled:opacity-60"
              />

              <button
                type="submit"
                disabled={
                  chatEnded ||
                  !profileId ||
                  !newMessage.trim() ||
                  sending
                }
                className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#6354E8] px-5 py-3 text-sm font-semibold text-white hover:bg-[#5143CC] disabled:cursor-not-allowed disabled:opacity-50"
              >

                <PaperAirplaneIcon className="h-5 w-5" />

                {sending ? 'Sending...' : 'Send'}

              </button>

            </div>

            <p className="mt-3 text-xs text-slate-400">
              Keep the conversation respectful and helpful.
            </p>

          </form>

        </section>

        {/* Right sidebar */}

        <aside className="space-y-5">

          {/* Audio room */}

          <section className="rounded-2xl border border-slate-200 bg-white p-5">

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EEEBFF]">
              <MicrophoneIcon className="h-6 w-6 text-[#6354E8]" />
            </div>

            <h3 className="mt-4 font-bold">
              Audio study room
            </h3>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              Continue the discussion using voice and collaborate
              with other students.
            </p>

            <div className="mt-4 flex items-center gap-2 text-xs">

              <span
                className={`h-2 w-2 rounded-full ${
                  audioActive
                    ? 'bg-emerald-500'
                    : 'bg-slate-300'
                }`}
              />

              <span className="text-slate-500">

                {audioActive
                  ? 'Audio room active'
                  : 'No active audio room'}

              </span>

            </div>

            {audioActive ? (

              <Link
                href={`/audio/${postId}`}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#6354E8] py-3 text-sm font-semibold text-white hover:bg-[#5143CC]"
              >
                <MicrophoneIcon className="h-4 w-4" />
                Join audio room
              </Link>

            ) : isOwner && !chatEnded ? (

              <Link
                href={`/audio/${postId}`}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#EEEBFF] py-3 text-sm font-semibold text-[#6354E8] hover:bg-violet-100"
              >
                <MicrophoneIcon className="h-4 w-4" />
                Start audio room
              </Link>

            ) : (

              <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-500">
                The discussion host can start an audio room
                during an active session.
              </p>

            )}

          </section>

          {/* Session information */}

          <section className="rounded-2xl border border-slate-200 bg-white p-5">

            <div className="flex items-center gap-2">

              <SignalIcon className="h-5 w-5 text-[#6354E8]" />

              <h3 className="font-bold">
                Session information
              </h3>

            </div>

            <div className="mt-4 space-y-4 text-sm">

              <div className="flex justify-between gap-3">
                <span className="text-slate-500">
                  Status
                </span>

                <span className="font-medium">
                  {liveStatus === 'active'
                    ? 'Active'
                    : liveStatus === 'ended'
                      ? 'Ended'
                      : 'Unavailable'}
                </span>
              </div>

              <div className="flex justify-between gap-3">
                <span className="text-slate-500">
                  Messages
                </span>

                <span className="font-medium">
                  {messages.length}
                </span>
              </div>

              <div className="flex justify-between gap-3">
                <span className="text-slate-500">
                  Your role
                </span>

                <span className="font-medium">
                  {isOwner ? 'Host' : 'Participant'}
                </span>
              </div>

            </div>

            {isOwner && !chatEnded && (

              <button
                onClick={endLiveChat}
                disabled={ending}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 px-4 py-3 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
              >

                <StopCircleIcon className="h-5 w-5" />

                {ending ? 'Ending session...' : 'End live session'}

              </button>

            )}

          </section>

          {/* Guidelines */}

          <section className="rounded-2xl bg-[#EEEBFF] p-5">

            <ShieldCheckIcon className="h-6 w-6 text-[#6354E8]" />

            <h3 className="mt-3 font-bold">
              Learn together
            </h3>

            <p className="mt-2 text-sm leading-6 text-slate-600">
              Be respectful, support other students and keep
              discussions relevant to the community.
            </p>

          </section>

        </aside>

      </div>

    </div>
  );
}
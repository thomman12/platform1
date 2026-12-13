'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';
import type { Database } from '@/types/supabase';
import Peer from 'simple-peer';
import { ArrowLeftIcon, MicrophoneIcon, SpeakerWaveIcon, SpeakerXMarkIcon, UserGroupIcon, StopCircleIcon, InformationCircleIcon } from '@heroicons/react/24/outline';



type Role = 'speaker' | 'listener';
type PresenceParticipant = { ap_profile_id: string; role: Role };

/* ---------- Narrow types for posts table ---------- */
type PostsRow = Database['public']['Tables']['posts']['Row'];
type PostsUpdate = Database['public']['Tables']['posts']['Update'];

/* ---------- Remote audio element (attach via ref, iOS-safe) ---------- */
function RemoteAudio({ id, stream }: { id: string; stream: MediaStream }) {
  const ref = React.useRef<HTMLAudioElement | null>(null);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // @ts-ignore
    el.srcObject = stream;

    let cancelled = false;

    const tryPlay = () => {
      if (!el || cancelled) return;
      const p = el.play();
      if (p?.catch) {
        p.catch((err: any) => {
          const name = err?.name || '';
          if (!/AbortError|NotAllowedError|OperationError/i.test(name)) {
            console.debug(`[${id}] audio.play warning:`, err);
          }
        });
      }
    };

    el.addEventListener('loadedmetadata', tryPlay, { once: true });
    tryPlay();

    const resume = () => tryPlay();
    document.addEventListener('visibilitychange', resume);

    return () => {
      cancelled = true;
      el.removeEventListener('loadedmetadata', tryPlay);
      document.removeEventListener('visibilitychange', resume);
      // @ts-ignore
      el.srcObject = null;
    };
  }, [stream, id]);

  return <audio ref={ref} id={`remote-audio-${id}`} autoPlay playsInline />;
}

/* Tie-breaker for who initiates */
function isInitiator(myId: string, remoteId: string) {
  return myId < remoteId;
}

export default function AudioRoomPage() {
  const supabase = createClientComponentClient<Database>();
  const router = useRouter();
  const { postId } = useParams<{ postId: string }>();

  // auth/owner
  const [profileId, setProfileId] = useState<string | null>(null);
  const [postOwnerId, setPostOwnerId] = useState<string | null>(null);
  const isOwner = !!profileId && !!postOwnerId && profileId === postOwnerId;

  // presence + my role
  const [participants, setParticipants] = useState<PresenceParticipant[]>([]);
  const [myRole, setMyRole] = useState<Role>('listener');
  const [title, setTitle] = useState('Audio study room');
  const [people, setPeople] = useState<Record<string, { username: string | null; avatar_id?: string | null; avatar_url?: string | null }>>({});
  const [micReady, setMicReady] = useState(false);
  const [muted, setMuted] = useState(true);
  const mutedRef = useRef(true);
  const [notice, setNotice] = useState('');
  const roleRef = useRef<Role>('listener');
  const micPendingRef = useRef(false);
  const micGeneration = useRef(0);
  const [connected, setConnected] = useState(false);

  // rtc
  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Record<string, Peer.Instance>>({});
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});

  // track if we've already set room active this session
  const madeActiveOnceRef = useRef(false);

  // HMR guard (don’t teardown on Fast Refresh)
  const isDev = process.env.NODE_ENV === 'development';
  const hmrDisposingRef = useRef(false);
  useEffect(() => {
    if (isDev && typeof module !== 'undefined' && (module as any).hot?.addStatusHandler) {
      const hot: any = (module as any).hot;
      const handler = (status: string) => {
        if (status === 'dispose') hmrDisposingRef.current = true;
        if (status === 'apply' || status === 'idle') hmrDisposingRef.current = false;
      };
      hot.addStatusHandler(handler);
      return () => {
        try { hot.removeStatusHandler?.(handler); } catch {}
      };
    }
  }, [isDev]);

  /* ---------------- Auth ---------------- */
  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push('/login'); return; }
      setProfileId(user.id);
      console.log('[auth] me:', user.id);
    })();
  }, [router, supabase]);

  /* -------------- Post owner -------------- */
  useEffect(() => {
    if (!postId) return;
    (async () => {
      const { data, error } = await supabase
        .from('posts')
        .select('user_id, title')
        .eq('id', postId as string)
        .single<Pick<PostsRow, 'user_id' | 'title'>>();

      if (!error && data) {
        setPostOwnerId(data.user_id as string);
        setTitle(data.title || 'Audio study room');
        console.log('[post] owner:', data.user_id);
      }
    })();
  }, [postId, supabase]);

  /* ---------- helpers to flip audio_room_active on posts ---------- */
  const setRoomActive = async (active: boolean) => {
    try {
      const { error } = await supabase
        .from('posts')
        .update({ audio_room_active: active } as PostsUpdate)
        .eq('id', postId as string)
        .eq('user_id', postOwnerId!); // only the owner record should flip it
      if (error) { setNotice(error.message); return; }
      console.log('[room]', active ? 'activated' : 'deactivated');
    } catch (e) {
      console.warn('setRoomActive failed', e);
    }
  };

  /* -------- Presence + signaling wiring -------- */
  useEffect(() => {
    if (!profileId || !postId || !postOwnerId) return;

    const channel = supabase.channel(`audio-room-${postId}`, {
      config: { presence: { key: profileId } },
    });

    channel.on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState() as Record<string, Array<{ role: Role }>>;
      const flat: PresenceParticipant[] = [];
      for (const uid in state) {
        const meta = state[uid][0];
        flat.push({ ap_profile_id: uid, role: uid === profileId ? roleRef.current : meta.role });
      }
      console.log('[presence] participants:', flat);
      setParticipants(flat);
    });

    channel.on('broadcast', { event: 'signal' }, ({ payload }) => {
      const { from, to, data } = payload as { from: string; to?: string; data: any };
      if (from === profileId || to !== profileId) return;
      console.log('[signal] from', from, 'type', data?.type || Object.keys(data || {}));

      if (!peersRef.current[from]) {
        const i = isInitiator(profileId!, from);
        peersRef.current[from] = createPeer(i && false, from); // if we got a signal, be responder
        if (roleRef.current === 'speaker' && localStreamRef.current) {
          attachLocalTracksToPeer(peersRef.current[from], localStreamRef.current);
        }
      }
      peersRef.current[from].signal(data);
    });

    channel.subscribe(async (status) => {
      if (status !== 'SUBSCRIBED') { setConnected(false); return; }
      setConnected(true);
      const state = channel.presenceState() as Record<string, any[]>;
      if (!state[profileId]) {
        const initial: Role = isOwner ? 'speaker' : 'listener';
        console.log('[presence] initial track:', { role: initial });
        roleRef.current = initial;
        setMyRole(initial);
        await channel.track({ role: initial });

        // If owner auto-starts as speaker, flip flag true once
        if (initial === 'speaker' && isOwner && !madeActiveOnceRef.current) {
          madeActiveOnceRef.current = true;
          void setRoomActive(true);
        }
      }
    });

    channelRef.current = channel;

    return () => {
      if (isDev && hmrDisposingRef.current) return; // keep call alive on Fast Refresh
      try { channel.unsubscribe(); } catch {}
      channelRef.current = null;
      setConnected(false);
      madeActiveOnceRef.current = false;
      Object.values(peersRef.current).forEach((p) => { try { p.destroy(); } catch {} });
      peersRef.current = {};
      stopMic();
      setRemoteStreams({});

      // When owner leaves the room, mark inactive
      if (isOwner) void setRoomActive(false);
    };
  }, [profileId, postId, postOwnerId, isOwner, supabase, isDev]);

  /* --------- Build peers more aggressively ---------
     Connect to ANY remote where (I am a speaker) OR (they are a speaker).
     The initiator is decided deterministically by id ordering. */
  useEffect(() => {
    if (!profileId) return;

    const candidates = participants
      .filter(p => p.ap_profile_id !== profileId)
      .filter(p => myRole === 'speaker' || p.role === 'speaker');

    console.log('[peer-plan]', {
      me: profileId, myRole,
      connectTo: candidates.map(c => ({ id: c.ap_profile_id, role: c.role }))
    });

    candidates.forEach((p) => {
      const rid = p.ap_profile_id;
      if (!peersRef.current[rid]) {
        const i = isInitiator(profileId!, rid);
        console.log('[peer-create]', { to: rid, initiator: i, remoteRole: p.role });
        peersRef.current[rid] = createPeer(i, rid);
        if (roleRef.current === 'speaker' && localStreamRef.current) {
          attachLocalTracksToPeer(peersRef.current[rid], localStreamRef.current);
        }
      }
    });

    // Debounced mic control to ignore role flicker
    let cancelled = false;
    const t = window.setTimeout(async () => {
      if (cancelled) return;
      if (myRole === 'speaker') {
        if (!mutedRef.current) await startMic(); // attaches to existing peers
      } else {
        stopMic();
      }
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [participants, myRole, profileId]);

  /* ------------------- WebRTC helpers ------------------- */
  function createPeer(initiator: boolean, remoteId: string) {
    const peer = new Peer({
      initiator,
      trickle: true,
      config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] },
    });

    // logs
    peer.on('connect', () => console.log(`[${remoteId}] peer: connect`));
    peer.on('close',   () => console.log(`[${remoteId}] peer: close`));
    peer.on('error',   (e) => console.log(`[${remoteId}] peer: error`, e));

    // Inspect underlying RTCPeerConnection for state logs + auto-rebuild
    // @ts-ignore
    const pc: RTCPeerConnection | undefined = (peer as any)._pc;
    if (pc) {
      pc.addEventListener('iceconnectionstatechange', () => {
        console.log(`[${remoteId}] ICE state:`, pc.iceConnectionState);
        if (['failed', 'disconnected'].includes(pc.iceConnectionState)) {
          setTimeout(() => attemptRebuild(remoteId), 1500);
        }
      });
      pc.addEventListener('connectionstatechange', () => {
        console.log(`[${remoteId}] PC state:`, pc.connectionState);
        if (['failed', 'disconnected'].includes(pc.connectionState)) {
          setTimeout(() => attemptRebuild(remoteId), 1500);
        }
      });
    }

    peer.on('signal', (signal) => {
      channelRef.current?.send({
        type: 'broadcast',
        event: 'signal',
        payload: { from: profileId, to: remoteId, data: signal },
      });
    });

    // Capture remote audio robustly
    peer.on('stream', (remoteStream) => attachRemote(remoteId, remoteStream));
    // @ts-ignore
    peer.on('track', (_track: MediaStreamTrack, stream: MediaStream) => attachRemote(remoteId, stream));

    return peer;
  }

  function attemptRebuild(remoteId: string) {
    const current = peersRef.current[remoteId];
    if (!current) return;
    console.log(`[${remoteId}] rebuilding peer...`);

    try { current.destroy(); } catch {}
    delete peersRef.current[remoteId];
    setRemoteStreams((prev) => { const { [remoteId]: _gone, ...rest } = prev; return rest; });

    if (!profileId) return;
    const i = isInitiator(profileId, remoteId);
    const fresh = createPeer(i, remoteId);
    peersRef.current[remoteId] = fresh;

    if (roleRef.current === 'speaker' && localStreamRef.current) {
      attachLocalTracksToPeer(fresh, localStreamRef.current);
    }
  }

  function attachLocalTracksToPeer(peer: Peer.Instance, stream: MediaStream) {
    stream.getTracks().forEach((t) => {
      try { peer.addTrack(t, stream); } catch {}
    });
  }

  function attachRemote(remoteId: string, stream: MediaStream) {
    setRemoteStreams((prev) => ({ ...prev, [remoteId]: stream }));
    const el = document.getElementById(`remote-audio-${remoteId}`) as HTMLAudioElement | null;
    el?.play().catch(() => {
      console.log(`[${remoteId}] autoplay blocked; press "Enable audio"`);
    });
  }

  /* ------------------- Mic control ------------------- */
  async function startMic() {
    // Only start mic if I am speaker
    if (myRole !== 'speaker') {
      console.log('[mic] start skipped (not speaker)');
      return;
    }
    if (localStreamRef.current || micPendingRef.current) return;

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      alert('Microphone requires HTTPS (use your Cloudflare tunnel).');
      return;
    }

    const nav: any = typeof navigator !== 'undefined' ? navigator : {};
    const hasStd = !!nav.mediaDevices && typeof nav.mediaDevices.getUserMedia === 'function';
    const hasWebkit = typeof nav.webkitGetUserMedia === 'function';

    const getUM =
      hasStd
        ? (constraints: MediaStreamConstraints) =>
            navigator.mediaDevices.getUserMedia(constraints)
        : hasWebkit
        ? (constraints: MediaStreamConstraints) =>
            new Promise<MediaStream>((res, rej) =>
              nav.webkitGetUserMedia.call(navigator, constraints, res, rej)
            )
        : null;

    if (!getUM) {
      alert('Mic API not available in this browser.');
      return;
    }

    micPendingRef.current = true;
    const generation = micGeneration.current;
    try {
      const stream: MediaStream = await getUM({ audio: true, video: false });
      if (generation !== micGeneration.current || roleRef.current !== 'speaker') { stream.getTracks().forEach(t => t.stop()); return; }
      stream.getAudioTracks().forEach(t => { t.enabled = !mutedRef.current; });
      localStreamRef.current = stream;
      setMicReady(true);
      console.log('[mic] started, tracks:', stream.getTracks().map(t => t.kind));

      // Immediately attach to ALL existing peers
      Object.values(peersRef.current).forEach((peer) => {
        attachLocalTracksToPeer(peer, stream);
      });
    } catch (e) {
      console.error('Mic permission failed:', e);
      setNotice('Please allow microphone access to speak.');
    } finally { micPendingRef.current = false; }
  }

  function stopMic() {
    micGeneration.current++;
    setMicReady(false);
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    console.log('[mic] stopped');
  }

  /* ------------------- Role toggles ------------------- */
  async function becomeSpeaker() {
    // Only owner may start speaking (starting the room)
    if (!isOwner) {
      alert('Only the post owner can start the audio room.');
      return;
    }

    roleRef.current = 'speaker';
    setMyRole('speaker');           // debounced effect will start mic
    await channelRef.current?.track({ role: 'speaker' });

    if (!madeActiveOnceRef.current) {
      madeActiveOnceRef.current = true;
      void setRoomActive(true);     // flip flag so others see "Enter Audio Room"
    }
  }

  async function becomeListener() {
    roleRef.current = 'listener';
    mutedRef.current = true;
    setMuted(true);
    setMyRole('listener');          // debounced effect will stop mic
    await channelRef.current?.track({ role: 'listener' });

    // If owner stops speaking, mark room inactive
    if (isOwner) {
      madeActiveOnceRef.current = false;
      void setRoomActive(false);
    }
  }

  // Optional: explicit "End Room" for owner
  async function endRoom() {
    if (!isOwner || !window.confirm('End this audio room?')) return;
    try {
      stopMic();
      await channelRef.current?.track({ role: 'listener' });
      roleRef.current = 'listener';
    setMyRole('listener');
      madeActiveOnceRef.current = false;
      await setRoomActive(false);
      router.push(`/chat/${postId}`);
      // Optionally, navigate back:
      // router.back();
    } catch (e) {
      console.warn('endRoom failed', e);
    }
  }

  useEffect(() => {
    const ids = [...new Set([...participants.map(p => p.ap_profile_id), ...(profileId ? [profileId] : [])])];
    if (!ids.length) return;
    let cancelled = false;
    void (async () => {
      const { data } = await supabase.from('profiles').select('id, username, avatar_id, avatar_url').in('id', ids);
      if (cancelled || !data) return;
      setPeople(previous => {
        const next = { ...previous };
        for (const row of data) next[row.id] = row as unknown as (typeof next)[string];
        return next;
      });
    })();
    return () => { cancelled = true; };
  }, [participants, profileId, supabase]);

  function toggleMute() {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    localStreamRef.current?.getAudioTracks().forEach(track => { track.enabled = !next; });
    if (!next && !localStreamRef.current) void startMic();
  }

  const visibleParticipants = [...new Map(participants.map(p => [p.ap_profile_id, p])).values()];
  const speakers = visibleParticipants.filter(p => p.role === 'speaker');
  const listeners = visibleParticipants.filter(p => p.role === 'listener');

  function participantCard(p: PresenceParticipant) {
    const person = people[p.ap_profile_id];
    const name = person?.username || (p.ap_profile_id === profileId ? 'You' : 'Orbio member');
    const avatar = person?.avatar_url || (person?.avatar_id && /^a(?:[1-9]|1[01])$/.test(person.avatar_id) ? `/avatars/thumbs/${person.avatar_id}-thumb.png` : null);
    const self = p.ap_profile_id === profileId;
    return (
      <div key={p.ap_profile_id} className="rounded-2xl border border-slate-200 bg-white p-5 text-center">
        <div className="relative mx-auto mb-3 h-20 w-20">
          {avatar ? <img src={avatar} alt="" className="h-full w-full rounded-full border border-slate-200 object-cover" /> : <div className="flex h-full w-full items-center justify-center rounded-full bg-[#EEEBFF] text-2xl font-bold text-[#6354E8]">{name.charAt(0).toUpperCase()}</div>}
          {p.role === 'speaker' && <div className="absolute bottom-0 right-0 rounded-full border-2 border-white bg-[#6354E8] p-1.5 text-white">{self && muted ? <SpeakerXMarkIcon className="h-4 w-4" /> : <MicrophoneIcon className="h-4 w-4" />}</div>}
        </div>
        <p className="truncate text-sm font-bold">{name}{self && ' (you)'}</p>
        <p className="mt-1 text-xs text-slate-500">{p.ap_profile_id === postOwnerId ? 'Host · ' : ''}{self && p.role === 'speaker' && muted ? 'Muted' : p.role === 'speaker' ? 'Speaker' : 'Listener'}</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 text-slate-900">
      <button onClick={() => router.push(`/chat/${postId}`)} className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-[#6354E8]"><ArrowLeftIcon className="h-4 w-4" /> Back to live chat</button>
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#6354E8] to-[#8979F5] p-7 text-white">
        <img src="/brand/orbio-head.svg" alt="" className="pointer-events-none absolute -right-4 -top-10 h-64 w-64 opacity-15" />
        <div className="relative">
          <div className="mb-4 flex items-center gap-2 text-sm"><MicrophoneIcon className="h-5 w-5" /> Audio study room</div>
          <h1 className="text-2xl font-bold">{title}</h1>
          <p className="mt-2 text-sm text-white/90">Listen, share ideas and learn together through voice.</p>
          <span className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/20 px-3 py-1.5 text-xs font-medium"><span className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-300' : 'bg-amber-300'}`} />{connected ? 'Room connected' : 'Connecting…'}</span>
        </div>
      </section>
      {notice && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">{notice}</p>}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_280px]">
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between"><h2 className="text-lg font-bold">Participants</h2><span className="rounded-full bg-[#EEEBFF] px-3 py-1 text-xs font-semibold text-[#6354E8]">{visibleParticipants.length} in room</span></div>
          <h3 className="text-sm font-semibold text-slate-500">Speakers ({speakers.length})</h3>
          {speakers.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{speakers.map(participantCard)}</div> : <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-500">No speakers yet.</p>}
          <h3 className="text-sm font-semibold text-slate-500">Listeners ({listeners.length})</h3>
          {listeners.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{listeners.map(participantCard)}</div> : <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-500">No listeners yet.</p>}
          <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
            {isOwner && myRole === 'speaker' && <button onClick={toggleMute} className="inline-flex items-center gap-2 rounded-xl bg-[#6354E8] px-4 py-3 text-sm font-semibold text-white">{muted ? <SpeakerXMarkIcon className="h-5 w-5" /> : <MicrophoneIcon className="h-5 w-5" />}{muted ? 'Unmute mic' : 'Mute mic'}</button>}
            {isOwner && <button onClick={myRole === 'speaker' ? becomeListener : becomeSpeaker} disabled={!connected} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-medium disabled:opacity-50">{myRole === 'speaker' ? 'Become listener' : 'Become speaker'}</button>}
            <button onClick={() => { Object.keys(remoteStreams).forEach(id => { const el = document.getElementById(`remote-audio-${id}`) as HTMLAudioElement | null; el?.play().catch(() => setNotice('Audio playback was blocked. Check your browser settings.')); }); }} className="inline-flex items-center gap-2 rounded-xl bg-[#EEEBFF] px-4 py-3 text-sm font-semibold text-[#6354E8]"><SpeakerWaveIcon className="h-5 w-5" /> Enable audio</button>
            <button onClick={() => router.push(`/chat/${postId}`)} className="ml-auto rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 hover:bg-red-100">Leave room</button>
          </div>
          <p className="text-xs text-slate-500">{myRole === 'speaker' ? (micReady ? (muted ? 'Microphone muted' : 'Microphone enabled') : 'Microphone not connected') : 'You are listening. Your microphone is off.'}</p>
          {Object.entries(remoteStreams).map(([id, stream]) => <RemoteAudio key={id} id={id} stream={stream} />)}
        </section>
        <aside className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="flex items-center gap-2 font-bold"><UserGroupIcon className="h-5 w-5 text-[#6354E8]" /> Room information</h3>
            <dl className="mt-5 space-y-4 text-sm"><div className="flex justify-between"><dt className="text-slate-500">Your role</dt><dd className="font-medium capitalize">{myRole}</dd></div><div className="flex justify-between"><dt className="text-slate-500">Participants</dt><dd>{visibleParticipants.length}</dd></div><div className="flex justify-between"><dt className="text-slate-500">Connection</dt><dd>{connected ? 'Connected' : 'Connecting'}</dd></div></dl>
            {isOwner && <button onClick={endRoom} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 px-3 py-3 text-sm font-semibold text-red-600 hover:bg-red-50"><StopCircleIcon className="h-5 w-5" /> End room</button>}
          </section>
          <section className="rounded-2xl bg-[#EEEBFF] p-5"><InformationCircleIcon className="h-6 w-6 text-[#6354E8]" /><h3 className="mt-3 font-bold">Study together</h3><p className="mt-2 text-sm leading-6 text-slate-600">The host can speak while other members listen. Keep your microphone muted when you are not speaking.</p></section>
        </aside>
      </div>
    </div>
  );
}

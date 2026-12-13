'use client';

import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeftIcon, CheckIcon, ArrowPathIcon, CubeIcon, InformationCircleIcon } from '@heroicons/react/24/outline';
import * as THREE from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls, useGLTF } from '@react-three/drei';
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';
import type { Database } from '@/types/supabase';

/* Preset -> GLB path */
const AVATAR_MODEL_BY_ID: Record<string, string> = {
  a1: '/avatars3d/a1.glb',
  a2: '/avatars3d/a2.glb',
  a3: '/avatars3d/a3.glb',
  a4: '/avatars3d/a4.glb',
  a5: '/avatars3d/a5.glb',
  a6: '/avatars3d/a6.glb',
  a7: '/avatars3d/a7.glb',
  a8: '/avatars3d/a8.glb',
  a9: '/avatars3d/a9.glb',
  a10: '/avatars3d/a10.glb',
  a11: '/avatars3d/a11.glb',
};

type ProfileRow = Database['public']['Tables']['profiles']['Row'] & {
  avatar_id?: string | null;
  avatar_url?: string | null;
  username?: string | null;
};

/* ------------ fit helper ------------ */
function fitCameraAndPlace({
  root,
  camera,
  controls,
  size,
  padding,
  modelOffset,
}: {
  root: THREE.Object3D;
  camera: THREE.PerspectiveCamera;
  controls: any;
  size: { width: number; height: number };
  padding: number;
  modelOffset: number;
}) {
  root.position.y = 0;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  root.position.y -= box.min.y;
  root.updateMatrixWorld(true);

  const grounded = new THREE.Box3().setFromObject(root);
  const center = grounded.getCenter(new THREE.Vector3());
  const sphere = grounded.getBoundingSphere(new THREE.Sphere());
  const radius = sphere.radius * (1 + padding);

  const fov = (camera.fov * Math.PI) / 180;
  const aspect = size.width / size.height;
  const hFov = 2 * Math.atan(Math.tan(fov / 2) * aspect);
  const dist = Math.max(radius / Math.sin(fov / 2), radius / Math.sin(hFov / 2));

  camera.position.copy(center.clone().add(new THREE.Vector3(0, radius * 0.2, dist)));
  camera.near = Math.max(0.01, dist * 0.01);
  camera.far = dist * 50;
  camera.updateProjectionMatrix();

  if (controls) {
    controls.target.copy(center);
    controls.update();
  }

  const visualY = modelOffset * radius;
  root.position.y += visualY;

  return { floorY: visualY + 0.0005, radius };
}

type FitAfterReadyProps = {
  groupRef: React.RefObject<THREE.Group | null>;
  padding: number;
  modelOffset: number;
  onFitted: (floorY: number, radius: number) => void;
  refitKey: string;
};
function FitAfterReady({ groupRef, padding, modelOffset, onFitted, refitKey }: FitAfterReadyProps) {
  const { camera, controls, size } = useThree() as any;

  useLayoutEffect(() => {
    const root = groupRef.current;
    if (!root) return;

    const { floorY, radius } = fitCameraAndPlace({
      root,
      camera,
      controls,
      size,
      padding,
      modelOffset,
    });
    onFitted(floorY, radius);
  }, [groupRef, camera, controls, size, padding, modelOffset, onFitted, refitKey]);

  return null;
}

function LoadedModel({ url, onReady }: { url: string; onReady: () => void }) {
  const { scene } = useGLTF(url);
  useLayoutEffect(() => {
    scene.traverse((o: any) => {
      if (o.isMesh && o.material) {
        if ('aoMap' in o.material) { o.material.aoMap = null; o.material.aoMapIntensity = 0; }
        if ('lightMap' in o.material) { o.material.lightMap = null; o.material.lightMapIntensity = 0; }
        o.castShadow = true;
        o.receiveShadow = false;
        o.material.needsUpdate = true;
      }
    });
    onReady();
  }, [scene, onReady]);

  return <primitive object={scene} dispose={null} />;
}

export default function CustomizeAvatarPage() {
  const supabase = createClientComponentClient<Database>();

  const [me, setMe] = useState<{ id: string; username: string | null } | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState('a1');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [rotate, setRotate] = useState(false);
  const [resetKey, setResetKey] = useState(0);

  // 3D state
  const groupRef = useRef<THREE.Group | null>(null);
  const [modelReady, setModelReady] = useState(false);
  const [fitted, setFitted] = useState(false);          // ✅ hide until fitted
  const [floorY, setFloorY] = useState(0);

  const padding = 0.8;
  const modelOffset = 0;
  const floorRadius = 1.6;
  const floorColor = '#a78bfa';
  const showShadow = true;


  useEffect(() => {
    (async () => {
      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) {
        setLoading(false);
        return;
      }
      setMe({ id: userRes.user.id, username: userRes.user.user_metadata?.username ?? null });

      const { data: prof } = await supabase
        .from('profiles')
        .select('id, username, created_at, avatar_id, avatar_url')
        .eq('id', userRes.user.id)
        .single();

      if (prof) {
        setProfile(prof as ProfileRow);
        if (prof.avatar_id && AVATAR_MODEL_BY_ID[prof.avatar_id]) setSelected(prof.avatar_id);
      } else {
        setError('Unable to load your profile. Please refresh and try again.');
      }
      setLoading(false);
    })();
  }, [supabase]);

  const modelUrl = useMemo(() => {
    const id = selected;
    if (!id) return null;
    return AVATAR_MODEL_BY_ID[id] ?? null;
  }, [selected]);

  const handleReady = useCallback(() => setModelReady(true), []);
  const refitKey = `${modelUrl ?? 'none'}-${modelReady ? 'ready' : 'loading'}`;

  const handleFitted = useCallback((y: number) => {
    setFloorY(y);
    // small tick to ensure camera matrices are applied before revealing
    requestAnimationFrame(() => setFitted(true));
  }, []);

  const chooseAvatar = (id: string) => {
    if (selected === id) return;
    setModelReady(false);
    setFitted(false);
    setSelected(id);
    setNotice('');
    setError('');
  };

  const saveAvatar = async () => {
    if (!me || !profile || saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const { error } = await supabase.from('profiles')
        .update({ avatar_id: selected, avatar_url: null } as Database['public']['Tables']['profiles']['Update'])
        .eq('id', me.id);
      if (error) { setError(error.message); return; }
      setProfile(previous => previous ? { ...previous, avatar_id: selected, avatar_url: null } : previous);
      setNotice('Your avatar has been updated.');
    } catch {
      setError('Unable to save your avatar. Please try again.');
    } finally { setSaving(false); }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 w-40 rounded bg-gray-200" />
          <div className="h-[48vh] rounded-lg bg-gray-100" />
        </div>
      </div>
    );
  }

  if (!me) {
    return (
      <div className="max-w-xl mx-auto p-6 text-center">
        <p className="mb-4 text-gray-600">You’re not signed in.</p>
        <Link href="/login" className="inline-block px-4 py-2 rounded bg-blue-600 text-white">
          Go to login
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 text-slate-900">
      <Link href="/profile" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-[#6354E8]">
        <ArrowLeftIcon className="h-4 w-4" /> Back to profile
      </Link>
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#6354E8] to-[#8979F5] p-7 text-white">
        <img src="/brand/orbio-head.svg" alt="" className="pointer-events-none absolute -right-4 -top-12 h-56 w-56 opacity-15" />
        <div className="relative">
          <p className="mb-2 flex items-center gap-2 text-sm"><CubeIcon className="h-5 w-5" /> Your Orbio identity</p>
          <h1 className="text-2xl font-bold">Customise your avatar</h1>
          <p className="mt-2 text-sm text-white/90">Choose a character that feels like you.</p>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between gap-2 px-5 py-4">
            <h2 className="font-bold">3D preview</h2>
            <span className="rounded-full bg-[#EEEBFF] px-3 py-1 text-xs font-medium text-[#6354E8]">Interactive</span>
          </div>
          <div className="relative h-[360px] bg-gradient-to-b from-[#F5F2FF] to-[#E5DFFF] sm:h-[440px]">
            {modelUrl && (
            <Canvas
              key={`${modelUrl}-${resetKey}`}
              shadows={showShadow}
              dpr={[1, 2]}
              camera={{ position: [0, 1.4, 2.2], fov: 35 }}
              // smoother resizing
              gl={{ antialias: true }}
            >
              <ambientLight intensity={0.85} />
              <hemisphereLight intensity={0.65} color="#ffffff" groundColor="#c4b5fd" />
              <directionalLight
                position={[3, 5, 2]}
                intensity={0.85}
                castShadow={showShadow}
                shadow-mapSize-width={1024}
                shadow-mapSize-height={1024}
                shadow-camera-near={0.5}
                shadow-camera-far={20}
              />

              <Suspense fallback={null}>
                {/* Hidden until fitted to avoid first-frame "giant flash" */}
                <group
                  ref={groupRef}
                  key={modelUrl}
                  // extra guard: tiny scale until fitted (not strictly necessary, but harmless)
                  scale={1}
                  visible={fitted}
                >
                  <LoadedModel url={modelUrl} onReady={handleReady} />
                </group>

                {modelReady && (
                  <FitAfterReady
                    groupRef={groupRef}
                    padding={padding}
                    modelOffset={modelOffset}
                    onFitted={handleFitted}
                    refitKey={refitKey}
                  />
                )}                
                {fitted && (
                  <mesh rotation-x={-Math.PI / 2} position={[0, floorY, 0]} receiveShadow={showShadow}>
                    <circleGeometry args={[floorRadius, 64]} />
                    <meshStandardMaterial color={floorColor} metalness={0} roughness={1} />
                  </mesh>
                )}
              </Suspense>

              <OrbitControls
                enablePan={false}
                enableZoom={true}
                minPolarAngle={Math.PI / 2.2}
                maxPolarAngle={Math.PI / 2.2}
                autoRotate={rotate}
                autoRotateSpeed={0.8}
              />
            </Canvas>
            )}
            {!fitted && <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-slate-500">Loading character…</div>}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 p-4">
            <p className="text-xs text-slate-500">Drag to rotate your character</p>
            <div className="flex gap-2">
              <button type="button" aria-pressed={rotate} onClick={() => setRotate(!rotate)} className={`rounded-lg px-3 py-2 text-xs font-medium ${rotate ? 'bg-[#EEEBFF] text-[#6354E8]' : 'border border-slate-200 text-slate-600'}`}>{rotate ? 'Pause rotation' : 'Auto rotate'}</button>
              <button type="button" onClick={() => { setModelReady(false); setFitted(false); setRotate(false); setResetKey(k => k + 1); }} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs"><ArrowPathIcon className="h-4 w-4" /> Reset</button>
            </div>
          </div>
        </section>
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div>
            <h2 className="text-lg font-bold">Choose your character</h2>
            <p className="mt-1 text-sm text-slate-500">Explore all 11 original avatars.</p>
          </div>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-3">
            {Object.keys(AVATAR_MODEL_BY_ID).map((id, index) => (
              <button key={id} type="button" aria-pressed={id === selected} aria-label={`Select avatar ${index + 1}`} disabled={saving} onClick={() => chooseAvatar(id)} className={`relative flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border-2 p-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6354E8] ${id === selected ? 'border-[#6354E8] bg-[#EEEBFF]' : 'border-slate-100 bg-slate-50 hover:border-violet-300'}`}>
                <img src={`/avatars/thumbs/${id}-thumb.png`} alt="" className="h-14 w-14 rounded-full object-contain sm:h-16 sm:w-16" />
                <span className="text-xs text-slate-600">Avatar {index + 1}</span>
                {id === selected && <span className="absolute right-1 top-1 rounded-full bg-[#6354E8] p-1 text-white"><CheckIcon className="h-3 w-3" /></span>}
              </button>
            ))}
          </div>
          <div className="flex items-start gap-2 rounded-xl bg-[#EEEBFF] p-3 text-xs leading-5 text-[#5143CC]"><InformationCircleIcon className="mt-0.5 h-5 w-5 shrink-0" /> Your selected avatar appears on your profile and across Orbio discussions.</div>
          {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <div className="flex gap-3">
            <button type="button" onClick={saveAvatar} disabled={saving || !profile || selected === profile.avatar_id && !profile.avatar_url} className="flex-1 rounded-xl bg-[#6354E8] px-4 py-3 text-sm font-semibold text-white hover:bg-[#5143CC] disabled:opacity-50">{saving ? 'Saving…' : 'Save avatar'}</button>
            <Link href="/profile" className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-medium text-slate-600">Back to profile</Link>
          </div>
        </section>
      </div>
    </div>
  );
}

/* Optional preloads (keeps loading smooth when switching presets later) */
useGLTF.preload?.('/avatars3d/a1.glb');
useGLTF.preload?.('/avatars3d/a2.glb');
useGLTF.preload?.('/avatars3d/a3.glb');
useGLTF.preload?.('/avatars3d/a4.glb');
useGLTF.preload?.('/avatars3d/a5.glb');
useGLTF.preload?.('/avatars3d/a6.glb');
useGLTF.preload?.('/avatars3d/a7.glb');
useGLTF.preload?.('/avatars3d/a8.glb');
useGLTF.preload?.('/avatars3d/a9.glb');
useGLTF.preload?.('/avatars3d/a10.glb');
useGLTF.preload?.('/avatars3d/a11.glb');
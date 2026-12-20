import Link from 'next/link';

export default function OrbitPage() {
  return (
    <main className="max-w-4xl mx-auto p-6">
      <div className="rounded-2xl bg-gradient-to-r from-[#6354E8] to-[#8975F5] p-8 text-white">
        <p className="text-sm text-white/80 mb-2">
          Your university community
        </p>

        <h1 className="text-3xl font-bold mb-3">
          Orbit
        </h1>

        <p className="text-white/90">
          A dedicated space for students to connect,
          collaborate and learn within their university.
        </p>
      </div>

      <div className="mt-6 rounded-2xl border border-gray-200 bg-white p-10 text-center">
        <span className="inline-block rounded-full bg-[#EFEBFF] px-4 py-2 text-sm font-medium text-[#6354E8]">
          Coming soon
        </span>

        <h2 className="mt-5 text-2xl font-semibold text-gray-900">
          Your university, connected.
        </h2>

        <p className="mt-3 max-w-md mx-auto text-gray-500">
          University communities are currently in
          development. In the meantime, explore student
          communities across Orbi.
        </p>

        <Link
          href="/explore"
          className="mt-6 inline-block rounded-xl bg-[#6354E8] px-6 py-3 font-medium text-white hover:bg-[#5142D6]"
        >
          Explore communities
        </Link>
      </div>
    </main>
  );
}
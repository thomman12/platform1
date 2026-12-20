import Link from 'next/link';
import AuthBrand from '@/app/components/AuthBrand';

export default function StudentSignupPage() {
  return (
    <div className="w-full max-w-md mx-auto">
      <AuthBrand />

      <div className="rounded-2xl bg-white/90 p-8 shadow-xl text-center space-y-5">

        <span className="inline-block rounded-full bg-[#EFEBFF] px-4 py-2 text-sm font-medium text-[#6354E8]">
          Coming soon
        </span>

        <h1 className="text-2xl font-bold text-gray-900">
          University verification
        </h1>

        <p className="text-gray-600">
          Verified university communities are currently
          in development. You can still create a regular
          Orbi account and join student communities.
        </p>

        <Link
          href="/signup"
          className="block rounded-xl bg-[#6354E8] px-5 py-3 font-semibold text-white"
        >
          Create an Orbi account
        </Link>

      </div>
    </div>
  );
}
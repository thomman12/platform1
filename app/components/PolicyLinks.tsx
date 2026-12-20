import Link from 'next/link';

export default function PolicyLinks() {
  return (
    <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-white/90">
      <Link href="/privacy" className="hover:underline">
        Privacy Policy
      </Link>

      <span aria-hidden="true">·</span>

      <Link href="/terms" className="hover:underline">
        Terms of Service
      </Link>

      <span aria-hidden="true">·</span>

      <Link
        href="/community-guidelines"
        className="hover:underline"
      >
        Community Guidelines
      </Link>
    </div>
  );
}
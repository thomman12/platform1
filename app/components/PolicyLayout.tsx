import Link from 'next/link';
import type { ReactNode } from 'react';

export default function PolicyLayout({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#F5F6FA] text-[#20243A]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-3">
            <img
              src="/brand/orbio-head.svg"
              alt="Orbi"
              className="h-10 w-10 object-contain"
            />
            <span className="text-2xl font-bold">
              Orbi
            </span>
          </Link>

          <Link
            href="/login"
            className="text-sm font-medium text-[#6354E8]"
          >
            Back to login
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-10">
          <h1 className="mb-8 text-3xl font-bold md:text-4xl">
            {title}
          </h1>

          <div className="space-y-6 text-sm leading-7 text-slate-700 md:text-base">
            {children}
          </div>
        </article>

        <footer className="mt-8 flex flex-wrap justify-center gap-6 text-sm text-slate-500">
          <Link href="/privacy">Privacy Policy</Link>
          <Link href="/terms">Terms of Service</Link>
          <Link href="/community-guidelines">
            Community Guidelines
          </Link>
        </footer>
      </main>
    </div>
  );
}
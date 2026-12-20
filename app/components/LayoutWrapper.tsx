
'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import {
  MagnifyingGlassIcon,
  UserCircleIcon,
} from '@heroicons/react/24/outline';

import Sidebar from './Sidebar';

export default function LayoutWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  const hideSidebarRoutes = [
  '/',
  '/login',
  '/signup',
  '/signup/avatar',
  '/signup/check-email',
  '/signup/student',
  '/verified',
  '/forgot-password',
  '/reset-password',
  '/privacy',
  '/terms',
  '/community-guidelines',
];

  const shouldHideSidebar =
    hideSidebarRoutes.includes(pathname);

  if (shouldHideSidebar) {
    return (
      <div className="min-h-screen">
        {children}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F6FA] text-[#20243A]">

      {/* Global navigation */}
      <header className="sticky top-0 z-50 flex h-[72px] items-center justify-between gap-6 border-b border-slate-200 bg-white px-6">

        {/* Original Orbio branding */}
        <Link
          href="/home"
          className="flex shrink-0 items-center gap-3"
        >
          <img
            src="/brand/orbio-head.svg"
            alt="Orbio mascot"
            draggable={false}
            className="h-11 w-11 object-contain transition-transform hover:scale-105"
          />

          <span className="text-2xl font-bold tracking-tight">
            Orbio
          </span>
        </Link>

        {/* Global search */}
        <form
          action="/explore"
          method="GET"
          className="hidden w-full max-w-[560px] sm:block"
        >
          <div className="flex h-11 items-center gap-3 rounded-xl border border-slate-200 bg-[#F5F6FA] px-4 focus-within:border-[#6354E8]">

            <MagnifyingGlassIcon className="h-5 w-5 shrink-0 text-slate-500" />

            <input
              type="search"
              name="q"
              aria-label="Search communities"
              placeholder="Search communities..."
              className="w-full bg-transparent text-sm outline-none"
            />

          </div>
        </form>

        {/* Profile */}
        <Link
          href="/profile"
          aria-label="My profile"
          className="rounded-full bg-[#EEEBFF] p-1.5 text-[#6354E8] transition hover:bg-[#DDD7FF]"
        >
          <UserCircleIcon className="h-8 w-8" />
        </Link>

      </header>

      {/* Main application */}
      <div className="flex min-h-[calc(100vh-72px)]">

        <Sidebar />

        <main className="min-w-0 flex-1 p-4 md:p-6">
          {children}
        </main>

      </div>
    </div>
  );
}

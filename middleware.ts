import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { createMiddlewareClient } from '@supabase/auth-helpers-nextjs';

export async function middleware(req: NextRequest) {
  const res = NextResponse.next();

  const supabase = createMiddlewareClient({
    req,
    res,
  });

  function redirectToLogin() {
    const url = new URL('/login', req.url);

    const redirect = NextResponse.redirect(url);

    // Preserve any authentication cookie updates.
    for (const cookie of res.cookies.getAll()) {
      redirect.cookies.set(cookie);
    }

    return redirect;
  }

  try {
    // Validate the user with Supabase Auth.
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user || !user.email_confirmed_at) {
      return redirectToLogin();
    }

    // Check account activation.
    const { data: profile, error: profileError } =
      await supabase
        .from('profiles')
        .select('activated_at')
        .eq('id', user.id)
        .maybeSingle();

    if (
      profileError ||
      !profile ||
      !profile.activated_at
    ) {
      return redirectToLogin();
    }

    return res;

  } catch {
    return redirectToLogin();
  }
}

export const config = {
  matcher: [
    '/home/:path*',
    '/explore/:path*',
    '/saved/:path*',
    '/profile/:path*',
    '/community/:path*',
    '/create-community/:path*',
    '/post/:path*',
    '/chat/:path*',
    '/audio/:path*',
    '/user/:path*',
    '/orbit/:path*',
    '/moderation/:path*',
  ],
};
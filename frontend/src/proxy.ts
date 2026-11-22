/**
 * Edge middleware. This DOES run, on every matching request.
 *
 * `proxy.ts` exporting `proxy` is Next 16's convention for what used to be
 * `middleware.ts` exporting `middleware` — which is easy to misread as a dead helper,
 * since nothing in the codebase imports it. It is invoked by the framework, not by us:
 * the dev server attributes time to it on every request (`GET /signin 200 in 274ms
 * (compile: 135ms, proxy.ts: 14ms, render: 125ms)`). Do not delete it on the assumption
 * that it is unused, and do not rename it to `middleware.ts` on this version.
 *
 * It is the first of two layers. This one matches path prefixes at the edge, using
 * `getAllowedDashboardPaths` to decide which dashboards a role may reach. The second is
 * the server-side check inside each route group's layout (`requireSchoolAuth`, the
 * student layout's workspace redirect, the admin layout's role check), which sits next to
 * the data and is what actually guarantees access control. `/api/*` is not matched here
 * at all — every backend endpoint carries its own role guard.
 *
 * Because this file is live, `getAllowedDashboardPaths` is load-bearing: it used to list
 * `/admin` for `principal`, so this middleware waved principals straight through to the
 * platform admin area, and the admin route group was the one group with no layout check
 * of its own to stop them. See the note on that function.
 */
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { decodeJwtPayload, getDashboardPathForRole, getAllowedDashboardPaths } from '@/lib/auth';

const PROTECTED_ROUTES = [
  '/studentdashboard',
  '/tutordashboard',
  '/parentdashboard',
  '/principledashboard',
  '/admin',
];

const AUTH_ROUTES = ['/signin', '/signup'];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get('session_token')?.value;

  // 1. Check if the user is trying to access a protected route
  const isProtectedRoute = PROTECTED_ROUTES.some((route) => pathname.startsWith(route));

  if (isProtectedRoute) {
    if (!token) {
      // Unauthenticated -> bounce to signin
      const url = request.nextUrl.clone();
      url.pathname = '/signin';
      return NextResponse.redirect(url);
    }

    const decoded = decodeJwtPayload(token);

    // If token is invalid or lacks role, force re-login
    if (!decoded || !decoded.role) {
      const url = request.nextUrl.clone();
      url.pathname = '/signin';
      const response = NextResponse.redirect(url);
      response.cookies.delete('session_token');
      return response;
    }

    // Role-based protection:
    // Principals can access both /principledashboard and /tutordashboard (mode switching).
    // Other roles are constrained to their expected dashboard.
    const allowedPaths = getAllowedDashboardPaths(decoded.role);
    const isAllowed = allowedPaths.some((p) => pathname.startsWith(p));

    if (!isAllowed) {
      const url = request.nextUrl.clone();
      url.pathname = allowedPaths[0] || '/signin';
      return NextResponse.redirect(url);
    }
  }

  // 2. Check if logged-in user is hitting signin/signup
  if (AUTH_ROUTES.some((route) => pathname.startsWith(route))) {
    const errorParam = request.nextUrl.searchParams.get('error');
    const logoutParam = request.nextUrl.searchParams.get('logout');
    if (token && !errorParam && !logoutParam) {
      const decoded = decodeJwtPayload(token);
      if (decoded && decoded.role) {
        const expectedDashboard = getDashboardPathForRole(decoded.role);
        const url = request.nextUrl.clone();
        url.pathname = expectedDashboard !== '/' ? expectedDashboard : '/principledashboard';
        return NextResponse.redirect(url);
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public assets
     */
    '/((?!api|_next/static|_next/image|favicon.ico|.*\\.png|.*\\.svg|.*\\.jpg).*)',
  ],
};

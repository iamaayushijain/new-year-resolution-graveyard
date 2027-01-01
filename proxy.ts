import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// 1. Give every visitor an anonymous voter id (httpOnly cookie) so votes can be
//    counted once per person without sign-in.
// 2. Best-effort rate limit on POSTs (server actions: votes and submissions).
//    This map lives per server instance; for multi-region production, swap it
//    for a shared store (Upstash Redis or a Supabase table).
// 3. Keep Supabase sign-ins fresh. Pages can't write cookies, so a session that
//    expired (after an hour) has to be renewed here or people get signed out.

const WINDOW_MS = 60_000;
const MAX_POSTS = 40;
const hits = new Map<string, { n: number; reset: number }>();

function limited(ip: string) {
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || h.reset < now) {
    hits.set(ip, { n: 1, reset: now + WINDOW_MS });
    if (hits.size > 5000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
    return false;
  }
  h.n++;
  return h.n > MAX_POSTS;
}

async function refreshSession(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  if (!req.cookies.getAll().some((c) => c.name.startsWith("sb-"))) return res;

  const sb = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list, headers) => {
        for (const { name, value } of list) req.cookies.set(name, value);
        res = NextResponse.next({ request: req }); // so this request sees the new session too
        for (const { name, value, options } of list) res.cookies.set(name, value, options);
        for (const [k, v] of Object.entries(headers ?? {})) res.headers.set(k, v);
      },
    },
  });
  await sb.auth.getSession(); // only calls Supabase when the session has expired
  return res;
}

export async function proxy(req: NextRequest) {
  if (req.method === "POST") {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (limited(ip)) {
      return new NextResponse("Too many requests. Try again in a minute.", { status: 429 });
    }
  }

  // If the callback address isn't on Supabase's allow list, it sends people to the
  // home page with their sign-in code instead. Finish signing them in.
  const { pathname, searchParams, origin } = req.nextUrl;
  if (pathname === "/" && searchParams.has("code")) {
    return NextResponse.redirect(`${origin}/auth/callback?next=/&code=${encodeURIComponent(searchParams.get("code")!)}`);
  }

  const res = await refreshSession(req);
  if (!req.cookies.get("vid")) {
    res.cookies.set("vid", crypto.randomUUID() + crypto.randomUUID().slice(0, 8), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 400,
    });
  }
  return res;
}

export const config = {
  matcher: ["/((?!_vercel/|_next/static|_next/image|api/og|favicon.ico|handmade/).*)"],
};

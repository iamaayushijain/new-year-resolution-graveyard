import { NextResponse, type NextRequest } from "next/server";
import { moveCardsToUser } from "@/lib/data";
import { supabaseServer } from "@/lib/supabase/server";

// Only ever send people on to this site. Parsed the way a browser would, because
// "/\\evil.com" looks like a path but isn't one.
function ownPath(raw: string | null, origin: string) {
  try {
    const u = new URL(raw || "/me", origin);
    return u.origin === origin ? u.pathname + u.search : "/me";
  } catch {
    return "/me";
  }
}

// Google sign-in lands here. Exchange the code for a session, then carry on
// to where they were going (the page they signed in from).
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const next = ownPath(url.searchParams.get("next"), url.origin);
  if (code) {
    const sb = await supabaseServer();
    const { data, error } = await sb.auth.exchangeCodeForSession(code);
    if (error) {
      const back = new URL(url.origin + next);
      back.searchParams.set("signin", "failed");
      return NextResponse.redirect(back);
    }
    const vid = req.cookies.get("vid")?.value;
    // If this fails they're still signed in, and the goal still works from this browser.
    if (vid) await moveCardsToUser(vid, data.user.id).catch((e) => console.error("moving goals to account failed", e));
  }
  return NextResponse.redirect(new URL(url.origin + next));
}

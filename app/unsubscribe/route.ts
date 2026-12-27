import { type NextRequest } from "next/server";
import { setCheckinEmails } from "@/lib/data";
import { verify } from "@/lib/tokens";

// GET shows a confirm button (so link scanners can't unsubscribe people).
// POST does it; that's also what mail apps' one-click unsubscribe sends.

const page = (body: string) =>
  new Response(
    `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Check-in emails</title></head>
<body style="margin:0;font-family:system-ui,sans-serif;background:#8d6b4b;color:#23201c;display:grid;place-items:center;min-height:100vh;padding:20px">
<div style="background:#fff;border-radius:8px;padding:28px;max-width:440px">${body}</div></body></html>`,
    { headers: { "content-type": "text/html; charset=utf-8" } },
  );

export async function GET(req: NextRequest) {
  const u = req.nextUrl.searchParams.get("u") ?? "";
  const t = req.nextUrl.searchParams.get("t") ?? "";
  if (!verify(t, "unsub", u)) return page(`<p>This link has expired. Open a newer check-in email and try again.</p>`);
  const action = `/unsubscribe?u=${encodeURIComponent(u)}&t=${encodeURIComponent(t)}`;
  return page(`<h1 style="margin:0 0 10px;font-size:1.4rem">Stop the weekly check-ins?</h1>
<p>Your card stays on the wall. We just won't ask how it's going.</p>
<form method="post" action="${action}"><button style="font:inherit;font-weight:700;padding:12px 18px;border:2px solid #23201c;border-radius:6px;background:#f4ad60;cursor:pointer">Stop checking in</button></form>
<p style="margin-top:16px"><a href="/" style="color:#57504a">Keep them coming</a></p>`);
}

export async function POST(req: NextRequest) {
  const u = req.nextUrl.searchParams.get("u") ?? "";
  const t = req.nextUrl.searchParams.get("t") ?? "";
  if (!verify(t, "unsub", u)) return page(`<p>This link has expired.</p>`);
  await setCheckinEmails(u, false);
  return page(`<h1 style="margin:0 0 10px;font-size:1.4rem">Done</h1><p>No more check-in emails. Your card stays on the wall.</p><p><a href="/" style="color:#57504a">Back to the board</a></p>`);
}

import type { NextRequest } from "next/server";

// Vercel Cron sends "Authorization: Bearer $CRON_SECRET" automatically.
export function cronAllowed(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

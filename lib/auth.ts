import "server-only";
import { cookies, headers } from "next/headers";
import { ownerOf, visitorCardIds } from "./data";
import { supabaseServer } from "./supabase/server";
import { hashConnection, verify } from "./tokens";
import type { User } from "./types";

export async function currentUser(): Promise<User | null> {
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  const u = data.user;
  if (!u) return null;
  const meta = u.user_metadata ?? {};
  return {
    id: u.id,
    email: u.email ?? "",
    name: (meta.full_name || meta.name || u.email?.split("@")[0] || "").toString(),
  };
}

// This browser's private id, set by proxy.ts.
export async function visitorId() {
  return (await cookies()).get("vid")?.value ?? "";
}

// Who's asking, by internet connection: for limits that clearing cookies
// shouldn't get around. One IPv6 customer gets a whole /64, so count that as one.
export async function connectionId() {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!ip.includes(":") || ip.includes(".")) return hashConnection(ip.replace(/^.*:/, ""));
  const [head, tail] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const full = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return hashConnection(full.slice(0, 4).map((h) => parseInt(h, 16).toString(16)).join(":"));
}

// The owner may act on a card if they're signed in as its owner, posted it from
// this browser without an account, or arrived from a signed link in their
// check-in email.
export async function mayActOn(id: string, token?: string | null) {
  if (verify(token, "checkin", id)) return true;
  const owner = await ownerOf(id);
  if (owner) return (await currentUser())?.id === owner;
  const vid = await visitorId();
  return Boolean(vid) && (await visitorCardIds(vid)).includes(id);
}

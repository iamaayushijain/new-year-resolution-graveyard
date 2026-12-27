import "server-only";
import { unstable_cache } from "next/cache";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./env";
import type { Category, Checkin, Commitment, Me, User, VoteType } from "./types";
import { format } from "date-fns";
import { CHECKINS, MAX_MISSES, missedCheckins, nextCheckin, numberAt, statusForMisses, streakFrom } from "./checkins";

// ---------------------------------------------------------------------------
// Everything shown in the app comes from Supabase. There is no other source.
// Reads of public card data use the anon key. Every write, and everything
// private (bookmarks, who owns what), goes through the service role after the
// caller has checked the signed-in user or a signed link.
// ---------------------------------------------------------------------------

const PUBLIC_COLS =
  "id,nickname,commitment_text,deadline,context,category,believe_count,doubt_count,created_at," +
  "status,death_date,cause_of_death,died_at,survived_at,current_streak,total_checkins," +
  "consecutive_misses,last_checkin_at,checkin_status,moderation";

type Row = Commitment & { user_id: string | null; reminded_checkin?: number }; // null: posted without signing in
const strip = ({ user_id: _u, reminded_checkin: _r, ...c }: Row): Commitment => c;

let anonClient: SupabaseClient | null = null;
function db() {
  anonClient ??= createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  return anonClient;
}
let adminClient: SupabaseClient | null = null;
function admin() {
  adminClient ??= createClient(SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  return adminClient;
}

// Reads -------------------------------------------------------------------------

export async function listCommitments(limit = 800): Promise<Commitment[]> {
  const { data, error } = await db()
    .from("commitments")
    .select(PUBLIC_COLS)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as unknown as Commitment[];
}

// The same list, shared between visitors for 30 seconds. For pages that can't be
// cached whole because part of them depends on who's looking.
export const BOARD_TAG = "board";
export const listCommitmentsCached = unstable_cache(() => listCommitments(), ["board"], { revalidate: 30, tags: [BOARD_TAG] });

async function getRow(id: string): Promise<Row | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await admin().from("commitments").select(`${PUBLIC_COLS},user_id`).eq("id", id).maybeSingle();
  if (error) throw error;
  return data as unknown as Row | null;
}

export async function getCommitment(id: string): Promise<Commitment | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await db().from("commitments").select(PUBLIC_COLS).eq("id", id).maybeSingle();
  if (error) throw error;
  return data as unknown as Commitment | null;
}

export async function ownerOf(id: string): Promise<string | null> {
  return (await getRow(id))?.user_id ?? null;
}

export async function listCheckins(id: string): Promise<Checkin[]> {
  const { data, error } = await db()
    .from("checkins")
    .select("week_number,status,note,created_at")
    .eq("commitment_id", id)
    .order("week_number");
  if (error) throw error;
  return (data ?? []) as Checkin[];
}

export async function listMine(userId: string): Promise<Commitment[]> {
  const { data, error } = await admin()
    .from("commitments")
    .select(PUBLIC_COLS)
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as Commitment[];
}

// The private board --------------------------------------------------------------
// Your own cards plus the ones you saved. Callers pass the signed-in user's id,
// never one from the request.

export async function listFriendsBoard(userId: string): Promise<Me & { cards: Commitment[] }> {
  const [mine, { data, error }] = await Promise.all([
    listMine(userId),
    admin()
      .from("bookmarks")
      .select(`commitments(${PUBLIC_COLS})`)
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
  ]);
  if (error) throw error;
  const saved = (data as unknown as { commitments: Commitment }[]).map((r) => r.commitments).filter((c) => c.moderation !== "hidden");
  const mineIds = mine.map((c) => c.id);
  return {
    signedIn: true,
    mine: mineIds,
    saved: saved.map((c) => c.id),
    cards: [...mine, ...saved.filter((c) => !mineIds.includes(c.id))],
  };
}

export async function boardIds(userId: string): Promise<Me> {
  const [mine, saved] = await Promise.all([
    admin().from("commitments").select("id").eq("user_id", userId),
    admin().from("bookmarks").select("commitment_id").eq("user_id", userId),
  ]);
  if (mine.error) throw mine.error;
  if (saved.error) throw saved.error;
  return {
    signedIn: true,
    mine: mine.data.map((r) => r.id as string),
    saved: saved.data.map((r) => r.commitment_id as string),
  };
}

export async function setBookmark(userId: string, commitmentId: string, on: boolean) {
  const { error } = on
    ? await admin()
        .from("bookmarks")
        .upsert({ user_id: userId, commitment_id: commitmentId }, { onConflict: "user_id,commitment_id", ignoreDuplicates: true })
    : await admin().from("bookmarks").delete().eq("user_id", userId).eq("commitment_id", commitmentId);
  if (error) throw error;
}

// Goals posted without an account ----------------------------------------------------
// These belong to the browser that posted them (its httpOnly visitor cookie)
// until that person signs in.

export async function listVisitorCards(visitorId: string): Promise<Commitment[]> {
  const { data, error } = await admin()
    .from("card_claims")
    .select(`commitments(${PUBLIC_COLS})`)
    .eq("visitor_id", visitorId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data as unknown as { commitments: Commitment }[]).map((r) => r.commitments);
}

export async function visitorCardIds(visitorId: string): Promise<string[]> {
  const { data, error } = await admin().from("card_claims").select("commitment_id").eq("visitor_id", visitorId);
  if (error) throw error;
  return data.map((r) => r.commitment_id as string);
}

// On sign-in: move this browser's goals to the account, so reminders start.
export async function moveCardsToUser(visitorId: string, userId: string) {
  const ids = await visitorCardIds(visitorId);
  if (ids.length === 0) return;
  const cards = await admin().from("commitments").update({ user_id: userId }).in("id", ids).is("user_id", null);
  if (cards.error) throw cards.error;
  const checkins = await admin().from("checkins").update({ user_id: userId }).in("commitment_id", ids).is("user_id", null);
  if (checkins.error) throw checkins.error;
  const claims = await admin().from("card_claims").delete().in("commitment_id", ids);
  if (claims.error) throw claims.error;
}

// Posting -------------------------------------------------------------------------

export type NewCommitment = {
  nickname: string;
  commitment_text: string;
  deadline: string;
  context: string | null;
  category: Category;
};

export async function insertCommitment(userId: string | null, visitorId: string, input: NewCommitment): Promise<Commitment> {
  const { data, error } = await admin()
    .from("commitments")
    .insert({ ...input, user_id: userId })
    .select(PUBLIC_COLS)
    .single();
  if (error) throw error;
  const card = data as unknown as Commitment;
  if (!userId) {
    const claim = await admin().from("card_claims").insert({ commitment_id: card.id, visitor_id: visitorId });
    if (claim.error) {
      // Don't leave a goal on the wall that nobody can check in on or bury.
      await admin().from("commitments").delete().eq("id", card.id);
      throw claim.error;
    }
  }
  return card;
}

// False when this connection has already posted its 5 goals in the last 24 hours.
export async function takePostSlot(connection: string): Promise<boolean> {
  const { data, error } = await admin().rpc("take_post_slot", { p_connection: connection });
  if (error) throw error;
  return data === true;
}

// True if this report was the one that hid the goal.
export async function reportGoal(id: string, connection: string): Promise<boolean> {
  const { data, error } = await admin().rpc("report_goal", { p_commitment: id, p_connection: connection });
  if (error) throw error;
  return data === true;
}

// Votes -------------------------------------------------------------------------------

// null when too many people on this connection have voted on this goal already.
export async function castVote(commitmentId: string, fingerprint: string, vote: VoteType | null, connection: string) {
  const { data, error } = await admin().rpc("cast_vote", {
    p_commitment: commitmentId,
    p_fingerprint: fingerprint,
    p_vote: vote,
    p_connection: connection,
  });
  if (error?.message.includes("vote_limit")) return null;
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return { believe_count: row.believe_count as number, doubt_count: row.doubt_count as number };
}

export async function myVotes(fingerprint: string): Promise<Record<string, VoteType>> {
  if (!fingerprint) return {};
  const out: Record<string, VoteType> = {};
  const { data, error } = await admin().rpc("my_votes", { p_fingerprint: fingerprint });
  if (error) return {};
  for (const r of data as { commitment_id: string; vote_type: VoteType }[]) out[r.commitment_id] = r.vote_type;
  return out;
}

// Check-ins ------------------------------------------------------------------------
// Callers must have checked that the request is from the owner.

export async function recordAlive(id: string, now = new Date()): Promise<{ commitment: Commitment; number: number } | "not open"> {
  const row = await getRow(id);
  if (!row) throw new Error("Not found");
  if (row.status !== "alive") throw new Error("This card isn't alive any more");
  const existing = await listCheckins(id);
  const done = new Set(existing.filter((k) => k.status === "alive").map((k) => k.week_number));
  const number = numberAt(row, now);
  if (number < 1 || number > CHECKINS || missedCheckins(row, now) > MAX_MISSES) return "not open";

  if (!done.has(number)) {
    const k: Checkin = { week_number: number, status: "alive", note: null, created_at: now.toISOString() };
    const { error } = await admin()
      .from("checkins")
      .upsert({ commitment_id: id, user_id: row.user_id, ...k }, { onConflict: "commitment_id,week_number", ignoreDuplicates: true });
    if (error) throw error;
    done.add(number);
  }

  const patch = {
    total_checkins: done.size,
    current_streak: streakFrom(done, number),
    last_checkin_at: now.toISOString(),
  };
  const missed = missedCheckins({ ...row, ...patch }, now);
  const commitment = await patchRow(id, { ...patch, consecutive_misses: missed, checkin_status: statusForMisses(missed) });
  return { commitment, number };
}

export async function setNote(id: string, number: number, note: string | null) {
  const { error } = await admin().from("checkins").update({ note }).eq("commitment_id", id).eq("week_number", number);
  if (error) throw error;
}

export async function bury(id: string, deathDate: string, cause: string, now = new Date()): Promise<Commitment> {
  const row = await getRow(id);
  if (!row) throw new Error("Not found");
  if (row.status !== "alive") throw new Error("This card isn't alive any more");
  // It dies at the first check-in that hasn't been answered yet.
  const answered = new Set((await listCheckins(id)).map((x) => x.week_number));
  let number = Math.min(CHECKINS, Math.max(1, numberAt(row, now)));
  while (number < CHECKINS && answered.has(number)) number++;
  const k: Checkin = { week_number: number, status: "dead", note: null, created_at: now.toISOString() };
  const { error } = await admin()
    .from("checkins")
    .upsert({ commitment_id: id, user_id: row.user_id, ...k }, { onConflict: "commitment_id,week_number" });
  if (error) throw error;
  return patchRow(id, {
    status: "dead",
    death_date: deathDate,
    cause_of_death: cause,
    died_at: now.toISOString(),
  });
}

async function patchRow(id: string, patch: Partial<Row>): Promise<Commitment> {
  const { data, error } = await admin().from("commitments").update(patch).eq("id", id).select(PUBLIC_COLS).single();
  if (error) throw error;
  return data as unknown as Commitment;
}

// Users and email preferences -------------------------------------------------------

export type Owner = User & { checkin_emails: boolean; email_slot: "sun" | "mon" };

export async function owners(ids: string[]): Promise<Map<string, Owner>> {
  const out = new Map<string, Owner>();
  if (ids.length === 0) return out;
  const { data, error } = await admin().rpc("owner_emails", { p_users: ids });
  if (error) throw error;
  for (const r of data as Owner[]) out.set(r.id, r);
  return out;
}

export async function setCheckinEmails(userId: string, on: boolean) {
  const { error } = await admin().from("profiles").upsert({ id: userId, checkin_emails: on }, { onConflict: "id" });
  if (error) throw error;
}

export async function logEmail(userId: string, kind: string, slot: string | null, subject: string) {
  const entry = { user_id: userId, kind, slot, subject, sent_at: new Date().toISOString() };
  await admin().from("email_log").insert(entry);
}

// Jobs ---------------------------------------------------------------------------------

async function allRows(filter: { status?: string }): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += 1000) {
    let q = admin().from("commitments").select(`${PUBLIC_COLS},user_id,reminded_checkin`).range(from, from + 999);
    if (filter.status) q = q.eq("status", filter.status);
    const { data, error } = await q;
    if (error) throw error;
    out.push(...((data ?? []) as unknown as Row[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

// Daily: count missed check-ins, expire cards that missed too many, and mark the
// rest as survived once their deadline has passed. (consecutive_misses holds all
// the misses so far, in a row or not.) Idempotent: misses are computed from dates, not incremented.
export async function runDaily(now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  const alive = await allRows({ status: "alive" });
  const survivedRows: Row[] = [];
  let missUpdates = 0;
  let expired = 0;

  for (const r of alive) {
    const misses = missedCheckins(r, now);
    if (misses > MAX_MISSES) {
      await bury(r.id, format(now, "MMMM do, yyyy"), `Expired after ${misses} missed check-ins`, now);
      expired++;
      continue;
    }
    if (r.deadline < today) {
      const c = await patchRow(r.id, { status: "survived", survived_at: now.toISOString(), consecutive_misses: 0, checkin_status: "active" });
      survivedRows.push({ ...c, user_id: r.user_id });
      continue;
    }
    const state = statusForMisses(misses);
    if (misses !== r.consecutive_misses || state !== r.checkin_status) {
      await patchRow(r.id, { consecutive_misses: misses, checkin_status: state });
      missUpdates++;
    }
  }
  return { survived: survivedRows, missUpdates, expired };
}

// Check-ins that have opened and that we haven't emailed about yet, by owner.
export async function remindersDue(now = new Date()) {
  const byUser = new Map<string, { card: Commitment; number: number }[]>();
  for (const r of await allRows({ status: "alive" })) {
    if (!r.user_id || r.checkin_status === "inactive" || r.moderation === "hidden") continue;
    const next = nextCheckin(r, now);
    if (next.kind !== "open" || (r.reminded_checkin ?? 0) >= next.n) continue;
    byUser.set(r.user_id, [...(byUser.get(r.user_id) ?? []), { card: strip(r), number: next.n }]);
  }
  const people = await owners([...byUser.keys()]);
  return [...byUser].flatMap(([id, due]) => {
    const owner = people.get(id);
    return owner?.checkin_emails && owner.email ? [{ owner, due }] : [];
  });
}

export async function markReminded(id: string, number: number) {
  await patchRow(id, { reminded_checkin: number });
}

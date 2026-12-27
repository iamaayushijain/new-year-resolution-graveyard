"use server";

import { format } from "date-fns";
import { cookies } from "next/headers";
import { revalidatePath, updateTag } from "next/cache";
import { connectionId, currentUser, mayActOn, visitorId } from "@/lib/auth";
import { BOARD_TAG, boardIds, bury, castVote, getCommitment, insertCommitment, listCheckins, myVotes, recordAlive, reportGoal, setBookmark, setNote, takePostSlot, visitorCardIds } from "@/lib/data";
import { CATEGORIES, type Category, type Checkin, type Commitment, type Me, type VoteType } from "@/lib/types";

async function fingerprint() {
  const store = await cookies();
  let vid = store.get("vid")?.value;
  if (!vid) {
    vid = crypto.randomUUID() + crypto.randomUUID().slice(0, 8);
    store.set("vid", vid, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 400 });
  }
  return vid;
}

const clean = (v: FormDataEntryValue | null | undefined, max: number) =>
  String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

function refresh(id?: string) {
  updateTag(BOARD_TAG);
  revalidatePath("/");
  revalidatePath("/wall");
  revalidatePath("/graveyard");
  if (id) revalidatePath(`/c/${id}`);
}

// Votes (no sign-in) ------------------------------------------------------------

export async function voteAction(commitmentId: string, vote: VoteType | null) {
  const counts = await castVote(commitmentId, await fingerprint(), vote, await connectionId());
  return counts ? { ok: true as const, ...counts } : { ok: false as const };
}

// Everything that differs per visitor, in one request: the board pages
// themselves are cached and shared.
export async function getMe(): Promise<Me & { votes: Record<string, VoteType> }> {
  const vid = await visitorId();
  const [votes, user] = await Promise.all([myVotes(vid), currentUser()]);
  const me = user ? await boardIds(user.id) : { signedIn: false, mine: vid ? await visitorCardIds(vid) : [], saved: [] };
  return { ...me, votes };
}

// Private board (sign-in required) ------------------------------------------------

export async function bookmarkAction(id: string, on: boolean): Promise<{ ok: true } | { ok: false; error: "signin" | "failed" }> {
  const user = await currentUser();
  if (!user) return { ok: false, error: "signin" };
  try {
    await setBookmark(user.id, String(id), on === true);
    return { ok: true };
  } catch (e) {
    console.error(e);
    return { ok: false, error: "failed" };
  }
}

export async function reportAction(id: string) {
  if (await reportGoal(String(id), await connectionId())) refresh(id);
}

export async function getTimeline(id: string): Promise<Checkin[]> {
  return listCheckins(id);
}

// Posting a card (no sign-in needed) ------------------------------------------------

export type SubmitState =
  | { ok: false; errors: Partial<Record<"nickname" | "commitment_text" | "deadline" | "category" | "form", string>> }
  | { ok: true; commitment: Commitment };

export async function submitCommitment(_prev: SubmitState | null, form: FormData): Promise<SubmitState> {
  const nickname = clean(form.get("nickname"), 60);
  const commitment_text = clean(form.get("commitment_text"), 140);
  const deadline = clean(form.get("deadline"), 10);
  const context = clean(form.get("context"), 140) || null;
  const category = clean(form.get("category"), 20) as Category;

  const errors: Extract<SubmitState, { ok: false }>["errors"] = {};
  if (!nickname) errors.nickname = "Add a name. Any name works.";
  if (commitment_text.length < 3) errors.commitment_text = "Write your goal in a few words.";
  const d = new Date(deadline + "T00:00:00");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline) || isNaN(d.getTime())) errors.deadline = "Pick a date.";
  else if (d < today) errors.deadline = "The date has already passed.";
  else if (d.getFullYear() > 2028) errors.deadline = "Pick a date before 2029.";
  if (!CATEGORIES.includes(category)) errors.category = "Pick the closest one.";
  if (Object.keys(errors).length) return { ok: false, errors };

  try {
    if (!(await takePostSlot(await connectionId()))) {
      return { ok: false, errors: { form: "That's 5 goals from your connection today. Try again tomorrow." } };
    }
    const commitment = await insertCommitment((await currentUser())?.id ?? null, await fingerprint(), { nickname, commitment_text, deadline, context, category });
    refresh();
    return { ok: true, commitment };
  } catch (e) {
    console.error(e);
    return { ok: false, errors: { form: "That didn't save. Try again in a moment." } };
  }
}

// Check-ins (owner only: see mayActOn) ------------------------------

export type CheckinResult =
  | { ok: true; commitment: Commitment; number: number; checkins: Checkin[] }
  | { ok: false; error: string };

export async function checkInAlive(id: string, token: string | null): Promise<CheckinResult> {
  if (!(await mayActOn(id, token))) return { ok: false, error: "forbidden" };
  try {
    const res = await recordAlive(id);
    if (res === "not open") return { ok: false, error: "not open" };
    refresh(id);
    return { ok: true, ...res, checkins: await listCheckins(id) };
  } catch (e) {
    const c = await getCommitment(id);
    if (c && c.status !== "alive") return { ok: false, error: c.status };
    console.error(e);
    return { ok: false, error: "failed" };
  }
}

export async function saveNote(id: string, token: string | null, number: number, note: string) {
  if (!(await mayActOn(id, token))) return { ok: false as const };
  await setNote(id, number, clean(note, 140) || null);
  refresh(id);
  return { ok: true as const, checkins: await listCheckins(id) };
}

export type BuryState = { ok: true; commitment: Commitment; checkins: Checkin[] } | { ok: false; error: string } | null;

export async function buryAction(_prev: BuryState, form: FormData): Promise<BuryState> {
  const id = clean(form.get("id"), 64);
  const token = clean(form.get("t"), 600) || null;
  if (!(await mayActOn(id, token))) return { ok: false, error: "This link isn't valid any more. Sign in to do this." };

  const cause = clean(form.get("cause_of_death"), 140);
  const dateRaw = clean(form.get("death_date"), 10);
  if (cause.length < 2) return { ok: false, error: "Write what killed it. That's the whole point." };
  const d = new Date(dateRaw + "T12:00:00");
  if (isNaN(d.getTime())) return { ok: false, error: "Pick the day it died." };
  if (d.getTime() > Date.now() + 86_400_000) return { ok: false, error: "It can't die in the future." };

  const c = await getCommitment(id);
  if (!c) return { ok: false, error: "That card doesn't exist." };
  if (c.status !== "alive") return { ok: false, error: "This card isn't alive any more." };
  if (d < new Date(c.created_at.slice(0, 10) + "T00:00:00")) return { ok: false, error: "That's before it went on the wall." };

  try {
    const commitment = await bury(id, format(d, "MMMM do, yyyy"), cause);
    refresh(id);
    return { ok: true, commitment, checkins: await listCheckins(id) };
  } catch (e) {
    console.error(e);
    return { ok: false, error: "That didn't save. Try again in a moment." };
  }
}

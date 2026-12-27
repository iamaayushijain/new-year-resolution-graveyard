import type { CheckinStatus, Checkin, Commitment } from "./types";

const DAY = 86_400_000;
const WEEK = 7 * DAY;

// Week 1 starts the moment the card goes up.
export function weekNumber(createdAt: string, at: Date | string = new Date()) {
  const t = typeof at === "string" ? new Date(at).getTime() : at.getTime();
  return Math.max(1, Math.floor((t - new Date(createdAt).getTime()) / WEEK) + 1);
}

// Which week a check-in made now should count for. A late reply in the first
// two days of a new week still counts for the week that just ended, if that
// week has no check-in yet.
export function weekForCheckin(createdAt: string, done: Set<number>, now = new Date()) {
  const w = weekNumber(createdAt, now);
  const into = (now.getTime() - new Date(createdAt).getTime()) % WEEK;
  if (w > 1 && !done.has(w - 1) && into < 2 * DAY) return w - 1;
  return w;
}

export function streakFrom(weeks: Set<number>, upTo: number) {
  let s = 0;
  for (let w = upTo; w >= 1 && weeks.has(w); w--) s++;
  return s;
}

// Finished weeks with no check-in since the last one. A week only counts as
// missed once it's over, so checking in late in week 3 doesn't make week 4
// look missed before it has ended.
export function missedWeeks(createdAt: string, lastCheckinAt: string | null, now = new Date()) {
  const finished = weekNumber(createdAt, now) - 1;
  const lastWeek = lastCheckinAt ? weekNumber(createdAt, lastCheckinAt) : 0;
  return Math.max(0, finished - lastWeek);
}

export function statusForMisses(m: number): CheckinStatus {
  if (m <= 0) return "active";
  if (m === 1) return "missed_1";
  if (m === 2) return "missed_2";
  if (m === 3) return "missed_3";
  return "inactive";
}

// "Week 7 · 7/7 check-ins" or "Week 7 · 5/7 check-ins (missed 2)".
export function streakLine(c: Commitment, now = new Date()) {
  const end = c.died_at ?? c.survived_at ?? null;
  const w = weekNumber(c.created_at, end ?? now);
  // Weeks that have finished, plus this one if they already checked in.
  const due = Math.max(c.total_checkins, w - 1);
  if (due === 0) return `Week ${w} · first check-in this week`;
  const missed = due - c.total_checkins;
  return `Week ${w} · ${c.total_checkins}/${due} check-ins${missed > 0 ? ` (missed ${missed})` : ""}`;
}

export function lastSeenBadge(c: Commitment) {
  if (c.status !== "alive") return null;
  if (c.checkin_status === "inactive") return "Inactive";
  if (c.checkin_status === "missed_2" || c.checkin_status === "missed_3") {
    return `Last seen ${c.consecutive_misses} weeks ago`;
  }
  return null;
}

export function weeksSurvived(c: Commitment) {
  const end = c.died_at ?? c.survived_at ?? new Date().toISOString();
  return Math.max(0, Math.floor((new Date(end).getTime() - new Date(c.created_at).getTime()) / WEEK));
}

export type Dot = { week: number; kind: "done" | "missed" | "pending" | "died" };

export function timeline(c: Commitment, checkins: Checkin[], now = new Date()): Dot[] {
  const end = c.died_at ?? c.survived_at ?? null;
  const last = weekNumber(c.created_at, end ?? now);
  const byWeek = new Map(checkins.map((k) => [k.week_number, k]));
  const dots: Dot[] = [];
  for (let w = 1; w <= last; w++) {
    const k = byWeek.get(w);
    if (k?.status === "dead" || (c.status === "dead" && w === last)) dots.push({ week: w, kind: "died" });
    else if (k) dots.push({ week: w, kind: "done" });
    else if (w === last && c.status === "alive") dots.push({ week: w, kind: "pending" });
    else dots.push({ week: w, kind: "missed" });
  }
  return dots;
}

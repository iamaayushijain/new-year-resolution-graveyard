import type { CheckinStatus, Checkin, Commitment } from "./types";

// Every goal gets the same number of check-ins, however long it runs. They're
// spread evenly between posting it and the deadline: the time is cut into 8 equal
// parts, check-in 1 opens after the first part, and each stays open until the
// next one opens (the last until the deadline).
// In the database the check-in's number (1 to 7) is in checkins.week_number.
export const CHECKINS = 7;

// Miss more than this many and the goal expires: the daily job moves it to the graveyard.
export const MAX_MISSES = 3;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;

type Span = Pick<Commitment, "created_at" | "deadline">;

function schedule(c: Span) {
  const start = new Date(c.created_at).getTime();
  const end = new Date(`${c.deadline}T23:59:59Z`).getTime();
  return { start, step: Math.max(end - start, 8 * HOUR) / (CHECKINS + 1) };
}

// When check-in n opens. n = 8 is the deadline.
export function opensAt(c: Span, n: number) {
  const { start, step } = schedule(c);
  return new Date(start + n * step);
}

// The latest check-in to have opened by then: 0 before the first, 8 after the deadline.
export function numberAt(c: Span, at: Date | string = new Date()) {
  const { start, step } = schedule(c);
  return Math.min(CHECKINS + 1, Math.max(0, Math.floor((new Date(at).getTime() - start) / step)));
}

// The highest check-in that's been done. The total covers goals that checked in
// weekly before there were 7: those count from check-in 1 up.
function lastDone(c: Commitment) {
  return Math.max(c.last_checkin_at ? numberAt(c, c.last_checkin_at) : 0, c.total_checkins);
}

export type NextCheckin =
  | { kind: "open"; n: number; until: Date }
  | { kind: "waiting"; n: number; opens: Date }
  | { kind: "expired" }
  | { kind: "finished" };

export function nextCheckin(c: Commitment, now = new Date()): NextCheckin {
  const current = numberAt(c, now);
  const last = lastDone(c);
  if (missedCheckins(c, now) > MAX_MISSES) return { kind: "expired" };
  if (current > CHECKINS) return { kind: "finished" };
  if (current >= 1 && last < current) return { kind: "open", n: current, until: opensAt(c, current + 1) };
  const n = Math.max(current, last) + 1;
  return n > CHECKINS ? { kind: "finished" } : { kind: "waiting", n, opens: opensAt(c, n) };
}

// "12 days", "5 hours": how long until a moment, never less than a minute.
export function timeUntil(to: Date, now = new Date()) {
  const ms = Math.max(0, to.getTime() - now.getTime());
  const say = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;
  if (ms >= 2 * DAY) return say(Math.round(ms / DAY), "day");
  if (ms >= HOUR) return say(Math.round(ms / HOUR), "hour");
  return say(Math.max(1, Math.round(ms / 60_000)), "minute");
}

export function streakFrom(done: Set<number>, upTo: number) {
  let s = 0;
  for (let n = upTo; n >= 1 && done.has(n); n--) s++;
  return s;
}

// Check-ins in a row that closed without an answer. One only counts as missed
// once the next has opened.
export function missedInARow(c: Commitment, now = new Date()) {
  return Math.max(0, numberAt(c, now) - 1 - lastDone(c));
}

// All the check-ins missed so far, in a row or not.
export function missedCheckins(c: Commitment, now = new Date()) {
  const closed = Math.max(0, numberAt(c, c.died_at ?? c.survived_at ?? now) - 1);
  return Math.max(closed, lastDone(c)) - c.total_checkins;
}

export function statusForMisses(m: number): CheckinStatus {
  if (m <= 0) return "active";
  if (m === 1) return "missed_1";
  if (m === 2) return "missed_2";
  if (m === 3) return "missed_3";
  return "inactive";
}

// "3/7 check-ins" or "3/7 check-ins (missed 1)".
export function streakLine(c: Commitment, now = new Date()) {
  const missed = missedCheckins(c, now);
  return `${c.total_checkins}/${CHECKINS} check-ins${missed > 0 ? ` (missed ${missed})` : ""}`;
}

export function missBadge(c: Commitment) {
  if (c.status !== "alive") return null;
  if (c.checkin_status === "missed_2") return "Missed 2 check-ins";
  if (c.checkin_status === "missed_3") return "One more miss and it expires";
  return null;
}

export function weeksSurvived(c: Commitment, now = new Date()) {
  const end = new Date(c.died_at ?? c.survived_at ?? now).getTime();
  return Math.max(0, Math.floor((end - new Date(c.created_at).getTime()) / WEEK));
}

export type Dot = { n: number; kind: "done" | "missed" | "open" | "upcoming" | "died" };

export function timeline(c: Commitment, checkins: Checkin[], now = new Date()): Dot[] {
  const current = numberAt(c, c.died_at ?? c.survived_at ?? now);
  const byNumber = new Map(checkins.map((k) => [k.week_number, k]));
  const dots: Dot[] = [];
  for (let n = 1; n <= CHECKINS; n++) {
    const k = byNumber.get(n);
    if (k?.status === "dead") {
      dots.push({ n, kind: "died" });
      break;
    }
    if (k) dots.push({ n, kind: "done" });
    else if (n < current) dots.push({ n, kind: "missed" });
    else if (c.status !== "alive") dots.push({ n, kind: "missed" });
    else dots.push({ n, kind: n === current ? "open" : "upcoming" });
  }
  return dots;
}

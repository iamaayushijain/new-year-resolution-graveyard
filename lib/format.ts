import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { believePct, type Commitment } from "./types";

export function dueParts(deadline: string, now = new Date()) {
  const d = parseISO(deadline);
  const days = differenceInCalendarDays(d, now);
  const date = format(d, d.getFullYear() === now.getFullYear() ? "d MMM" : "d MMM yyyy");
  let left: string;
  if (days < 0) left = "deadline passed";
  else if (days === 0) left = "due today";
  else if (days === 1) left = "1 day left";
  else left = `${days} days left`;
  return { date, left, days };
}

export function longDate(deadline: string) {
  return format(parseISO(deadline), "d MMMM yyyy");
}

const COLOURS = ["c-yellow", "c-blue", "c-orange", "c-green"] as const;
export function hashOf(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
export function colourFor(id: string) {
  return COLOURS[hashOf(id) % COLOURS.length];
}
export const NOTE_HEX: Record<(typeof COLOURS)[number], string> = {
  "c-yellow": "#efe58c",
  "c-blue": "#b3d9e6",
  "c-orange": "#f4ad60",
  "c-green": "#a9d873",
};

export function lowerFirst(s: string) {
  // "Run a marathon" -> "run a marathon", but keep "I", acronyms, names like "CS50".
  if (/^[A-Z][a-z]/.test(s) && !/^I\b/.test(s)) return s[0].toLowerCase() + s.slice(1);
  return s;
}

export function shareLine(c: Commitment) {
  const pct = believePct(c);
  if (c.status === "dead") {
    return `${c.nickname} bet they'd ${lowerFirst(c.commitment_text)}. It died on ${c.death_date}. Cause of death: ${c.cause_of_death}`;
  }
  if (c.status === "survived") {
    return `${c.nickname} said they'd ${lowerFirst(c.commitment_text)} by ${longDate(c.deadline)}, and they did it.${pct === null ? "" : ` ${pct}% believed them.`}`;
  }
  const base = `${c.nickname} bet they'll ${lowerFirst(c.commitment_text)} by ${longDate(c.deadline)}.`;
  if (pct === null) return `${base} No votes yet. Do you believe them?`;
  if (pct < 50) return `${base} Only ${pct}% believe them. Do you?`;
  return `${base} ${pct}% believe them. Do you?`;
}
